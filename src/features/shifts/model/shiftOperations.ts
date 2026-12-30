import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type {ShiftPtsSaleDto} from '../api/stationShifts.api';
import type {Item} from '../components/Handover';
import type {Section} from './reconciliationExport';
import {groupSales,sum} from './cashSheet';
import {catTime,catStamp} from '../../reports/liveRows';
import {labelKey,type PumpLabel} from '../../reports/pumpData';

export type PumpState={number:number;status:string};
export type Tank=Pick<Item['snapshot']['tanks'][number],'number'|'source'|'dip'|'manualDip'|'grade'|'stock'|'water'|'atgLitres'>&{litres?:number};
type Sale=ShiftPtsSaleDto & {is_voided?:boolean;IsVoided?:boolean;is_cancelled?:boolean;status?:string;Status?:string;is_paid?:boolean};
type Input={station:string;id:string;start:string;end?:string|null;sales?:Sale[];tanks?:Tank[];
  attendants?:Item['snapshot']['attendants'];sheet?:Record<string,string>;pumps?:PumpState[];offload?:number|null};
const fmt=(n?:number|null)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const voided=(t:Sale)=>!!(t.is_voided||t.IsVoided||t.is_cancelled||/^(void(ed)?|cancell?ed)$/i.test(t.status??t.Status??''));
export const pumpKey=(station:string,id:string,start:string)=>['closing-pumps',station,id,start].join(':');
export function rankSales<T extends {sales:number;name:string}>(people:T[]){
  const sorted=[...people].sort((a,b)=>b.sales-a.sales||a.name.localeCompare(b.name));
  const identified=(name:string)=>!['Unassigned','Unidentified'].includes(name);
  const values=[...new Set(sorted.filter(p=>identified(p.name)&&p.sales>0).map(p=>p.sales))];
  return sorted.map(p=>{
    const rank=!identified(p.name)?-1:values.indexOf(p.sales);
    return {...p,medal:rank<0?'—':['Gold','Silver','Bronze'][rank]??String(rank+1)};
  });
}
export function delivered(rows:{endTime:string;volumeDelivered:number}[],start:string,end:string){
  const matches=rows.filter(d=>catTime(d.endTime)>=catTime(start)&&catTime(d.endTime)<catTime(end));
  return matches.every(d=>Number.isFinite(d.volumeDelivered))?sum(matches.map(d=>d.volumeDelivered)):null;
}
function read<T>(key:string,fallback:T):T{
  try{return JSON.parse(localStorage.getItem(key)??'null')??fallback}catch{return fallback}
}
export function buildOperations(input:Input){
  const {station,id,start,end,tanks=[],sheet={},sales}=input;
  const states=input.pumps??(end?read<PumpState[]>(pumpKey(station,id,start),[]):[]);
  const pumpList=(online:boolean)=>{
    if(!states.length)return '—';
    const matches=states.filter(p=>!['offline','error'].includes(p.status)===online);
    return matches.length?matches.length+' ('+matches.map(p=>'P'+p.number).join(', ')+')':'0';
  };
  const labels=new Map<string,string>();
  const days=new Set((sales??[]).map(t=>catStamp(catTime(t.DateTime??t.date_time??start)).slice(0,10)));
  for(const day of days){
    for(const label of read<PumpLabel[]>('maestro_pump-tests_'+station+'_'+day,[])){
      labels.set(labelKey(label),typeof label==='string'?'—':label.returned);
    }
  }
  const tests:string[][]=[];
  const commercial=(sales??[]).filter(t=>{
    const pump=t.Pump??t.pump,tx=t.Transaction??t.transaction_no,time=t.date_time??t.DateTime??'';
    const key=[pump,t.Nozzle??t.nozzle,tx,time].join('/');
    if(!labels.has(key))return !voided(t);
    tests.push([catStamp(catTime(time)).replace('T',' '),String(tx),'P'+pump,String(t.Nozzle??t.nozzle??'—'),t.FuelGradeName??t.fuel_grade??'—',
      t.attendant_name??t.AttendantName??'—',fmt(t.Volume??t.volume),fmt(t.Price??t.price),fmt(t.Amount??t.amount),labels.get(key)!]);
    return false;
  });
  const paid=commercial.filter(t=>(t.IsPaid??t.is_paid)===true&&!/account|credit|debtor/i.test(t.PaymentMethod??t.payment_method??''));
  const received=sales&&commercial.every(t=>(t.IsPaid??t.is_paid)!=null&&(t.Amount??t.amount)!=null)?sum(paid.map(t=>Number(t.Amount??t.amount))):null;
  const movements=read<{movements:{kind:string;amount:number}[]}>('maestro_report_cash_'+station+'_'+id,{movements:[]}).movements??[];
  const withdrawals=movements.filter(m=>m.kind==='Withdrawn');
  const receipts=movements.filter(m=>m.kind==='Received');
  const expenses=Object.entries(sheet).filter(([key])=>/^a:.+:4$/.test(key)).map(([,v])=>Number(v));
  const payouts=sum([...expenses,...withdrawals.map(m=>m.amount)]);
  const voids=sales?.filter(voided).length;
  const voidCount=sales&&sales.every(t=>voided(t)||t.is_voided!=null||t.IsVoided!=null||t.status||t.Status)?String(voids):(voids?voids+'+':'—');
  const atg=tanks.length&&tanks.every(t=>t.source==='ATG'&&t.litres!=null)?sum(tanks.map(t=>t.atgLitres??t.litres!)):null;
  const dips=tanks.map(t=>'T'+t.number+' '+fmt(t.source==='Manual'?t.dip:t.manualDip)).join(' / ');
  const result:Section[]=[
    {name:'Shift operations',head:[end?'Online pumps at close':'Online pumps now',end?'Offline pumps at close':'Offline pumps now','Fuel offloaded (L)','Voids',`Payments received (${stationCurrency.symbol})`,`Payouts (${stationCurrency.symbol})`],
      rows:[[pumpList(true),pumpList(false),fmt(input.offload),voidCount,fmt(received),fmt(payouts)]]},
    {name:'Closing readings',head:['Closing ATG stock (L)','Closing manual dip (mm)',`Expenses (${stationCurrency.symbol})`,`Withdrawals (${stationCurrency.symbol})`,`Local receipts (${stationCurrency.symbol})`],
      rows:[[end?fmt(atg):'Pending',end?dips||'—':'Pending',fmt(sum(expenses)),fmt(sum(withdrawals.map(m=>m.amount))),fmt(sum(receipts.map(m=>m.amount)))]]},
    {name:'Pump Test Report',head:['Time','Transaction','Pump','Nozzle','Grade','Attendant','Litres','Price',`Amount (${stationCurrency.symbol})`,'Returned to the Tank?'],
      rows:tests.length?tests:[[sales?'No labelled tests':'Unavailable',...Array(9).fill('')]]}
  ];
  const ranked=rankSales(groupSales(commercial,input.attendants??[]));
  if(ranked.length)result.push({name:'Sales excl. tests and voids',head:['Rank','Attendant','Pumps','Transactions','Litres',`Sales (${stationCurrency.symbol})`],
    rows:ranked.map(p=>[p.medal,p.name,[...p.pumps].join(', '),String(p.count),fmt(p.volume),fmt(p.sales)])});
  return {sections:result,ranked};
}

export const operationSections=(input:Input)=>buildOperations(input).sections;
