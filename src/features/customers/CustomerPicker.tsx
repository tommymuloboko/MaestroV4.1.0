import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {Modal} from '@mantine/core'
import {useQueryClient} from '@tanstack/react-query'
import {api} from '@/lib/api/client'
import {useAccess} from '../access/useAccess'
import {CustomerForm,endpoint,matches,money} from './CustomerForm'
import {account,authMethods,cents,quote,type Book,type Item,type PickCustomer} from './model'
import {CustomerPaper} from './CustomerPaper'
import {documentGrid} from './reports'

export function CustomerPicker({book,value,lines,close,choose}:{book:Book,value?:PickCustomer,lines:Item[],close:()=>void,choose:(p?:PickCustomer)=>void}){
  useUiLanguage();
 const [query,search]=useState(''),[pick,set]=useState<PickCustomer>(value||{id:''})
 const [form,open]=useState(''),[number,receipt]=useState(''),[code,scan]=useState(''),[error,warn]=useState('')
 const [pump,selectPump]=useState(''),[grade,product]=useState(''),[volume,litres]=useState(''),[price,unit]=useState('')
 const [result,tell]=useState(''),[busy,wait]=useState(false)
 const [preset,configure]=useState(''),[confirmed,confirm]=useState(false)
 const client=useQueryClient()
 const nozzles=book.presets||[]
 const nozzle=nozzles.find(n=>n.pump+'-'+n.nozzle+'-'+n.attendant===preset)
 const {can}=useAccess(),c=book.people.find(x=>x.id===pick.id),a=c&&account(book,c)
 const payment=book.events.find(e=>e.id===number)
 const v=c?.vehicles.find(x=>x.id===pick.vehicle),driver=c?.drivers.find(x=>x.id===pick.driver)
 const fmt=(n:number)=>book.currency+' '+money(n)
 function change(next:PickCustomer){set(next);warn('');tell('');confirm(false)}
 async function requestPreset(){
  if(!nozzle||!confirmed||busy)return
  wait(true);warn('');tell('')
  try{
   await api.post(endpoint,{...nozzle,selection:pick,id:crypto.randomUUID(),kind:'Preset',litres:Number(volume)})
   tell('Volume preset accepted. Use this customer for the matching ticket.')
  }catch(e){warn(String(e))}
  finally{await client.invalidateQueries({queryKey:['customers']});wait(false);confirm(false)}
 }
 async function read(){
  wait(true)
  try{
   const data=await api.post<PickCustomer>(endpoint,{kind:'Scan',code:code.trim()})
   change({...data,proof:code.trim()});scan('');search('')
  }catch(e){warn(String(e))}finally{wait(false)}
 }
 async function check(){
  warn('');tell('');wait(true)
  try{
   if(!pump||!grade.trim()||Number(volume)<=0||!cents(price))throw Error('Enter pump, grade, litres and unit price.')
   const data=await api.post<{total:number}>(endpoint,{kind:'Check',selection:pick,product:grade.trim(),litres:Number(volume),price:cents(price),pump})
   tell('Eligible for '+fmt(data.total)+' at the entered price. No funds reserved or pump command sent. Checkout will verify again.')
  }catch(e){warn(String(e))}finally{wait(false)}
 }
 return <Modal opened centered size={720} title={uiText('ui.Select_Customer')} onClose={close} zIndex={4100}>
  <div className="cu cu-detail">
   <div className="cu-tools"><input style={{flex:1}} type="search" placeholder={uiText('ui.Name_account_phone_or_registration')} value={query} onChange={e=>search(e.target.value)} autoFocus/>
    {can('customers.create')&&<button onClick={()=>open('Create')}>{uiText('ui.New_Customer')}</button>}
    <button onClick={()=>choose()}>{uiText('ui.Walk_in_Customer')}</button></div>
   <div className="cu-tools"><input style={{flex:1}} type="password" autoComplete="off" placeholder={uiText('ui.Scan_card_RFID_or_QR_code')} value={code} onChange={e=>scan(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&code&&!busy)void read()}}/>
    <button disabled={busy||!code} onClick={read}>{uiText('ui.Find_tag')}</button></div>
   <div className="cu-results">{book.people.filter(x=>matches(x,query)).slice(-30).reverse().map(x=><button key={x.id} aria-pressed={x.id===c?.id}
    onClick={()=>change({id:x.id,auth:x.terms.auth})}>{x.profile.name}<small>{x.id} · {x.terms.mode} · {x.profile.status}</small></button>)}</div>
   {c&&a&&<>
    <div className="cu-summary"><b>{c.profile.name}</b>{can('customers.balance')&&c.terms.mode!=='Cash'&&<strong>{fmt(a.available)}{' ' + uiText('ui.available')}</strong>}
     {c.price.method} · {a.points}{' ' + uiText('ui.pts')}{c.terms.mode==='Credit'&&can('customers.payment')&&<button onClick={()=>open('Payment')}>{uiText('ui.Receive_payment')}</button>}
     {c.terms.mode==='Prepaid'&&can('customers.topup')&&<button onClick={()=>open('Top-up')}>{uiText('ui.Top_up')}</button>}
    </div>
    <section className="cu-inputs">
     {!!c.vehicles.length&&<><label>{uiText('debtors.drivers.colVehicle')}<select value={pick.vehicle||''} onChange={e=>change({...pick,vehicle:e.target.value,odo:''})}>
      <option value="">{uiText('debtors.drivers.selectVehicle')}</option>{c.vehicles.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>{uiText('ui.Odometer_km')}<input type="number" min={v?.odo||0} placeholder={v?'Previous '+(v.odo||0):''} value={pick.odo||''} onChange={e=>change({...pick,odo:e.target.value})}/></label></>}
     {!!c.drivers.length&&<label>{uiText('debtors.transactions.colDriver')}<select value={pick.driver||''} onChange={e=>change({...pick,driver:e.target.value,pin:''})}>
      <option value="">{uiText('ui.Select_driver')}</option>{c.drivers.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
     {driver?.protected&&<label>{uiText('ui.Driver_PIN')}<input type="password" autoComplete="off" value={pick.pin||''} onChange={e=>change({...pick,pin:e.target.value})}/></label>}
     <label>{uiText('ui.Authorisation')}<select value={pick.auth||c.terms.auth} onChange={e=>change({...pick,auth:e.target.value,proof:''})}>
      {authMethods.map(m=><option key={m}>{m}</option>)}</select></label>
     {(pick.auth||c.terms.auth)!=='Manual'&&<label>{uiText('ui.Code_or_scan')}<input type="password" autoComplete="off" value={pick.proof||''} onChange={e=>change({...pick,proof:e.target.value})}/></label>}
     {c.reward.tier&&<label>{uiText('ui.Redeem_points')}<input type="number" min={0} max={a.points} value={pick.redeem||''} onChange={e=>change({...pick,redeem:e.target.value})}/></label>}
    </section>
    <details onChange={()=>tell('')}><summary>{uiText('ui.Fuel_check_before_dispensing')}</summary>
     <div className="cu-inputs">{([['Pump',pump,selectPump],['Fuel grade',grade,product],['Litres',volume,litres],['Unit price',price,unit]] as const).map(([name,val,fn])=><label key={name}>{name}<input value={val} onChange={e=>{fn(e.target.value);tell('')}}/></label>)}</div>
     <button disabled={busy} onClick={check}>{uiText('ui.Check_eligibility')}</button></details>
    {c.hold?<p>{uiText('ui.Pending_preset_Pump') + ' '}{c.hold.pump} · {c.hold.product} · {c.hold.litres}{' ' + uiText('ui.L_Settle_the_matching_ticket_before_the_next_purchase')}</p>:!!nozzles.length&&c.terms.mode!=='Cash'&&
     <details><summary>{uiText('ui.Authorise_a_live_volume_preset')}</summary><div className="cu-inputs">
      <label>{uiText('ui.Assigned_pump_and_attendant')}<select value={preset} onChange={e=>{configure(e.target.value);confirm(false)}}>
       <option value="">{uiText('ui.Choose_nozzle')}</option>{nozzles.map(n=><option key={n.pump+'-'+n.nozzle+'-'+n.attendant} value={n.pump+'-'+n.nozzle+'-'+n.attendant}>{uiText('common.pump') + ' '}{n.pump} / {n.nozzle} · {n.product} · {fmt(n.price)}/L · {n.name}</option>)}
      </select></label>
      <label>{uiText('common.litres')}<input type="number" step=".01" min=".01" value={volume} onChange={e=>{litres(e.target.value);confirm(false)}}/></label>
     </div>
     {nozzle&&Number(volume)>0&&<><label><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>{uiText('ui.I_verified_the_nozzle_grade_retail_price_and_volume_with_the_att')}</label>
      <button disabled={busy||!confirmed} onClick={requestPreset}>{uiText('ui.Authorise_pump') + ' '}{nozzle.pump} · {volume} L</button></>}
     </details>}
    {result&&<p role="status">{result}</p>}
    <button className="cu-primary" disabled={busy||c.profile.status!=='Active'} onClick={()=>{
     try{if(lines.length)quote(book,pick,lines);choose({...pick,auth:pick.auth||c.terms.auth})}catch(e){warn(String(e))}
    }}>{uiText('ui.Use_customer')}</button>
   </>}
   {error&&<p role="alert">{error}</p>}
  </div>
  {form&&<CustomerForm book={book} kind={form} c={form==='Create'?undefined:c} close={()=>open('')} done={(id,ref)=>{open('');if(ref)receipt(ref);else{search('');change({id,auth:'Manual'})}}}/>}
  {payment&&c&&<CustomerPaper c={c} currency={book.currency} grid={documentGrid([payment])} number={number} close={()=>receipt('')}/>}
 </Modal>
}
