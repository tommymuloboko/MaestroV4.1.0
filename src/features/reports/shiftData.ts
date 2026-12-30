import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type { Sheet, Cell } from './fuelData';
import type { ShiftReport } from './shiftLibrary';
import type { StationShiftDto, ShiftPtsSaleDto, PumpTotalDto, ShiftSummaryDto } from '@/features/shifts/api/stationShifts.api';
import type { XReadReport } from '@/features/shifts/screens/ShiftCashupScreen';
import { denominations as stationDenominations } from '@/features/banking/denominations';

export type Movement = {kind:'Safe drop'|'Received'|'Withdrawn'|'Transfer'; amount:number; cashier:string; reference:string; time:string};
export type CashBook = {counts?:Record<string,number>; movements:Movement[]};
export type ShiftData = {shift:StationShiftDto; sales?:ShiftPtsSaleDto[]; livePumps?:PumpTotalDto[]; summary?:ShiftSummaryDto; closing?:XReadReport; book:CashBook};

export const roundCash = (value:number)=>Math.round(value*100)/100;
export const stamp = (iso:string)=>new Date(iso).toLocaleString('en-GB',{hour12:false});
export const isUnclosed = (s:StationShiftDto)=>s.status==='open' || !s.end_datetime;

function sum<T>(rows:readonly T[],value:(row:T)=>number) {
  return roundCash(rows.reduce((n,row)=>n+Number(value(row)),0));
}

export function countCash(counts:Record<string,number>) {
  return sum(stationDenominations(),d=>(counts[d.label]??0)*d.value);
}

function variance(n:number|null) {
  return n===null?'Not counted':n<0?'Shortage':n>0?'Overage':'Balanced';
}

