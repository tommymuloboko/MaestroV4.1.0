import { uiText, useUiLanguage } from '@/lib/i18n';
import {useEffect,useState} from 'react'
import {Modal} from '@mantine/core'
import {notifications} from '@mantine/notifications'
import {IconArrowRight,IconArrowUp,IconBuildingStore,IconChartBar,IconChevronRight,IconCircleCheck,
 IconDashboard,IconDatabase,IconDroplet,IconGasStation,IconLogout,IconMapPin,IconPackage,
 IconPlayerPause,IconPlayerPlay,IconPlus,IconReceipt,IconRefresh,IconShoppingCart,IconUsers,IconWallet} from '@tabler/icons-react'
import {initialRegion} from '@/config/stationDefaults'
import lion from '@/assets/logo/station-lion.png'
import {Refueling} from '../pumps/components/Refueling'
import {TrainingCashier} from '../fuelPos/screens/PosTerminalScreen'
import {SalesReceipt} from '../fuelPos/screens/SalesReceipt'
import {cents,type Entry} from '../fuelPos/screens/register'
import {AddEmployeeDialog} from '../access/AddEmployeeDialog'
import {presets,supervisorTemplate} from '../access/policy'
import {ProductArt} from '../inventory/ProductArt'
import {station,stationName,company,demoKey,createStation,checkout,dispense,pumpsFor,totals,pending,held,shiftEvents,closeShift,
 openShift,addStaff,nextScan,grade,prices,money,litres,net,total,type PracticeStation} from './training'
import './training.css'

const tabs=[['Overview',IconDashboard],['Pumps & tanks',IconGasStation],['Shop inventory',IconPackage],
 ['Employees & RFID',IconUsers],['Shift reports',IconChartBar]] as const
type Page=typeof tabs[number][0]|'Cashier POS'
type Save=<T,>(change:(draft:PracticeStation)=>T)=>T
type Props={d:PracticeStation,save:Save,go:(page:Page)=>void}
const clock=(date:string)=>new Date(date).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
const now=()=>new Date().toISOString()
const errorText=(error:unknown)=>error instanceof Error?error.message:'Unable to save this exercise.'
const success=(message:string)=>notifications.show({message,color:'teal'})
const roles=[...presets,{...supervisorTemplate,id:'supervisor'}]
function loadStation(){
 try{
  const saved=localStorage.getItem(demoKey)
  if(saved){
   const d:PracticeStation=JSON.parse(saved)
   if(d.shifts[0]&&d.staff.length>=8&&d.stock.length&&d.tanks&&d.fuel&&d.events&&d.people&&d.cards&&d.moves)return d
  }
 }catch{ /* Browser storage may be unavailable for a local HTML file. */ }
 return createStation(Date.now())
}

