import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type { PtsLiveTransaction as Tx } from './api/ptsLiveReports.api';
import type { PumpReport } from './pumpLibrary';
import type { Cell, Sheet } from './fuelData';

export type Observation={pump:number|null,status:string,start:number,end:number};
export function observe(log:Observation[],pump:number|null,status:string,time:number) {
  const previous=log.find(e=>e.pump===pump);
  if(previous && previous.status===status && time>=previous.end && time-previous.end<=90000){
    previous.end=time;
  } else {
    if(previous && time>previous.end && time-previous.end<=90000) previous.end=time;
    log.unshift({pump,status,start:time,end:time});
  }
}
export type PumpLabel=string|{key:string;returned:'Yes'|'No'};
export const labelKey=(label:PumpLabel)=>typeof label==='string'?label:label.key;
export const transactionKey=(t:Tx)=>[t.pump,t.nozzle,t.transaction_no,t.date_time].join('/');
const round=(n:number)=>Math.round(n*1000)/1000;
const stamp=(n:number)=>new Date(n).toLocaleTimeString('en-GB');
function group<T>(rows:T[],key:(row:T)=>string){
  const groups=new Map<string,T[]>();
  for(const row of rows){
    const id=key(row);
    if(!groups.has(id)) groups.set(id,[]);
    groups.get(id)!.push(row);
  }
  return [...groups.values()];
}

export function pumpSheet(slug:PumpReport['slug'],transactions:Tx[],day:string,log:Observation[]=[],labels:string[]=[],now=Date.now(),window?:{from:string;to:string}):Sheet {
  const sorted=[...transactions].sort((a,b)=>Date.parse(a.date_time)-Date.parse(b.date_time)||a.transaction_no-b.transaction_no);
  const start=new Date(window?.from??day+'T00:00:00');
  const next=new Date(start);
  next.setDate(next.getDate()+1);
  const elapsed=Math.min(now,window?Date.parse(window.to)+1000:next.getTime())-start.getTime();
  if(slug==='pump-communication') return {
    headers:['First observed','Last observed','Source','Status'],
    rows:log.map(e=>[stamp(e.start),stamp(e.end),e.pump===null?'Station WebSocket':'Pump '+e.pump,e.status]),
    note:'Local observations of the station connection and pump status changes. Gaps over 90 seconds begin a new observation.',
  };
  if(slug==='pump-downtime') return {
    headers:['Pump','Observed (min)','Offline (min)','Fault (min)','Availability (%)'],
    rows:group(log.filter(e=>e.pump!==null),e=>String(e.pump)).map(events=>{
      const duration=(status?:string)=>events.reduce((n,e)=>n+(!status || e.status===status?e.end-e.start:0),0);
      const total=duration(), offline=duration('offline'), fault=duration('error');
      return [events[0].pump,round(total/60000),round(offline/60000),round(fault/60000),total?round((total-offline-fault)*100/total):null];
    }),
    note:'Estimated from local observations. Availability excludes offline and fault time. Gaps over 90 seconds and time without readings are excluded.',
  };
  if(slug==='pump-performance') return {
    headers:['Pump','Transactions','Volume (L)',`Amount (${stationCurrency.code})`,'Fueling (min)','Utilization (%)'],
    rows:group(sorted,t=>String(t.pump)).map(items=>{
      let active=0,until=start.getTime(),valid=true;
      for(const t of items){
        const from=Date.parse(t.date_time_start),to=Date.parse(t.date_time);
        if(!(from<=to)){valid=false;continue;}
        active+=Math.max(0,Math.min(start.getTime()+elapsed,to)-Math.max(until,from));
        until=Math.max(until,to);
      }
      return [items[0].pump,items.length,round(items.reduce((n,t)=>n+Number(t.volume),0)),
        round(items.reduce((n,t)=>n+Number(t.amount),0)),valid?round(active/60000):null,valid&&elapsed>0?round(active*100/elapsed):null];
    }),
    note:'Utilization is fueling time divided by elapsed time in the selected period. Only pumps with recorded sales are included. Missing start times leave utilization blank.',
  };
  if(slug==='pump-totalizers'||slug==='pump-reconciliation'){
    const reconcile=slug==='pump-reconciliation';
    const rows:Cell[][]=group(sorted,t=>t.pump+'/'+t.nozzle).map(items=>{
      const first=items[0],last=items[items.length-1];
      const sales=round(items.reduce((n,t)=>n+Number(t.volume),0));
      const valid=items.every((t,i)=>Number(t.total_volume)>0 && Number(t.total_volume)>=Number(t.volume)
        && (!i || Number(t.total_volume)>=Number(items[i-1].total_volume)));
      const opening=valid?round(first.total_volume-first.volume):null;
      const closing=valid?Number(last.total_volume):null;
      const movement=opening!==null && closing!==null?round(closing-opening):null;
      const id=[first.pump,first.nozzle,first.fuel_grade];
      return reconcile?[...id,movement,sales,movement===null?null:round(movement-sales)]:
        [...id,opening,closing,movement,first.date_time,last.date_time];
    });
    return {headers:['Pump','Nozzle','Grade',...(reconcile?['Movement (L)','Recorded (L)','Difference (L)']:
      ['Opening (L)','Closing (L)','Movement (L)','First sale','Last sale'])],rows,
      note:'Per nozzle, opening is inferred from the first electronic total less its sale. Closing uses the last reported total. Missing or decreasing readings leave movement blank.'};
  }
  const filtered=sorted.reverse().filter(t=>{
    if(slug==='unpaid-transactions') return t.is_paid===false && Number(t.volume)>0;
    if(slug==='unassigned-transactions') return !t.attendant_id && !t.attendant_name?.trim();
    if(slug==='pump-tests'||slug==='manual-transactions') return labels.includes(transactionKey(t));
    return true;
  });
  return {headers:['Time','Transaction','Pump','Nozzle','Grade','Attendant','Litres','Price',`Amount (${stationCurrency.code})`,'Payment'],
    rows:filtered.map(t=>[t.date_time,String(t.transaction_no),t.pump,t.nozzle,t.fuel_grade,t.attendant_name||t.attendant_id||null,
      t.volume,t.price,t.amount,t.is_paid===true?'Paid':t.is_paid===false?'Unpaid':'Unknown'])};
}
