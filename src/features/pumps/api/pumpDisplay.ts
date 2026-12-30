import type {Pump} from '@/types/pumps'

export function pumpPhase(pump:Pump){
 if(pump.statusUnknown)return pump.nozzleLifted===false?'Closed':'Unknown'
 switch(pump.status){
  case 'offline':return 'Offline'
  case 'error':return 'Error'
  case 'calling':return 'Lifted'
  case 'authorized':return pump.nozzleLifted?'Lifted':'Authorized'
  case 'fueling':{
   const tx=pump.currentTransaction
   if(tx?.suspended)return 'Paused'
   if(tx?.volume===0&&!(tx.flowRate && tx.flowRate>0))return 'Lifted'
   return tx?.flowRate===0?'Paused':'Fueling'
  }
  case 'idle':
   if(pump.nozzleLifted===false)return 'Closed'
   if(pump.deliveryFinished)return 'Finished'
   return pump.nozzleLifted?'Lifted':'Ready'
 }
}

export type Phase=ReturnType<typeof pumpPhase>
export const phaseLabels:Record<Phase,string>={
 Ready:'Online (Idle)',Lifted:'Nozzle Up',Authorized:'Authorized',Fueling:'Fueling',Paused:'Paused',
 Finished:'Finished',Closed:'Closed',Offline:'Offline',Error:'Fault',Unknown:'Unknown'
}

const diesel={colour:'rgb(127, 34, 205)',ink:'#fff'}
const unleaded={colour:'rgb(66, 201, 46)',ink:'#102d0b'}
export function fuelPalette(product:string){
 if(/diesel/i.test(product))return diesel
 if(/unleaded|petrol|gasoline|\bulp/i.test(product))return unleaded
}

export function deliveryStyle(phase:Phase,product:string){
 const fuel=fuelPalette(product)
 if(!fuel||(phase!=='Lifted'&&phase!=='Fueling'))return undefined
 return {'--fuel-colour':fuel.colour,'--fuel-ink':fuel.ink}
}

export function pumpDisplay(pump:Pump,unavailable=false){
 const phase:Phase=unavailable?'Unknown':pumpPhase(pump)
 const tx=pump.currentTransaction
 const nozzle=pump.nozzleNumber??tx?.nozzle
 const waiting=phase==='Lifted'||phase==='Authorized'
 const selected=pump.nozzles.find(n=>n.number===nozzle)?.fuelType
 const current=tx?.fuelType==='Unknown'?undefined:tx?.fuelType
 const product=(waiting&&pump.status!=='fueling'?selected:current||selected)||pump.nozzles[0]?.fuelType||'Fuel'
 const reading=waiting?{volume:0,amount:0}:['Offline','Error','Unknown'].includes(phase)?undefined:tx
 const sale=phase==='Fueling'&&tx?JSON.stringify([pump.id,nozzle,tx.transactionNumber,tx.startTime,product]):undefined
 return {phase,nozzle,product,reading,sale} as const
}

export type Reading={volume:number,amount:number}
export function meterAt(from:Reading,to:Reading,fraction:number):Reading{
 if(fraction>=1||to.volume<from.volume||to.amount<from.amount)return to
 const t=Math.max(0,fraction)
 return {volume:from.volume+(to.volume-from.volume)*t,amount:from.amount+(to.amount-from.amount)*t}
}