export function TrainingSite({exit}:{exit?:()=>void}){
  useUiLanguage();
 const [d,setData]=useState(loadStation)
 const [page,go]=useState<Page>('Overview')
 const [reset,confirm]=useState(false)
 const [temporary,setTemporary]=useState(false)
 const [outdated,setOutdated]=useState(false)
 useEffect(()=>{
  function changed(event:StorageEvent){if(event.key===demoKey)setOutdated(true)}
  window.addEventListener('storage',changed)
  return ()=>window.removeEventListener('storage',changed)
 },[])
 function publish(next:PracticeStation){
  next.revision=crypto.randomUUID()
  try{localStorage.setItem(demoKey,JSON.stringify(next));setTemporary(false)}catch{setTemporary(true)}
  setData(next)
 }
 function save<T,>(change:(draft:PracticeStation)=>T){
  if(outdated)throw Error('Reload this training station before continuing.')
  const next=structuredClone(d)
  const result=change(next)
  publish(next)
  return result
 }
 const shift=d.shifts[0],info=totals(d),tickets=pending(d)
 const props={d,go,save}
 if(outdated)return <div className="tr-root"><div className="tr-panel"><h2>{uiText('ui.Demo_data_changed_in_another_window')}</h2>
  <p>{uiText('ui.Reload_to_use_the_latest_practice_data_Any_open_cart_will_be_cle')}</p>
  <button className="tr-btn" onClick={()=>{setData(loadStation());setOutdated(false);go('Overview')}}>{uiText('ui.Reload_demo')}</button></div></div>
 if(page==='Cashier POS'&&!shift.closed)return <TrainingCashier
  data={{shift,region:initialRegion,events:shiftEvents(d),stock:d.stock,unpaid:tickets,paid:d.fuel.filter(l=>l.paid)}}
  pumps={pumpsFor(d)} cashier={d.staff[1].name} save={entry=>save(data=>checkout(data,entry))}
  navigate={path=>go(path==='/dashboard'?'Overview':path.includes('pump-tests')?'Pumps & tanks':'Shift reports')}/>
 return <div className="tr-root">
  <header className="tr-top"><div>
   <div className="tr-brand"><img src={lion} alt=""/><span>Maestro <b>Station</b><small>{uiText('ui.Fuel_Station_Management')}</small></span></div>
   <span className="tr-site"><IconMapPin/><span>{uiText('ui.Demo_Station')}<small>{uiText('ui.Lusaka_Zambia')}</small></span></span>
   <span className="tr-pill tr-gold">{uiText('ui.Training_only')}</span>
   <div className="tr-space"/>
   <button className="tr-btn" onClick={()=>confirm(true)}><IconRefresh/>{uiText('ui.Reset_demo')}</button>
   {exit&&<button className="tr-btn" onClick={exit}><IconLogout/>{uiText('ui.Exit_demo')}</button>}
  </div></header>
  <main className="tr-main">
   <nav>{tabs.map(([name,Icon])=><button key={name} aria-current={page===name?'page':undefined} onClick={()=>go(name)}><Icon/>{name}</button>)}</nav>
   {temporary&&<div className="tr-warning">{uiText('ui.Storage_unavailable_Practice_changes_will_last_until_you_leave_t')}</div>}
   {page==='Overview'?<>
    <section className="tr-hero">
     <span><i/>{' ' + uiText('ui.Shift') + ' '}{shift.id} · {shift.closed?uiText('forecourt.unitMaster.statusClosed'):uiText('ui.Open')} · {initialRegion.currency.code}</span>
     <h1>{stationName}</h1>
     <p>{uiText('ui.Practice_with_sample_sales_stock_and_RFID_cards_No_live_pumps_or')}</p>
     <button className="tr-btn tr-primary" onClick={()=>go(shift.closed?'Shift reports':'Cashier POS')}><IconShoppingCart/>{shift.closed?uiText('ui.Open_a_new_shift'):uiText('ui.Open_Cashier_POS')}<IconArrowRight/></button>
    </section>
    <div className="tr-stats">
     <Metric icon={IconWallet} label={uiText('ui.Shift_sales')} value={money(info.income)} color="pink"/>
     <Metric icon={IconDroplet} label={uiText('ui.Fuel_sold')} value={litres(info.litres)} color="blue"/>
     <Metric icon={IconReceipt} label={uiText('ui.Unpaid_fuel')} value={tickets.length+' · '+money(total(tickets))} color="gold"/>
     <Metric icon={IconUsers} label={uiText('ui.Employees')} value={String(d.staff.length)} color="green"/>
    </div>
    <div className="tr-columns"><div>
     <PumpBoard {...props} summary/>
     <Activity {...props}/>
    </div><aside>
     <section className="tr-panel tr-steps"><h2><IconPlayerPlay/>{uiText('ui.Practice_activities')}</h2>
      {([
       ['Cashier POS','Complete a sale','Select a ticket, add a shop item and count cash.'],
       ['Employees & RFID','Enroll an employee','Assign a simulated card to a new attendant.'],
       ['Pumps & tanks','Dispense fuel','Select an RFID card and create a fuel ticket.'],
       ['Shop inventory','Receive shop stock','Replenish a low-stock product.'],
       ['Shift reports','Balance the till','Compare payments and close the shift.']
      ] as const).map(([to,name,tip],i)=><button key={to} onClick={()=>go(to==='Cashier POS'&&shift.closed?'Shift reports':to)}>
       <span>{i+1}</span><div><b>{name}</b><small>{tip}</small></div><IconChevronRight/></button>)}
     </section>
     <Tanks d={d}/>
    </aside></div>
   </>:<>
    <div className="training-heading"><div><h1>{page}</h1><p>{uiText('ui.Shift') + ' '}{shift.id} · {shift.closed?uiText('forecourt.unitMaster.statusClosed'):uiText('ui.Open')}{' ' + uiText('ui.Practice_data_only')}</p></div>
     <button className="tr-btn tr-primary" onClick={()=>go(shift.closed?'Shift reports':'Cashier POS')}><IconShoppingCart/>{shift.closed?uiText('ui.Shift_reports'):uiText('nav.posTerminal')}</button></div>
    {page==='Pumps & tanks'?<div className="tr-columns"><div><PumpBoard {...props}/><Activity {...props}/></div><aside><Tanks d={d}/><TicketList {...props}/></aside></div>:
     page==='Shop inventory'?<Inventory {...props}/>:page==='Employees & RFID'?<Staff {...props}/>:<Reports {...props}/>}
   </>}
   <footer><IconDatabase/> {temporary?uiText('ui.Changes_stay_in_memory'):uiText('ui.Practice_changes_stay_on_this_device')}{' ' + uiText('ui.Reset_demo_restores_the_original_sample_data')}</footer>
  </main>
  <Modal opened={reset} centered onClose={()=>confirm(false)} title={uiText('ui.Reset_the_training_station')}>
   <div className="tr-form"><p>{uiText('ui.This_replaces_the_demo_shifts_tickets_staff_cards_and_stock_with')}</p>
   <div className="tr-actions"><button className="tr-btn" onClick={()=>confirm(false)}>{uiText('common.cancel')}</button>
    <button className="tr-btn tr-primary" onClick={()=>{publish(createStation(Date.now()));confirm(false);go('Overview');success('Sample data restored.')}}>{uiText('ui.Restore_sample_data')}</button></div></div>
  </Modal>
 </div>
}

