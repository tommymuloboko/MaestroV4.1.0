import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Checkbox, PasswordInput } from '@mantine/core'
import {
  IconArrowLeft, IconArrowsExchange, IconCheck, IconDatabase, IconDatabaseExport, IconDeviceDesktop,
  IconDownload, IconFileUpload, IconFolderSearch, IconHistory, IconLock, IconPaperclip, IconRestore,
  IconServer, IconShieldCheck,
} from '@tabler/icons-react'
import { useAccess } from '@/features/access/useAccess'
import { record } from '@/features/access/activity'
import { useAuth } from '@/hooks/useAuth'
import { useStationConfig } from '@/hooks/useStationConfig'
import { getStoredStationId } from '@/lib/storage/secureStore'
import { env } from '@/config/env'
import { paths } from '@/routes/paths'
import { downloadBackup, seal } from '../backup/archive'
import { applyReview, capture, readBackup, type Review } from '../backup/device'
import { markAbsent, olderExport, preview, scan, unchanged } from '../backup/migration'
import { collect, ensure, ruleFor, type Scope } from '../backup/records'
import './dataBackup.css'

const modes = [
  {id:'create',label:'Create Backup',icon:IconDatabaseExport},
  {id:'restore',label:'Restore Backup',icon:IconRestore},
  {id:'migrate',label:'Migrate Data',icon:IconArrowsExchange},
] as const
type Mode = typeof modes[number]['id']

export function DataBackupScreen() {
  useUiLanguage();
  const {session,can}=useAccess()
  const {user}=useAuth()
  const {stationName}=useStationConfig()
  const [mode,setMode]=useState<Mode>('create')
  const [busy,setBusy]=useState(false)
  const station=user?.stationId || getStoredStationId()
  if (session.isPending) return <Alert>{uiText('ui.Checking_access')}</Alert>
  if (!session.data?.administrator || !can('settings.stations')) return <Alert color="red">{uiText('ui.Only_a_station_administrator_can_manage_backups')}</Alert>
  if (!user || !station) return <Alert>{uiText('ui.Select_a_station_to_manage_its_data')}</Alert>
  const scope={station,company:user.companyId??null,server:env.apiUrl,demo:document.documentElement.dataset.training==='true'}
  return <div className="db-page">
    <header>
      <Link to={paths.settings} aria-label={uiText('ui.Back_to_settings')}><IconArrowLeft/></Link>
      <IconDatabase size={43} stroke={1.85}/>
      <div><h1>{uiText('ui.Backup_Restore')}</h1><p>{uiText('ui.Save_device_records_recover_a_backup_or_import_data_from_an_earl')}</p></div>
      <span className="db-station"><IconDeviceDesktop size={18}/>{scope.demo?uiText('ui.Demo'):uiText('status.live')} · {stationName || station}</span>
    </header>
    <nav aria-label={uiText('ui.Data_management')}>{modes.map(m=><button key={m.id} type="button" disabled={busy}
      aria-pressed={mode===m.id} data-mode={m.id} onClick={()=>setMode(m.id)}><m.icon size={21}/>{m.label}</button>)}</nav>
    <div className="db-grid">
      <Workspace key={JSON.stringify([scope,mode,user.id])} mode={mode} scope={scope} busy={busy} setBusy={setBusy}/>
      <aside>
        <Coverage scope={scope}/>
        <section><h2><IconShieldCheck/>{uiText('ui.Before_you_start')}</h2>
          <p>{uiText('ui.Keep_backups_and_passwords_in_separate_secure_places_A_lost_pass')}</p>
          <p>{uiText('ui.Close_other_Maestro_windows_before_restoring_or_migrating_Only_u')}</p>
        </section>
      </aside>
    </div>
    {!scope.demo && <details><summary><IconServer/>{uiText('ui.Shared_station_database')}</summary>
      <p>{uiText('ui.For_shared_sales_shifts_stock_customers_and_staff_run_the_databa')}</p>
      <pre>{'node scripts/station-backup.cjs backup station_db station.dump\nnode scripts/station-backup.cjs verify station.dump\nnode scripts/station-backup.cjs restore station.dump station_recovered'}</pre>
      <p>{uiText('ui.Restore_creates_a_separate_database_Check_the_recovered_data_bef')}</p>
    </details>}
  </div>
}

function Coverage({scope}: {scope: Scope}) {
  useUiLanguage();
  let items: string[]=[]
  let error=''
  try {
    items=[...new Set(Object.keys(collect(scope,localStorage)).map(key=>ruleFor(scope,key)!.name))].sort()
  } catch (e) {error=e instanceof Error ? e.message : 'Device storage unavailable.'}
  return <section><h2><IconDeviceDesktop/>{uiText('ui.On_this_device')}</h2>
    <p>{scope.demo?uiText('ui.This_profile_contains_simulated_station_data_Demo_files_can_only'):
      uiText('ui.This_covers_local_station_records_Back_up_the_shared_PostgreSQL')}</p>
    {error?<Alert color="red">{error}</Alert>:items.length?<ul>{items.map(item=><li key={item}><IconCheck size={15}/>{item}</li>)}</ul>:
      <p>{uiText('ui.No_supported_records_found_for_this_station_yet')}</p>}
    <small>{uiText('ui.Sign_in_tokens_passwords_and_other_stations_are_excluded')}</small>
  </section>
}

