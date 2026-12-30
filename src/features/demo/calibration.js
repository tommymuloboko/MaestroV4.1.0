import {legacy,revise,recordDip} from '../calibration/engine'
import {getLocalDayKey} from '../../lib/utils/dayKey'
import {stationName} from './training'
function check(ok,message){if(!ok)throw Error(message)}
export function vessels(d,tanks){
 return tanks.map(t=>{
  const tank={...t,grade:t.name,gauge:{mm:t.mm,litres:t.litres,temperature:23,water:0,at:Date.now()}}
  const seed=legacy(tank,d.curves?.[t.id]||[[0,0],[tank.height,tank.capacity]],t.mm)
  return {...tank,versions:d.charts?.[t.id]||[{...seed,reference:'Simulated chart',tolerance:20}]}
 })
}
export function calibration(d,list,action,b,grants){
 const by=(d.staff.find(e=>e.id===d.operator)||d.staff[0]).name,time=new Date().toISOString()
 const can=k=>grants.includes(k)
 const charts=can('tanks.charts')
 const dips=d.dips??=[]
 if(!action){
  check(charts||can('tanks.recordDip')||can('tanks.approveVariance')||can('shifts.open')||can('shifts.close')||can('shifts.reconcile'),'Access denied.')
  return {tanks:list.map(t=>({...t,versions:t.versions.filter(v=>charts||v.status==='Active').map(({pdf,...v})=>v)})),
   dips:charts||can('tanks.recordDip')||can('tanks.approveVariance')?dips:[],
   shifts:charts?d.history.map(h=>({...h,tanks:h.snapshot.tanks,reader:h.snapshot.reader})):[],
   deliveries:charts?(d.deliveries||[]).map(h=>({...h,reference:h.form.reference})):[]}
 }
 const t=list.find(t=>t.id===b.id)
 const log=target=>d.logs.unshift({time,actor:by,station:stationName,action:'Calibration · '+action,target,result:'Saved'})
 if(action==='variance'){
  const entry=dips.find(r=>r.ref===b.ref)
  check(can('tanks.approveVariance')&&entry&&!entry.approval&&Math.abs(entry.variance)>entry.tolerance,'Check pending variance.')
  entry.approval=by+' · '+time;log(b.ref);return entry
 }
 check(t,'Unknown tank.')
 if(action==='dip'){
  check(can('tanks.recordDip'),'Access denied.')
  const entry=recordDip(t,b,by,time,'DIP-'+crypto.randomUUID().slice(0,12).toUpperCase())
  dips.unshift(entry);log(entry.ref);return entry
 }
 if(action==='certificate'){
  const v=t.versions.find(v=>v.version===b.version)
  check(charts&&v?.pdf,'Certificate unavailable.')
  return {filename:v.filename,pdf:v.pdf}
 }
 check(['save','approve','archive','activate'].includes(action),'Unknown action.')
 const v=revise(t,action,b,by,time,getLocalDayKey(new Date()),can)
 if(v.status==='Active'){
  d.capacities??={}
  d.capacities[t.id]=t.capacity
 }
 ;(d.charts??={})[t.id]=t.versions
 log('Tank '+t.number+' V'+v.version+' '+v.status)
 return {version:v.version,status:v.status}
}