function Metric({label,value,icon:Icon,color}:{label:string,value:string,icon:typeof IconWallet,color:string}){
 return <article className={'tr-'+color}><span><Icon/></span><div>{label}<b>{value}</b></div></article>
}
function Activity({d,go}:Props){
  useUiLanguage();
 return <section className="tr-panel"><h2><IconReceipt/>{uiText('ui.Recent_transactions')}<button className="tr-link" onClick={()=>go('Shift reports')}>{uiText('ui.View_report') + ' '}<IconChevronRight/></button></h2>
 {shiftEvents(d).slice(0,4).map(e=><div className="tr-row" key={e.id}>
  <span className="tr-dim">{clock(e.time)}</span><b>{e.action==='Sale'?e.lines.map(l=>l.name).join(' + '):e.action}</b>
  <span className="tr-space"/><span>{e.parts.map(p=>p.method).join(' + ')}</span><strong>{money(e.value||net(e))}</strong>
 </div>)}{!shiftEvents(d).length&&<p>{uiText('ui.No_activity_in_this_shift_yet')}</p>}</section>
}
function Tanks({d}:{d:PracticeStation}){
  useUiLanguage();
 return <section className="tr-panel"><h2><IconDatabase/>{uiText('ui.Tank_levels')}</h2>
 {(['Diesel','Unleaded'] as const).map(fuel=><div className="tr-tank" key={fuel}><div><b>{fuel}</b><strong>{litres(d.tanks[fuel])}</strong></div>
  <div><i style={{background:fuel==='Diesel'?'#8628ce':'#2ca847',width:d.tanks[fuel]/200+'%'}}/></div>
  <small>{(d.tanks[fuel]/200).toFixed(1)}{uiText('ui.of_20_000_L') + ' '}{money(prices[fuel])} / L</small>
 </div>)}</section>
}
function TicketList({d,go}:Props){
  useUiLanguage();
 return <section className="tr-panel"><h2><IconReceipt/>{uiText('ui.Unpaid_fuel_2')}{pending(d).length})</h2>
  {pending(d).map(l=><div key={l.id} className="tr-row"><span>{uiText('common.pump') + ' '}{l.pump} · #{l.ticket}<small>{l.attendant} · {litres(l.litres!)}</small></span>
  <span className="tr-space"/><strong>{money(l.price)}</strong></div>)}
  {!!pending(d).length&&<button className="tr-btn tr-primary" onClick={()=>go('Cashier POS')}>{uiText('ui.Go_to_payment')}<IconArrowRight/></button>}
 </section>
}
function PumpBoard({d,save,go,summary}:Props&{summary?:boolean}){
  useUiLanguage();
 const [pump,select]=useState(0)
 return <section className="tr-panel"><h2><IconGasStation/>{summary?uiText('ui.Pump_status'):uiText('ui.Pump_simulator')}
   {summary?<button className="tr-link" onClick={()=>go('Pumps & tanks')}>{uiText('ui.Pumps_tanks') + ' '}<IconChevronRight/></button>:<span className="tr-pill tr-green">{uiText('ui.6_online')}</span>}</h2>
  <p>{d.shifts[0].closed?uiText('ui.Open_the_next_shift_to_dispense_fuel'):uiText('ui.Choose_a_pump_to_practice_a_fuel_sale')}</p>
  <div className="training-pump-grid">{pumpsFor(d).map(p=>{
   const fuel=grade(p.number),count=pending(d).filter(l=>l.pump===p.number).length
   return <button key={p.id} type="button" disabled={!!d.shifts[0].closed} onClick={()=>select(p.number)}>
    <Refueling n={p.number} product={fuel} fueling={false}/>
    <div><b>{p.name}</b><small className={fuel==='Diesel'?'tr-diesel':'tr-petrol'}>{fuel}</small>
    <span className="tr-pill tr-green"><IconCircleCheck/>{uiText('ui.Online_Idle')}</span></div>
    <footer><span>{p.currentTransaction?litres(p.currentTransaction.volume):uiText('ui.Ready')}</span><span>{count?count+' unpaid':uiText('ui.Settled')}</span></footer>
   </button>
  })}</div>
  {pump>0&&<PumpExercise pump={pump} d={d} save={save} close={()=>select(0)}/>}
 </section>
}

