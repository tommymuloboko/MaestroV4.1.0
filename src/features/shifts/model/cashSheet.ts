import type {ShiftPtsSaleDto} from '../api/stationShifts.api';
import {defaultCurrency,stationNotes} from '@/config/stationDefaults';

export type Sheet = Record<string,string>;
export const methods=['Cash','Card','Mobile Money','Account / Credit'];

export const cents=(value:number)=>Math.round(value*100)/100;
export const sum=(values:number[])=>cents(values.reduce((a,b)=>a+b,0));
export const readAmount=(s?:string)=>s!=null&&/^\d{1,10}(\.\d{0,2})?$/.test(s)?Number(s):null;

function method(label:string){
  const name=label.trim().toLowerCase();
  if(name==='cash')return 0;
  if(['card','bank card','credit card','debit card'].includes(name))return 1;
  if(['mobile','mobile money','momo'].includes(name))return 2;
  if(['account','credit','debtor','account / credit'].includes(name))return 3;
  return -1;
}

export function groupSales(rows:ShiftPtsSaleDto[],_assignments:{pump_id:number;full_name:string}[]){
  // A later pump assignment cannot change the attendant on an existing ticket.
  void _assignments;
  const team=new Map<string,{id:string;name:string;tickets:ShiftPtsSaleDto[];pumps:Set<number>;count:number;volume:number;sales:number;payments:number[];unknown:boolean}>();
  for(const t of rows){
    const pump=Number(t.Pump??t.pump);
    const name=t.attendant_name||t.AttendantName||t.attendant_id||'Unidentified';
    const id=t.attendant_id||name;
    const row=team.get(id)??{id,name,tickets:[] as ShiftPtsSaleDto[],pumps:new Set<number>(),count:0,volume:0,sales:0,payments:[0,0,0,0],unknown:false};
    row.tickets.push(t);
    const value=Number(t.Amount??t.amount);
    row.count++;
    row.pumps.add(pump);
    row.volume+=Number(t.Volume??t.volume);
    row.sales=cents(row.sales+value);
    const index=method(t.PaymentMethod??t.payment_method??'');
    if(index<0)row.unknown=true;
    else row.payments[index]=cents(row.payments[index]+value);
    team.set(id,row);
  }
  return [...team.values()].sort((a,b)=>Math.min(...a.pumps)-Math.min(...b.pumps));
}

export function attendantBalance(sales:number,values:(number|null)[],counted:number|null){
  const other=values.slice(1,4);
  const adjustments=values.slice(4,6);
  const nonCash=other.includes(null)?null:sum(other as number[]);
  const expected=nonCash==null||adjustments.includes(null)?null:cents(sales-nonCash-sum(adjustments as number[]));
  const variance=expected==null||counted==null?null:cents(counted-expected);
  return {nonCash,expected,variance};
}

export function cashSheet(team:ReturnType<typeof groupSales>,sheet:Sheet,total:number,confirmedCash?:number){
  const people=team.map(row=>{
    const fields=[...row.payments,0,0].map((value,i)=>sheet['a:'+row.id+':'+i]??(row.unknown&&i<4?'':value.toFixed(2)));
    const countSheet=attendantCount(sheet,row.id);
    if(countSheet.total!=null)fields[0]=countSheet.total.toFixed(2);
    else if(confirmedCash==null&&row.payments[0]&&sheet['a:'+row.id+':0']==null)fields[0]='';
    const values=fields.map(readAmount);
    // Cash in hand excludes drops and paid expenses. Both account for part of the shift takings.
    const {variance}=attendantBalance(row.sales,values,values[0]);
    return {...row,fields,values,variance,countSheet};
  });
  const system=methods.map((_,i)=>team.length&&!team.some(r=>r.unknown)?sum(team.map(r=>r.payments[i])):null);
  const cashCount=confirmedCash??sum(people.map(p=>p.values[0]??0));
  const banking=bankingCount(sheet);
  const counted=methods.map((_,i)=>i===0?cashCount:readAmount(sheet['c'+i]));
  const declared=counted.includes(null)?null:sum(counted as number[]);
  const variance=declared==null?null:cents(declared-total);
  return {people,system,cashCount,banking,counted,declared,variance};
}

// Preserve the original order for indexed Zambian cash sheets.
export const faces=[50000,20000,10000,5000,2000,1000,500,200,100,50,10,5];
export const shiftFaces=()=>defaultCurrency.code==='ZMW'?faces:[...stationNotes().map(n=>n*100),1];
export const faceLabel=(face:number)=>face>=100?defaultCurrency.symbol+face/100:
  defaultCurrency.code==='ZMW'?face+' ngwee':'Other cash (× 0.01)';
export function attendantCount(sheet:Sheet,id:string){
  const faces=shiftFaces();
  const quantities=faces.map((_,i)=>sheet['n:'+id+':'+i]??'');
  const total=quantities.some(q=>q!=='')?faces.reduce((n,face,i)=>n+face*Number(quantities[i]),0)/100:null;
  return {quantities,total};
}

// Each attendant contributes a quantity per face value. Cash entered as
// a single amount has no reliable note breakdown and stays separate.
export function bankingCount(sheet:Sheet){
  const faces=shiftFaces();
  const quantities=faces.map(()=>0);
  for(const [key,value] of Object.entries(sheet)){
    const match=/^n:.+:([0-9]|10|11)$/.exec(key);
    if(match&&Number(match[1])<quantities.length&&/^\d{1,7}$/.test(value))quantities[Number(match[1])]+=Number(value);
  }
  const rows=faces.map((face,i)=>({face,quantity:quantities[i],amount:face*quantities[i]/100}));
  const notes=sum(rows.filter(row=>row.face>=1000).map(row=>row.amount));
  const coins=sum(rows.filter(row=>row.face<1000).map(row=>row.amount));
  return {rows,notes,coins,total:cents(notes+coins)};
}
