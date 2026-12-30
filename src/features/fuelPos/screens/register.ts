import type {StationRegion} from '@/config/stationDefaults'
import type {Vat} from '../../inventory/vat'
export {cartVat} from '../../inventory/vat'
import {ApiError} from '@/lib/api/errors'
import {getStationShifts} from '@/features/shifts/api/stationShifts.api'
import {getPtsLiveTransactions} from '@/features/reports/api/ptsLiveReports.api'
import {catStamp,catTime} from '@/features/reports/liveRows'
import {api} from '@/lib/api/client'
type Region=StationRegion
import {paymentKey,savePayment,type Method} from '../../reports/paymentData'
import {getLocalDayKey} from '@/lib/utils/dayKey'
import {assertOpenDay} from '@/features/dayEnd/lock'


export type Line={rebate?:number,nozzle?:string,image?:string,taxPercent?:number,trackStock?:boolean,service?:boolean,condition?:string,unitPrice?:number,category?:string,barcode?:string,id:string,name:string,price:number,qty:number,stock?:number,shop?:boolean,pump?:number,ticket?:string,attendantId?:string,attendantNo?:string,attendant?:string,litres?:number,paid?:boolean,time?:string}
export const available=(item:Line)=>item.trackStock===false?99999:item.stock??0
export type Part={method:Method,value:number,ref:string}
export type Entry={customer?:ReturnType<typeof import('../../customers/model').settle>['receipt'],selection?:import('../../customers/model').PickCustomer,otherCash?:number,region?:Region,vat?:Vat,counts?:Record<number,number>,notes?:string,received?:number,stationName?:string,location?:string,phone?:string,id:string,action:string,shift:string,time:string,cashier:string,lines:Line[],discount:number,parts:Part[],reason:string,value:number,held?:string}
type State={offloading?:string|null,device?:string,shopError?:string,readonlyMode?:boolean,checkoutMissing?:boolean,noVat?:string[],region?:Region,shift?:{id:string,start_datetime:string},events:Entry[],stock:Line[],paid:Line[],unpaid:Line[]}