export function PumpExercise({pump,d,save,close}:{pump:number,d:PracticeStation,save:Save,close:()=>void}){
  useUiLanguage();
 const pumpPrices=d.prices??prices
 const [id,choose]=useState(d.people.find(p=>p.tag_number)!.id)
 const [target,setTarget]=useState('10')
 const [phase,setPhase]=useState<'Idle'|'Nozzle up'|'Fueling'|'Paused'>('Idle')
 const [ticks,tick]=useState(0)
 const fuel=grade(pump),qty=Number(target),value=Math.round(qty*ticks)/100
 const flowing=phase==='Fueling'&&ticks<100
 useEffect(()=>{
  if(!flowing)return
  const timer=setInterval(()=>tick(n=>Math.min(100,n+2)),100)
  return ()=>clearInterval(timer)
 },[flowing])
 const state=ticks===100?'Complete':phase
 const configured=Number.isFinite(qty)&&qty>=.01&&qty<=200&&qty<=d.tanks[fuel]&&/^\d+(\.\d{1,2})?$/.test(target)
 function finish(){
  try{
   const line=save(data=>dispense(data,pump,id,value,now()))
   close()
   success('Nozzle down · Ticket #'+line.ticket+' added to Unpaid Fuel for '+money(line.price)+'.')
  }catch(err){notifications.show({color:'red',message:errorText(err)})}
 }
 return <Modal opened centered onClose={close} title={'Practice on pump '+pump+' · '+fuel} closeOnClickOutside={false}>
  <div className="tr-form">
   <div className="tr-meter"><Refueling n={pump} product={fuel} fueling={state==='Fueling'} lifted={state!=='Idle'}/>
    <div><span>{state}</span><b>{litres(value||0)}</b><strong>{money(Math.round((value||0)*pumpPrices[fuel]))}</strong></div></div>
   <label>{uiText('ui.Attendant_RFID_card_2')}<select value={id} disabled={phase!=='Idle'} onChange={e=>choose(e.target.value)}>
    {d.people.filter(p=>p.tag_number).map(p=><option value={p.id} key={p.id}>{p.full_name} · {p.tag_number}</option>)}
   </select></label>
   <label>{uiText('ui.Preset_litres') + ' '}{money(pumpPrices[fuel])} / L<input type="number" min=".01" max="200" step=".01" disabled={phase!=='Idle'} value={target} onChange={e=>setTarget(e.target.value)}/></label>
   <small>{configured?uiText('ui.Accelerated_simulation_Return_the_nozzle_to_save_a_ticket_Cancel'):uiText('ui.Enter_0_01_to_200_litres_within_the_tank_balance')}</small>
   <div className="tr-actions">
    <button className="tr-btn" onClick={close}>{uiText('common.cancel')}</button>
    {state==='Idle'?<button className="tr-btn tr-primary" disabled={!configured} onClick={()=>setPhase('Nozzle up')}><IconArrowUp/>{uiText('ui.Lift_nozzle')}</button>:
     state==='Nozzle up'||state==='Paused'?<button className="tr-btn tr-primary" onClick={()=>setPhase('Fueling')}><IconPlayerPlay/>{state==='Paused'?uiText('ui.Resume'):uiText('ui.Start_fueling')}</button>:
     state==='Fueling'?<button className="tr-btn" onClick={()=>setPhase('Paused')}><IconPlayerPause/>{uiText('ui.Pause')}</button>:null}
    {(state==='Complete'||state==='Paused')&&<button className="tr-btn tr-primary" disabled={value<=0} onClick={finish}>{uiText('ui.Return_nozzle')}</button>}
   </div>
  </div>
 </Modal>
}

