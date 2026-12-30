import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type { PtsLiveTransaction } from './api/ptsLiveReports.api';
import type { PriceChangeLog } from '@/features/forecourt/api/forecourt.types';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import type { FuelReport } from './fuelLibrary';

export type Range = {from:string; to:string; start?:string; end?:string};
export type Interval = 'Daily'|'Weekly'|'Monthly'|'Annual';
export type Cell = string | number | null;
export type Sheet = {headers:string[]; rows:Cell[][]; note?:string; chart?:{label:string;values:[string,number][]}};
export const shiftDay = (day:string, delta:number) => {
  const date = new Date(day+'T12:00:00');
  date.setDate(date.getDate()+delta);
  return getLocalDayKey(date);
};
export const bounds = ({from,to,start='00:00',end='23:59'}:Range) => ({from:from+'T'+start+':00',to:to+'T'+end+':59'});
export function inPeriod(value:string|Date,range:Range) {
  const period=bounds(range);
  const time=new Date(value).getTime();
  return time>=Date.parse(period.from) && time<Date.parse(period.to)+1000;
}
export function periodDays(range:Range) {
  const days:string[]=[];
  for(let day=range.from;day<=range.to;day=shiftDay(day,1)) days.push(day);
  return days;
}
export function periodLabel(range:Range) {
  const {from,to}=bounds(range);
  return [from,to].map(v=>v.slice(0,16).replace('T',' ')).join(' - ');
}
export const valid = (range:Range) => !!range.from && !!range.to && range.from<=range.to;
const round = (n:number) => Math.round(n*100)/100;
const hour = (date:Date) => String(date.getHours()).padStart(2,'0')+':00';
const dayOf = (row:PtsLiveTransaction) => getLocalDayKey(new Date(row.date_time));
const grade = (row:PtsLiveTransaction) => row.fuel_grade || 'Unknown';
const keyOf = (day:string, interval:Interval) => {
  if (interval==='Annual') return day.slice(0,4);
  if (interval==='Monthly') return day.slice(0,7);
  if (interval==='Weekly') return shiftDay(day,-((new Date(day+'T12:00:00').getDay()+6)%7));
  return day;
};
export function aggregate(rows:PtsLiveTransaction[], key:(r:PtsLiveTransaction)=>string, seed:string[] = []) {
  const blank = (name:string) => ({name,count:0,volume:0,amount:0});
  const groups = new Map(seed.map(k=>[k,blank(k)]));
  for (const row of rows) {
    const k=key(row);
    const g=groups.get(k) ?? blank(k);
    g.count++;
    g.volume+=Number(row.volume);
    g.amount+=Number(row.amount);
    groups.set(k,g);
  }
  return [...groups.values()].map(g=>({...g,volume:round(g.volume),amount:round(g.amount)}));
}

export function seriesFor(rows:PtsLiveTransaction[], range:Range, interval:Interval) {
  const seed = new Set<string>();
  for(let date=range.from;date<=range.to;date=shiftDay(date,1)){
    seed.add(keyOf(date,interval));
    if(date===range.to) break;
  }
  return aggregate(rows,r=>keyOf(dayOf(r),interval),[...seed]);
}

export function priceSheet(log:PriceChangeLog[],range:Range): Sheet {
  const effective = (row:PriceChangeLog) => row.scheduled_at || row.created_at;
  const previous = new Map<number,number>();
  const rows:Cell[][]=[];
  for(const row of [...log].sort((a,b)=>Date.parse(effective(a))-Date.parse(effective(b)))) {
    const when = new Date(effective(row));
    const day = getLocalDayKey(when);
    const price = Number(row.new_price);
    if(inPeriod(when,range)) rows.push([
      row.fuel_grade_name || 'Grade '+row.fuel_grade_id,previous.get(row.fuel_grade_id) ?? null,price,
      day+' '+when.toLocaleTimeString('en-GB'),row.changed_by || null,row.change_type,
    ]);
    previous.set(row.fuel_grade_id,price);
  }
  return {headers:['Fuel grade',`Previous price (${stationCurrency.symbol}/L)`,`New price (${stationCurrency.symbol}/L)`,'Effective date','Authorized user','Change type'],
    rows:rows.reverse(),note:'Previous price uses the preceding log entry for the same grade. Scheduled dates show the intended change time. A dash means the log has no value.'};
}

