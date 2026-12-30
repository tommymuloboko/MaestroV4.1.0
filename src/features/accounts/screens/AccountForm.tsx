import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState,type FormEvent} from 'react'
import {Modal} from '@mantine/core'
import {IconCheck,IconDownload} from '@tabler/icons-react'
import type {Account,AccountType} from '../ledger'
import {bankGroup,isSystem,recordEntry,types,validate,type AccountBook,type Line} from '../chartBook'
import {parseAccounts,workbook} from '../chartFiles'

export type Task={action:'account'|'group'|'journal'|'import';line?:Line}|{action:'opening'|'status';line:Line}
type Props={task:Task;book:AccountBook;day:string;today:string;currency:string;author:string;
  close:()=>void;save:(book:AccountBook,date?:string)=>void}
const titles={account:'New Account',group:'New Account Group',journal:'New Journal Entry',opening:'Opening Balance',import:'Import Accounts',status:'Change Account Status'}
const actions={account:'Save Account',group:'Save Group',journal:'Post Journal Entry',opening:'Post Opening Balance',import:'Import Accounts',status:'Confirm'}
const message=(e:unknown)=>e instanceof Error?e.message:'Unable to save. Please try again.'

export function AccountForm({task,book,day,today,currency,author,close,save}:Props){
  useUiLanguage();
  const {action,line}=task
  const [type,setType]=useState<AccountType>(line?.type??'Asset')
  const [error,warn]=useState('')
  const [preview,setPreview]=useState<AccountBook>()
  const [loading,setLoading]=useState(false)
  const linked=!!line&&isSystem(line.id)
  const active=book.lines.filter(a=>a.active)
  const groups=book.groups.filter(g=>g.type===type)
  const [revision]=useState(book.revision)

  async function upload(file?:File){
    setPreview(undefined);warn('')
    if(!file)return
    setLoading(true)
    try{setPreview(await parseAccounts(file,book))}
    catch(e){warn(message(e))}
    finally{setLoading(false)}
  }
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    const value=(key:string)=>String(fields.get(key)??'').trim()
    try{
      if(revision!==book.revision)throw Error('The chart has changed. Reopen this form to continue.')
      if(action==='import'){
        if(preview)save(preview)
      }else if(action==='group'){
        save(validate({...book,groups:[...book.groups,{name:value('name'),type}]}))
      }else if(action==='account'){
        const row:Line={id:line?.id??`custom:${crypto.randomUUID()}`,name:value('name'),type,group:value('group'),
          code:linked?line.code:value('code'),active:linked||value('active')==='on'}
        save(validate({...book,lines:line?book.lines.map(a=>a.id===row.id?row:a):[...book.lines,row]}))
      }else if(action==='status'){
        save({...book,lines:book.lines.map(a=>a.id===task.line.id?{...a,active:!a.active}:a)})
      }else{
        const initial=task.action==='opening'?task.line.id:undefined
        const debit=initial?(value('side')==='Debit'?initial:'opening'):value('debit') as Account
        const credit=initial?(debit===initial?'opening':initial):value('credit') as Account
        const date=value('date')
        const memo=initial?'Opening balance · '+line?.name:value('memo')
        save(recordEntry(book,{date,memo,debit,credit,author,initial},value('amount'),today),date)
      }
    }catch(e){warn(message(e))}
  }
  return <Modal opened onClose={close} centered size="lg" radius="lg" title={action==='account'&&line?uiText('pos.accounts.editAccount'):titles[action]}
    classNames={{title:'coa-dialog-title',header:'coa-dialog-head',close:'coa-dialog-close'}}>
    <form className="coa-form" onSubmit={submit}>
      {action==='account'&&<>
        <label>{uiText('settings.paymentTypesPanel.colCode')}<input name="code" autoFocus required maxLength={20} disabled={linked} defaultValue={line?.code} placeholder="e.g. 1300"/></label>
        <label>{uiText('pos.accounts.colName')}<input name="name" required maxLength={100} defaultValue={line?.name} placeholder={uiText('ui.Enter_account_name')}/></label>
      </>}
      {action==='group'&&<label>{uiText('ui.Account_Group')}<input name="name" required autoFocus maxLength={60} placeholder={uiText('ui.Enter_group_name')}/></label>}
      {(action==='account'||action==='group')&&<label>{uiText('common.type')}<select name="type" disabled={!!line} value={type}
        onChange={e=>setType(e.target.value as AccountType)}>{types.map(t=><option key={t}>{t}</option>)}</select></label>}
      {action==='account'&&<>
        <label>{uiText('ui.Account_Group')}<select name="group" key={type} defaultValue={line?.group}>{groups.map(g=><option key={g.name}>{g.name}</option>)}</select></label>
        <label className="coa-check"><input type="checkbox" name="active" disabled={linked} defaultChecked={line?.active??true}/>{uiText('settings.attendantsPanel.tagActive')}</label>
        <p>{linked?uiText('ui.Station_transactions_use_this_account_automatically_Its_code_typ'):
          uiText('ui.Use_Opening_Balances_to_enter_a_starting_amount')}
          {type==='Asset'&&!linked&&' Choose '+bankGroup+' to include this account in the bank register.'}</p>
      </>}
      {action==='status'&&<p>{line?.active?uiText('rfidTags.deactivate'):uiText('ui.Activate')} {line?.code} · {line?.name}{uiText('ui.All_balances_and_journal_history_are_retained')}</p>}
      {action==='import'&&<>
        <p>{uiText('ui.Add_new_accounts_from_a_spreadsheet_using_existing_groups_Duplic')}</p>
        <button className="coa-btn" type="button" onClick={()=>workbook().catch(e=>warn(message(e)))}><IconDownload/>{uiText('ui.Download_template')}</button>
        <label className="coa-wide">{uiText('ui.Excel_or_CSV_file_up_to_5_MB')}<input type="file" accept=".xlsx,.csv" disabled={loading} onChange={e=>upload(e.target.files?.[0])}/></label>
        {preview&&<div className="coa-wide"><b>{preview.lines.length-book.lines.length}{' ' + uiText('ui.new_accounts')}</b>
          {preview.lines.slice(book.lines.length,book.lines.length+4).map(a=><p key={a.id}>{a.code} · {a.name} · {a.group}</p>)}</div>}
      </>}
      {(action==='journal'||action==='opening')&&<>
        {action==='opening'&&<p><strong>{line?.code} · {line?.name}</strong><br/>{uiText('ui.Posts_once_against_the_opening_equity_account_Use_a_journal_entr')}</p>}
        <label>{uiText('ui.Posting_Date')}<input required name="date" type="date" max={today} defaultValue={day}/></label>
        <label>{uiText('ui.Amount')}{currency})<input name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" required/></label>
        {action==='opening'?<label className="coa-wide">{uiText('ui.Balance_Side')}<select name="side" defaultValue={line?.type==='Asset'?'Debit':'Credit'}>
          <option>Debit</option><option>Credit</option></select></label>:<>
          {['Debit','Credit'].map(side=><label key={side}>{side}{' ' + uiText('banking.colAccount')}<select required name={side.toLowerCase()} defaultValue={side==='Debit'?line?.id??'':''}>
            <option value="">{uiText('ui.Choose_account')}</option>
            {active.map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </select></label>)}
          <label className="coa-wide">{uiText('common.description')}<input name="memo" maxLength={180} placeholder={uiText('ui.Reason_for_this_entry')} required/></label>
        </>}
        <p>{uiText('ui.Posted_entries_are_saved_for_this_station_on_this_device_and_inc')}</p>
      </>}
      {error&&<div className="coa-wide coa-error" role="alert">{error}</div>}
      <footer><button className="coa-btn" type="button" onClick={close}>{uiText('common.cancel')}</button>
        <button className="coa-btn primary" type="submit" disabled={action==='import'&&!preview}><IconCheck/>{actions[action]}</button></footer>
    </form>
  </Modal>
}