function Inventory({d,save}:Props){
  useUiLanguage();
 const [search,filter]=useState(''),[id,select]=useState(''),[qty,enter]=useState('10')
 const item=d.stock.find(l=>l.id===id)
 const matches=d.stock.filter(l=>[l.name,l.category,l.id,l.barcode].join(' ').toLowerCase().includes(search.toLowerCase().trim()))
 return <section className="tr-panel"><h2><IconBuildingStore/>{uiText('ui.Products')}{d.stock.length})
  <input className="tr-search" value={search} onChange={e=>filter(e.target.value)} placeholder={uiText('ui.Search_product_category_or_barcode')}/></h2>
  <div className="tr-table"><table><thead><tr>{['Product','Category','Unit price','VAT','In stock','Action'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
   {matches.map(l=><tr key={l.id}><td><div className="tr-person"><ProductArt line={l}/><b>{l.name}<small>{l.id} · {l.barcode}</small></b></div></td>
   <td>{l.category}</td><td>{money(l.price)}</td><td>{l.taxPercent}%</td><td><span className={'tr-pill '+(l.stock!<5?'tr-gold':'tr-green')}>{l.stock}{' ' + uiText('ui.units')}</span></td>
   <td><button className="tr-btn" onClick={()=>{select(l.id);enter('10')}}><IconPlus/>{uiText('ui.Receive_stock')}</button></td></tr>)}
  </tbody></table>{!matches.length&&<p>{uiText('ui.No_matching_products')}</p>}</div>
  {d.moves.length>0&&<p>{uiText('ui.Last_receipt') + ' '}{d.moves[0].name} · +{d.moves[0].qty}{' ' + uiText('ui.units_2') + ' '}{clock(d.moves[0].time)}</p>}
  {item&&<Modal opened centered onClose={()=>select('')} title={uiText('ui.Receive_demo_stock')}>
   <div className="tr-form"><b>{item.name} · {item.stock}{' ' + uiText('ui.on_hand')}</b>
   <label>{uiText('ui.Units_received')}<input type="number" min={1} max={9999} value={qty} onChange={e=>enter(e.target.value)}/></label>
   <button className="tr-btn tr-primary" disabled={!/^\d{1,4}$/.test(qty)||Number(qty)===0} onClick={()=>{
    save(data=>{data.stock.find(l=>l.id===id)!.stock!+=Number(qty);data.moves.unshift({name:item.name,qty:Number(qty),time:now()})})
    select('');success('Demo stock updated.')
   }}>{uiText('ui.Save_stock_receipt')}</button></div>
  </Modal>}
 </section>
}

function Staff({d,save}:Props){
  useUiLanguage();
 const [adding,setAdding]=useState(false),[error,fail]=useState('')
 return <section className="tr-panel"><h2><IconUsers/>{uiText('ui.User_Management')}{d.staff.length})
  <button className="tr-btn tr-primary" onClick={()=>{fail('');setAdding(true)}}><IconPlus/>{uiText('ui.Add_Employee')}</button></h2>
  <p>{uiText('ui.Choose_Pump_Attendant_Station_Manager_or_Supervisor_to_practice')}</p>
  <div className="tr-table"><table><thead><tr>{['Employee','Username','Role','RFID card','Status'].map(s=><th key={s}>{s}</th>)}</tr></thead>
  <tbody>{d.staff.map(e=><tr key={e.id}><td><div className="tr-person"><span>{e.name[0]}</span><b>{e.name}</b></div></td>
   <td>{e.username}</td><td>{roles.find(r=>r.id===e.role)?.name}</td>
   <td>{d.people.find(a=>a.id===e.attendantId)?.tag_number||'—'}</td>
   <td><span className={'tr-pill '+(e.active?'tr-green':'tr-gold')}>{e.active?uiText('settings.attendantsPanel.tagActive'):uiText('common.inactive')}</span></td></tr>)}</tbody></table></div>
  {adding&&<AddEmployeeDialog roles={roles} stations={[{value:station,label:stationName}]} currentStation={station}
    company={company} country={initialRegion.name} canEnroll advanced legacy={false} resume={false}
    linked={d.staff.flatMap(e=>e.attendantId?[e.attendantId]:[])} busy={false} onClose={()=>setAdding(false)} saveError={error}
    practice={{
     people:d.people.map(p=>({...p,rfid_tag:p.tag_number})),
     tags:d.cards.map(number=>({id:number,tag_number:number,label:'Training card',company_id:company,station_id:station,is_active:true,
      attendant_id:null,attendant_name:null,attendant_no:null,assigned_at:null,deactivated_at:null,registered_at:null,notes:null,created_at:d.shifts[0].start_datetime})),
     scans:[{company_id:company,station_id:station,reader_id:1,tag_number:nextScan(d),scanned_at:now()}]
    }}
    onCreate={async(account,_password,_pin,card)=>{
     try{save(data=>addStaff(data,account,card));setAdding(false);success(card?'Demo employee and RFID card saved. Try the card in Pumps & tanks.':'Demo employee saved.')}
     catch(err){fail(errorText(err))}
    }}/>}
 </section>
}

