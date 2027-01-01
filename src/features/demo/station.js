import {station,stationName,company,createStation,checkout,openShift,closeShift,shiftEvents,totals,pumpsFor,nextScan,pending,prices} from './training'
import {presets,resolveAccess,supervisorTemplate} from '../access/policy'
import {initialRegion,regionFor} from '../../config/stationDefaults'
import {emptyBook,post,shopItems} from '../inventory/stockroom'
import {defaults} from '../security/nozzleWatch'
import {reports,cashSummary,dayEnd} from './reportData'
import {held} from './training'
import {paymentKey} from '../reports/paymentData'
import {getLocalDayKey} from '../../lib/utils/dayKey'
import {vessels,calibration} from './calibration'
import {calibrated,closing,lookup} from '../calibration/engine'
import {finishReceipt,startReadings} from '../fuelDeliveries/delivery'
import * as customers from '../customers/model'

const store='practice-station'
const stations=[{id:station,name:stationName}]
const scope={station_id:station,company_id:company}
const now=()=>new Date().toISOString()
const uid=()=>crypto.randomUUID()
const ok={success:true}
function deliveryReport(d,query){
 const tank=Number(query?.get('tank'))
 const from=query?.get('start'),to=query?.get('end')
 const start=from?Date.parse(from):-Infinity
 // Report periods include the whole final second.
 const end=to?Date.parse(to)+(/T\d\d:\d\d:\d\d$/.test(to)?999:0):Infinity
 const rows=[]
 for(const drop of d.drops??[]){
  if(!drop||!Number(drop.Tank)||(tank&&Number(drop.Tank)!==tank))continue
  let row=drop
  // Older practice stations saved only the completion time and litres.
  // Recover readings from the corresponding offload when available.
  if(!drop.StartDateTime && drop.DateTime){
   const at=Date.parse(drop.DateTime)
   const delivery=[d.delivery,...(d.deliveries??[])].find(item=>item?.finished>=at && item.finished-at<1000 &&
    item.receipts?.some(r=>r.tank.number===Number(drop.Tank)&&r.expected===Number(drop.Volume)))
   const receipt=delivery?.receipts.find(r=>r.tank.number===Number(drop.Tank))
   row={Tank:Number(drop.Tank),FuelGradeName:receipt?.tank.grade,VolumeDelivered:drop.Volume,
    StartDateTime:delivery?new Date(delivery.started).toISOString():drop.DateTime,EndDateTime:drop.DateTime,
    VolumeStart:receipt?.before?.litres??null,VolumeEnd:receipt?.after?.litres??null,
    DriverName:delivery?.form?.driver,DeliveryNote:delivery?.form?.note}
  }
  const time=Date.parse(row.StartDateTime)
  if(Number.isFinite(time)&&time>=start&&time<=end)rows.push(row)
 }
 return rows
}
function validate(value,message){if(!value)throw Error(message)}
function practiceDebtors(){
 const today=Date.now()
 return [
  ['Zambia Breweries PLC',148200,0],['Konkola Copper Mines',320000,2],['DHL Zambia Ltd',45000,3],
  ['Government of Zambia - MOH',210000,4],['Zesco Limited',120000,6],['Airtel Zambia PLC',75000,10],
  ['MTN Zambia',60000,11],['CFAO Zambia',25000,12],['UNZA',42000,15],['ZRA',85000,20],
  ['Lusaka Station Supplies',0,24],['Central Transport',0,30],
 ].map(([customer_name,current_balance,days],i)=>({
  ...scope,id:'practice-debtor-'+i,account_no:'LD-'+String(i+1).padStart(3,'0'),customer_name,
  current_balance,opening_balance:0,credit_limit:Math.max(current_balance*2,10000),term_days:30,
  status:i===5||i===9?'suspended':'active',statement_type:'monthly',
  created_at:new Date(today-90*86400000).toISOString(),last_transaction_at:new Date(today-days*86400000).toISOString()
 }))
}
export function loadDemo(){
 const raw=localStorage.getItem(store)
 if(raw){
  const stationData=JSON.parse(raw)
  stationData.collections??={}
  if(!stationData.collections.debtors){
   stationData.collections.debtors=practiceDebtors()
   saveDemo(stationData)
  }
  applySchedules(stationData)
  return stationData
 }
 const d=createStation(Date.now())
 d.staff=d.staff.filter(e=>e.role!=='attendant')
 d.staff.unshift({id:'owner',name:'Demo Administrator',username:'demo',role:'admin',active:true,stations:[station]})
 d.roles=[...presets,{...supervisorTemplate,id:'supervisor'}]
 d.rules=[];d.logs=[];d.region=initialRegion;d.collections={debtors:practiceDebtors()};d.disabled=[];d.history=[]
 d.book=emptyBook()
 d.book.categories=[...new Set(d.stock.map(i=>i.category))]
 d.book.products=d.stock.map(i=>({...i,sku:i.id,unit:'Each',brand:'Maestro',min:5}))
 d.book.lots=d.stock.map(i=>({sku:i.id,location:'Shop',batch:'Opening',expiry:'',source:'Opening',cost:null,qty:i.stock}))
 d.tagInfo={}
 d.enrollmentScan={...scope,reader_id:1,tag_number:nextScan(d),scanned_at:now()}
 d.prices={...prices}
 const payments=d.events.filter(e=>e.action==='Sale').map(e=>({
  ref:e.id,operator:e.cashier,date:getLocalDayKey(new Date(e.time)),status:'Completed',vat:e.vat,
  parts:e.parts.map(p=>({method:p.method,amount:p.value/100,provider:'Training'}))
 }))
 localStorage.setItem(paymentKey(station),JSON.stringify({payments,refunds:[]}))
 saveDemo(d)
 return d
}
export function saveDemo(d){localStorage.setItem(store,JSON.stringify(d))}
function applySchedules(d){
 if(!d.schedules?.length)return
 const date=new Date()
 const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
 const due=[]
 for(const slot of d.schedules.filter(s=>s.Enabled)){
  const recurring=days.some(day=>slot['Every'+day])
  const when=new Date(slot.DateTime)
  if(recurring){
   if(!slot['Every'+days[date.getDay()]])continue
   when.setFullYear(date.getFullYear(),date.getMonth(),date.getDate())
  }
  if(when<=date&&when.getTime()>(slot.appliedAt??0))due.push({slot,when})
 }
 for(const {slot,when} of due.sort((a,b)=>a.when-b.when)){
  const name=Object.keys(prices)[slot.FuelGradeId-1]
  if(!name)continue
  d.prices[name]=Math.round(slot.Price*100)
  slot.appliedAt=when.getTime()
  ;(d.priceLog??=[]).unshift({id:uid(),fuel_grade_id:slot.FuelGradeId,fuel_grade_name:name,new_price:slot.Price,
   changed_by:'Demo',change_type:'scheduled',scheduled_at:slot.DateTime,created_at:now()})
 }
 if(due.length)saveDemo(d)
}
function people(d){
 return d.people.map((p,i)=>({...scope,is_active:true,blocked:false,attendant_no:String(i+1).padStart(3,'0'),...p,rfid_tag:p.tag_number}))
}
function cards(d){
 return [...d.cards,...d.people.map(p=>p.tag_number).filter(Boolean)].map(number=>{
  const person=d.people.find(p=>p.tag_number===number)
  return {...scope,id:number,tag_number:number,is_active:!d.disabled.includes(number),attendant_id:person?.id??null,
   attendant_name:person?.full_name??null,label:'Practice card',created_at:d.shifts.at(-1).start_datetime,
   registered_at:d.shifts.at(-1).start_datetime,...d.tagInfo[number],
   assigned_at:person?(d.tagInfo[number]?.assigned_at||d.shifts.at(-1).start_datetime):null}
 })
}
function assign(d,number,id){
 const p=d.people.find(p=>p.id===id)
 validate(p&&!p.blocked&&!p.tag_number&&p.is_active!==false&&d.cards.includes(number)&&!d.disabled.includes(number),'Select an active attendant and an available tag.')
 p.tag_number=number
 d.tagInfo[number]={...d.tagInfo[number],assigned_at:now()}
 d.cards=d.cards.filter(c=>c!==number)
}
function directory(d,b,write){
 if(write){
  const {kind,id}=b
  const e=d.staff.find(s=>s.id===id)
  if(kind==='employee'){
   validate(!d.staff.some(s=>s.username===b.username&&s.id!==id),'Username already exists.')
   const account={id:id||uid(),username:b.username,name:b.name,role:b.role,active:b.active,stations:b.stations,access:b.access}
   if(e)Object.assign(e,account)
   else d.staff.push(account)
  }else if(kind==='role'){
   const role={id:id||uid(),name:b.name,grants:b.grants,conditions:b.conditions,granular:true}
   d.roles=[...d.roles.filter(r=>r.id!==role.id),role]
  }else if(kind==='rules')d.rules=b.rules
  else if(kind==='delete'&&id!=='owner')d.staff=d.staff.filter(s=>s.id!==id)
  else if(kind==='stations'&&e)e.stations=b.stations
  else if(kind!=='password')throw Error('Unsupported demo directory action.')
  d.logs.unshift({id:uid(),action:kind,target:b.name||id||kind,result:'Saved',actor:'demo',time:now(),station})
 }
 return {stations,employees:d.staff,roles:d.roles,rules:d.rules,logs:d.logs}
}
function route(d,path,method,b,q){
 const write=method!=='GET'
 const [,area,id,action,sub]=path.split('/').map(decodeURIComponent)
 const time=now()
 if(path==='/access/me'){
  const user=d.staff.find(e=>e.id===d.operator)||d.staff[0]
  const role=d.roles.find(r=>r.id===user.role)
  return {administrator:user.role==='admin',role:role.name,...resolveAccess(role,user.access),stations,rules:d.rules,granular:true}
 }
 if(path==='/access/directory')return directory(d,b,write)
 if(path==='/access/audit')return {rows:d.logs,before:null}
 if(area==='stations')return {...ok,station:stations[0],stations,shifts:d.shifts}
 if(area==='day-end')return dayEnd(d,id,b,q)
 if(area==='fuel-grades'){
  d.priceLog??=[]
  if(write&&b.fuel_grades)for(const item of b.fuel_grades){
   const cents=Math.round(item.Price*100)
   if(cents!==d.prices[item.Name])d.priceLog.unshift({id:uid(),fuel_grade_id:item.Id,fuel_grade_name:item.Name,
    new_price:item.Price,changed_by:'Demo',change_type:'immediate',scheduled_at:null,created_at:time})
   d.prices[item.Name]=cents
  }
  if(write&&b.schedules)d.schedules=b.schedules
  return {...ok,timestamp:time,fuel_grades:Object.entries(d.prices).map(([Name,cents],i)=>({Id:i+1,Name,Price:cents/100})),
   schedules:d.schedules||[],used_slots:d.schedules?.length||0,max_slots:10,log:d.priceLog,count:d.priceLog.length}
 }
 if(path==='/handover/region'){
  if(write)d.region=regionFor(b)
  return {...d.region,station}
 }
 if(path==='/attendants'||path==='/enrollment/attendants'||area==='attendants'){
  if(write){
   if(!id)d.people.push({...b,...scope,id:uid(),tag_number:null,created_at:time})
   else if(method==='DELETE'){
    const old=d.people.find(p=>p.id===id)
    if(old?.tag_number)d.cards.push(old.tag_number)
    d.people=d.people.filter(p=>p.id!==id)
   }else Object.assign(d.people.find(p=>p.id===id),b)
  }
  const attendants=people(d)
  return {...ok,attendants,count:attendants.length,attendant:area==='attendants'&&id?attendants.find(p=>p.id===id):attendants.at(-1)}
 }
 if(area==='enrollment'||path.startsWith('/rfid/tags')){
  // Existing practice stations predate persisted readers and pending scans.
  const reader=d.enrollmentReader===undefined?{...scope,reader_id:1,reader_name:'Demo RFID',
   ip_address:'',port:8080,connected:true,is_active:true}:d.enrollmentReader
  if(id==='reader'){
   if(action==='test')return ok
   if(method==='DELETE'){
    d.enrollmentReader=null
    d.enrollmentScan=null
    return ok
   }
   if(write)d.enrollmentReader={...scope,...b,reader_id:1,connected:true,is_active:true}
   return {...ok,reader:write?d.enrollmentReader:reader}
  }
  const scan=d.enrollmentScan===undefined?{...scope,reader_id:1,tag_number:nextScan(d),
   scanned_at:d.shifts[0].start_datetime}:d.enrollmentScan
  if(id==='simulate-scan'&&method==='POST'){
   validate(reader?.connected&&!scan,'Connect a reader and finish the pending scan first.')
   d.enrollmentScan={...scope,reader_id:reader.reader_id,tag_number:nextScan(d),scanned_at:time}
   return ok
  }
  if(id==='pending'){
   const pending=reader?.connected&&scan?[scan]:[]
   return {...ok,pending,count:pending.length}
  }
  const number=String(b.tag_number||b.tag_id||action||'').trim().toUpperCase()
  if(write){
   if(id==='assign'||sub==='assign')assign(d,number,b.attendant_id)
   else if(id==='unassign'||sub==='unassign'){
    const p=d.people.find(p=>p.tag_number===number)
    if(p){p.tag_number=null;d.cards.push(number)}
   }else if(sub==='status'){
    const tag=cards(d).find(t=>t.id===number)
    validate(tag,'Tag not found.')
    d.disabled=d.disabled.filter(n=>n!==number)
    if(!b.is_active)d.disabled.push(number)
    const change=b.is_active?'Reactivated':'Deactivated'
    d.tagInfo[number]={...d.tagInfo[number],deactivated_at:b.is_active?null:time,
     notes:b.reason?[tag.notes,change+': '+b.reason].filter(Boolean).join(' | '):tag.notes}
   }else if(id==='register-tag'||id==='tags'&&!action){
    validate(number&&!cards(d).some(t=>t.id===number),'Tag already registered.')
    d.cards.push(number)
    d.tagInfo[number]={label:b.label||null,notes:b.notes||null,created_at:time,registered_at:time}
    if(scan?.tag_number===number)d.enrollmentScan=null
   }else if(id==='tag'&&method==='DELETE'){
    validate(d.cards.includes(action),'Unassign the tag first.')
    d.cards=d.cards.filter(n=>n!==action)
    d.disabled=d.disabled.filter(n=>n!==action)
    delete d.tagInfo[action]
   }else if(id==='dismiss'){
    validate(scan?.tag_number===number,'This scan is no longer pending.')
    d.enrollmentScan=null
    return ok
   }
   else throw Error('This tag operation is unavailable in Demo.')
  }
  const tags=cards(d)
  return {...ok,tags,count:tags.length,tag:tags.find(t=>t.id===number)}
 }
 if(path.startsWith('/handover/stock')){
  if(write){
   validate(b.revision===d.book.revision,'Refresh the stockroom.')
   post(d.book,b.kind,b.input,'Demo',time)
   d.stock=shopItems(d.book,time)
  }
  return {station,stations,book:d.book}
 }
 const current=d.shifts[0]
 if(path==='/handover/customers'||(b.selection&&path.startsWith('/handover/pos/'))){
  const user=d.staff.find(x=>x.id===d.operator)||d.staff[0]
  const {grants}=resolveAccess(d.roles.find(r=>r.id===user.role),user.access)
  const ctx={station,day:customers.dayKey(),time,user:user.name,actor:user.id,shift:current.closed?'':current.id,grants}
  const stored=d.customers??=customers.example((d.region||initialRegion).currency.code,station,ctx.day)
  const test=b.kind==='Check',book=test?structuredClone(stored):stored
  if(path==='/handover/customers'){
   if(!write)return customers.view(book,ctx)
   if(b.kind==='Scan'){
    for(const c of book.people){
     const v=c.vehicles.find(x=>x.tag&&x.tag===b.code),driver=c.drivers.find(x=>x.tag&&x.tag===b.code)
     const auth=v?'Vehicle RFID':driver?'Driver RFID':['Customer card','RFID','QR'].find(k=>book.secrets[c.id+':'+k]?.value===b.code)
     if(auth)return {id:c.id,auth,vehicle:v?.id,driver:driver?.id}
    }
    throw Error('Unknown training credential.')
   }
   if(!test)return {id:customers.apply(book,ctx,b,x=>x)}
  }
  if(test||(b.action==='Sale'&&!d.events.some(e=>e.id===b.id))){
   const lines=test?[{id:b.product,name:b.product,litres:b.litres,price:Math.round(b.litres*b.price),qty:1}]:b.lines
   const parts=test?[{method:customers.find(book,b.selection.id).terms.mode==='Cash'?'Cash':'Account',value:customers.quote(book,b.selection,lines).total}]:b.parts
   const result=customers.settle(book,ctx,{id:b.id||uid(),customer:b.selection,lines,parts},(s,key)=>s===key,test)
   if(test)return {total:result.q.total}
   b={...b,customer:result.receipt,lines:result.q.items,discount:result.q.saving+result.q.reward}
  }
  delete b.selection
 }
 if(path==='/transactions/verified/summary'){
  const sales=d.events.filter(e=>e.action==='Sale')
  const parts=sales.flatMap(e=>e.parts)
  const by_payment_type=[...new Set(parts.map(p=>p.method))].map(payment_type=>{
   const rows=parts.filter(p=>p.method===payment_type)
   return {payment_type,currency:d.region.currency.code,count:rows.length,total_amount:rows.reduce((n,p)=>n+p.value,0)/100}
  })
  return {...ok,summary:{by_payment_type,total_amount:parts.reduce((n,p)=>n+p.value,0)/100,total_count:sales.length}}
 }
 if(path==='/handover/pos')return {shift:current.closed?null:current,region:d.region,events:shiftEvents(d),stock:d.stock,unpaid:pending(d),paid:d.fuel.filter(l=>l.paid)}
 if(path==='/handover/pos/cart')return ok
 if(path.startsWith('/handover/pos/')){
  const known=d.events.some(e=>e.id===b.id)
  const receipt=checkout(d,b)
  if(!known&&b.action==='Sale'){
   if(b.customer)d.customers.events.at(-1).tax=receipt.vat.amount
   for(const line of b.lines.filter(l=>l.shop&&l.trackStock!==false)){
    let remaining=line.qty
    for(const lot of d.book.lots.filter(l=>l.sku===line.id&&l.location==='Shop')){
     const taken=Math.min(remaining,lot.qty)
     lot.qty-=taken;remaining-=taken
    }
    d.book.revision++
   }
  }
  return receipt
 }
 const pumps=pumpsFor(d)
 for(const p of pumps){
  p.lastUpdated=time
  p.nozzles[0].totalizer=d.fuel.filter(l=>l.pump===p.number).reduce((n,l)=>n+l.litres,10000+(d.meterOffsets?.[p.number]??0))
 }
 const tanks=Object.entries(d.tanks).map(([name,volume],i)=>{
  const id=String(i+1),capacity=d.capacities?.[id]??20000,height=2500,mm=volume*height/capacity
  return {id,number:i+1,name,fuelType:name,product:name,height,capacity,litres:volume,mm,
   Tank:i+1,Status:volume>capacity?'Overfill':'Normal',DateTime:time,FuelGradeName:name,WaterHeight:0,
   ProductVolume:volume,ProductUllage:Math.max(0,capacity-volume),ProductHeight:mm,Temperature:23}
 })
 const records=d.fuel.map(l=>({...scope,id:l.id,transaction_no:l.ticket,transaction_id:l.ticket,pump:l.pump,pump_number:l.pump,nozzle:1,
  Pump:l.pump,Nozzle:1,Volume:l.litres,Amount:l.price/100,Price:l.price/100/l.litres,Transaction:Number(l.ticket),DateTime:l.time,
  FuelGradeName:l.name,FuelGradeId:l.name==='Diesel'?2:1,Tag:d.people.find(p=>p.id===l.attendantId)?.tag_number,
  fuel_grade:l.name,fuel_grade_name:l.name,volume:l.litres,amount:l.price/100,price:l.price/l.litres/100,
  fuel_grade_id:l.name==='Diesel'?2:1,date_time_start:l.time,tc_volume:l.litres,flow_rate:30,tag:l.tag||d.people.find(p=>p.id===l.attendantId)?.tag_number,
  attendant_id:l.attendantId,attendant_name:l.attendant,date_time:l.time,is_paid:l.paid,created_at:l.time}))
 const volume={},amount={}
 for(const r of [...records].reverse()){
  r.TotalVolume=r.total_volume=volume[r.pump]=(volume[r.pump]??10000)+r.volume
  r.TotalAmount=r.total_amount=amount[r.pump]=(amount[r.pump]??0)+r.amount
 }
 if(area==='reports')return reports(records,q)
 if(path==='/handover/nozzles'){
  if(write)d.rulesNozzle=b.rules
  return {station,now:Date.now(),rules:d.rulesNozzle||defaults,events:[],rows:pumps.map(p=>({pump:p.number,nozzle:1,position:'Down',
   authorization:'Not authorised',flow:'No flow',seen:Date.now(),interruptions:0,offline:false,blocked:!!d.locked?.[p.number]}))}
 }
 if(path==='/pts/pumps'){
  const data=pumps.map(p=>({...p,state:d.locked?.[p.number]?'Locked':'Idle',status:d.locked?.[p.number]?'locked':'idle',
   nozzle:1,fuelGrade:p.nozzles[0].fuelType,price:d.prices[p.nozzles[0].fuelType]/100}))
  return {...ok,pumps:data,data}
 }
 if(area==='pts'&&(id==='pump'||id==='emergency-stop-all')){
  d.locked??={}
  for(const p of pumps)if(!action||p.number===Number(action))d.locked[p.number]=!['resume','unlock'].includes(sub)
  return ok
 }
 if(path==='/pts/reports/tank-measurements')return {data:tanks.filter(t=>t.number===Number(q?.get('tank'))).map(t=>({...t,DateTime:time}))}
 if(path==='/pts/reports/tank-deliveries')return {data:deliveryReport(d,q)}
 if(path==='/pts/tanks')return {...ok,tanks}
 if(area==='pts'&&id==='tanks')return sub||action==='alerts'?[]:tanks.find(t=>t.id===action)
 if(area==='pts'&&id==='pumps')return sub?records.filter(r=>r.pump===Number(action.replace('P',''))):pumps.find(p=>p.id===action||String(p.number)===action)
 if(path==='/handover/history')return {items:d.history}
 const listTanks=vessels(d,tanks)
 if(area==='handover'&&id==='calibration')return calibration(d,listTanks,action,b,route(d,'/access/me','GET',{}).grants)
 const register=listTanks.map(calibrated)
 if(id==='deliveries'&&area==='handover'){
  const at=Date.now(),active=d.delivery
  if(active?.finished)for(const r of active.receipts){
   if(!r.after&&at>=r.readyAt)r.after=register.find(t=>t.id===r.tank.id).gauge
  }
  if(!write)return {tanks:register,history:d.deliveries||[],active:active||null,blocked:'',serverTime:at}
  if(action!=='capture')d.logs.unshift({time,actor:(d.staff.find(e=>e.id===d.operator)||d.staff[0]).name,station:stationName,
    action:'Delivery · '+action,target:active?.form.reference??b.form?.reference,result:'Saved'})
  if(action==='start'){
   validate(!active&&b.confirmed,'Check the active delivery.')
   return d.delivery={id:uid(),form:b.form,receipts:startReadings(b.form,register,at),started:at,operator:'Demo'}
  }
  validate(active&&active.id===b.id,'Check the active delivery.')
  if(action==='finish'&&!active.finished){
   for(const r of active.receipts){
    const litres=d.tanks[r.tank.grade]+=r.expected
    r.readyAt=at+(r.tank.settling||0)*60000
    r.sold=records.filter(p=>p.fuel_grade===r.tank.grade&&Date.parse(p.date_time)>active.started).reduce((n,p)=>n+p.volume,0)
    if(at>=r.readyAt)r.after={at,litres,mm:litres/8,temperature:23}
    ;(d.drops??=[]).push({Tank:r.tank.number,FuelGradeName:r.tank.grade,
     StartDateTime:new Date(active.started).toISOString(),EndDateTime:new Date(at).toISOString(),
     VolumeStart:r.before.litres,VolumeEnd:litres,VolumeDelivered:r.expected,
     DriverName:active.form.driver,DeliveryNote:active.form.note})
   }
   active.finished=at;active.finishedBy='Demo'
  }else if(action==='close'){
   validate(active.finished&&b.confirmed,'Complete the delivery first.')
   for(const r of active.receipts)finishReceipt(r,b.dips[r.tank.id],at,b.remarks)
   active.closed=at;active.closedBy='Demo';active.remarks=b.remarks
   ;(d.deliveries??=[]).unshift(active)
   d.delivery=null
  }
  return active
 }
 if(path==='/handover/reconcile'){
  const item=d.history.find(s=>s.id===b.id)
  validate(item,'Unknown shift.')
  const expected=item.snapshot.total
  item.reconciliation={...b,by:'Demo',expected,variance:Number(b.cash)+Number(b.card)+Number(b.mobile)+Number(b.account)-expected}
  item.status='reconciled'
  return item
 }
 if(path==='/handover'||path==='/handover/close'){
  const sales=records.filter(r=>r.date_time>=current.start_datetime&&!d.handedOver?.[r.id])
  const canClose=route(d,'/access/me','GET',{}).grants.includes('shifts.close')
  const customerRows=d.customers?.events.filter(e=>e.shift===current.id)||[]
  const snapshot={shift:{...current,cashier:'Demo'},customerSettlements:customerRows.length?customers.settlements(customerRows):undefined,version:current.id+'-'+customerRows.length+'-'+d.events.length+'-'+records.length+'-'+register.map(t=>t.version).join('.'),reader:'Demo',
   attendants:sales.map(r=>({full_name:r.attendant_name,pump_id:r.pump})),unpaid:pending(d).length,held:held(shiftEvents(d)).length,
   manualPumpTotals:canClose,pending:0,carts:0,transactions:sales.length,total:Math.round(sales.reduce((n,r)=>n+r.amount,0)*100)/100,
   tanks:register.map(t=>{
    const old=current.openingTanks?.[t.id]??d.history[0]?.snapshot.tanks.find(o=>o.id===t.id)
    const stock=old?.litres??t.litres+sales.filter(r=>r.fuel_grade===t.grade).reduce((n,r)=>n+r.volume,0)
    return {...t,stock,sold:sales.filter(r=>r.fuel_grade===t.grade).reduce((n,r)=>n+r.volume,0),opening:old?.closingDip??old?.dip??stock*t.height/t.capacity,openingVersion:old?.version??t.version}
   }),
   pumps:pumps.map(p=>({id:String(p.number),number:p.number,total:Number(p.nozzles[0].totalizer.toFixed(3)),
    opening:Number((p.nozzles[0].totalizer-sales.filter(r=>r.pump===p.number).reduce((n,r)=>n+r.volume,0)).toFixed(3))}))}
  if(canClose&&snapshot.unpaid){
   snapshot.attendantCashup=true
   snapshot.ticketSales={transactions:sales.length,total:snapshot.total,outstanding:pending(d).reduce((n,l)=>n+l.price,0)/100}
  }
  if(!write)return snapshot
  validate(canClose,'Close Shift permission required.')
  validate(b.id===current.id&&b.version===snapshot.version,'Refresh the shift before closing.')
  validate(!snapshot.held,'Recall held sales before closing.')
  validate(!snapshot.unpaid||b.attendantCashup===true,'Review unpaid tickets for Attendant Cash-Up.')
  for(const pump of snapshot.pumps){
   pump.source=b.sources?.[pump.id]??'Electronic'
   const total=b.totals?.[pump.id]??pump.total
   validate(pump.source==='Manual'?Number.isFinite(b.totals?.[pump.id])&&total>=pump.opening&&total<1e12&&Number(total.toFixed(3))===total:
    pump.source==='Electronic'&&total===pump.total,'Check pump '+pump.number)
   if(pump.source==='Manual'){
    d.meterOffsets??={}
    d.meterOffsets[pump.number]=(d.meterOffsets[pump.number]??0)+total-pump.total
   }
   pump.total=total
  }
  snapshot.tanks=snapshot.tanks.map(t=>{
   const r=b.readings[t.id],value=closing(t,r)
   return {...t,...r,...value,closingDip:value.manualDip,version:t.version}
  })
  // Freeze the original attendants and amounts without posting a POS payment.
  if(snapshot.unpaid)snapshot.cashupSales=sales.map(r=>({...r,shift_id:current.id}))
  for(const sale of sales)(d.handedOver??={})[sale.id]=current.id
  closeShift(d,totals(d).cash,time)
  d.logs.unshift({time,actor:'Demo',station:stationName,action:'Closing tank dips',target:current.id,result:'Saved'})
  d.history.unshift({id:current.id,start_datetime:current.start_datetime,end_datetime:time,snapshot,status:'closed',deposit:null,reconciliation:null})
  openShift(d,time)
  return {next:d.shifts[0].id,opened:{...scope,...d.shifts[0],status:'open'}}
 }
 if(path==='/handover/opening'){
  validate(current.id===b.id&&!current.openingTanks,'Check the open shift.')
  current.openingTanks={}
  for(const t of register){
   const entry=b.readings?.[t.id]
   const value=lookup(t,entry?.mm)
   validate(value&&entry?.version===t.version,'Check opening chart and dip.')
   current.openingTanks[t.id]={version:t.version,dip:entry.mm,litres:value.litres}
  }
  d.logs.unshift({time,actor:(d.staff.find(e=>e.id===d.operator)||d.staff[0]).name,station:stationName,action:'Opening tank dips',target:b.id,result:'Saved'})
  current.openingTotals=b.totals;return ok
 }
 if(area==='shifts'||area==='rfid-shifts'){
  if(write&&!id)openShift(d,time)
  const active=id?d.shifts.find(s=>s.id===id):d.shifts[0]
  validate(active,'Unknown shift.')
  if(write&&action==='close')closeShift(d,b.counted??totals(d).cash,time)
  if(write&&action==='attendants')active.assignments=(b.assignments||[]).map(a=>{
   const person=d.people.find(p=>p.id===a.attendant_id)
   validate(person,'Unknown attendant.')
   return {...a,id:uid(),shift_id:id,full_name:person.full_name,phone:person.phone}
  })
  const sales=d.history.find(h=>h.id===active.id)?.snapshot.cashupSales??records.filter(r=>
   d.handedOver?.[r.id]?d.handedOver[r.id]===active.id:r.date_time>=active.start_datetime&&(!active.closed||r.date_time<=active.closed))
  const pump_totals=reports(sales).pumps.map(p=>({pump:p.pump,total_amount:p.amount,total_volume:p.volume,txn_count:p.count}))
  if(write&&action?.includes('cashup')){
   const declared=['cash','card','mobile','debtor'].reduce((n,k)=>n+Number(b['declared_'+k]||0),0)
   const pump_id=b.pump_id??Number(sub)
   const pts_total=b.pts_total??pump_totals.find(p=>p.pump===pump_id)?.total_amount??0
   const record={...b,pump_id,pts_total,id:uid(),shift_id:active.id,created_at:time,declared_total:declared,variance:declared-pts_total}
   if(area==='shifts')active.cashups=(active.cashups||[]).filter(c=>c.pump_id!==pump_id)
   ;(active.cashups??=[]).push(record)
   if(area==='rfid-shifts')return record
  }
  const shifts=d.shifts.map(s=>({...scope,...s,shift_number:s.id,status:s.closed?'closed':'open',end_datetime:s.closed??null,opened_by:'demo'}))
  const shift=shifts.find(s=>s.id===active.id)
  if(area==='rfid-shifts'){
   if(action==='transactions')return {...reports(sales),shift_id:shift.id,shift_status:shift.status,from:shift.start_datetime,to:shift.end_datetime,transaction_count:sales.length}
   if(action==='cashups')return active.cashups||[]
   if(action==='summary')return cashSummary(shift,active.cashups||[])
   return id||write?shift:shifts
  }
  const cashups=active.cashups||[]
  const c=cashSummary(shift,cashups).totals
  const total_pts=sales.reduce((n,r)=>n+r.amount,0)
  const grand_totals={total_pts,total_declared:c.declared_total,total_variance:c.declared_total-total_pts,
   total_mobile:c.declared_mobile,total_card:c.declared_card,total_cash:c.declared_cash,total_debtor:c.declared_debtor}
  return {...ok,shifts,shift,count:shifts.length,attendants:active.assignments||[],assignments:active.assignments||[],cashups,
   transactions:sales,records:sales,pump_totals,grand_totals,totals:grand_totals,cashup_per_pump:cashups,
   pts_totals_per_pump:pump_totals,cashup:cashups.at(-1),summary:{pts_total:total_pts,declared_total:c.declared_total,variance:grand_totals.total_variance,status:shift.status}}
 }
 if(area==='transactions'||path==='/reports/transactions'||path==='/rfid/transactions'||path==='/pts/reports/pump-transactions')return {...ok,records,transactions:records,count:records.length,data:records}
 if(area==='health'||path==='/auth/logout')return ok
 if(path==='/settings/station')return {id:station,name:stationName,...scope}
 if(area==='dashboard')return id==='summary'?totals(d):[]
 if(area==='debtor-transactions'){
  const list=d.collections[area]??=[]
  const sales=list.filter(r=>!q?.get('debtor_id')||r.debtor_id===q.get('debtor_id'))
  if(id==='available-pts')return {...ok,available_transactions:records.filter(r=>!list.some(s=>s.pts_transaction_id===r.id))}
  if(id==='shift-summary')return {...ok,shift_id:action,transactions:sales,total_amount:sales.reduce((n,r)=>n+Number(r.amount),0)}
  let transaction=list.find(r=>r.id===id)
  if(write){
   if(method==='DELETE'&&transaction)list.splice(list.indexOf(transaction),1)
   else if(transaction)Object.assign(transaction,b)
   else {transaction={...b,id:uid(),created_at:time};list.push(transaction)}
  }
  return {...ok,transaction,transactions:sales,count:sales.length}
 }
 if(area==='debtors'){
  const debtors=d.collections.debtors
  const sales=d.collections['debtor-transactions']??[]
  let debtor=debtors.find(row=>row.id===id)
  if(id&&!debtor)throw Error('Debtor not found.')
  if(write){
   if(b.account_no&&debtors.some(row=>row!==debtor&&row.account_no?.toLowerCase()===b.account_no.toLowerCase()))
    throw Error('Account number already exists.')
   if(method==='DELETE')debtor.status='closed'
   else if(!id){
    debtor={...scope,status:'active',...b,id:uid(),created_at:time,current_balance:Number(b.opening_balance??0)}
    debtors.push(debtor)
   }else if(action==='balance'){
    debtor.current_balance=Number(debtor.current_balance)+Number(b.amount)*(b.type==='payment'?-1:1)
    debtor.last_transaction_at=time
   }else Object.assign(debtor,b)
  }
  const offset=Number(q?.get('offset')||0),limit=Number(q?.get('limit')||200)
  const list=debtors.slice(offset,offset+limit).map(row=>{
   let last=row.last_transaction_at
   for(const sale of sales)if(sale.debtor_id===row.id&&sale.transaction_time&&(!last||sale.transaction_time>last))last=sale.transaction_time
   return {...row,last_transaction_at:last??null}
  })
  return {...ok,debtor,debtors:list,count:list.length}
 }
 if(['vehicles','drivers','orders','expenses','suppliers','customers','accounts','products','fuel-prices'].includes(area)){
  const list=d.collections[area]??=[]
  let row=list.find(i=>i.id===id)
  if(write){
   if(method==='DELETE'&&row)list.splice(list.indexOf(row),1)
   else if(!id){row={...scope,status:'active',account_no:'D'+(list.length+1),...b,id:uid(),created_at:time,current_balance:0,is_active:true};list.push(row)}
   else if(row&&action==='balance')row.current_balance+=Number(b.amount)*(b.type==='payment'?-1:1)
   else if(row)Object.assign(row,b)
   else throw Error('Record not found.')
  }
  const items=area==='vehicles'&&q?.get('debtor_id')?list.filter(i=>i.debtor_id===q.get('debtor_id')):list
  return {...ok,[area]:items,[area.slice(0,-1)]:row,data:row||items,count:items.length}
 }
 throw Object.assign(Error('Unavailable in the offline station: '+path),{status:404})
}
export function simulate(path,method='GET',body={},query){
 const d=loadDemo()
 let result
 try{result=route(d,path,method,body,query)}
 catch(error){
  if(body?.selection&&error.status===409){
   const copy=loadDemo(),user=copy.staff.find(x=>x.id===copy.operator)||copy.staff[0]
   if(copy.customers){
    customers.audit(copy.customers,{station,shift:copy.shifts[0].id,time:now(),day:customers.dayKey(),user:user.name,actor:user.id},uid(),body.selection.id,'Rejected',error.message,'','')
    saveDemo(copy)
   }
  }
  throw error
 }
 if(method!=='GET')saveDemo(d)
 return result
}
