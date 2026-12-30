import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type { PtsLiveTransaction } from './api/ptsLiveReports.api';
import type { Sheet } from './fuelData';
import type { Payment } from './paymentData';
import type { Observation } from './pumpData';

export const defaults = {volume:200, amount:5000, open:'06:00', close:'22:00', price:10};
export type Rules = typeof defaults;
export function validRules(r:Rules){
  return r && [r.volume,r.amount,r.price].every(v=>Number.isFinite(v)&&v>0)
    && [r.open,r.close].every(v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v));
}

export function outside(time:string,r:Rules){
  if(r.open===r.close) return false;
  return r.open<r.close ? time<r.open || time>=r.close : time<r.open && time>=r.close;
}

type Sale = PtsLiveTransaction & {
  is_voided?:boolean; void_reason?:string; status?:string;
  is_authorized?:boolean; container_fueling?:boolean; authorization_status?:string;
};
export function reviewSales(slug:string,sales:Sale[],rules:Rules):Sheet {
  const sheet:Sheet={headers:['Time','Pump','Transaction','Attendant','Litres',`Amount (${stationCurrency.code})`,'Reason','Fuel grade'],rows:[]};
  const missing = new Set<string>();
  for(const t of sales){
    const reasons:string[]=[];
    const time=t.date_time_start || t.date_time;
    const date=new Date(time);
    const status=t.status?.toLowerCase();
    const voided=t.is_voided || status==='voided'||status==='cancelled';
    if(slug==='voided-transactions'){
      if(voided) reasons.push(t.void_reason||'Reason unavailable');
      else if(t.is_voided==null && !status) missing.add('void status');
    }else if(voided) continue;
    else if(slug==='unauthorized-fueling'){
      if(t.is_authorized===false || ['denied','unauthorized','invalid'].includes(t.authorization_status?.toLowerCase()??'')) reasons.push('Authorization invalid or denied');
      else if(t.is_authorized==null&&!t.authorization_status) missing.add('authorization');
    }else if(slug==='container-fueling'){
      if(t.container_fueling===true) reasons.push('Container detected');
      else if(t.container_fueling==null) missing.add('container detection');
    }else{
      if(slug==='suspicious-transactions'){
        if(t.volume>=rules.volume) reasons.push('High volume');
        if(t.amount>=rules.amount) reasons.push('High amount');
      }
      if(!Number.isFinite(date.getTime())) missing.add('time');
      else if(outside(date.toTimeString().slice(0,5),rules)) reasons.push('After hours');
    }
    if(reasons.length) sheet.rows.push([time,t.pump,t.transaction_no,t.attendant_name,t.volume,t.amount,reasons.join(', '),t.fuel_grade??null]);
  }
  sheet.note='PTS transactions · '+sales.length+' checked.'+(missing.size?' Incomplete coverage. Missing fields include '+[...missing].join(', ')+'.':'');
  return sheet;
}

export function duplicatePayments(payments:Payment[],day:string):Sheet {
  const groups=new Map<string,Set<string>>();
  for(const p of payments){
    if(p.date.slice(0,10)!==day||p.status!=='Completed') continue;
    for(const part of p.parts){
      const ref=part.settlementRef?.trim().toUpperCase();
      if(!ref) continue;
      const key=JSON.stringify([part.method,part.provider?.trim().toUpperCase()||'',ref]);
      if(!groups.has(key)) groups.set(key,new Set());
      groups.get(key)!.add(p.ref);
    }
  }
  return {headers:['Method','Provider','Settlement reference','Payment references'],rows:
    [...groups].filter(([,refs])=>refs.size>1).map(([key,refs])=>[...JSON.parse(key),[...refs].join(', ')]),
    note:'Completed local payments sharing a settlement reference for the same method and provider. Review batch settlements before taking action.'};
}

export function offlineSheet(log:Observation[]):Sheet {
  const events=log.filter(e=>e.pump===null).sort((a,b)=>a.start-b.start);
  const result:Sheet={headers:['First observed','Last observed','Connection','Reconnected','Sync status'],rows:[],
    note:'Local WebSocket observations for this date. Reconnection alone does not confirm synchronization.'};
  const clock=(n:number)=>new Date(n).toLocaleTimeString('en-GB');
  for(const [i,e] of events.entries()){
    if(!['error','disconnected','reconnecting','offline'].includes(e.status)) continue;
    const next=events.slice(i+1).find(v=>v.status==='connected');
    result.rows.push([clock(e.start),clock(e.end),e.status,next?clock(next.start):null,'Unknown']);
  }
  return result;
}

export function abnormalLoss(sheet:Sheet):Sheet {
  const loss=sheet.headers.indexOf('Loss (L)');
  const status=sheet.headers.indexOf('Status');
  return {...sheet,rows:sheet.rows.filter(row=>Number(row[loss])>0 && row[status]!=='Normal'),
    note:'Losses above the station tolerance and losses without a rating. '+(sheet.note??'')};
}

export function importEvents(raw:string,station:string,day:string,slug:string):Sheet {
  const data=JSON.parse(raw);
  if(!station||data.station!==station||data.day!==day||data.report!==slug||!Array.isArray(data.events))
    throw new Error('Check station, day and report.');
  const rows=data.events.map((event:Record<string,unknown>)=>{
    const fields=['time','user','reference','details'].map(key=>event[key]);
    if(!fields.every(v=>typeof v==='string' && v.trim() && !/^[=+@-]/.test(v.trim()))||
      !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(String(event.time))) throw new Error('Invalid event.');
    return fields;
  });
  return {headers:['Time','User','Reference','Details'],rows,note:'Imported events · Unverified file supplied for this report.'};
}
