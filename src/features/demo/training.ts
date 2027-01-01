import type {Entry,Line,Part} from '../fuelPos/screens/register'
import type {Pump} from '@/types/pumps'
import type {Employee} from '../access/policy'
import type {CardSetup} from '../access/employeeRfid'
import {initialRegion} from '@/config/stationDefaults'
import {cartVat} from '../inventory/vat'

export const demoKey='maestro.training.station.v1'
export const station='demo-lusaka'
export const company='maestro-training'
export const stationName='Maestro Demo Station'
export const prices={Unleaded:3459,Diesel:3818}
export type Fuel=keyof typeof prices
export const grade=(pump:number):Fuel=>[1,4,5].includes(pump)?'Diesel':'Unleaded'
export const money=(value:number)=>'K '+(value/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
export const litres=(value:number)=>value.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})+' L'
export const total=(lines:Line[])=>lines.reduce((sum,line)=>sum+line.price*line.qty,0)
export const net=(e:Entry)=>total(e.lines)-e.discount
export type Person={id:string,full_name:string,tag_number:string|null}
export type Shift={id:string,start_datetime:string,closed?:string,counted?:number,opening:number}
export type PracticeStation={
 handedOver?:Record<string,string>,
 prices?:typeof prices,locked?:Record<number,boolean>,disabled?:string[],region?:typeof initialRegion,
 revision:string,shifts:Shift[],events:Entry[],fuel:Line[],stock:Line[],staff:Employee[],people:Person[],cards:string[],
 tanks:Record<Fuel,number>,moves:{name:string,qty:number,time:string}[],nextTicket:number
}
export const shiftEvents=(d:PracticeStation,shift=d.shifts[0])=>d.events.filter(e=>e.shift===shift.id)
export const pending=(d:PracticeStation)=>d.fuel.filter(l=>!l.paid&&!d.handedOver?.[l.id])
export const held=(events:Entry[])=>events.filter(e=>e.action==='Hold'&&!events.some(r=>r.held===e.id))
export function totals(d:PracticeStation,shift=d.shifts[0]){
 const events=shiftEvents(d,shift),sales=events.filter(e=>e.action==='Sale')
 const tender:Record<string,number>={}
 let cash=shift.opening
 for(const e of events){
  for(const part of e.parts)tender[part.method]=(tender[part.method]??0)+part.value
  if(e.action==='Pay In')cash+=e.value
  if(e.action==='Pay Out'||e.action==='Safe Drop')cash-=e.value
 }
 return {sales,tender,cash:cash+(tender.Cash??0),income:sales.reduce((sum,e)=>sum+net(e),0),
  vat:sales.reduce((sum,e)=>sum+(e.vat?.amount??0),0),litres:sales.flatMap(s=>s.lines).reduce((n,l)=>n+(l.litres??0),0)}
}

const products:[string,string,number,number][]=[
 ['Mineral Water 500 ml','Beverages',1000,48],['Orange Juice','Beverages',1800,30],['Cola 330 ml','Beverages',1500,38],
 ['Oat Biscuits','Snacks',1200,32],['Chocolate Bar','Snacks',2200,17],['Engine Oil 5W-30','Lubricants',29500,16],
 ['Brake Fluid','Lubricants',8500,4],['Grease 500 g','Lubricants',11000,8],['Coolant 1 L','Auto Care',9200,18],
 ['Windscreen Wash','Auto Care',6800,10],['Wiper Blades','Accessories',14500,3],['Air Freshener','Accessories',2500,22]
]
const roster=[
 ['Maya Phiri','manager'],['James Banda','cashier'],['Tendai Zulu','supervisor'],['Grace Mwansa','attendant'],
 ['Oliver Tembo','attendant'],['Lina Daka','attendant'],['Brian Moyo','attendant'],['Ruth Chanda','accountant']
]