function Workspace({scope,mode,busy,setBusy}: {scope: Scope,mode: Mode,busy: boolean,setBusy: (v:boolean)=>void}) {
  useUiLanguage();
  const [password,setPassword]=useState('')
  const [repeat,setRepeat]=useState('')
  const [includeFiles,setIncludeFiles]=useState(true)
  const [file,setFile]=useState<File>()
  const [review,setReview]=useState<Review>()
  const [safety,setSafety]=useState('')
  const [accepted,setAccepted]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [finished,setFinished]=useState(false)
  const create=mode==='create', migrate=mode==='migrate'
  const ready=!!review && !!(review.plan.changes.length || review.files.size)
  const clear=()=>{
    setReview(undefined);setSafety('');setAccepted(false);setError('');setNotice('')
  }
  const run=async (action:()=>Promise<void>)=>{
    if (busy) return
    setError('');setNotice('');setBusy(true)
    try { await action() }
    catch(e) { setError(e instanceof SyntaxError?'Invalid JSON. Select an original Maestro export.':e instanceof Error ? e.message : 'Unable to complete this action.') }
    finally { setBusy(false) }
  }
  async function save() {
    if (create || migrate) ensure(password===repeat,'Passwords do not match.')
    ensure(password.trim().length>=10,'Use at least 10 characters for the backup password.')
    if (review) unchanged(review.plan,localStorage)
    const backup=await capture(scope,create && includeFiles)
    if (review) markAbsent(backup,review.plan)
    if (create) ensure(Object.keys(backup.data).length || backup.files.length,'No local records to back up for this station.')
    const blob=await seal(backup,password)
    if (review) unchanged(review.plan,localStorage)
    const name=downloadBackup(blob,scope.station,create?'backup':'recovery')
    record(create?'Device backup requested':'Recovery copy requested',scope.station)
    if (!create) setSafety(name)
    else {
      setNotice('Download requested for '+name+'. '+Object.keys(backup.data).length+' data sets and '+backup.files.length+
        ' attachments. '+(backup.missing ? backup.missing+' referenced files were unavailable on this device. ' : '')+'Check your saved file.')
      setRepeat('');setPassword('')
    }
  }
  async function inspect() {
    clear()
    if (migrate) {
      if (file) ensure(file.size<=16*1024*1024,'Choose a JSON file up to 16 MB.')
      const snapshot=file ? olderExport(scope,await file.text()) : scan(scope,localStorage)
      const plan=preview(scope,snapshot,localStorage,'migrate')
      setReview({plan,files:new Map(),source:snapshot.source,missing:0})
    } else {
      ensure(file,'Select a backup file.')
      ensure(password,'Enter the backup password.')
      setReview(await readBackup(scope,file,password))
    }
  }
  async function apply() {
    ensure(review && ready && safety && accepted,'Review and confirm the changes first.')
    ensure(getStoredStationId()===scope.station,'The active station changed. Open this page again.')
    await applyReview(scope,review)
    record(migrate?'Device data migrated':'Device backup restored',scope.station+' · '+review.plan.changes.length+' data sets')
    setFinished(true);setPassword('');setRepeat('')
  }
  if (finished) return <section className="db-panel">
    <h2><IconCheck/>{migrate?uiText('ui.Migration_complete'):uiText('ui.Backup_restored')}</h2>
    <p>{uiText('ui.Saved') + ' '}{review!.plan.changes.length}{' ' + uiText('ui.data_sets_and') + ' '}{review!.files.size}{' ' + uiText('ui.documents_Reload_Maestro_to_refresh_all_screens')}</p>
    <Button color="pink" onClick={()=>scope.demo && parent!==window ? parent.postMessage({type:'demo-restart'},'*') : location.reload()}>{uiText('ui.Reload_Maestro')}</Button>
  </section>
  const passwords=<div className="db-fields">
    <PasswordInput label={migrate?uiText('ui.Recovery_password'):uiText('ui.Backup_password')} placeholder={create||migrate?uiText('ui.At_least_10_characters'):uiText('ui.Enter_the_file_password')}
      autoComplete="new-password" value={password} disabled={busy} onChange={e=>{
        setPassword(e.target.value);setSafety('');setAccepted(false);if (!migrate) clear()
      }}/>
    {(create||migrate) && <PasswordInput label={uiText('ui.Confirm_password')} placeholder={uiText('ui.Repeat_password')} autoComplete="new-password"
      value={repeat} disabled={busy} onChange={e=>{setRepeat(e.target.value);setSafety('');setAccepted(false)}}/>}
  </div>
  return <section className="db-panel" aria-busy={busy}>
    <h2>{create?<><IconLock/>{uiText('ui.Encrypted_device_backup')}</>:migrate?<><IconHistory/>{uiText('ui.Import_from_MaestroV4_1_0')}</>:<><IconRestore/>{uiText('ui.Restore_device_records')}</>}</h2>
    <p>{create?uiText('ui.Download_a_password_protected_maestro_file_for_this_station_Save'):
      migrate?uiText('ui.For_an_upgrade_in_the_same_folder_scan_this_Maestro_profile_For'):
      uiText('ui.Select_a_maestro_file_for_this_station_Only_the_listed_data_sets')}</p>
    {!create && <div className="db-picker">
      <IconFileUpload size={30}/>
      <div><strong>{file?.name || (migrate?uiText('ui.MaestroV4_1_0_export'):uiText('ui.Choose_a_backup'))}</strong>
        <p>{file?Math.ceil(file.size/1024)+' KB':migrate?uiText('ui.JSON_Up_to_16_MB'):uiText('ui.maestro_Up_to_96_MB')}</p></div>
      <label className="db-choose">{uiText('ui.Select_file')}<input type="file" disabled={busy} accept={migrate?'.json':'.maestro'}
        onChange={e=>{clear();setFile(e.target.files?.[0]);e.target.value=''}}/></label>
      {file && <button type="button" disabled={busy} onClick={()=>{setFile(undefined);clear()}}>{uiText('ui.Clear')}</button>}
    </div>}
    {!migrate && passwords}
    {create && <div className="db-info"><IconPaperclip size={20}/><Checkbox color="pink" label={uiText('ui.Include_procurement_attachments')}
      description={uiText('ui.PDF_JPG_and_PNG_files_on_this_device_up_to_64_MB_combined')} disabled={busy}
      checked={includeFiles} onChange={e=>setIncludeFiles(e.target.checked)}/></div>}
    <div className="db-actions">
      <Button className="db-start" color="pink" disabled={busy} leftSection={create?<IconDownload size={18}/>:<IconFolderSearch size={18}/>}
        onClick={()=>run(create?save:inspect)}>{create?uiText('ui.Download_Backup'):migrate?(file?uiText('ui.Preview_Import'):uiText('ui.Scan_This_Installation')):uiText('ui.Preview_Restore')}</Button>
    </div>
    {review && <>
      <div className="db-preview">
        <h3>{uiText('ui.Preview')}</h3><p>{review.source}</p>
        <table><thead><tr><th>{uiText('ui.Data')}</th><th>{uiText('settings.fuelPrice.newBadge')}</th><th>{migrate?uiText('ui.Upgrade'):uiText('ui.Replace')}</th><th>{uiText('ui.Same')}</th><th>{uiText('ui.Skipped')}</th></tr></thead>
          <tbody>{Object.entries(review.plan.groups).map(([name,c])=><tr key={name}>
            <td>{name}</td><td>{c.add}</td><td>{c.replace}</td><td>{c.same}</td><td>{c.skip}</td>
          </tr>)}</tbody></table>
        <small>{uiText('ui.Counts_are_per_record_for_registers_and_per_data_set_for_linked')}</small>
        {migrate && <p>{uiText('ui.Conflicts_and_locked_expenses_are_skipped_A_stock_book_can_only')}</p>}
        {!migrate && <p>{review.files.size}{' ' + uiText('ui.new_attachments') + ' '}{review.missing?review.missing+' unavailable when backed up.':''}</p>}
        {!ready && <Alert color="blue">{uiText('ui.No_changes_to_apply_Existing_records_have_been_kept')}</Alert>}
      </div>
      {ready && <>
        <h3>{uiText('ui.Recovery_copy')}</h3>
        <p>{uiText('ui.Save_the_current_device_records_first') + ' '}{migrate?uiText('ui.Choose_a_password_below'):uiText('ui.Use_the_same_password_as_the_selected_file')}{' ' + uiText('ui.Existing_attachments_stay_on_this_device')}</p>
        {migrate && passwords}
        <Button variant="default" className="db-safety" disabled={busy} leftSection={<IconDownload size={17}/>} onClick={()=>run(save)}>{uiText('ui.Download_Recovery_Copy')}</Button>
        {safety && <>
          <small>{safety}</small>
          <Checkbox className="db-confirm" color="pink" checked={accepted} disabled={busy}
            label={'I saved the recovery file and want to '+(migrate?'apply the previewed changes.':'replace the listed device records.')}
            onChange={e=>setAccepted(e.target.checked)}/>
          <div className="db-actions"><Button className="db-apply" color="pink" disabled={busy||!accepted}
            onClick={()=>run(apply)}>{migrate?uiText('ui.Apply_Migration'):uiText('ui.Restore_Backup')}</Button></div>
        </>}
      </>}
    </>}
    {busy && <small role="status">{uiText('ui.Processing')}</small>}
    {error && <Alert color="red" role="alert">{error}</Alert>}
    {notice && <Alert color="green" role="status">{notice}</Alert>}
  </section>
}
