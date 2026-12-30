import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {receipt} from './thermal';
import type {ShiftPtsSaleDto} from '../api/stationShifts.api';
import type {Section} from './reconciliationExport';
import {catStamp,catTime} from '../../reports/liveRows';
import {sum} from './cashSheet';
const fmt=(v:number)=>Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'-';
const date=(s:string)=>catStamp(catTime(s)).slice(0,10).split('-').reverse().join('/');
const time=(s:string)=>catStamp(catTime(s)).slice(11,16);
type Input={station:string;id:string;start:string;end?:string|null;status:string;sample:boolean;
  title:'X-READ'|'Z-READ'|'RECONCILED Z-READ'|'SHIFT RECONCILIATION';
  transactions:number;total:number;tx?:ShiftPtsSaleDto[];operations:Section[];
  stock:[string,number|undefined][];payments?:number[];cashier?:string;metered?:number|null;notes?:string};
export function shiftSlip(d:Input){
  const prefix={'X-READ':'XR','Z-READ':'ZR','RECONCILED Z-READ':'RZ','SHIFT RECONCILIATION':'SR'}[d.title];
  const {section,pair,slip,line}=receipt(d.station,d.title,prefix,d.sample);
  pair('Date',date(d.start));pair('Shift',d.id.toUpperCase());
  if(d.cashier)pair('Cashier',d.cashier);
  pair('Opened',time(d.start));
  if(d.end)pair('Closed',(date(d.end)===date(d.start)?'':date(d.end)+' ')+time(d.end));
  pair('Report time',time(new Date().toISOString()));pair('Status',d.status.toUpperCase());
  section('Fuel sales');
  const groups=new Map<string,{product:string;litres:number;amount:number}>();
  const methods=new Map<string,number>();
  for(const t of d.tx??[]){
    const product=t.FuelGradeName||t.fuel_grade||'Other fuel';
    const rate=t.Price??t.price;
    const key=product+(rate==null?'':` @ ${stationCurrency.symbol}`+fmt(rate));
    const row=groups.get(key)??{product,litres:0,amount:0};
    row.litres+=Number(t.Volume??t.volume);row.amount+=Number(t.Amount??t.amount);
    groups.set(key,row);
    const method=t.PaymentMethod||t.payment_method||'Unclassified';
    methods.set(method,(methods.get(method)??0)+Number(t.Amount??t.amount));
  }
  for(const [key,g] of groups){pair(key,fmt(g.litres)+' L');pair(g.product+' amount',fmt(g.amount))}
  pair('Total litres',d.metered!=null?fmt(d.metered):d.tx?fmt(sum([...groups.values()].map(g=>g.litres))):'-');
  pair('Transactions',d.transactions);pair(`TOTAL SALES ${stationCurrency.code}`,fmt(d.total));
  section(`Payments (${stationCurrency.code})`);
  for(const [m,n] of methods)pair(m,fmt(n));
  if(!methods.size)line('No payment breakdown available');
  if(d.payments){
    section(`Confirmed collections (${stationCurrency.code})`);
    d.payments.forEach((v,i)=>pair(['Cash','Card','Mobile money','Account'][i],fmt(v)));
    pair('TOTAL COUNTED',fmt(sum(d.payments)));pair('Variance',fmt(sum(d.payments)-d.total));
  }
  const [ops,closing,tests,ranks]=d.operations;
  section('Testing');
  const labelled=tests?.rows.filter(row=>row[1])??[];
  const volume=(rows:string[][])=>fmt(sum(rows.map(row=>Number(row[6].replaceAll(',','')))))+' L';
  pair('Tested',d.tx?volume(labelled):'-');
  pair('Returned',d.tx&&!labelled.some(row=>!['Yes','No'].includes(row[9]))?volume(labelled.filter(row=>row[9]==='Yes')):'-');
  for(const row of labelled)pair('#'+row[1]+' '+row[2]+' '+row[6]+' L','Returned '+row[9]);
  section(d.end?'Closing ATG':'Current ATG');
  if(!d.stock.length)line('Readings unavailable');
  for(const [label,n] of d.stock)pair(label,n==null?'-':fmt(n)+' L');
  if(d.end&&closing)pair('Manual dip (mm)',closing.rows[0][1]);
  if(ops){
    section('Shift operations');
    ops.head.forEach((label,i)=>pair(label,ops.rows[0][i]));
  }
  if(ranks){
    section(`Sales excl. tests and voids (${stationCurrency.symbol})`);
    for(const row of ranks.rows)pair(row[0]+' '+row[1],row[5]);
  }
  if(d.notes){section('Remarks');line(d.notes)}
  if(!d.end){section('Shift remains open');pair('Sales reset','NO')}
  else{section('Shift closed');pair('Status',d.status)}
  return slip;
}
