import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState,type FormEvent} from 'react'
import {Alert,Modal,Select,Switch} from '@mantine/core'
import {notifications} from '@mantine/notifications'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {IconUserPlus,IconUser,IconPhone,IconMail,IconId,IconMapPin,IconShield,IconNfc,IconTag,IconCalendar,IconClipboardText,IconCheck,IconRefresh,IconCircleCheck} from '@tabler/icons-react'
import {env} from '@/config/env'
import {createAttendant,updateAttendant,type AttendantDto} from '../api/attendants.api'
import {getEnrollmentReader,getPendingTags} from '../../enrollment/api/enrollment.api'
import {getRfidTag,updateRfidTagStatus,type RfidTagDto} from '../../rfidTags/api/rfidTags.api'
import {assignAttendantCard,cardIssue,numberOf,sameStation,scannedHere,usable,type CardSetup,type SetupProgress} from '../../access/employeeRfid'
import {getLocalDayKey} from '@/lib/utils/dayKey'
import './attendantDialog.css'

type Props={person?:AttendantDto,station:string,company:string,tags:RfidTagDto[],loading:boolean,failed:boolean,refresh:()=>void,close:()=>void}
const modes=[['registered','Use Existing Tag'],['scan','Enroll New Tag'],['manual','Scan or Type Number']] as const
export function AttendantDialog({person,station,company,tags,loading,failed,refresh,close}:Props){
  useUiLanguage();
 const client=useQueryClient()
 const progress=useRef<SetupProgress>({})
 const [busy,wait]=useState(false),[error,warn]=useState('')
 const [plan,change]=useState<CardSetup>({company,station,attendantId:person?.id||'',attendantName:person?.full_name||'',
  country:person?.country||'Zambia',phone:person?.phone||'',email:person?.email||'',nrc:person?.nrc||'',
  source:'registered',number:'',tagId:'',notes:'',label:''})
 const linked=person?tags.find(t=>t.attendant_id===person.id):undefined
 const existing=linked?.tag_number||person?.tag_number
 const [desired,toggle]=useState<boolean>()
 const active=desired??(!person||!!linked?.is_active)
 const retry=!!(progress.current.registering||progress.current.creatingProfile||progress.current.assigning)
 const blocked=!!(person?.blocked||person?.is_active===false)
 const assigning=active&&!existing&&!blocked
 const key=['employee-card',env.apiUrl,company,station]
 const scanning=assigning&&plan.source==='scan'
 const pending=useQuery({queryKey:[...key,'pending'],queryFn:getPendingTags,enabled:scanning,retry:false,refetchInterval:3000})
 const reader=useQuery({queryKey:[...key,'reader'],queryFn:getEnrollmentReader,enabled:scanning,retry:false,refetchInterval:10000})
 const scans=(pending.data?.pending||[]).filter(t=>scannedHere(t,plan))
 const available=tags.filter(t=>usable(t)&&sameStation(t,plan))
 const conflict=plan.source==='manual'&&tags.find(t=>numberOf(t.tag_number)===numberOf(plan.number))
 const selected=existing||plan.number
 const [name,setName]=useState(person?.full_name||'')
 const [start,setStart]=useState(person?.start_date?.slice(0,10)||(person?'':getLocalDayKey(new Date())))
 const [notes,setNotes]=useState(person?.profile_notes||'')
 function refreshAll(){
  for(const area of ['attendants','rfidTags','enrollment','employee-card'])void client.invalidateQueries({queryKey:[area]})
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(busy||!name.trim())return
  if(!station||!company)return warn('Select a station before saving.')
  const profile={full_name:name.trim(),phone:plan.phone.trim(),email:plan.email.trim(),nrc:plan.nrc.trim(),
   country:plan.country.trim()||'Zambia',start_date:start,profile_notes:notes.trim()}
  const setup={...plan,startDate:start,profileNotes:profile.profile_notes}
  wait(true);warn('')
  try{
   if(assigning||retry){
    const issue=cardIssue(setup)
    if(issue)throw Error(issue)
    await assignAttendantCard(setup,progress.current,name)
   }
   if(person){
    if(linked&&desired!==undefined&&active!==linked.is_active){
     const latest=await getRfidTag(String(linked.id))
     if(!latest||latest.attendant_id!==person.id||!sameStation(latest,plan)||latest.tag_number!==linked.tag_number)
      throw Error('The assigned tag changed. Reopen this attendant.')
     const result=await updateRfidTagStatus(String(linked.id),{is_active:active,reason:'Attendant pump access'})
     if(result?.is_active!==active)throw Error('The station could not confirm the tag status.')
    }
    await updateAttendant(person.id,profile)
   }else if(!assigning&&!retry)await createAttendant({...profile,company_id:company,station_id:station})
   notifications.show({color:'green',message:name.trim()+(active&&!blocked?' · Pump tag active':' · Profile saved without active pump access')})
   close()
  }catch(e){
   warn(e instanceof Error?e.message:'Could not save this attendant.')
  }finally{wait(false);refreshAll()}
 }
 return <Modal opened centered size={800} radius={18} padding={0} yOffset={8} closeOnClickOutside={false} onClose={()=>!busy&&close()}
  classNames={{content:'at-modal',header:'at-header',title:'at-title',close:'at-close'}}
  title={<><IconUserPlus size={47}/><span>{person?uiText('settings.attendantsPanel.editTitle'):uiText('ui.Add_New_Attendant')}<small>{person?uiText('ui.Update_contact_details_and_pump_access'):uiText('ui.Create_an_attendant_and_assign_an_RFID_tag_for_pump_operation')}</small></span></>}>
  <form className="at-form" onSubmit={save}>
   <fieldset disabled={busy||retry}>
    <section><h3><IconUser/>{uiText('ui.Personal_Information')}</h3>
     <div className="at-grid">
      <label>{uiText('attendants.fullName') + ' '}<em>*</em><span><IconUser/><input name="full_name" required autoComplete="off" maxLength={100} placeholder={uiText('attendants.fullNamePlaceholder')} value={name} onChange={e=>setName(e.target.value)}/></span></label>
      <label>{uiText('settings.attendantsPanel.colPhone')}<span><IconPhone/><input type="tel" name="phone" maxLength={80} placeholder={uiText('attendants.phonePlaceholder')} value={plan.phone} onChange={e=>change({...plan,phone:e.target.value})}/></span></label>
      <label>{uiText('attendants.email')}<span><IconMail/><input type="email" name="email" maxLength={100} placeholder={uiText('attendants.emailPlaceholder')} value={plan.email} onChange={e=>change({...plan,email:e.target.value})}/></span></label>
      <label>{uiText('ui.NRC_National_Registration_Card')}<span><IconId/><input name="nrc" maxLength={80} placeholder="e.g. 123456/78/1" value={plan.nrc} onChange={e=>change({...plan,nrc:e.target.value})}/></span></label>
      <label>{uiText('attendants.country')}<span><IconMapPin/><input list="at-countries" maxLength={80} value={plan.country} onChange={e=>change({...plan,country:e.target.value})}/></span></label>
      <datalist id="at-countries">{['Zambia','Malawi','Zimbabwe','Tanzania','Botswana','Namibia','South Africa','Mozambique','DR Congo','Angola'].map(c=><option key={c}>{c}</option>)}</datalist>
     </div>
    </section>
    <section><h3><IconShield/>{uiText('ui.Pump_Access')}</h3>
     <div className="at-grid">
      <div><b>{uiText('ui.Fuel_Attendant')}</b><small>{uiText('ui.Pump_sales_only_No_software_login_or_permissions')}</small></div>
      <Switch className="at-switch" color="green" size="md" checked={active&&!blocked} label={blocked?uiText('ui.Blocked'):active?uiText('settings.attendantsPanel.tagActive'):uiText('common.inactive')}
       disabled={blocked||busy||retry||loading||failed||!!(existing&&!linked)} onChange={e=>toggle(e.currentTarget.checked)}/>
     </div>
    </section>
    <section><h3><IconNfc/>{uiText('ui.Assign_Tag_RFID')}<button type="button" onClick={()=>{refresh();if(scanning){void reader.refetch();void pending.refetch()}}}><IconRefresh/>{uiText('common.refresh')}</button></h3>
     {failed&&<Alert color="red">{uiText('ui.Cannot_load_station_tags_Refresh_to_try_again')}</Alert>}
     {assigning?<div className="at-enroll">
      <div className="at-modes">{modes.map(([source,label])=><label key={source}><input type="radio" name="tagMode" value={source} checked={plan.source===source}
       onChange={()=>change({...plan,source,number:'',tagId:''})}/>{label}</label>)}</div>
      <div className="at-grid">
       {plan.source==='registered'?<Select label={uiText('shifts.form.rfidTag')} searchable required disabled={busy||retry} leftSection={<IconTag size={18}/>} placeholder={uiText('ui.Select_or_search_tag')}
        comboboxProps={{withinPortal:false}} nothingFoundMessage={uiText('ui.No_available_tags_Enroll_a_new_tag')} value={plan.tagId||null}
        data={available.map(t=>({value:String(t.id),label:t.tag_number+(t.label?' · '+t.label:'')}))}
        onChange={value=>change({...plan,tagId:value||'',number:available.find(t=>String(t.id)===value)?.tag_number||''})}/>:
        plan.source==='scan'?<label>{uiText('ui.Pending_Reader_Scan') + ' '}<em>*</em><span><IconNfc/><select required name="scan" value={plan.number} onChange={e=>change({...plan,number:e.target.value})}>
         <option value="">{pending.isError?uiText('ui.Cannot_load_scans'):scans.length?uiText('ui.Select_a_scanned_tag'):uiText('ui.Waiting_for_a_scan')}</option>
         {scans.map(t=><option key={t.tag_number}>{t.tag_number}</option>)}</select></span></label>:
        <label>{uiText('ui.RFID_Tag_Number') + ' '}<em>*</em><span><IconTag/><input name="tag_number" required autoComplete="off" placeholder={uiText('ui.Scan_or_type_a_new_number')} maxLength={100}
         value={plan.number} onChange={e=>change({...plan,number:e.target.value.toUpperCase()})} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/></span></label>}
       <div className="at-tag" data-ready={!!selected&&!conflict}>{selected&&!conflict?<IconCircleCheck/>:<IconTag/>}
        <div><b>{conflict?uiText('ui.Already_registered'):selected||uiText('ui.No_Tag_Selected')}</b>
         <small>{conflict?usable(conflict)?uiText('ui.Choose_Use_Existing_Tag'):uiText('ui.This_tag_is_assigned_or_inactive'):scanning?
          reader.data?.reader?.connected?uiText('ui.Reader_connected_Tap_a_tag_and_select_its_scan'):uiText('ui.Check_reader_connection_in_Tag_Enrollment'):
          selected?uiText('ui.Ready_to_assign_on_save'):plan.source==='registered'?available.length+' available tags at this station.':uiText('ui.Enter_a_new_tag_number')}</small></div>
       </div>
      </div>
     </div>:<div className="at-tag" data-ready={active&&!blocked}><IconTag/><div><b>{existing||uiText('ui.No_active_tag')}</b>
      <small>{blocked?uiText('ui.This_profile_is_blocked'):existing?active?uiText('ui.Assigned_to_this_attendant'):uiText('ui.Saving_disables_this_tag_for_pump_use'):uiText('ui.Turn_on_pump_access_to_enroll_or_assign_a_tag')}</small></div></div>}
    </section>
    <section><h3><IconClipboardText/>{uiText('ui.Additional_Details') + ' '}<small>{uiText('ui.optional')}</small></h3>
     <div className="at-grid">
      <label>{uiText('ui.Start_Date')}<span><IconCalendar/><input type="date" value={start} onChange={e=>setStart(e.target.value)}/></span></label>
      <label>{uiText('common.notes')}<span><IconClipboardText/><input name="profile_notes" maxLength={250} placeholder={uiText('ui.Shift_location_or_other_details')} value={notes} onChange={e=>setNotes(e.target.value)}/></span></label>
     </div>
    </section>
   </fieldset>
   {error&&<Alert color="red" role="alert">{error}{retry&&' ' + uiText('ui.Check_the_profile_and_tag_before_retrying_Completed_steps_will_b')}</Alert>}
   <footer><button type="button" disabled={busy} onClick={close}>{uiText('common.cancel')}</button>
    <button type="submit" disabled={busy||!name.trim()||(!retry&&assigning&&(!!conflict||!!cardIssue(plan)||failed||loading))}><IconCheck/>
     {busy?uiText('ui.Saving'):retry?uiText('ui.Retry_assignment'):person?uiText('settings.attendantsPanel.saveBtn'):uiText('settings.attendantsPanel.createBtn')}</button></footer>
  </form>
 </Modal>
}