export function dispense(d:PracticeStation,pump:number,personId:string,volume:number,time:string){
 const attendant=d.people.find(a=>a.id===personId&&a.tag_number)
 const fuel=grade(pump)
 if(d.shifts[0].closed||!attendant||d.locked?.[pump]||d.disabled?.includes(attendant.tag_number!)||!Number.isInteger(pump)||pump<1||pump>6)throw Error('Check the shift, pump and RFID assignment.')
 if(!Number.isFinite(volume)||volume<0.01||volume>200||volume>d.tanks[fuel])throw Error('Choose a volume between 0.01 and 200 litres within the available stock.')
 const ticket=String(d.nextTicket++)
 const line:Line={id:'T'+ticket,ticket,pump,name:fuel,qty:1,price:Math.round(volume*(d.prices??prices)[fuel]),litres:volume,
  attendant:attendant.full_name,attendantId:personId,paid:false,time}
 d.tanks[fuel]=Math.round((d.tanks[fuel]-volume)*100)/100
 d.fuel.unshift(line)
 return line
}
export function pumpsFor(d:PracticeStation):Pump[]{
 return Array.from({length:6},(_,i)=>{
  const number=i+1,fuelType=grade(number),last=d.fuel.find(l=>l.pump===number)
  return {id:'P'+number,number,name:'Pump '+number,status:'idle',nozzleNumber:1,
   lastUpdated:last?.time??d.shifts[0].start_datetime,
   nozzles:[{id:'N'+number,number:1,fuelType,fuelTypeId:fuelType,totalizer:0}],
   currentTransaction:last?{volume:last.litres!,amount:last.price/100,fuelType,startTime:last.time!}:undefined}
 })
}

