import {stationShifts} from '../reports/stationShifts'
import {getShiftSummary} from '../shifts/api/stationShifts.api'
import type {Item} from '../shifts/components/Handover'
import {openerName} from '../shifts/model/shiftOpener'
import {shiftLabels} from '../shifts/model/shiftLabels'
import {env} from '@/config/env'
import {api} from '@/lib/api/client'
import {ApiError} from '@/lib/api/errors'
import type {User} from '@/types/auth'
import {examples,fromStation,localDate,type Shift} from './cashPreparation'

export async function completedShifts(station:string,user:User|null,from:string,to:string,training:boolean,history:boolean){
 const rows:Shift[]=training?examples():[]
 const shifts=await stationShifts(station)
 const label=shiftLabels(shifts)
 const closed=shifts.filter(s=>s.status!=='open'&&s.end_datetime&&localDate(s.start_datetime)>=from&&localDate(s.start_datetime)<=to)
 if(!closed.length)return rows
 const handovers=history?await api.get<{items:Item[]}>('/handover/history').catch(e=>{
  if(ApiError.isNotFound(e))return {items:[]}
  throw e
 }):{items:[]}
 const byId=new Map(handovers.items.map(h=>[h.id,h]))
 // Limit simultaneous summary requests when older stations have no handover archive.
 for(let i=0;i<closed.length;i+=5){
  const batch=await Promise.all(closed.slice(i,i+5).map(async s=>{
   const h=byId.get(s.id)
   const summary=h?.reconciliation?undefined:await getShiftSummary(s.id)
   return fromStation(s,label(s.id),openerName(env.apiUrl,s,user)||'—',h,summary)
  }))
  rows.push(...batch)
 }
 return rows.sort((a,b)=>Date.parse(b.start)-Date.parse(a.start))
}