function Reports({d,save,go}:Props){
  useUiLanguage();
 const [selected,select]=useState(''),[bill,view]=useState<Entry>(),[cash,count]=useState('')
 const shift=d.shifts.find(s=>s.id===selected)??d.shifts[0]
 const info=totals(d,shift),events=shiftEvents(d,shift),open=!shift.closed
 const balance=shift.counted??(/^[0-9]{1,9}(\.[0-9]{1,2})?$/.test(cash)?cents(cash):undefined)
 const blocked=pending(d).length+held(events).length>0
 return <>
  <div className="tr-stats">
   <Metric icon={IconWallet} color="pink" label={uiText('dashboard.sales')} value={money(info.income)}/>
   <Metric icon={IconReceipt} color="blue" label={uiText('ui.VAT_included')} value={money(info.vat)}/>
   <Metric icon={IconDroplet} color="gold" label={uiText('ui.Fuel_sold')} value={litres(info.litres)}/>
   <Metric icon={IconWallet} color="green" label={uiText('ui.Expected_cash')} value={money(info.cash)}/>
  </div>
  <div className="tr-columns"><section className="tr-panel"><h2><IconReceipt/>{uiText('ui.Shift_activity')}<select aria-label={uiText('ui.Report_shift')} value={shift.id} onChange={e=>{select(e.target.value);count('')}}>
    {d.shifts.map(s=><option key={s.id} value={s.id}>{uiText('ui.Shift') + ' '}{s.id} · {s.closed?uiText('forecourt.unitMaster.statusClosed'):uiText('ui.Open')}</option>)}</select></h2>
   <div className="tr-table"><table><thead><tr>{['Time','Activity','Cashier','Method','Amount','Receipt'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
   {events.map(e=><tr key={e.id}><td>{clock(e.time)}</td><td>{e.action}</td><td>{e.cashier}</td>
    <td>{e.parts.map(p=>p.method).join(' + ')||'—'}</td><td>{money(e.value||net(e))}</td>
    <td>{e.action==='Sale'&&<button className="tr-link" onClick={()=>view(e)}>{uiText('ui.View')}</button>}</td></tr>)}
   </tbody></table>{!events.length&&<p>{uiText('ui.No_activity_in_this_shift_yet')}</p>}</div>
  </section><aside>
   <section className="tr-panel"><h2><IconWallet/>{uiText('pos.invoices.tabPayments')}</h2>
   {Object.entries(info.tender).map(([name,n])=><div key={name} className="tr-row">{name}<span className="tr-space"/><b>{money(n)}</b></div>)}
   <div className="tr-row">{uiText('ui.Total_sales')}<span className="tr-space"/><b>{money(info.income)}</b></div></section>
   <section className="tr-panel tr-form"><h2><IconCircleCheck/>{open?uiText('ui.Balance_the_till'):uiText('ui.Shift_closed_2')}</h2>
    <small>{uiText('ui.Opening_float') + ' '}{money(shift.opening)}<br/>{uiText('ui.Expected_till_balance') + ' '}{money(info.cash)}</small>
    {open?<label>{uiText('ui.Cash_counted_K')}<input type="number" min={0} step=".01" value={cash} onChange={e=>count(e.target.value)}/></label>:<b>{uiText('ui.Counted') + ' '}{money(shift.counted!)}</b>}
    {balance!==undefined&&<b>{uiText('ui.Variance') + ' '}{money(balance-info.cash)}</b>}
    {open&&blocked?<><p>{uiText('ui.Settle') + ' '}{pending(d).length}{' ' + uiText('ui.unpaid_tickets_and_recall') + ' '}{held(events).length}{' ' + uiText('ui.held_sales_before_closing')}</p>
      <button className="tr-btn" onClick={()=>go('Cashier POS')}>{uiText('ui.Return_to_cashier')}</button></>:
     open?<button className="tr-btn tr-primary" disabled={balance===undefined} onClick={()=>{save(data=>closeShift(data,balance!,now()));success('Training shift closed.')}}>{uiText('ui.Close_training_shift')}</button>:
     d.shifts[0].closed&&<button className="tr-btn tr-primary" onClick={()=>{save(data=>openShift(data,now()));select('');count('');go('Overview')}}>{uiText('ui.Open_new_shift')}</button>}
   </section>
  </aside></div>
  {bill&&<SalesReceipt bill={bill} station={stationName} allowed={false} warning="Training receipt · No funds collected" onClose={()=>view(undefined)}/>}
 </>
}
