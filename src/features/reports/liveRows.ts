import type { PtsLiveTransaction } from './api/ptsLiveReports.api';
import type { Pump } from '@/types/pumps';

type RecordFields=PtsLiveTransaction & {
  status?:string; is_voided?:boolean; is_cancelled?:boolean; payment_method?:string;
  vehicle_number?:string; vehicle_plate?:string; driver_name?:string; ticket_no?:string;
  customer_name?:string; customer_type?:string; vehicle_type?:string; ticket_status?:string;
};
export type LiveRow={
  time:string; ticket:string; pump:string; nozzle:string; fuel:string; attendant:string; vehicle:string;
  volume:number|null; price:number|null; amount:number|null; payment:string; status:string;
  driver:string; customer:string; customerType:string; vehicleType:string; ticketStatus:string; tag:string;
};
export type Choice='pump'|'nozzle'|'fuel'|'attendant'|'payment'|'status'|'customerType'|'vehicleType'|'driver'|'ticketStatus';
export type Criteria=Partial<Record<Choice|'minVolume'|'maxVolume'|'minAmount'|'maxAmount',string>>;
function state(t:RecordFields){
  if(t.is_voided||t.is_cancelled||/void|cancel/i.test(t.status??''))return 'Voided / Cancelled';
  if(/dispensing|fueling|filling|in.progress/i.test(t.status??''))return 'Dispensing';
  return t.status&&!/complete|closed|finished/i.test(t.status)?t.status:'Completed';
}
export function liveRows(records:RecordFields[],pumps:Pump[],start:number,end:number){
  const sales=records.filter(t=>catTime(t.date_time)>=start&&catTime(t.date_time)<=end);
  const rows:LiveRow[]=sales.map(t=>({
    time:t.date_time,ticket:String(t.ticket_no??t.transaction_no??''),pump:String(t.pump),nozzle:String(t.nozzle??''),
    fuel:t.fuel_grade||'',attendant:t.attendant_name||t.attendant_id||'',vehicle:t.vehicle_plate||t.vehicle_number||'',
    volume:t.volume,price:t.price,amount:t.amount,payment:t.payment_method||(t.is_paid===true?'Paid':t.is_paid===false?'Unpaid':''),
    status:state(t),driver:t.driver_name||'',customer:t.customer_name||'',customerType:t.customer_type||'',
    vehicleType:t.vehicle_type||'',ticketStatus:t.ticket_status||'',tag:t.tag||'',
  }));
  for(const pump of pumps){
    const tx=pump.currentTransaction;
    if(pump.status!=='fueling'||!tx)continue;
    const time=catTime(tx.startTime);
    if(Number.isFinite(time)&&(time<start||time>end))continue;
    const index=sales.findIndex(t=>Number(t.pump)===pump.number&&(
      tx.transactionNumber?String(t.transaction_no)===tx.transactionNumber:
      Number.isFinite(time)&&catTime(t.date_time_start)===time));
    const prev=rows[index];
    if(prev&&prev.status!=='Dispensing')continue;
    const row:LiveRow={
      time:tx.startTime||prev?.time||'',ticket:prev?.ticket||tx.transactionNumber||'',pump:String(pump.number),
      nozzle:String(tx.nozzle??prev?.nozzle??''),fuel:tx.fuelType||prev?.fuel||'',attendant:tx.attendant||prev?.attendant||'',
      vehicle:tx.vehicle||prev?.vehicle||'',volume:tx.volume,amount:tx.amount,price:tx.price??prev?.price??null,
      payment:prev?.payment||'',status:'Dispensing',tag:tx.tag||prev?.tag||'',driver:prev?.driver||'',
      customer:prev?.customer||'',customerType:prev?.customerType||'',vehicleType:prev?.vehicleType||'',ticketStatus:prev?.ticketStatus||'',
    };
    if(prev)rows[index]=row;
    else rows.push(row);
  }
  return rows;
}

export function matches(row:LiveRow,filters:Criteria,search:string){
  if(search&&![row.ticket,row.attendant,row.vehicle,row.driver,row.tag,row.customer].some(v=>v.toLowerCase().includes(search.trim().toLowerCase())))return false;
  return Object.entries(filters).every(([key,value])=>{
    if(!value)return true;
    if(key.startsWith('min')||key.startsWith('max')){
      const n=key.endsWith('Volume')?row.volume:row.amount;
      return n!=null&&(key.startsWith('min')?n>=Number(value):n<=Number(value));
    }
    return row[key as Choice]===value;
  });
}

/** Both selected minutes are inclusive in the station's local time. */
export function customWindow(period:{from:string;to:string}){
  return {from:period.from+':00',to:period.to+':59'};
}

// Station timestamps without an offset are in Central Africa Time.
export function catTime(value:string){
  if(!value)return NaN;
  const iso=value.trim().replace(' ','T');
  return Date.parse(/(Z|[+-]\d{2}:?\d{2})$/i.test(iso)?iso:iso+'+02:00');
}

export function catStamp(time:number){
  return Number.isFinite(time)?new Date(time+7200000).toISOString().slice(0,19):'';
}

export function presetDates(label:string,today:string){
  const day=new Date(today+'T00:00:00Z');
  const ago=(n:number)=>new Date(day.getTime()-86400000*n).toISOString().slice(0,10);
  const first=today.slice(0,8)+'01';
  const last=ago(day.getUTCDate());
  switch(label){
    case 'Yesterday': return {from:ago(1),to:ago(1)};
    case 'This Week': return {from:ago((day.getUTCDay()+6)%7),to:today};
    case 'Last 7 Days': return {from:ago(6),to:today};
    case 'Last 30 Days': return {from:ago(29),to:today};
    case 'This Month': return {from:first,to:today};
    case 'Last Month': return {from:last.slice(0,8)+'01',to:last};
    default: return {from:today,to:today};
  }
}
