import type {Pump} from '@/types/pumps'
import type {Reading} from '@/features/security/nozzleWatch'
import {pumpDisplay,type Phase} from '@/features/pumps/api/pumpDisplay'
import type {Line} from './register'

// A completed ticket can supply the last-use time. Only the controller supplies
// the live meter, so unpaid totals can never replace the delivery in progress.
export function cashierPumps(pumps:Pump[],unpaid:Line[],paid:Line[],unavailable:boolean,resolve:(phase:Phase,n:number)=>Phase,readings:Reading[]=[]){
 const latest=new Map<number,Line>()
 const pending=new Map<number,number>()
 for(const ticket of unpaid)if(ticket.pump)pending.set(ticket.pump,(pending.get(ticket.pump)??0)+1)
 for(const ticket of [...unpaid,...paid]){
  if(!ticket.pump||!ticket.time||!Number.isFinite(Date.parse(ticket.time)))continue
  const previous=latest.get(ticket.pump)
  if(!previous?.time||Date.parse(ticket.time)>Date.parse(previous.time))latest.set(ticket.pump,ticket)
 }
 return pumps.map(pump=>{
  const n=pump.number
  const view=pumpDisplay(pump,unavailable)
  const phase=resolve(view.phase,n)
  const current=['Fueling','Lifted','Paused','Authorized'].includes(phase)
  const ticket=latest.get(n)
  const tx=pump.currentTransaction
  const start=tx?.startTime&&Number.isFinite(Date.parse(tx.startTime))?tx.startTime:undefined
  const lastUsed=!current&&start&&(!ticket?.time||Date.parse(start)>Date.parse(ticket.time))?start:ticket?.time
  const started=pump.status==='fueling'?start:undefined
  const offlineSince=phase==='Offline'?pump.offlineSince:undefined
  // A station authorisation may supply a name absent from the meter packet.
  // Never attribute the active sale to the previous ticket on this pump.
  const stationName=tx?.transactionNumber&&readings.find(r=>r.pump===n&&!r.offline&&r.ended===undefined&&
   r.transaction===tx.transactionNumber&&(!view.nozzle||!r.nozzle||view.nozzle===r.nozzle))?.attendant
  const attendant=pump.status==='fueling'
   ?tx?.attendant?.trim()||(stationName!==tx?.attendantId?stationName?.trim():undefined)
   :current?undefined:ticket?.attendant
  const meter=phase==='Offline'?{reading:undefined,sale:undefined}:{}
  return {...view,...meter,n,phase,current,pending:pending.get(n)??0,lastUsed,started,offlineSince,attendant} as const
 })
}
export type CashierPump=ReturnType<typeof cashierPumps>[number]

export function matchesPump(card:CashierPump,filter:string){
 return filter==='All'||filter===card.phase||(filter==='Ready'&&card.phase==='Closed')||(filter==='Unpaid'&&card.pending>0)
}

export function controllerStatus(cards:Pick<CashierPump,'phase'>[],feedLost:boolean){
 const offline=cards.filter(c=>c.phase==='Offline').length
 const responding=cards.some(c=>c.phase!=='Offline'&&c.phase!=='Unknown')
 if(!responding)return offline||feedLost?'Disconnected':'Checking'
 if(offline)return offline+' pump'+(offline===1?'':'s')+' offline'
 return 'Connected'
}
