import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {Modal} from '@mantine/core'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {useAuth} from '@/hooks/useAuth'
import {useAccess} from '../access/useAccess'
import {api} from '@/lib/api/client'
import {account,authMethods,methods,modes,pricing,statuses,types,dayKey,type Book,type Customer,type Fields} from './model'
import './customers.css'

export const endpoint='/handover/customers'
export function useCustomers(enabled=true){
 const {user}=useAuth(),{can,session}=useAccess()
 return useQuery({queryKey:['customers',user?.companyId,user?.stationId,user?.id,session.data?.grants],
  enabled:enabled&&can('customers.view'),staleTime:0,refetchInterval:30000,retry:false,gcTime:0,
  queryFn:async()=>{
   const data=await api.get<Book>(endpoint,{cache:'no-store'})
   if(!Array.isArray(data?.people)||!Array.isArray(data?.events))throw Error('Check the customer service connection.')
   return data
  }})
}
export const money=(n:number)=>(n/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
export const matches=(c:Customer,q:string)=>[c.id,c.profile.name,c.profile.phone,c.profile.company,c.profile.group,...c.vehicles.map(v=>v.name)].some(x=>x?.toLowerCase().includes(q.trim().toLowerCase()))
export const title:Fields={Create:'New Customer',Edit:'Edit Customer',Group:'New Customer Group',Terms:'Account Settings',Pricing:'Approve Pricing',Limit:'Change Credit Limit',Vehicle:'Vehicle',Driver:'Driver',Status:'Change Status',Payment:'Receive Customer Payment','Top-up':'Prepaid Top-up',Loyalty:'Loyalty Rules',Credential:'Set Credential',Document:'Attach Document',Reversal:'Reverse Entry'}
const transaction=['Payment','Top-up','Credit note','Refund','Reversal']
type Props={book:Book,c?:Customer,kind:string,member?:Fields,close:()=>void,done:(id:string,receipt?:string)=>void}
export function CustomerForm({book,c,kind,member,close,done}:Props){
  useUiLanguage();
 const {session}=useAccess()
 const client=useQueryClient()
 const defaults:Record<string,Fields|undefined>={
  Create:{type:'Individual'},Edit:c?.profile,Terms:{auth:'Manual',days:'30',billing:'Monthly',overdue:'Block',due:'Invoice date + days',requireVehicle:'No',...c?.terms},
  Status:c?.profile,Limit:c?.terms,Vehicle:member||{status:'Active'},Driver:member||{status:'Active'},Pricing:{...c?.price,start:c?.price.start||dayKey()},
  Credential:{method:'Customer PIN',minutes:'10'},Loyalty:c?.reward
 }
 const [f,set]=useState<Fields>(defaults[kind]||{method:'Cash'})
 const [reason,note]=useState(''),[busy,wait]=useState(false),[error,warn]=useState('')
 const [id]=useState(()=>crypto.randomUUID()),[version]=useState(c?.version)
 const a=c&&account(book,c)
 const txn=transaction.includes(kind)
 const field=(k:string,label:string,options?:string[]|string,hint?:string)=><label>{label}
  {Array.isArray(options)?<select value={f[k]||''} onChange={e=>set({...f,[k]:e.target.value})}>
   <option value="">{uiText('ui.Select')}</option>{options.map(o=><option key={o}>{o}</option>)}</select>:
   <input type={options||'text'} autoComplete="off" step="any" min={0} placeholder={hint} maxLength={500} value={f[k]||''} onChange={e=>set({...f,[k]:e.target.value})}/>}
 </label>
 const num=(k:string,label:string)=>field(k,label,'number')
 const restrictions=<>{field('stations','Allowed station IDs',undefined,'All stations')}{field('products','Products or SKUs',undefined,'All products')}</>
 async function save(){
  wait(true);warn('')
  try{
   const result=await api.post<{id:string}>(endpoint,{id,version,kind,fields:f,reason,customer:c?.id})
   if(result.id===undefined)throw Error('No confirmation from customer service.')
   await Promise.all(['customers','accounts-journal','shift-preview','handover'].map(k=>client.invalidateQueries({queryKey:[k]})))
   done(result.id,txn?id:undefined)
  }catch(e){warn(e instanceof Error?e.message:'Unable to save. Check your connection.')}
  finally{wait(false)}
 }
 return <Modal opened onClose={()=>!busy&&close()} centered size={['Create','Edit','Terms','Vehicle'].includes(kind)?760:580} radius="lg" withCloseButton={false} padding={0} zIndex={4500}>
  <form className="cu cu-form" onSubmit={e=>{e.preventDefault();if(!busy)void save()}}>
   <header><div><h2>{title[kind]||kind}</h2><span>{c?c.profile.name+' · '+c.id:'Customers · '+book.currency}</span></div><button type="button" aria-label={uiText('common.close')} onClick={close} disabled={busy}>×</button></header>
   <section className="cu-inputs">
   {['Create','Edit'].includes(kind)&&<>
    <h3>{uiText('ui.Customer_details')}</h3>{field('name','Customer name *')}{field('type','Customer type',types)}{field('group','Customer group',book.groups)}
    {field('phone','Phone','tel')}{field('email','Email','email')}{field('address','Physical address')}
    <h3>{uiText('ui.Company_contact_person')}</h3>{field('company','Company name')}{field('registration','Registration no.')}{field('tpin','TPIN')}
    {field('contact','Contact name')}{field('mobile','Contact phone','tel')}{field('position','Position')}
    {kind==='Create'&&<p>{uiText('ui.New_accounts_start_on_cash_terms_Open_the_profile_to_approve_cre')}</p>}
   </>}
   {kind==='Group'&&field('name','Group name')}
   {kind==='Terms'&&<>
    {field('mode','Payment arrangement',modes)}{field('auth','Authorisation',authMethods)}{field('billing','Billing cycle',['Individual','Daily','Weekly','Fortnightly','Monthly'])}
    {f.mode==='Credit'&&<>{num('days','Payment terms (days)')}{field('due','Due date',['Invoice date + days','Month end'])}{field('overdue','Overdue purchases',['Block','Allow'])}</>}
    {f.mode==='Prepaid'&&num('low','Low balance alert')}
    <h3>{uiText('ui.Purchase_controls')}</h3>{num('max','Max per purchase')}{num('interval','Min. refuel interval (min)')}{field('requireVehicle','Require vehicle',['Yes','No'])}{restrictions}
    <p>{uiText('ui.Separate_values_with_commas_Blank_lists_allow_all_Station_IDs_ar') + ' '}{session.data?.stations.map(s=>s.name+' ('+s.id+')').join(', ')}{uiText('ui.Set_approved_limits_separately')}</p>
   </>}
   {kind==='Status'&&field('status','Account status',statuses)}
   {kind==='Release'&&<p>{uiText('ui.Confirm_the_pump_has_stopped_and_reconcile_any_dispensed_fuel_fi')}</p>}
   {kind==='Limit'&&<>{num('limit','Approved limit')}{num('extra','Temporary increase')}{field('until','Increase valid through','date')}</>}
   {kind==='Vehicle'&&<>
    {field('name','Registration *')}{field('number','Fleet number')}{field('type','Vehicle type')}{field('make','Make')}{field('model','Model')}{field('fuel','Fuel grades',undefined,'Diesel, Unleaded')}
    {num('capacity','Tank capacity (L)')}{num('odo','Odometer (km)')}{field('tag','RFID tag')}{num('daily','Daily limit (L)')}{num('monthly','Monthly limit (L)')}{field('status','Status',['Active','Blocked'])}
    {field('stations','Allowed station IDs',undefined,'All stations')}
   </>}
   {kind==='Driver'&&<>{field('name','Driver name')}{field('number','Employee number')}{field('phone','Phone')}{field('licence','Driving licence')}{field('tag','RFID tag')}{field('pin','New verification PIN','password')}{field('vehicles','Vehicle registrations',undefined,'All vehicles')}{field('status','Status',['Active','Blocked'])}
    <p>{uiText('ui.Separate_registrations_with_commas') + ' '}{c?.vehicles.map(x=>x.name).join(', ')}</p></>}
   {kind==='Credential'&&<>{field('method','Identification',['Customer PIN','Customer card','RFID','QR','OTP','Fuel order'])}{field('code','New code or scan','password')}
    {['OTP','Fuel order'].includes(f.method)&&num('minutes','Valid for (minutes)')}<p>{uiText('ui.One_time_codes_and_fuel_orders_expire_after_a_single_purchase_As')}</p></>}
   {kind==='Document'&&<label>{uiText('ui.Contract_ID_or_supporting_file')}<input type="file" accept=".png,.jpg,.jpeg,.pdf" onChange={e=>{
    const file=e.target.files?.[0];set({});warn('')
    if(!file)return
    if(file.size>1024*1024)return warn('Choose a file up to 1 MB.')
    const reader=new FileReader()
    reader.onload=()=>set({name:file.name,data:String(reader.result)})
    reader.readAsDataURL(file)
   }}/></label>}
   {kind==='Pricing'&&<>{field('method','Price method',pricing)}
    {f.method!=='Standard'&&<>
     {num('rate',['Contract','Fixed price','Per litre discount'].includes(f.method)?'Amount per unit':'Discount (%)')}
     {field('start','Effective date','date')}{field('end','Expiry date','date')}{field('products','Products or SKUs',undefined,'All products')}
     {f.method==='Monthly volume'&&num('threshold','Prior litres this month')}
     <p>{uiText('ui.Separate_products_with_commas_Fixed_and_contract_prices_apply_pe')}</p>
    </>}</>}
   {kind==='Loyalty'&&<>{field('tier','Membership tier')}{num('value','Value per point')}{num('litre','Points per litre')}{num('spend','Points per '+book.currency)}{num('shop','Extra points per shop '+book.currency)}{num('expiry','Expiry in days')}{num('bonus','Bonus per sale')}{field('start','Bonus from','date')}{field('end','Bonus through','date')}<p>{uiText('ui.Leave_the_tier_blank_to_disable_earning_and_redemption')}</p></>}
   {txn&&a&&<>
    <p>{c?.terms.mode==='Credit'?uiText('pos.posReports.colOutstanding'):uiText('ui.Prepaid_balance')} · {book.currency} {money(Math.abs(a.balance))}</p>
    {kind==='Reversal'?<label>{uiText('ui.Original_entry')}<select required value={f.reverse||''} onChange={e=>set({...f,reverse:e.target.value})}><option value="">{uiText('ui.Choose_entry')}</option>
     {a.rows.filter(e=>!['Reversal','Sale'].includes(e.kind)&&!a.rows.some(x=>x.reverse===e.id)).map(e=><option key={e.id} value={e.id}>{e.day} · {e.kind} · {money(e.amount)} · {e.id}</option>)}</select></label>:
     <>{num('amount','Amount ('+book.currency+')')}{kind!=='Credit note'&&field('method','Payment method',methods)}
      {['Payment','Credit note'].includes(kind)&&<label>{uiText('ui.Allocate_to')}<select value={f.invoice||''} onChange={e=>set({...f,invoice:e.target.value})}><option value="">{uiText('ui.Oldest_open_invoices_first')}</option>
       {a.open.map(i=><option key={i.row.id} value={i.row.id}>{i.row.id} · {money(i.open)}</option>)}</select></label>}</>}
    {f.method!=='Cash'&&<p>{uiText('ui.Record_only_confirmed_funds_Enter_the_provider_reference_Never_e')}</p>}
   </>}
   {!['Create','Edit','Document','Group','Vehicle','Driver'].includes(kind)&&<label className="cu-wide">{txn?uiText('ui.Receipt_reference_reason'):uiText('ui.Reason_for_change')} *<input required value={reason} onChange={e=>note(e.target.value)} maxLength={300}/></label>}
   {document.documentElement.dataset.training==='true'&&['Credential','Driver','Document'].includes(kind)&&<p>{uiText('ui.Demo_saves_practice_data_locally_Use_fictional_details_only')}</p>}
   {error&&<p role="alert">{error}</p>}
   </section>
   <footer><button type="button" disabled={busy} onClick={close}>{uiText('common.cancel')}</button><button type="submit" className="cu-primary" disabled={busy}>{busy?uiText('ui.Saving'):kind==='Create'?uiText('ui.Create_Customer'):txn?'Confirm '+kind:uiText('ui.Save_changes')}</button></footer>
  </form>
 </Modal>
}
