import {addDays, differenceInCalendarDays, format} from 'date-fns';
import {getLocalDayKey} from '@/lib/utils/dayKey';
import type {PumpTransactionRecord} from '../api/dashboard.types';

export type Period = {start:string; end:string};
export const localDate=(day:string)=>new Date(day+'T12:00:00');
export const duration=({start,end}:Period)=>differenceInCalendarDays(localDate(end),localDate(start))+1;
export const periodEnding=(end:string,days:number):Period=>({start:getLocalDayKey(addDays(localDate(end),1-days)),end});
export function periodLabel({start,end}:Period,language="en"){
  const from=localDate(start),to=localDate(end);
  if(language!=='en'){
    const date=(day:Date,year:boolean)=>day.toLocaleDateString(language,{day:'numeric',month:'short',year:year?'numeric':undefined});
    return (start===end?'':date(from,from.getFullYear()!==to.getFullYear())+' – ')+date(to,true);
  }
  const first=from.getFullYear()===to.getFullYear()?'MMM d':'MMM d, yyyy';
  return (start===end?'':format(from,first)+' – ')+format(to,'MMM d, yyyy');
}

export type GroupTotal={name:string; volume:number; revenue:number; count:number};
function add(groups:Map<string,GroupTotal>,name:string,sale:PumpTransactionRecord){
  const group=groups.get(name)??{name,volume:0,revenue:0,count:0};
  group.revenue+=Number(sale.Amount)||0;
  group.volume+=Number(sale.Volume)||0;
  group.count++;
  groups.set(name,group);
}

export function businessSales(records:PumpTransactionRecord[],period:Period,language="en"){
  const days=duration(period);
  const from=localDate(period.start);
  const grades=new Map<string,GroupTotal>(),pumps=new Map<string,GroupTotal>();
  const dates=new Map<string,string>(),series=new Map<string,Map<string,number>>();
  const monthly=days>62;
  const tick=language==='en'?null:new Intl.DateTimeFormat(language,monthly?{month:'short',year:'2-digit'}:{day:'numeric',month:'short'});
  const bucket=(key:string)=>monthly?key.slice(0,7):key;
  for(let d=from;getLocalDayKey(d)<=period.end;d=monthly?new Date(d.getFullYear(),d.getMonth()+1,1,12):addDays(d,1)){
    dates.set(bucket(getLocalDayKey(d)),tick?.format(d)??format(d,monthly?'MMM yy':'d MMM'));
  }
  const sales:PumpTransactionRecord[]=[];
  for(const sale of records){
    const at=new Date(sale.DateTime);
    if(!Number.isFinite(at.getTime()))continue;
    const key=getLocalDayKey(at);
    if(key<period.start||key>period.end)continue;
    sales.push(sale);
    const grade=sale.FuelGradeName?.trim()||'Unknown';
    add(grades,grade,sale);
    add(pumps,'Pump '+sale.Pump,sale);
    const daily=series.get(grade)??new Map<string,number>();
    daily.set(bucket(key),(daily.get(bucket(key))??0)+(Number(sale.Amount)||0));
    series.set(grade,daily);
  }
  const products=[...grades.values()].sort((a,b)=>b.revenue-a.revenue);
  const revenue=products.reduce((sum,item)=>sum+item.revenue,0);
  const volume=products.reduce((sum,item)=>sum+item.volume,0);
  return {sales,products,revenue,volume,pumps:[...pumps.values()].sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true})),
    labels:[...dates.values()],series:products.map(({name})=>({name,data:[...dates.keys()].map(key=>series.get(name)?.get(key)??0)}))};
}
export type BusinessSales=ReturnType<typeof businessSales>;
