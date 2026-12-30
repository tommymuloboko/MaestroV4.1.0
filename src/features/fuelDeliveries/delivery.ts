// Shared by the register and station. Sensor readings and audit times come from the station.
import {lookup,type Calibrated} from '../calibration/engine'
export type Dip={mm:string;litres:string;water?:string;movement?:string;version?:number}
export type Gauge={mm:number;litres:number;at:number;version?:number;temperature?:number;water?:number}
export type Tank=Calibrated & {id:string;number:number;grade:string;capacity:number;curve?:number[][];gauge?:Gauge}
export type Compartment={grade:string;expected:string;density:string;temperature:string;water:string;tank:string}
export type Draft={
  reference:string;supplier:string;note:string;scheduled:string;truck:string;driver:string;registration:string
  capacity:string;remarks:string;loads:Compartment[];opening:Record<string,Dip>
}
export type Receipt={unallocated?:boolean;sold?:number;movement?:number;readyAt?:number;comparison?:ReturnType<typeof compare>;tank:Tank;expected:number;before:Gauge;manualBefore:Gauge;after?:Gauge;manualAfter?:Gauge}
export type Delivery={
  id:string;form:Draft;receipts:Receipt[];started:number;operator:string;finished?:number;finishedBy?:string
  closed?:number;closedBy?:string;remarks?:string
}
export type Register={tanks:Tank[];active:Delivery|null;history:Delivery[];blocked:string;serverTime:number}
export const compartment=():Compartment=>({grade:'',expected:'',density:'',temperature:'',water:'',tank:''})
export const blank=():Draft=>({reference:'',supplier:'',note:'',scheduled:'',truck:'',driver:'',registration:'',
  capacity:'',remarks:'',loads:[compartment()],opening:{}})
export const round=(n:number)=>Math.round(n*1000)/1000
export const sum=(loads:Compartment[])=>round(loads.reduce((v,line)=>v+Number(line.expected),0))
const number=(s:unknown)=>typeof s==='string'&&/^-?\d{1,8}(\.\d{1,3})?$/.test(s)?Number(s):NaN
const text=(s:unknown)=>typeof s==='string'&&s.trim().length>0&&s.length<=120

export function qualityIssue(form:Draft){
  if(!form||!Array.isArray(form.loads)||!form.loads.length||form.loads.length>30)return 'Enter 1 to 30 compartments.'
  for(const [i,c] of form.loads.entries()){
    const prefix='Compartment '+(i+1)+' · '
    if(!c||!text(c.grade)||!(number(c.expected)>0))return prefix+'Select a product and enter the expected litres.'
    if(!(number(c.density)>0)||!Number.isFinite(number(c.temperature)))return prefix+'Enter density and temperature.'
    if(c.water!=='Clear')return prefix+(c.water==='Detected'?'Water detected. Offloading is blocked.':'Record the water test.')
  }
  return ''
}
export function detailsIssue(f:Draft){
  if(![f.reference,f.supplier,f.truck,f.driver,f.registration].every(text)||
    !text(f.scheduled)||!Number.isFinite(Date.parse(f.scheduled)))return 'Complete the delivery and transport details.'
  if(typeof f.note!=='string'||f.note.length>120||typeof f.remarks!=='string'||f.remarks.length>1000)return 'Check the delivery note and remarks.'
  if(f.capacity!==''&&!(number(f.capacity)>=sum(f.loads)))return 'The load exceeds the entered tanker capacity.'
  return ''
}