export function shiftSheet(slug:ShiftReport['slug'],data:ShiftData[],label:(id:string)=>string=id=>id,openedBy=(s:ShiftData['shift'])=>s.cashier||'Not recorded'):Sheet {
  const details=data.map(({shift,summary,livePumps,closing,book})=>{
    const c=closing?.cashup;
    const pumps=livePumps ?? summary?.pts_totals_per_pump ?? [];
    const declarations=summary?.cashup_per_pump ?? [];
    const paid=summary?.grand_totals;
    const id=label(shift.id);
    const fuel=pumps.length?sum(pumps,p=>p.total_amount):paid?.total_pts??(livePumps?0:null);
    const sales=closing?.totalSales ?? null;
    const cash=c?.cashSales ?? (declarations.length?paid?.total_cash:null) ?? null;
    const actual=c?.actualCashCounted ?? (book.counts?countCash(book.counts):null);
    const expected=closing?.expectedCash ?? null;
    const difference=expected!==null && actual!==null?roundCash(actual-expected):null;
    return {fuel,shift,id,book,pumps,declarations,sales,cash,actual,expected,difference,c,
      litres:summary||livePumps?sum(pumps,p=>p.total_volume):null, transactions:summary||livePumps?sum(pumps,p=>p.txn_count):null,
      card:c?.cardSales??(declarations.length?paid?.total_card:null)??null,
      mobile:c?.mobileMoney??(declarations.length?paid?.total_mobile:null)??null,
      credit:c?.creditSales??(declarations.length?paid?.total_debtor:null)??null};
  });
  const partial='A dash means no recorded value. All sales and cash balances come from submitted cash-ups on this device.';
  switch(slug) {
    case 'unclosed-shifts':
      return {headers:['Shift','Opened','Opened by','Status','Issue'],rows:details.filter(d=>isUnclosed(d.shift)).map(({shift})=>
        [label(shift.id),stamp(shift.start_datetime),openedBy(shift),shift.status,shift.status==='open'?'Still open':'Missing closing time'])};
    case 'x-read':
    case 'z-read': {
      const rows:Cell[][]=[];
      for(const d of details) {
        for(const p of d.pumps) rows.push([d.id,'Pump '+p.pump,p.txn_count,p.total_volume,p.total_amount]);
        rows.push([d.id,'Total fuel',d.transactions,d.litres,d.fuel]);
        if(slug==='z-read') {
          for(const [label,value] of Object.entries({'All sales':d.sales,'Cash':d.cash,'Card':d.card,'Mobile money':d.mobile,'Account':d.credit,
            'Shop':d.c?.shopSales,'Lubricants':d.c?.lubricantSales,'Expected cash':d.expected,'Counted cash':d.actual,'Variance':d.difference}))
            rows.push([d.id,label,null,null,value??null]);
        }
      }
      return {headers:['Shift','Item','Transactions','Litres',`Amount (${stationCurrency.code})`],rows,
        note:slug==='x-read'?'Read-only snapshot of open shifts. Refreshes every 30 seconds.':partial};
    }
    case 'shift-balances':
      return {headers:['Shift','Opening cash','Fuel sales','All sales','Cash','Card','Mobile','Account','Paid out','Expected cash','Closing cash'],note:partial,
        rows:details.map(d=>[d.id,d.c?.openingCashFloat??null,d.fuel,d.sales,d.cash,d.card,d.mobile,d.credit,d.c?.cashPaidOuts??null,d.expected,d.actual])};
    case 'cashier-cash-up':
    case 'cash-variance': {
      const rows:Cell[][]=[];
      for(const d of details) {
        for(const p of d.declarations) {
          const expected=roundCash(Number(p.pts_total)-Number(p.declared_card)-Number(p.declared_mobile)-Number(p.declared_debtor));
          const delta=roundCash(Number(p.declared_cash)-expected);
          rows.push([d.id,p.attendant_name??p.attendant_id,'Pump '+p.pump_id,expected,p.declared_cash,delta,variance(delta),'Declared']);
        }
        if(d.c || d.actual!==null || !d.declarations.length)
          rows.push([d.id,null,'Shift total',d.expected,d.actual,d.difference,d.actual!==null && d.expected===null?"Unavailable":variance(d.difference),d.actual===null?null:'Counted']);
      }
      return {headers:['Shift','Cashier','Scope','Expected cash','Reported cash','Variance','Result','Source'],rows,
        note:'Pump figures compare sales less non-cash payments with declared cash. Shift totals compare the opening float plus cash sales less payouts with counted cash. Do not add pump and shift rows together.'};
    }
    case 'cash-denominations': {
      const rows:Cell[][]=[];
      for(const {id,book} of details) {
        if(!book.counts) continue;
        for(const d of stationDenominations()) {
          const qty=book.counts[d.label]??0;
          rows.push([id,d.type,d.value,qty,roundCash(qty*d.value)]);
        }
        rows.push([id,'Total',null,null,countCash(book.counts)]);
      }
      return {headers:['Shift','Type',`Value (${stationCurrency.code})`,'Quantity',`Amount (${stationCurrency.code})`],rows,note:'Physical count saved on this device for the selected shift.'};
    }
    case 'safe-drops':
    case 'cash-movements': {
      const rows:Cell[][]=[];
      for(const {book,id,c} of details) {
        if(c && slug==='cash-movements') {
          rows.push([id,null,'Cash sales',null,c.cashSales,'Submitted cash-up']);
          rows.push([id,null,'Paid out',null,c.cashPaidOuts,'Submitted cash-up']);
        }
        for(const m of book.movements) if(slug==='cash-movements'||m.kind==='Safe drop')
          rows.push([id,stamp(m.time),m.kind,m.cashier,m.amount,m.reference]);
      }
      if(slug==='safe-drops' && rows.length) rows.push([null,null,'Total',null,sum(rows,r=>Number(r[4])),null]);
      return {headers:['Shift','Recorded','Movement','Cashier',`Amount (${stationCurrency.code})`,'Reference'],rows,
        note:'Manual transfers are local records only. Cash-up figures are shift totals and may include individual movements.'};
    }
    case 'day-end': {
      const measures = ['transactions','litres','fuel','sales','cash','card','mobile','credit','actual','difference'] as const;
      const rows:Cell[][]=details.map(d=>[d.id,d.shift.status,...measures.map(key=>d[key])]);
      if(details.length) rows.push(['Total',details.some(d=>isUnclosed(d.shift))?'Provisional':'Closed',
        ...measures.map(key=>details.every(d=>d[key]!==null)?sum(details,d=>Number(d[key])):null)]);
      return {headers:['Shift','Status','Transactions','Litres','Fuel sales','All sales','Cash','Card','Mobile','Account','Counted cash','Variance'],rows,
        note:partial+' Includes shifts starting on the selected day. Totals with missing entries are left blank. Open shifts are provisional.'};
    }
  }
}

export async function xReadData(shift:StationShiftDto,readSales:(id:string,opened:string)=>Promise<{
  transactions:ShiftPtsSaleDto[];pump_totals:PumpTotalDto[];
}>):Promise<ShiftData>{
  if(shift.status!=='open'||shift.end_datetime||!Number.isFinite(Date.parse(shift.start_datetime)))
    throw Error('An open shift with a valid start time is required');
  const sales=await readSales(shift.id,shift.start_datetime);
  if(!Array.isArray(sales.pump_totals)||sales.pump_totals.reduce((n,p)=>n+Number(p.txn_count),0)!==sales.transactions.length)
    throw Error('Incomplete pump totals');
  return {shift,book:{movements:[]},livePumps:sales.pump_totals,sales:sales.transactions};
}
