import {env} from '@/config/env'
import {getStoredUser} from '@/lib/storage/secureStore'
import type {User} from '@/types/auth'
import type {Audit} from './policy'

export function tillId(){
  const key='maestro.till.id'
  let value=localStorage.getItem(key)
  if(!value){
    value='POS-'+crypto.randomUUID().slice(0,8).toUpperCase()
    localStorage.setItem(key,value)
  }
  return value
}
export const scopeOf=(user:User)=>JSON.stringify([env.apiUrl,user.companyId,user.stationId])
const activityKey=(user:User)=>'maestro.activity.v1:'+scopeOf(user)

// Only commit the whitelisted summary fields. Never pass request bodies or credentials.
export function record(action:string,target:string,result='completed',user=getStoredUser()){
  if(!user?.stationId)return
  try{
    const key=activityKey(user)
    const entries:Audit[]=JSON.parse(localStorage.getItem(key)??'[]')
    const row:Audit={time:new Date().toISOString(),actor:user.username||user.name,station:user.stationId,
      action:action.slice(0,100),target:target.slice(0,180),result,source:'This PC'}
    localStorage.setItem(key,JSON.stringify([row,...entries.slice(0,4999)]))
    window.dispatchEvent(new Event('maestro:audit'))
  }catch{window.dispatchEvent(new Event('maestro:audit-error'))}
}

// Include existing device journals in place. No copying of notes, tenders or raw pump data.
export function deviceHistory(user:User){
  const station=user.stationId,rows:Audit[]=[],errors:string[]=[]
  if(!station)return {rows,errors}
  const scope=scopeOf(user)
  const add=(source:string,time:string|number,actor:string,action:string,target:string,result='recorded')=>{
    const stamp=new Date(time)
    if(!Number.isNaN(stamp.getTime()))rows.push({station,source,time:typeof time==='string'&&/^\d{4}-\d\d-\d\d$/.test(time)?time:stamp.toISOString(),
      actor:String(actor||'System'),action:String(action),target:String(target||''),result:String(result)})
  }
  for(const key of Object.keys(localStorage)){
    const read=()=>JSON.parse(localStorage.getItem(key)??'null')
    try{
      if(key===activityKey(user)){
        for(const r of read())add('This PC',r.time,r.actor,r.action,r.target,r.result)
      }else if(key.startsWith('maestro.pos.v1:'+scope+':')&&!key.endsWith(':connected')){
        for(const e of read())add('POS journal',e.time,e.cashier,e.action,e.id)
      }else if(key==='maestro.stockroom.v1:'+scope){
        for(const e of read().events)add('Shop',e.date,e.actor,e.kind,[e.id,e.sku].filter(Boolean).join(' · '))
      }else if(key===['nozzles',env.apiUrl,user.companyId,station,'live'].join('|')){
        for(const e of read().events)add('Nozzles',e.at,e.attendant,e.kind,'Pump '+e.pump+(e.transaction?' · #'+e.transaction:''))
      }else if(key.startsWith('maestro_pump_log_'+station+'_')&&/^\d{4}-\d\d-\d\d$/.test(key.slice(('maestro_pump_log_'+station+'_').length))){
        for(const e of read())add('Pump history',e.start,'Controller',e.status,e.pump?'Pump '+e.pump:'Controller')
      }else if(key==='maestro_fraud_rules_'+station){
        for(const e of read().changes)add('Review rules',e.day+'T'+e.time,e.user,'Review rules updated',e.details)
      }else if(key.startsWith('maestro_report_cash_'+station+'_')){
        for(const e of read().movements)add('Cash journal',e.time,e.cashier,e.kind,e.reference)
      }else if(key==='maestro_payments_records_'+station){
        const data=read()
        for(const p of data.payments)add('Payment journal',p.date,p.operator,'Payment',p.ref,p.status)
        for(const r of data.refunds)add('Payment journal',r.date,r.operator,'Refund',r.reference)
      }
    }catch{errors.push('A device journal could not be read.')}
  }
  return {rows,errors}
}

export function auditCsv(rows:Audit[]){
  const cell=(v:string)=>{
    const s=String(v??'')
    return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
  }
  return '\ufeff'+[['Time (UTC)','Employee','Station','Source','Action','Target','Outcome'],
    ...rows.map(r=>[r.time,r.actor,r.station,r.source??'Station',r.action,r.target,r.result])]
    .map(row=>row.map(cell).join(',')).join('\r\n')
}