export function manual(t:Tank,dip:Dip|undefined,at:number):Gauge|undefined{
  if(!dip||!(number(dip.mm)>=0))return
  if(!t.version||dip.version!=null&&dip.version!==t.version)return
  const mm=number(dip.mm),result=lookup(t,mm)
  const water=dip.water?number(dip.water):undefined
  if(!result||water!=null&&!(water>=0&&water<=mm))return
  return {mm,litres:result.litres,at,water,version:t.version}
}
export function dipIssue(f:Draft,tanks:Tank[]){
  if(!f.opening||typeof f.opening!=='object'||Array.isArray(f.opening))return 'Enter opening manual dips.'
  const selected=tanks.filter(t=>Object.hasOwn(f.opening,t.id))
  if(!selected.length||selected.length!==Object.keys(f.opening).length)return 'Select the receiving tanks and record opening manual dips.'
  for(const t of selected)if(!manual(t,f.opening[t.id],0))return 'Check the opening dip and calibrated litres for tank '+t.number+'.'
  for(const load of f.loads)if(!selected.some(t=>t.grade===load.grade))return 'Select a tank for '+load.grade+'.'
  return ''
}
export function allocationIssue(f:Draft,tanks:Tank[]){
  if(f.loads.some(l=>!tanks.some(t=>l.tank===t.id&&t.grade===l.grade&&Object.hasOwn(f.opening,t.id))))return 'Allocate each compartment to a tank with the same product.'
  for(const id of Object.keys(f.opening)){
    const t=tanks.find(t=>t.id===id)
    const volume=sum(f.loads.filter(l=>l.tank===id))
    if(!t||!volume)return 'Allocate fuel to every selected tank or remove unused opening dips.'
    const opening=manual(t,f.opening[id],0)
    if(!opening||round(opening.litres+volume)>t.capacity)return 'Check available capacity in tank '+t.number+'.'
  }
  return ''
}
function requireValue<T>(value:T|undefined,message:string):T{
  if(!value)throw Object.assign(Error(message),{status:409})
  return value
}
export function startReadings(f:Draft,tanks:Tank[],now:number):Receipt[]{
  const issue=qualityIssue(f)||detailsIssue(f)||dipIssue(f,tanks)||allocationIssue(f,tanks)
  if(issue)throw Object.assign(Error(issue),{status:409})
  return tanks.filter(t=>Object.hasOwn(f.opening,t.id)).map(({gauge,...tank})=>{
    const before=requireValue(gauge,'Waiting for a fresh ATG reading for tank '+tank.number+'.')
    const expected=sum(f.loads.filter(l=>l.tank===tank.id))
    requireValue(round(before.litres+expected)<=tank.capacity,'The expected load exceeds ATG space in tank '+tank.number+'.')
    return {tank,expected,before,manualBefore:manual(tank,f.opening[tank.id],now)!}
  })
}
export function compare(r:Receipt,closing?:Gauge){
  const end=closing??r.manualAfter
  if(!r.after||!end)return
  const adjust=(r.sold??0)-(r.movement??0)
  const dip=round(end.litres-r.manualBefore.litres+adjust)
  const atg=round(r.after.litres-r.before.litres+adjust)
  const variance=round(dip-r.expected)
  return {dip,atg,variance,percent:r.expected?Number((variance/r.expected*100).toFixed(2)):null,difference:round(dip-atg),vsNote:round(atg-r.expected),
    closingMm:round(end.mm-r.after.mm),closingLitres:round(end.litres-r.after.litres)}
}
export function finishReceipt(r:Receipt,dip:Dip|undefined,now:number,remarks:string){
  requireValue(r.after&&now>=(r.readyAt??0),'Wait for settling and a fresh closing ATG reading.')
  r.manualAfter=requireValue(manual(r.tank,dip,now),'Check the closing dip and chart for tank '+r.tank.number+'.')
  r.movement=dip?.movement?number(dip.movement):0
  requireValue(Number.isFinite(r.movement),'Check other stock movements.')
  r.comparison=compare(r)!
  requireValue(remarks?.trim()||(!r.movement&&r.comparison.atg>0&&r.comparison.dip>0&&
    Math.abs(r.comparison.closingLitres)<=(r.tank.tolerance??0)&&
    Math.abs(r.manualBefore.litres-r.before.litres)<=(r.tank.tolerance??0)),
    'Explain other movements, excessive variances or non-positive receipts.')
}
