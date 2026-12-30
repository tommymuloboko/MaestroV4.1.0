import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type { Sheet } from './fuelData';
import type { PaymentReport } from './paymentLibrary';
import type { OtpOrder,FuelPayment } from '../fuelPos/types';
import { getLocalDayKey } from '@/lib/utils/dayKey';

export const methods=['Cash','Card','Mobile Money','MaestroPay','Account','Bank Transfer'] as const;
export type Method=typeof methods[number];
export type Tender={method:Method;amount:number;provider?:string;settled?:number;settlementRef?:string};
export type Payment={ref:string;date:string;status:'Completed'|'Failed'|'Incomplete';parts:Tender[];reason?:string;operator:string;
  vat?:import('../inventory/vat').Vat};
export type Refund={date:string;amount:number;original:string;reference:string;approvedBy:string;reason:string;operator:string};
export type Journal={payments:Payment[];refunds:Refund[]};
export const paymentKey=(station:string,simulated=false)=>'maestro_payments_'+(simulated?'demo_':'records_')+station;
export function readJournal(key:string):Journal{
  const journal=JSON.parse(localStorage.getItem(key)??'{"payments":[],"refunds":[]}');
  if(!Array.isArray(journal.payments)||!Array.isArray(journal.refunds)) throw new Error('Unreadable local records');
  return journal;
}
export const cents=(n:number)=>Math.round(n*100);
export const sum=(parts:{amount:number}[])=>parts.reduce((n,p)=>n+cents(p.amount),0)/100;
export function savePayment(key:string,payment:Payment){
  const journal=readJournal(key);
  if(!payment.ref.trim() || journal.payments.some(p=>p.ref===payment.ref)) throw new Error('Enter a unique payment reference.');
  if(!payment.parts.length || payment.parts.some(t=>!Number.isFinite(t.amount)||cents(t.amount)<=0)) throw new Error('Enter a positive payment amount.');
  journal.payments.unshift(payment);
  localStorage.setItem(key,JSON.stringify(journal));
}
export function saveRefund(key:string,refund:Refund){
  const journal=readJournal(key);
  const original=journal.payments.find(p=>p.ref===refund.original && p.status==='Completed');
  if(!original || refund.date<original.date) throw new Error('Select a completed payment on or before the refund date.');
  const previous=journal.refunds.filter(r=>r.original===refund.original);
  if(!Number.isFinite(refund.amount)||refund.amount<=0||cents(sum(previous))+cents(refund.amount)>cents(sum(original.parts)))
    throw new Error('The refund exceeds the remaining sale amount.');
  if(!refund.approvedBy.trim()||!refund.reason.trim()||!refund.reference.trim()||journal.refunds.some(r=>r.reference===refund.reference))
    throw new Error('Enter a unique refund reference, approver and reason.');
  journal.refunds.unshift(refund);
  localStorage.setItem(key,JSON.stringify(journal));
}
export const methodFor:Partial<Record<PaymentReport['slug'],Method>>={
  'cash-payments':'Cash','card-payments':'Card','mobile-money':'Mobile Money','maestropay':'MaestroPay','account-sales':'Account',
};
export function paymentSheet(slug:PaymentReport['slug'],journal:Journal,from:string,to:string):Sheet{
  const within=(date:string)=>date>=from && date<=to;
  const data=journal.payments.filter(p=>within(p.date)).sort((a,b)=>b.date.localeCompare(a.date));
  const paid=data.filter(p=>p.status==='Completed');
  const tenders=paid.flatMap(p=>p.parts.map(t=>({p,t})));
  if(slug==='payment-summary'){
    const rows:Sheet['rows']=methods.flatMap(method=>{
      const matches=tenders.filter(({t})=>t.method===method);
      return matches.length?[[method,new Set(matches.map(({p})=>p.ref)).size,sum(matches.map(({t})=>t))]]:[];
    });
    if(paid.length) rows.push(['Total',paid.length,sum(tenders.map(({t})=>t))]);
    return {headers:['Payment method','Transactions',`Gross sales (${stationCurrency.code})`],rows,note:'Completed payments before refunds. Split sales count once in the total and contribute only their allocated amounts to each method.'};
  }
  if(slug==='failed-payments') return {headers:['Date','Reference','Status','Methods',`Attempted (${stationCurrency.code})`,'Reason','Operator'],
    rows:data.filter(p=>p.status!=='Completed').map(p=>[p.date,p.ref,p.status,p.parts.map(t=>t.method).join(' + '),sum(p.parts),p.reason??null,p.operator])};
  if(slug==='refunds') return {headers:['Refund date','Refund reference','Original sale',`Refund (${stationCurrency.code})`,'Approved by','Reason','Recorded by'],
    rows:journal.refunds.filter(r=>within(r.date)).map(r=>[r.date,r.reference,r.original,r.amount,r.approvedBy,r.reason,r.operator])};
  if(slug==='payment-reconciliation') return {
    headers:['Sale date','Reference','Method','Provider',`POS (${stationCurrency.code})`,`Settled (${stationCurrency.code})`,`Difference (${stationCurrency.code})`,'Status','Settlement reference'],
    rows:tenders.map(({p,t})=>{
      const diff=t.settled==null?null:(cents(t.settled)-cents(t.amount))/100;
      return [p.date,p.ref,t.method,t.provider||null,t.amount,t.settled??null,diff,diff===null?'Pending':diff===0?'Matched':diff<0?'Short':'Over',t.settlementRef??null];
    }),note:'Gross settlement less POS amount, by sale date. Missing settlements remain pending. Refunds are reported separately.'};
  const method=methodFor[slug];
  return {headers:['Date','Reference','Method','Provider / account',`Payment (${stationCurrency.code})`,`Sale total (${stationCurrency.code})`,'Operator'],
    rows:tenders.filter(({p,t})=>slug==='split-payments'?new Set(p.parts.map(part=>part.method)).size>1:!method||method===t.method)
      .map(({p,t})=>[p.date,p.ref,t.method,t.provider||null,t.amount,sum(p.parts),p.operator]),
    note:'One row per payment portion. The sale total repeats on split payments.'};
}

export function otpSheet(orders:OtpOrder[],from:string,to:string):Sheet{
  return {headers:['Redeemed','Order','Account','Vehicle','Fuel','Requested (L)',`Requested (${stationCurrency.code})`,'Pump','Attendant'],
    rows:orders.flatMap(o=>{
      if(o.status!=='fulfilled'||!o.fulfilled_at||/^otp-00[1-4]$/.test(o.id))return [];
      const date=getLocalDayKey(new Date(o.fulfilled_at));
      return date>=from&&date<=to?[[new Date(o.fulfilled_at).toLocaleString('en-GB'),o.order_number,o.account_name,o.vehicle_plate,o.product,o.requested_litres,o.requested_amount,o.pump_number,o.attendant_name]]:[];
    }),note:'Fulfilled orders only. Requested volumes and amounts may differ from final dispensed values.'};
}
export function invoicePayments(records:FuelPayment[]):Journal{
  const labels={bank_transfer:'Bank Transfer',card:'Card',cash:'Cash',mobile_money:'Mobile Money'} as const;
  return {payments:records.filter(r=>!/^pay-00[12]$/.test(r.id)).map(r=>({
    ref:r.reference||r.id,date:r.date.slice(0,10),status:'Completed',operator:r.recorded_by,
    parts:[{method:labels[r.method],amount:r.amount,provider:r.account_name}],
  })),refunds:[]};
}