export function salesSheet(slug:FuelReport['slug'],sales:PtsLiveTransaction[],range:Range,
  interval:Interval,costs:Record<string,string>): Sheet {
  const products=aggregate(sales,grade);
  const headings=['Transactions','Litres sold',`Revenue (${stationCurrency.code})`,`Average price (${stationCurrency.symbol}/L)`];
  const summary = (label:string,groups:typeof products):Sheet=>({
    headers:[label,...headings],
    rows:groups.map(g=>[g.name,g.count,g.volume,g.amount,g.volume?round(g.amount/g.volume):null]),
  });
  switch(slug){
    case 'fuel-sales-by-grade': return summary('Fuel grade',products);
    case 'fuel-sales-by-pump': return summary('Pump',aggregate(sales,r=>'Pump '+r.pump));
    case 'fuel-sales-by-nozzle': return summary('Pump / Nozzle',aggregate(sales,r=>'Pump '+r.pump+' / Nozzle '+r.nozzle));
    case 'hourly-sales': {
      const groups=aggregate(sales,r=>hour(new Date(r.date_time)),Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00'));
      const active=groups.filter(g=>g.count).sort((a,b)=>b.volume-a.volume);
      return {...summary('Hour',groups), chart:{label:'Litres by hour',values:groups.map(g=>[g.name,g.volume])},
        note:active.length ? 'Peak by volume: '+active[0].name+' · Lowest active hour: '+active[active.length-1].name+' · Hours combined across the selected dates.' : 'No sales in this period.'};
    }
    case 'fuel-sales-trend': {
      const groups=seriesFor(sales,range,interval);
      return {...summary(interval==='Weekly'?'Week beginning Monday':interval,groups),
        chart:{label:'Litres sold',values:groups.map(g=>[g.name,g.volume])}};
    }
    case 'fuel-transactions': return {
      headers:['Date and time','Transaction','Pump','Nozzle','Fuel grade','Attendant','Litres',`Price (${stationCurrency.symbol}/L)`,`Amount (${stationCurrency.code})`,'Payment status'],
      rows:[...sales].sort((a,b)=>Date.parse(b.date_time)-Date.parse(a.date_time)).map(r=>[
        r.date_time.replace('T',' '),r.transaction_no,r.pump,r.nozzle,grade(r),r.attendant_name,r.volume,r.price,r.amount,
        r.is_paid?'Paid':'Unpaid']),
    };
    case 'fuel-profitability': return {
      headers:['Fuel grade','Litres',`Cost (${stationCurrency.symbol}/L)`,`Average selling price (${stationCurrency.symbol}/L)`,`Revenue (${stationCurrency.code})`,`Total cost (${stationCurrency.code})`,`Gross profit (${stationCurrency.code})`,'Margin (%)'],
      rows:products.map(g=>{
        const value=costs[g.name];
        const cost=value && Number.isFinite(Number(value)) && Number(value)>=0 ? Number(value) : null;
        const expense=cost===null?null:round(g.volume*cost);
        const profit=expense===null?null:round(g.amount-expense);
        return [g.name,g.volume,cost,g.volume?round(g.amount/g.volume):null,g.amount,expense,profit,
          profit!==null && g.amount?round(100*profit/g.amount):null];
      }),
      note:'Cost per litre is entered for this report only. Gross profit equals reported fuel revenue less fuel cost. Margin is gross profit divided by revenue.',
    };
    default: return summary('Fuel grade',products);
  }
}

export function compareSales(a:PtsLiveTransaction[],b:PtsLiveTransaction[],range:Range,other:Range):Sheet {
  const totals=(rows:PtsLiveTransaction[])=>aggregate(rows,()=>'', [''])[0];
  const first=totals(a),second=totals(b);
  const diff=(name:string,x:number,y:number)=>[name,x,y,round(x-y),y?round((x-y)*100/y):null];
  const label=(r:Range)=>r.start?periodLabel(r):r.from+' - '+r.to;
  return {headers:['Metric',label(range),label(other),'Difference','Change (%)'],rows:[
    diff('Litres sold',first.volume,second.volume),diff(`Revenue (${stationCurrency.code})`,first.amount,second.amount),
    diff('Transactions',first.count,second.count)],
    note:'Difference is the selected period less the comparison period. Percentage change is unavailable when the comparison value is zero.'};
}
