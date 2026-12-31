import {compare,type Receipt} from '../fuelDeliveries/delivery'
import {active,roundL,type DipRecord,type Vessel} from './engine'
import type {GridData} from '@/components/common/gridFiles'

type Closing={id:string;number:number;grade:string;version?:number;openingVersion?:number;opening?:number;stock?:number;
  litres:number;dip:number;manualDip?:number;manualLitres?:number;atgLitres?:number;variance?:number;time:string;remarks:string;sold?:number}
export type Register={tanks:Vessel[];detected?:Vessel[];dips:DipRecord[];
  shifts:{id:string;start_datetime:string;end_datetime:string;reader:string;tanks:Closing[]}[]
  deliveries:{reference:string;operator:string;remarks:string;receipts:Receipt[]}[]}
export const titles=['Tank Strapping Table Report','Tank Calibration History Report','Manual Tank Dip Report',
 'Manual Dip vs ATG Variance Report','Shift Opening and Closing Tank Dip Report',
 'Fuel Delivery Before and After Dip Report','Tank Stock Reconciliation Report']
export const fmt=(v?:number)=>v==null?'—':v.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:3})
export const stamp=(v?:number|string)=>v?new Date(v).toLocaleString('en-GB'):'—'
const version=(n?:number)=>n?'V'+n:'—'
export function report(data:Register,index:number,id:string):GridData{
  const match=(t:{id:string})=>!id||id===t.id
  const tanks=data.tanks.filter(match)
  if(index===0)return {headers:['Tank','Product','Chart','Effective','Dip (mm)','Volume (L)','Interpolation'],rows:tanks.flatMap(t=>{
    const v=active(t)
    return v?v.curve.map(([x,y])=>[t.number,t.grade,version(v.version),v.effective,x,y,v.interpolate?'Yes':'No']):[]
  })}
  if(index===1)return {headers:['Tank','Product','Version','Status','Calibrated','Effective','Company','Certificate','Created by','Created','Approved','Activated','Archived'],
    rows:tanks.flatMap(t=>t.versions.map(v=>[t.number,v.grade,version(v.version),v.status,v.date,v.effective,v.company,v.reference,v.author,stamp(v.created),v.approved||'',v.activated||'',v.archived||'']))}
  if(index===2||index===3)return {headers:['Reference','Time','Tank','Product','Chart','Dip (mm)','Dip (L)','ATG (L)','Variance (L)','Tolerance (L)','ATG time','Water (mm)','Reason','Employee','Remarks','Approval'],
    rows:data.dips.filter(match).map(d=>[d.ref,stamp(d.time),d.number,d.grade,version(d.version),d.mm,d.litres,d.atg??null,d.variance??null,d.tolerance,stamp(d.atgAt),d.water??null,d.reason,d.by,d.remarks,d.approval||''])}
  const receipts=data.deliveries.flatMap(d=>d.receipts.filter(r=>match(r.tank)&&r.manualAfter).map(r=>({d,r,v:compare(r)})))
  if(index===5)return {headers:['Delivery','Tank','Product','Chart','Before','Dip (mm)','Opening (L)','ATG (L)','After','Dip (mm)','Closing (L)','ATG (L)','Sold (L)','Other in (L)','Received (L)','Expected (L)','Variance (L)','Variance %','Remarks'],
    rows:receipts.map(({d,r,v})=>[d.reference,r.tank.number,r.tank.grade,version(r.tank.version),stamp(r.manualBefore.at),r.manualBefore.mm,r.manualBefore.litres,r.before.litres,
      stamp(r.manualAfter!.at),r.manualAfter!.mm,r.manualAfter!.litres,r.after?.litres??null,r.sold??null,r.movement??null,v?.dip??null,r.expected,v?.variance??null,v?.percent??null,d.remarks||''])}
  const shifts=data.shifts.flatMap(s=>s.tanks.filter(match).map(t=>({s,t})))
  if(index===4)return {headers:['Shift','Tank','Product','Opened','Chart in','Opening (mm)','Opening (L)','Closed','Chart out','Closing (mm)','Closing (L)','ATG (L)','Variance (L)','Reading time','Employee','Remarks'],
    rows:shifts.map(({s,t})=>[s.id,t.number,t.grade,stamp(s.start_datetime),version(t.openingVersion),t.opening??null,t.stock??null,stamp(s.end_datetime),version(t.version),
      t.manualDip??t.dip,t.manualLitres??t.litres,t.atgLitres??null,t.variance??null,stamp(t.time),s.reader,t.remarks])}
  return {headers:['Shift','Closed','Tank','Product','Opening (L)','Received (L)','Other in (L)','Sold (L)','Expected (L)','Closing (L)','Stock variance (L)','Chart'],
    rows:shifts.map(({s,t})=>{
      const lines=receipts.filter(({r})=>r.tank.id===t.id&&r.manualAfter!.at>=Date.parse(s.start_datetime)&&r.manualAfter!.at<Date.parse(s.end_datetime))
      const received=roundL(lines.reduce((sum,{v})=>sum+(v?.dip??0),0))
      const other=roundL(lines.reduce((sum,{r})=>sum+(r.movement??0),0))
      const expected=t.stock==null||t.sold==null?null:roundL(t.stock+received+other-t.sold)
      return [s.id,stamp(s.end_datetime),t.number,t.grade,t.stock??null,received,other,t.sold??null,expected,t.litres,expected==null?null:roundL(t.litres-expected),version(t.version)]
    })}
}
