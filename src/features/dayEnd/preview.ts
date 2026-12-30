import { buildClosing,type ClosingData } from './closing';
import {defaultCurrency} from '@/config/stationDefaults';
import { stationShifts } from '../reports/stationShifts';
import { getPtsLiveTransactions } from '../reports/api/ptsLiveReports.api';
import { bounds } from '../reports/fuelData';
import { catTime,catStamp } from '../reports/liveRows';
import { loadTankHistory } from '../reports/loadTankHistory';
import { deliveryKey,readLimits,tankSheet,type Receipt } from '../reports/tankData';
import { pumpSheet } from '../reports/pumpData';
import { readJournal,paymentKey } from '../reports/paymentData';
import { readEntries } from '../reports/financeData';
import { readInventory, inventoryKey } from '../inventory/inventoryData';
import { readExpenses } from '../accounts/expenses';
import { getDebtorFuelTransactions } from '../debtors/api/debtors.api';
import type { XReadReport } from '../shifts/screens/ShiftCashupScreen';

export async function preview(station:string,day:string){
  const missing=['Station lock and supplier ledger verification'];
  async function load<T>(area:string,request:()=>Promise<T>,fallback:T){
    try{return await request();}catch{missing.push(area);return fallback;}
  }
  const range=bounds({from:day,to:day});
  const [shifts,transactions,history]=await Promise.all([
    load('Shifts',()=>stationShifts(station),[]),
    load('Fuel transactions',async()=>{
      const result=await getPtsLiveTransactions(range);
      if(!result.success)throw new Error();
      return result.transactions;
    },[]),
    load('Tank measurements',()=>loadTankHistory(range,true,true),[]),
  ]);
  const daily=shifts.filter(s=>catStamp(catTime(s.start_datetime)).slice(0,10)===day);
  const journal=readJournal(paymentKey(station));
  const inventory=readInventory(inventoryKey(station));
  const entries=readEntries(station).filter(e=>e.date===day);
  const receipts:Record<string,Receipt>=JSON.parse(localStorage.getItem('maestro_offloading_'+station)??'{}');
  const data:ClosingData={
    missing,allowance:readLimits('maestro_variance_limits_'+station)[0],
    shifts:daily.map(s=>{
      const saved:XReadReport|null=JSON.parse(localStorage.getItem('maestro_xread_'+s.id)??'null');
      const c=saved?.shiftId===s.id&&saved.cashup.status==='submitted'?saved:null;
      return {id:s.id,cashier:s.created_by||'-',closed:!!s.end_datetime&&s.status!=='open',
        expected:c?.expectedCash??null,actual:c?.cashup.actualCashCounted??null,sales:c?.totalSales??null};
    }),
    fuel:transactions.map(t=>{
      const extra=t as typeof t & {status?:string;is_voided?:boolean};
      const state=extra.status||'';
      return {ref:String(t.transaction_no),grade:t.fuel_grade,pump:t.pump,nozzle:t.nozzle,attendant:t.attendant_name||t.attendant_id||'',
        litres:t.volume,amount:t.amount,status:extra.is_voided||/cancel|void/i.test(state)?'Voided':
        /dispens|fueling|pending/i.test(state)?'In progress':t.is_paid===true?'Completed':'Unsettled'};
    }),
    shop:inventory.movements.filter(m=>catStamp(catTime(m.date)).slice(0,10)===day&&m.direction==='Sale').map(m=>({item:m.product,units:m.quantity,amount:m.quantity*(m.price??NaN)})),
    tenders:journal.payments.filter(p=>p.date.slice(0,10)===day).flatMap(p=>p.parts.map(t=>({
      ref:p.ref,method:t.method,amount:t.amount,status:p.status,settled:t.settled??null}))),
    refunds:journal.refunds.filter(r=>r.date.slice(0,10)===day).reduce((n,r)=>n+r.amount,0),
    discounts:entries.filter(e=>e.type==='Discount').reduce((n,e)=>n+e.amount,0),
    expenses:readExpenses(station).filter(e=>e.date===day),
    meters:pumpSheet('pump-totalizers',transactions,day).rows.map(([pump,nozzle,,opening,closing])=>({
      id:pump+'/'+nozzle,opening:opening as number|null,closing:closing as number|null})),
    tanks:tankSheet('tank-stock-summary',history,transactions,{}).rows.map(([id,product,opening,received,sold,closing])=>({
      id:String(id),product:String(product),opening:opening as number|null,received:received as number|null,
      sold:sold as number|null,closing:closing as number|null})),
    deliveries:history.flatMap(h=>h.deliveries.map(d=>({ref:d.noteRef||deliveryKey(d),supplier:'',tank:String(h.tank.number),
      litres:d.volumeDelivered,note:receipts[deliveryKey(d)]?.note??null,estimated:h.scanned}))),
    accounts:entries.filter(e=>['Invoice','Receipt','Credit note'].includes(e.type)).map(e=>({
      type:'Customer',ref:e.ref,name:e.customer,action:e.type,amount:e.amount,posted:true})),
  };
  if(history.length!==data.tanks.length)missing.push('Tank stock');
  for(const shift of daily){
    const debts=await load('Customer accounts',()=>getDebtorFuelTransactions({shift_id:shift.id,limit:1000}),[]);
    if(debts.length>=1000)missing.push('Additional customer transactions');
    for(const row of debts.filter(r=>r.shift_id===shift.id)){
      data.accounts.push({type:'Customer',name:row.customer_name||row.debtor_id,ref:row.pts_transaction_id,
        action:'Fuel on account',amount:Number(row.amount),posted:true});
    }
  }
  return buildClosing({...data,currency:defaultCurrency});
}