// Apply each exercise to a private copy. The caller publishes only a successful change.
export function checkout(d:PracticeStation,input:Entry){
 const shift=d.shifts[0],events=shiftEvents(d)
 if(shift.closed||shift.id!==input.shift)throw Error('Open a training shift before checkout.')
 const previous=events.find(e=>e.id===input.id)
 if(previous)return previous
 const e:Entry={...input,stationName:'DEMO · Training only',region:d.region??initialRegion}
 if(e.action==='Sale'||e.action==='Hold'){
  if(!e.lines.length||net(e)<=0||e.discount<0||e.discount>total(e.lines.filter(l=>e.customer||l.shop)))throw Error('Check the cart total.')
  const seen=new Set<string>()
  for(const l of e.lines){
   const item=(l.shop?d.stock:d.fuel).find(x=>x.id===l.id)
   if(!item||seen.has(l.id)||!Number.isSafeInteger(l.qty)||l.qty<=0||item.price!==l.price||
      (l.shop?(item.stock??0)<l.qty:l.qty!==1||item.paid||d.handedOver?.[l.id]))throw Error('This ticket or quantity is no longer available.')
   if(!l.shop&&held(events).some(h=>h.lines.some(row=>row.id===l.id)))throw Error('Recall this held sale before using the fuel ticket.')
   seen.add(l.id)
  }
  if(e.action==='Sale'){
   if(e.parts.some(p=>!Number.isSafeInteger(p.value)||p.value<=0)||e.parts.reduce((n,p)=>n+p.value,0)!==net(e)||
      (e.received!==undefined&&e.received<net(e)))throw Error('Check the training payment amount.')
   e.vat=cartVat(e.lines,e.discount,d.region??initialRegion)
   // Never retain typed payment references in the training journal.
   e.parts=e.parts.map(p=>({...p,ref:p.method==='Cash'?'':'TRAINING'}))
   for(const l of e.lines){
    if(l.shop)d.stock.find(x=>x.id===l.id)!.stock!-=l.qty
    else d.fuel.find(x=>x.id===l.id)!.paid=true
   }
  }
 }else if(e.action==='Recall'&&!held(events).some(h=>h.id===e.held))throw Error('This held sale is no longer available.')
 else if(['Pay Out','Safe Drop'].includes(e.action)&&e.value>totals(d).cash)throw Error('There is not enough cash in the training till.')
 d.events.unshift(e)
 return e
}
export function closeShift(d:PracticeStation,counted:number,time:string){
 const shift=d.shifts[0]
 if(shift.closed||pending(d).length||held(shiftEvents(d)).length)throw Error('Settle unpaid tickets and recall held sales before closing.')
 if(!Number.isSafeInteger(counted)||counted<0)throw Error('Enter the cash count.')
 shift.closed=time
 shift.counted=counted
}
export function openShift(d:PracticeStation,time:string){
 if(!d.shifts[0].closed)throw Error('A shift is already open.')
 d.shifts.unshift({id:String(d.shifts.length+1).padStart(3,'0'),start_datetime:time,opening:50000})
}
export function createStation(now:number):PracticeStation{
 const ago=(minutes:number)=>new Date(now-minutes*60000).toISOString()
 const staff=roster.map(([name,role],i)=>({id:'user-'+i,name,role,username:name.toLowerCase().replace(' ','.'),
  active:true,stations:[station],attendantId:i>=2&&i<=6?'operator-'+i:undefined}))
 const people:Person[]=staff.filter(e=>e.attendantId).map((e,i)=>({id:e.attendantId!,full_name:e.name,tag_number:'DEMO-10'+(i+1)}))
 people.push({id:'operator-spare',full_name:'Alex Phiri',tag_number:null})
 const d:PracticeStation={revision:'seed',shifts:[{id:'001',start_datetime:ago(200),opening:50000}],staff,people,
  fuel:[],events:[],tanks:{Diesel:13200,Unleaded:9850},nextTicket:23041,cards:['DEMO-201','DEMO-202','DEMO-203'],moves:[],
  stock:products.map(([name,category,price,stock],i)=>({id:'SKU-'+(101+i),name,category,price,stock,shop:true,qty:1,
   barcode:String(2600000001000+i),taxPercent:i===3?0:initialRegion.vatRate}))}
 const methods:Part['method'][]=['Cash','Mobile Money','Card','Cash','Account','MaestroPay']
 for(let i=0;i<18;i++){
  const line=dispense(d,1+i%6,people[i%5].id,[5,12.5,8,15,6.4,20,3.18,7.25,11][i%9],ago(185-i*10))
  if(i>=12)continue
  const lines=[{...line}]
  if(i%3===0)lines.push({...d.stock[i%products.length],qty:2})
  checkout(d,{id:'DEMO-'+(100+i),shift:'001',cashier:staff[1].name,time:ago(184-i*10),action:'Sale',lines,discount:0,
   parts:[{method:methods[i%6],value:total(lines),ref:''}],reason:'',value:0})
 }
 return d
}
export function nextScan(d:PracticeStation){
 let number=301
 while(d.cards.includes('DEMO-'+number)||d.people.some(a=>a.tag_number==='DEMO-'+number))number++
 return 'DEMO-'+number
}
export function addStaff(d:PracticeStation,account:Employee,card?:CardSetup){
 if(d.staff.some(e=>e.username.toLowerCase()===account.username.toLowerCase()))throw Error('Choose another training username.')
 const id='demo-user-'+d.staff.length
 let attendantId:string|undefined
 if(card){
  const number=card.number.trim().toUpperCase()
  if(!number||d.people.some(a=>a.tag_number===number)||(card.source==='registered')!==d.cards.includes(number)||
    (card.source==='scan'&&number!==nextScan(d)))throw Error('Choose an available practice card.')
  if(card.attendantId){
   const person=d.people.find(p=>p.id===card.attendantId)
   if(!person||person.tag_number)throw Error('Select an unassigned attendant.')
   person.tag_number=number
   attendantId=person.id
  }else{
   attendantId='demo-attendant-'+id
   d.people.push({id:attendantId,full_name:account.name,tag_number:number})
  }
  d.cards=d.cards.filter(n=>n!==number)
 }
 d.staff.push({...account,id,attendantId})
}
