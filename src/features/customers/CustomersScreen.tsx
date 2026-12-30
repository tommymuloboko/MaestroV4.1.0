import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {useState,type ReactNode} from 'react'
import {Modal} from '@mantine/core'
import {useNavigate,useParams} from 'react-router-dom'
import {IconArrowRight,IconBell,IconBuildingBank,IconCash,IconCreditCard,IconFileDescription,IconPlus,IconRefresh,IconSearch,IconShoppingCart,IconTruck,IconUserCheck,IconUsers,IconWallet} from '@tabler/icons-react'
import {useAccess} from '../access/useAccess'
import {account,addDays,commands,dayKey,litres,sum,type Book,type Customer,type Fields,type EventRow} from './model'
import {pages} from './pages'
import {CustomerForm,matches,money,title,useCustomers} from './CustomerForm'
import {CustomerPaper,Drafts,Exports,Table} from './CustomerPaper'
import {alerts,cycleKey,documentGrid,report,reportNames,statement,type Grid} from './reports'

function download(file:{name:string,data:string}){
 const a=document.createElement('a');a.href=file.data;a.download=file.name;a.click()
}
export function CustomersScreen(){
  useUiLanguage();
 const {page='overview'}=useParams(),q=useCustomers()
 return <div className="cu cu-screen">
  {!q.data||q.isError?<section className="cu-panel"><h1>{uiText('ui.Customers')}</h1><p role="alert">{q.error?.message||uiText('ui.Loading_customer_accounts')}</p>
   {q.isError&&<><p>{uiText('ui.Customer_accounts_require_an_online_connection_to_the_company_ch')}</p><button onClick={()=>q.refetch()}>{uiText('common.retry')}</button></>}</section>:
   <Workspace key={page} page={page in pages?page:'overview'} book={q.data} refresh={()=>q.refetch()}/>}
 </div>
}
function Workspace({book,page,refresh}:{book:Book,page:string,refresh:()=>void}){
  useUiLanguage();
 const {can}=useAccess(),nav=useNavigate(),today=dayKey()
 const [query,search]=useState(''),[group,filter]=useState(''),[id,select]=useState(''),[detail,show]=useState('')
 const [edit,open]=useState<{kind:string,id?:string,member?:Fields}>()
 const [paper,print]=useState<{c:Customer,grid:Grid,number:string}>()
 const [from,start]=useState(addDays(today,-29)),[to,end]=useState(today),[index,reportIndex]=useState(0),[cycle,bill]=useState('')
 const [message,tell]=useState(''),[limit,more]=useState(50)
 const finance=can('customers.balance'),history=finance&&can('customers.reports'),statements=finance&&can('customers.statement')
 const people=book.people,selected=people.find(c=>c.id===id),focus=people.find(c=>c.id===detail)
 const list=people.filter(c=>matches(c,query)&&(!group||c.profile.group===group))
 const ledger=new Map(people.map(c=>[c.id,account(book,c)])),get=(c:Customer)=>ledger.get(c.id)!
 const fmt=(n:number)=>book.currency+' '+money(n)
 const credit=people.filter(c=>c.terms.mode==='Credit'),prepaid=people.filter(c=>c.terms.mode==='Prepaid')
 const events=book.events.slice().reverse(),sales=events.filter(e=>e.kind==='Sale')
 const fleet=(c:Customer)=>!!c.vehicles.length||c.profile.type==='Fleet'
 const go=(slug:string)=>nav('/customers/'+slug)
 const current=(n:string)=>people.find(c=>c.id===n)!
 function act(kind:string,c?:Customer,member?:Fields,label?:string){
  if(!can('customers.'+commands[kind]))return null
  return <button key={kind} className={['Create','Group','Payment','Top-up'].includes(kind)?'cu-primary':''} onClick={()=>open({kind,id:c?.id,member})}>
   {['Create','Group','Vehicle','Driver'].includes(kind)&&!member&&<IconPlus/>}{label||title[kind]||kind}</button>
 }
 function receipt(e:EventRow){
  print({grid:documentGrid([e]),c:current(e.customer),number:e.id})
 }
 function done(number:string,ref?:string){
  const was=edit?.kind;open(undefined);tell((title[was||'']||was)+' saved'+(number?' · '+number:''))
  if(was==='Create')show(number)
  if(ref){show('');select(number);setReceipt(ref)}
 }
 const [receiptNo,setReceipt]=useState('')
 const payment=events.find(e=>e.id===receiptNo)
 const details=(c:Customer)=><button className="cu-link" onClick={()=>show(c.id)}>{c.profile.name}<small>{c.id}</small></button>
 const summary=(c:Customer)=>{
  const a=get(c)
  return <div className="cu-summary"><b>{c.profile.name}</b><span>{c.id} · {c.profile.type}</span><span>{c.terms.mode} · {c.profile.status}</span>
   {finance&&c.terms.mode!=='Cash'&&<strong>{fmt(a.available)}{' ' + uiText('ui.available')}</strong>}{!!c.reward.tier&&<span>{c.reward.tier} · {a.points}{' ' + uiText('ui.pts')}</span>}</div>
 }
 function actions(c:Customer){
  return <div className="cu-tools">
   {finance&&c.terms.mode==='Credit'&&<>{act('Payment',c)}{act('Credit note',c)}</>}
   {finance&&c.terms.mode==='Prepaid'&&<>{act('Top-up',c)}{act('Refund',c)}</>}
   {finance&&get(c).rows.some(e=>e.kind!=='Sale')&&act('Reversal',c)}
   {statements&&<button onClick={()=>print({c,grid:statement(book,c,from,to),number:from+' – '+to})}><IconFileDescription/>{uiText('debtors.settingsTab.statement')}</button>}
  </div>
 }
 const empty=(text:string)=><p className="cu-empty">{text}</p>
 function rows(head:string[],body:ReactNode[][]){
  return body.length?<div className="cu-table"><table><thead><tr>{head.map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{body.slice(0,limit).map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table>
   {body.length>limit&&<button onClick={()=>more(limit+50)}>{uiText('ui.Show_more') + ' '}{body.length-limit}{' ' + uiText('ui.remaining')}</button>}</div>:empty('No matching records.')
 }
 const dashboard=page==='overview'
 const metrics=[
  ['Total customers',people.length,IconUsers,'register'],['Active customers',people.filter(c=>c.profile.status==='Active').length,IconUserCheck,'register'],
  ['Credit customers',credit.filter(c=>get(c).limit>0).length,IconCreditCard,'credit'],['Prepaid customers',prepaid.length,IconWallet,'prepaid'],
  ['Fleet customers',people.filter(c=>c.vehicles.length).length,IconTruck,'fleet'],['Overdue accounts',credit.filter(c=>get(c).overdue).length,IconBell,'credit'],
  ['Outstanding credit',fmt(sum(credit,c=>get(c).balance)),IconBuildingBank,'credit'],['Prepaid balances',fmt(sum(prepaid,c=>get(c).available)),IconCash,'prepaid'],
  ['Customer sales today',fmt(sum(sales,e=>e.day===today?e.amount:0)),IconShoppingCart,'transactions']
 ] as const
 const register=['register','credit','prepaid','fleet','vehicles','loyalty'].includes(page)
 const filtered=list.filter(c=>page==='credit'?c.terms.mode==='Credit':page==='prepaid'?c.terms.mode==='Prepaid':page==='fleet'?fleet(c):true)
 const ranged=['reports','statements','payments','transactions'].includes(page)
 const customer=(page==='statements'||page==='reports'&&index===2)?selected||people[0]:selected
 const period=events.filter(e=>e.day>=from&&e.day<=to&&(!customer||e.customer===customer.id))
 const cycleName=cycle||customer?.terms.billing||'Individual'
 const invoices=MapByCycle(period.filter(e=>e.kind==='Sale'),cycleName)
 const showReport=page==='reports'?(index!==2||statements)&&report(book,index,from,to,customer?.id||''):undefined
 const notices=finance?alerts(book):[]
 const grid=page==='transactions'?report(book,1,from,to,id):showReport
 return <>
  <header className="cu-head"><div className="cu-title"><IconUsers/><div><h1>{uiLabel(pages[page])}</h1><p>{dashboard?uiText('ui.Customer_accounts_fleet_activity_and_sales_across_your_stations'):uiLabel('Customers')+' / '+uiLabel(pages[page])+' · '+book.currency}</p></div></div>
   <div className="cu-tools"><button aria-label={uiText('ui.Refresh_customers')} onClick={refresh}><IconRefresh/></button>
    {page==='groups'?act('Group'):page!=='reports'&&act('Create')}</div>
  </header>
  {message&&<div role="status" className="cu-summary">{message}<button onClick={()=>tell('')}>{uiText('enrollment.dismiss')}</button></div>}
  {dashboard&&<>
   <div className="cu-metrics">{metrics.map(([label,value,Icon,dest],i)=>!finance&&i>=2&&i!==4?null:<button key={label} disabled={dest==='transactions'&&!history} onClick={()=>go(dest)}>
    <i><Icon/></i><span>{uiLabel(label)}<strong>{value}</strong></span><IconArrowRight/></button>)}</div>
   <div className="cu-columns"><section className="cu-panel"><div className="cu-head"><h2>{uiText('ui.Recently_registered')}</h2><button className="cu-link" onClick={()=>go('register')}>{uiText('ui.View_register') + ' '}<IconArrowRight/></button></div>
    {rows(['Customer','Account','Status'],people.slice(-6).reverse().map(c=>[details(c),c.terms.mode,<Badge c={c}/>]))}</section>
    <section className="cu-panel"><h2>{uiText('ui.Account_alerts')}</h2>{!notices.length&&empty('No current alerts.')}
     {notices.slice(0,8).map((a,i)=><button key={i} className="cu-notice" onClick={()=>show(a.id)}><IconBell/><span>{a.text}<small>{current(a.id)?.profile.name} · {a.day}</small></span></button>)}</section></div>
  </>}
  {page==='groups'&&<section className="cu-panel"><h2>{uiText('ui.Customer_groups')}</h2>{rows(['Name','Members','Customers'],book.groups.map(g=>{
   const members=people.filter(c=>c.profile.group===g)
   return [g,members.length,members.map(c=>c.profile.name).join(', ')]
  }))}<p>{uiText('ui.Assign_a_group_when_creating_or_editing_a_customer_profile')}</p></section>}
  {register&&<section className="cu-panel">
   <div className="cu-tools"><label className="cu-search"><IconSearch/><input type="search" placeholder={uiText('ui.Search_name_account_phone_or_vehicle')} value={query} onChange={e=>search(e.target.value)}/></label>
    <select aria-label={uiText('ui.Customer_group')} value={group} onChange={e=>filter(e.target.value)}><option value="">{uiText('ui.All_groups')}</option>{book.groups.map(g=><option key={g}>{g}</option>)}</select><b>{filtered.length} {filtered.length===1?uiText('ui.customer'):uiText('ui.customers')}</b>
   </div>
   {page==='credit'?rows(['Customer','Limit','Outstanding','Available','Overdue','Terms','Actions'],filtered.map(c=>{
    const a=get(c)
    return [details(c),money(a.limit),money(a.balance),money(a.available),money(a.overdue),(c.terms.days||0)+' days',<div className="cu-tools">{act('Limit',c,undefined,'Limit')}{act('Payment',c,undefined,'Receive')}</div>]
   })):page==='vehicles'||page==='fleet'?rows(['Customer','Vehicles','Drivers','Terms','Manage'],filtered.map(c=>[details(c),c.vehicles.map(x=>x.name).join(', ')||'—',c.drivers.map(x=>x.name).join(', ')||'—',c.terms.mode,<div className="cu-tools">{act('Vehicle',c)}{act('Driver',c)}</div>])):
   page==='loyalty'?rows(['Customer','Tier','Points','Value per point','Rules'],filtered.map(c=>[details(c),c.reward.tier||'Not enrolled',get(c).points,c.reward.value||'—',act('Loyalty',c)])):
   page==='prepaid'?rows(['Customer','Status','Available','Low balance alert','Actions'],filtered.map(c=>[details(c),<Badge c={c}/>,fmt(get(c).available),c.terms.low||'—',actions(c)])):
   rows(['Customer','Type','Phone','Group','Account','Status',''],filtered.slice().reverse().map(c=>[details(c),c.profile.type,c.profile.phone||'—',c.profile.group||'—',c.terms.mode,<Badge c={c}/>,<button onClick={()=>show(c.id)}>{uiText('ui.Manage') + ' '}<IconArrowRight/></button>]))}
  </section>}
  {ranged&&<section className="cu-panel">
   <div className="cu-tools">
    {page==='reports'&&<label>{uiText('ui.Report')}<select value={index} onChange={e=>reportIndex(+e.target.value)}>{reportNames.map((n,i)=>i!==2||statements?<option key={n} value={i}>{n}</option>:null)}</select></label>}
    <label>{uiText('ui.Customer')}<select value={customer?.id||''} onChange={e=>{select(e.target.value);bill('')}}>{page!=='statements'&&!(page==='reports'&&index===2)&&<option value="">{uiText('ui.All_customers')}</option>}{people.map(c=><option key={c.id} value={c.id}>{c.profile.name} · {c.id}</option>)}</select></label>
    <label>{uiText('ui.From')}<input type="date" max={to} value={from} onChange={e=>start(e.target.value)}/></label>
    <label>{uiText('ui.To')}<input type="date" min={from} value={to} onChange={e=>end(e.target.value)}/></label>
    {grid&&<Exports grid={grid} subtitle={book.currency+' · '+from+' – '+to+' · '+(customer?.profile.name||'All customers')}/>}
   </div>
   {grid&&<><p>{grid.note}</p>{grid.rows.length?<div className="cu-table"><Table grid={grid}/></div>:empty('No entries in this period.')}</>}
   {page==='payments'&&<>
    {customer?<>{summary(customer)}{actions(customer)}</>:<p>{uiText('ui.Select_a_customer_to_receive_a_payment_top_up_prepaid_funds_or_r')}</p>}
    {rows(['Date','Customer','Entry','Method','Amount',''],period.filter(e=>e.kind!=='Sale').map(e=>[e.day,e.name,e.kind,e.method,money(e.amount),<button onClick={()=>receipt(e)}>{uiText('ui.Receipt')}</button>]))}
   </>}
   {page==='statements'&&customer&&<>
    {summary(customer)}
    <div className="cu-tools"><button className="cu-primary" onClick={()=>print({c:customer,grid:statement(book,customer,from,to),number:from+' – '+to})}>{uiText('ui.View_statement')}</button>
     <select aria-label={uiText('ui.Billing_cycle')} value={cycleName} onChange={e=>bill(e.target.value)}>{['Individual','Daily','Weekly','Fortnightly','Monthly'].map(x=><option key={x}>{x}</option>)}</select></div>
    <h3>{uiText('ui.Sales_invoices')}</h3>{rows(['Period / receipt','Sales','Total',''],[...invoices].map(([key,items])=>[key,items.length,fmt(sum(items,e=>e.amount)),<button onClick={()=>print({c:customer,number:customer.id+' · '+key,grid:documentGrid(items,cycleName)})}>{uiText('ui.View_invoice')}</button>]))}
   </>}
  </section>}
  {focus&&<Modal opened onClose={()=>show('')} centered size={810} title={uiText('ui.Customer_profile')} zIndex={4200}>
   <div className="cu cu-detail">{summary(focus)}
    <p>{[focus.profile.phone,focus.profile.email,focus.profile.company,focus.profile.address,focus.profile.group].filter(Boolean).join(' · ')}</p>
    <div className="cu-tools">{act('Edit',focus)}{act('Status',focus)}{act('Document',focus)}{act('Credential',focus)}</div>
    {statements&&notices.some(a=>a.id===focus.id)&&<details><summary>{uiText('ui.Account_alerts_messages')}</summary>
     {notices.filter(a=>a.id===focus.id).slice(0,10).map((a,i)=><div className="cu-tools" key={i}>
      <span>{a.day} · {a.text}</span><Drafts c={focus} subject="Customer account update" body={focus.id+' · '+a.day+' · '+a.text}/>
     </div>)}</details>}
    {focus.hold&&<div className="cu-summary">{uiText('ui.Pending_fuel_preset_Pump') + ' '}{focus.hold.pump} · {focus.hold.litres} L · {focus.hold.product} {act('Release',focus,undefined,'Release preset')}</div>}
    {focus.docs.map((f,i)=><button key={i} onClick={()=>download(f)}>{f.name}</button>)}
    <h3>{uiText('ui.Payment_pricing')}</h3>
    <p>{focus.terms.auth} · {focus.price.method}{' ' + uiText('ui.pricing') + ' '}{focus.terms.mode==='Credit'&&finance&&' · Limit '+fmt(get(focus).limit)+' · Outstanding '+fmt(get(focus).balance)}</p>
    <div className="cu-tools">{act('Terms',focus)}{focus.terms.mode==='Credit'&&act('Limit',focus)}{act('Pricing',focus)}{act('Loyalty',focus)}</div>
    {actions(focus)}
    <div className="cu-head"><h3>{uiText('ui.Vehicles_drivers')}</h3><div className="cu-tools">{act('Vehicle',focus)}{act('Driver',focus)}</div></div>
    {[...focus.vehicles,...focus.drivers].map(m=><button key={m.id} disabled={!can('customers.edit')} onClick={()=>open({kind:focus.vehicles.includes(m)?'Vehicle':'Driver',id:focus.id,member:m})}>{m.name} · {m.status}</button>)}
    {history&&<><h3>{uiText('ui.Account_activity')}</h3>{rows(['Date','Entry','Method','Amount',''],get(focus).rows.slice().reverse().map(e=>[e.day,e.kind+(litres(e)?' · '+litres(e)+' L':''),e.method,money(e.amount),<button onClick={()=>receipt(e)}>{uiText('ui.View')}</button>]))}</>}
   </div>
  </Modal>}
  {edit&&<CustomerForm {...edit} c={current(edit.id||'')} book={book} close={()=>open(undefined)} done={done}/>}
  {paper&&<CustomerPaper {...paper} currency={book.currency} close={()=>print(undefined)}/>}
  {payment&&<CustomerPaper grid={documentGrid([payment])} number={payment.id} c={current(payment.customer)} currency={book.currency} close={()=>setReceipt('')}/>}
 </>
}
function Badge({c}:{c:Customer}){return <span className={'cu-badge '+c.profile.status}>{c.profile.status}</span>}
function MapByCycle(rows:EventRow[],cycle:string){
 const result=new Map<string,EventRow[]>()
 for(const e of rows){
  const key=cycleKey(e,cycle)
  if(!result.has(key))result.set(key,[])
  result.get(key)!.push(e)
 }
 return result
}