export const amount=(n:number)=>(n/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
export const gross=(lines:Line[])=>lines.reduce((s,l)=>s+l.qty*l.price,0)

// Keep changes ordered when a sale is cleared while a refresh is in flight.
const terminal=crypto.randomUUID()
let pending=Promise.resolve()
export function trackCart(shift:string,active:boolean){
 const send=()=>api.post('/handover/pos/cart',{shift,id:terminal,active}).then(()=>{})
 const update=pending.then(send)
 pending=update.catch(()=>{})
 return update
}
export const key=(l:Line)=>(l.shop?'shop':'pump')+l.id
export const cents=(v:string)=>/^\d{1,9}(\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):0
export const cashActions=['Pay In','Pay Out','Safe Drop']
export const heldSales=(events:Entry[])=>events.filter(e=>e.action==='Hold'&&!events.some(r=>r.held===e.id))

async function openShift(station:string){
 const shifts=(await getStationShifts({station_id:station,status:'open'})).filter(s=>s.station_id===station&&s.status==='open'&&!s.end_datetime)
 if(shifts.length>1)throw Error('Multiple open shifts. Check Station Shifts.')
 return shifts[0]
}

function deviceEvents(device:string,shift:string):Entry[]{
 const events=JSON.parse(localStorage.getItem(device+':'+shift)??'[]')
 if(!Array.isArray(events)||events.some(e=>e.shift!==shift||!Array.isArray(e.lines)))throw Error('Cannot read the local shift journal.')
 return events
}

export async function register(station:string,scope:string,legacy:boolean,deviceStock?:()=>Line[]):Promise<State>{
 const device='maestro.pos.v1:'+scope
 try{
   const data=await api.get<State>('/handover/pos',{cache:'no-store'})
   if(!data||![data.events,data.stock,data.paid,data.unpaid].every(Array.isArray))
     throw Error('Invalid station checkout response. Check the station API address.')
   localStorage.setItem(device+':connected','1')
   return {...data,device:undefined}
 }catch(error){
   if(!ApiError.isNotFound(error))throw error
 }
 // Older stations only expose the live report. Never post a sale against a report ticket.
 const result:State={readonlyMode:true,checkoutMissing:true,shift:await openShift(station),stock:[],events:[],paid:[],unpaid:[]}
 if(!result.shift)return result
 if(legacy&&!localStorage.getItem(device+':connected')){
   result.device=device
   result.events=deviceEvents(device,result.shift.id)
   // A damaged local catalogue must not hide this shift's fuel tickets.
   try{result.stock=deviceStock?.()??[]}
   catch(error){result.shopError=error instanceof Error?error.message:'Cannot load device inventory.'}
 }
 const start=catTime(result.shift.start_datetime),end=Date.now()
 const data=await getPtsLiveTransactions({from:catStamp(start),to:catStamp(end)})
 if(!data.success||data.count!==data.transactions.length)throw Error('Incomplete pump report')
 for(const t of data.transactions){
   const time=catTime(t.date_time)
   if(!(time>=start&&time<=end)||typeof t.is_paid!=='boolean')continue
   const line={id:[t.pump,t.transaction_no,t.date_time].join('-'),pump:t.pump,ticket:String(t.transaction_no),
     name:t.fuel_grade||'Fuel',price:Math.round(Number(t.amount)*100),qty:1,litres:Number(t.volume),
     time:t.date_time,attendantId:t.attendant_id??undefined,attendant:t.attendant_name??undefined,paid:t.is_paid}
   if(t.is_paid)result.paid.push(line)
   else result.unpaid.push(line)
 }
 return result
}
// Only drafts and shift notes belong on a legacy till. It cannot settle a pump ticket.
async function recordDeviceEntry(e:Entry,station:string,device:string){
 const cash=cashActions.includes(e.action)
 if(!cash&&!['Hold','Recall','Void','No Sale'].includes(e.action))throw Error('Checkout requires the station cashier service.')
 if(e.parts.length||e.discount||e.lines.some(l=>l.paid||!Number.isSafeInteger(l.qty)||l.qty<1||
   (l.shop?l.qty>available(l):l.qty!==1))||(e.lines.length>0)!==(e.action==='Hold'))throw Error('Check the draft items.')
 if((cash||['Void','No Sale'].includes(e.action))&&!e.reason.trim())throw Error('Enter a reason.')
 if(cash?(!Number.isSafeInteger(e.value)||e.value<=0):e.value!==0)throw Error('Check the cash amount.')
 if((await openShift(station))?.id!==e.shift)throw Error('Shift changed. Refresh the terminal.')
 assertOpenDay(station,getLocalDayKey(new Date()))
 return navigator.locks.request(device,()=>{
   if(localStorage.getItem(device+':connected'))throw Error('Station checkout is now available. Refresh the terminal.')
   const events=deviceEvents(device,e.shift)
   const prior=events.find(row=>row.id===e.id)
   if(prior){
    if(prior.action!==e.action||prior.cashier!==e.cashier)throw Error('Duplicate reference.')
    return prior
   }
   if(e.action==='Recall'&&!heldSales(events).some(row=>row.id===e.held))throw Error('Already recalled. Refresh the terminal.')
   if(e.action==='Hold'&&heldSales(events).some(row=>row.lines.some(l=>!l.shop&&e.lines.some(item=>key(item)===key(l)))))throw Error('This ticket is already on hold.')
   localStorage.setItem(device+':'+e.shift,JSON.stringify([e,...events]))
   return e
 })
}
export async function commit(e:Entry,station:string,device?:string){
 if(device)e=await recordDeviceEntry(e,station,device)
 else{
   const route=e.action==='Void'?'void':e.value?'cash':e.action==='Sale'&&e.discount?'discount':'sell'
   e=await api.post<Entry>('/handover/pos/'+route,{...e,terminal})
 }
 try{
   if(e.action==='Sale')savePayment(paymentKey(station,false),{ref:e.id,operator:e.cashier,date:getLocalDayKey(new Date(e.time)),status:'Completed',vat:e.vat,parts:e.parts.map(p=>({method:p.method,amount:p.value/100,provider:p.ref}))})
   if(e.value){
     const k='maestro_report_cash_'+station+'_'+e.shift
     const book=JSON.parse(localStorage.getItem(k)||'{"movements":[]}')
     const incoming=e.action==='Pay In',drop=e.action==='Safe Drop'
     if(!book.movements.some((m:{reference:string})=>m.reference===e.id)){
       book.movements.push({kind:drop?'Safe drop':incoming?'Received':'Withdrawn',time:e.time,cashier:e.cashier,reference:e.id,amount:e.value/100,from:incoming?'External':'Till',to:drop?'Safe':incoming?'Till':'External',reason:e.reason})
       localStorage.setItem(k,JSON.stringify(book))
     }
   }
 }catch{return {e,warning:'Saved. Check the local report journal before printing.'}}
 return {e,warning:''}
}
