import {getLocalDayKey} from '@/lib/utils/dayKey'
import type {Item} from '../shifts/components/Handover'
import type {StationShiftDto,ShiftSummaryDto} from '../shifts/api/stationShifts.api'

export type Counts=Record<string,number>
export type Deposit={
 id:string; shift_number:string; shift_date:string; bank:string; reference:string; depositedBy:string
 recorded_at:string; amount:number; status:string; shiftIds?:string[]; station?:string; currency?:string
}
export type Shift={
 id:string; number:string; start:string; end:string; manager:string; status:'closed'|'reconciled'
 sales:number; cash:number|null; card:number|null; mobile:number|null; account:number|null
 expected:number|null; counted:number|null; deposit?:Deposit
}
export type Filters={from:string;to:string;station:string;status:string}
export type Denomination={label:string;value:number;type:string}
export const localDate=(iso:string)=>getLocalDayKey(new Date(iso))
export const round=(n:number)=>Math.round(n*100)/100
export const amount=(n:number|null)=>n==null?'—':n.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
export const signed=(n:number|null)=>(n!=null&&n>0?'+':'')+amount(n)
export const variance=(s:Shift)=>s.counted==null||s.expected==null?null:round(s.counted-s.expected)
export function stage(s:Shift){
 if(s.deposit)return 'prepared'
 if(s.expected==null)return 'unreconciled'
 if(s.counted==null)return 'uncounted'
 return variance(s)===0?'ready':'variance'
}
export function filterShifts(rows:Shift[],filters:Filters,station:string){
 return rows.filter(s=>{
  const day=localDate(s.start)
  return (!filters.station||filters.station===station)&&day>=filters.from&&day<=filters.to&&
    (filters.status==='completed'||filters.status===s.status||stage(s)===filters.status)
 })
}
export function totals(rows:Shift[]){
 const sum=(key:'sales'|'expected'|'counted')=>round(rows.reduce((n,r)=>n+(r[key]??0),0))
 const expected=rows.every(r=>r.expected!=null)?sum('expected'):null
 const counted=rows.every(r=>r.counted!=null)?sum('counted'):null
 return {sales:sum('sales'),expected,counted,variance:expected==null||counted==null?null:round(counted-expected)}
}
export const maxQuantity=9999999
export function count(faces:Denomination[],counts:Counts){
 let notes=0,coins=0
 for(const d of faces){
  const qty=counts[d.label]??0
  if(!Number.isSafeInteger(qty)||qty<0||qty>maxQuantity)throw Error('Check the denomination quantities.')
  const value=Math.round(d.value*100)*qty
  if(d.type==='note')notes+=value
  else coins+=value
 }
 return {notes:notes/100,coins:coins/100,total:(notes+coins)/100}
}

// Keep the original four practice records and their storage IDs in Demo only.
export function examples():Shift[]{
 return [
  ['02','001','Tommy Banda',28450,5200,3100,2800,17350,'reconciled'],
  ['02','002','Jerry Mwale',22100,4400,2600,1800,13250,'closed'],
  ['01','001','Debo Phiri',31200,6100,3900,3500,17800,'reconciled'],
  ['01','002','Grace Tembo',19800,3900,2200,1600,12100,'closed']
 ].map(row=>{
  const [day,no,manager,sales,card,mobile,account,counted,status]=row as [string,string,string,number,number,number,number,number,Shift['status']]
  const date='2026-05-'+day,cash=sales-card-mobile-account
  return {id:'shft-202605'+day+'-'+no,number:'FT-202605'+day+'-'+no.slice(1),start:date+(no==='001'?'T06:00:00':'T14:00:00'),
   end:date+(no==='001'?'T14:00:00':'T22:00:00'),manager,status,sales,card,mobile,account,cash,expected:cash,counted}
 })
}
export function fromStation(s:StationShiftDto,number:string,manager:string,h?:Item,summary?:ShiftSummaryDto):Shift{
 const rec=h?.reconciliation
 const paid=summary?.cashup_per_pump?.length?summary.grand_totals:undefined
 const sales=Number(h?.snapshot.total??summary?.grand_totals.total_pts)
 if(!Number.isFinite(sales)||s.status==='open'||!s.end_datetime)throw Error('Completed shift totals unavailable.')
 const card=rec?.card??paid?.total_card??null,mobile=rec?.mobile??paid?.total_mobile??null,account=rec?.account??paid?.total_debtor??null
 const expected=card!=null&&mobile!=null&&account!=null?round(sales-card-mobile-account):null
 return {id:s.id,number,start:s.start_datetime,end:s.end_datetime,status:rec?'reconciled':s.status,
  manager:h?.snapshot.shift.cashier||manager,sales,card,mobile,account,cash:rec?.cash??paid?.total_cash??null,
  expected,counted:rec?.cash??paid?.total_cash??null,deposit:h?.deposit??undefined}
}

const depositKey='maestro_banking_deposits'
const countKey=(id:string)=>'maestro_banking_count_'+id
export function readCount(id:string):Counts|undefined{
 const raw=localStorage.getItem(countKey(id))
 return raw?JSON.parse(raw).counts:undefined
}
export function saveCount(id:string,counts:Counts,faces:Denomination[]){
 localStorage.setItem(countKey(id),JSON.stringify({counts,total:count(faces,counts).total,saved_at:new Date().toISOString()}))
}
export function deposits():Deposit[]{
 const records=JSON.parse(localStorage.getItem(depositKey)??'[]')
 if(!Array.isArray(records))throw Error('Unable to read existing deposits.')
 return records
}
export function deposited(row:Shift,list:Deposit[],station:string){
 return row.deposit||list.find(d=>d.station===station?d.shiftIds?.includes(row.id):
   !d.station&&row.id.startsWith('shft-')&&d.shift_number===row.id.replace('shft-','SFT-'))
}
export function recordDeposit(record:Deposit,rows:Shift[]){
 const list=deposits()
 if(!record.station||!rows.length||rows.some(r=>deposited(r,list,record.station!)))throw Error('This shift already has a deposit. Refresh the shift list.')
 if(list.some(r=>r.station===record.station&&r.reference.toLowerCase()===record.reference.toLowerCase()))throw Error('Use a different deposit reference.')
 if(record.amount<=0||totals(rows).counted!==record.amount)throw Error('Recheck the cash count.')
 localStorage.setItem(depositKey,JSON.stringify([record,...list]))
}
