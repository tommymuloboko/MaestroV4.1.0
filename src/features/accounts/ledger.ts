import { getLocalDayKey } from '@/lib/utils/dayKey';
import type { Book } from '../inventory/stockroom';
import type { Journal, Method } from '../reports/paymentData';
import type { Entry } from '../reports/financeData';
import type { Expense } from './expenses';
import type {EventRow} from '../customers/model';
import type { CashBook, Movement } from '../reports/shiftData';

export const chart = {
  till: ['1010', 'Cash in Hand (Till)', 'Asset'],
  bank: ['1020', 'Bank transfers', 'Asset'],
  card: ['1030', 'Card settlements', 'Asset'],
  mobile: ['1040', 'Mobile Money', 'Asset'],
  wallet: ['1050', 'MaestroPay', 'Asset'],
  other: ['1060', 'Unallocated funds', 'Asset'],
  safe: ['1070', 'Station safe', 'Asset'],
  customers: ['1100', 'Receivables (Customers)', 'Asset'],
  stock: ['1200', 'Inventory purchases', 'Asset'],
  suppliers: ['2000', 'Payables (Suppliers)', 'Liability'],
  prepaid: ['2050', 'Customer prepaid funds', 'Liability'],
  clearing: ['2100', 'Cash movement clearing', 'Liability'],
  opening: ['3000', 'Opening balances', 'Equity'],
  sales: ['4000', 'Sales', 'Income'],
  expenses: ['5000', 'Expenses', 'Expense'],
} as const;
export type SystemAccount = keyof typeof chart;
export type Account = SystemAccount | `custom:${string}`;
export type AccountType = typeof chart[SystemAccount][2];
export type Directory = Record<Account, readonly [string,string,AccountType]>;
export const channels = ['bank','card','mobile','till','wallet','safe','other'] as const;
const methods: Record<Method,Account> = {
  Cash:'till', Card:'card', 'Mobile Money':'mobile', 'Bank Transfer':'bank', MaestroPay:'wallet', Account:'customers',
};
export const labels: Partial<Record<Account,string>> = {
  till:'Cash', card:'Card (Visa/Mastercard)', mobile:'Mobile Money', customers:'Credit (Account)',
  wallet:'MaestroPay', bank:'Bank Transfer', other:'Other',prepaid:'Prepaid',
};
export type Posting = {
  date:string; ref:string; memo:string; debit:Account; credit:Account; value:number;
  inputVat?:number|null;
  outputVat?:number;
  vatRate?:number;
};
export type Period = {from:string;to:string};
export type Source = {journal:Journal; entries:Entry[]; expenses:Expense[]; events:Book['events']; movements?:Movement[]; customerEvents?:EventRow[]};
export function cashMovements(station:string):Movement[] {
  const movements:Movement[]=[];
  for (let i=0;i<localStorage.length;i++) {
    const key=localStorage.key(i);
    if (!key?.startsWith('maestro_report_cash_'+station+'_')) continue;
    const book:CashBook=JSON.parse(localStorage.getItem(key)??'{}');
    if (book.movements) movements.push(...book.movements);
  }
  return movements;
}
const cents = (n:number) => Math.round(n * 100);
const localDay = (iso:string) => getLocalDayKey(new Date(iso));
const tender = (method?:string):Account => method === 'Cheque' ? 'bank' :
  method && Object.hasOwn(methods,method) ? methods[method as Method] : 'other';

// All ledger amounts are positive minor units. A reversal swaps the original legs.
export function postings({journal, entries, expenses, events, movements=[],customerEvents=[]}:Source):Posting[] {
  const rows:Posting[] = [];
  function add(date:string,ref:string,memo:string,debit:Account,credit:Account,value:number,inputVat?:number|null,vatRate?:number) {
    if (!Number.isSafeInteger(value) || value<0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Invalid accounting entry');
    if (value) rows.push({date,ref,memo,debit,credit,value,...(inputVat!==undefined?{inputVat,vatRate}:{})});
  }
  const sales = new Map(journal.payments.filter(p=>p.status==='Completed').map(p=>[p.ref,p]));
  const registered=new Map(customerEvents.filter(e=>e.kind==='Sale').map(e=>[e.id,e]));
  for(const e of customerEvents){
    const account=e.mode==='Prepaid'?'prepaid':'customers';
    if(e.kind==='Sale'){
      for(const p of e.parts||[])add(e.day,e.id,e.name+' · '+p.method,p.method==='Account'?account:tender(p.method),'sales',p.value);
      continue;
    }
    const channel:Account=e.method==='Bank transfer'?'bank':e.method==='Maestro OTP'?'wallet':
      e.method==='Visa'||e.method==='Mastercard'?'card':e.method==='Credit note'?'sales':tender(e.method);
    add(e.day,e.id,e.kind+' · '+e.name,e.delta<0?channel:account,e.delta<0?account:channel,e.amount);
  }
  for (const sale of sales.values()) {
    if(registered.has(sale.ref))continue;
    for (const part of sale.parts) add(sale.date,sale.ref,'Sale · '+part.method,tender(part.method),'sales',cents(part.amount));
  }
  // Refunds carry no tender, so distribute each against the remaining split
  // without ever crediting more than the original amount on a channel.
  const remaining = new Map<string,number[]>();
  for (const refund of [...journal.refunds].sort((a,b)=>a.date.localeCompare(b.date))) {
    const sale = sales.get(refund.original);
    if (!sale) throw Error('Missing sale for refund');
    const parts=remaining.get(sale.ref)??sale.parts.map(p=>cents(p.amount));
    let gross=parts.reduce((sum,n)=>sum+n,0);
    let due=cents(refund.amount);
    if (!Number.isSafeInteger(due)||due<=0||due>gross) throw Error('Invalid refund');
    for (let i=0;i<parts.length&&due>0;i++) {
      const amount=Math.round(due*(parts[i]/gross));
      add(refund.date,refund.reference,'Refund · '+sale.ref,'sales',tender(sale.parts[i].method),amount);
      gross-=parts[i];
      parts[i]-=amount;
      due-=amount;
    }
    remaining.set(sale.ref,parts);
  }
  for (const e of entries) {
    const value=cents(e.amount);
    // Invoices can describe a credit sale already in the POS payment journal.
    if (e.type==='Invoice' && !sales.has(e.ref)) add(e.date,e.ref,'Invoice · '+e.customer,'customers','sales',value);
    if (e.type==='Receipt') add(e.date,e.ref,'Receipt · '+e.customer,'other','customers',value);
    if (e.type==='Credit note') add(e.date,e.ref,'Credit note · '+e.customer,'sales','customers',value);
  }
  for (const e of expenses) add(e.date,e.reference,e.category+' · '+e.description,'expenses','other',cents(e.amount));
  for (const m of movements) {
    const day=localDay(m.time);
    if (m.kind==='Safe drop') add(day,m.reference,m.kind,'safe','till',cents(m.amount));
    if (m.kind==='Received') add(day,m.reference,m.kind,'till','clearing',cents(m.amount));
    if (m.kind==='Withdrawn') add(day,m.reference,m.kind,'clearing','till',cents(m.amount));
  }

  // Process the procurement journal in posting order. Posted returns only
  // reduce a payable when the received line belongs to an outstanding bill.
  const byId = new Map(events.map(e=>[e.id,e]));
  const billed = new Map<string,string>();
  const outstanding = new Map<string,number>();
  const remainingVat = new Map<string,number|null>();
  function purchaseRate(invoice:Book['events'][number]) {
    const rates=(invoice.receiptIds??[invoice.parent]).map(id=>byId.get(id)?.rate);
    return rates.every(rate=>rate===rates[0])?rates[0]:undefined;
  }
  for (const e of [...events].reverse()) {
    const day=localDay(e.date);
    const original=byId.get(e.parent);
    if (e.kind==='invoice') {
      for (const line of e.receiptIds ?? [e.parent]) billed.set(line,e.id);
      outstanding.set(e.id,e.amount);
      remainingVat.set(e.id,e.vat??null);
      add(e.invoiceDate||day,e.ref||e.id,'Supplier invoice · '+e.supplier,'stock','suppliers',e.amount,e.vat??null,purchaseRate(e));
    } else if (e.kind==='return') {
      const invoice=billed.get(e.parent);
      if (!invoice) continue;
      outstanding.set(invoice,(outstanding.get(invoice)??0)-e.amount);
      const vat=remainingVat.get(invoice);
      remainingVat.set(invoice,vat==null||e.vat==null?null:vat-e.vat);
      add(e.returnDate||day,e.returnNumber||e.id,'Return · '+e.supplier,'suppliers','stock',e.amount,e.vat==null?null:0-e.vat,e.rate??original?.rate);
    } else if (e.kind==='invoiceCancelled' && original) {
      for (const line of original.receiptIds ?? [original.parent]) billed.delete(line);
      const vat=remainingVat.get(original.id);
      add(day,e.id,'Cancelled invoice · '+original.ref,'suppliers','stock',outstanding.get(original.id)??0,vat==null?null:0-vat,purchaseRate(original));
    } else if (e.kind==='payment') {
      add(e.paymentDate||day,e.id,'Payment · '+e.supplier,'suppliers',tender(e.method),e.amount);
    } else if (e.kind==='paymentCancelled' && original) {
      add(day,e.id,'Cancelled payment · '+original.id,tender(original.method),'suppliers',original.amount);
    }
  }
  return rows;
}

export const accounts = Object.keys(chart) as SystemAccount[];
const totals = (keys:Account[]) => Object.fromEntries(keys.map(k=>[k,0])) as Record<Account,number>;
export function balance(rows:Posting[], keys:Account[]=accounts) {
  const values=totals(keys);
  for (const r of rows) {
    if (!Object.hasOwn(values,r.debit)||!Object.hasOwn(values,r.credit)) throw Error('Unknown ledger account');
    values[r.debit]+=r.value;
    values[r.credit]-=r.value;
  }
  return values;
}

export function overview(all:Posting[], period:Period, previousStart:string, directory:Directory=chart, cash:Account[]=[...channels]) {
  const keys=Object.keys(directory) as Account[];
  const rows=all.filter(r=>r.date>=period.from && r.date<=period.to).sort((a,b)=>b.date.localeCompare(a.date));
  const prior=balance(all.filter(r=>r.date>=previousStart && r.date<period.from),keys);
  const opening=balance(all.filter(r=>r.date<period.from),keys);
  const movement=balance(rows,keys);
  const closing=totals(keys);
  for (const account of keys) closing[account]=opening[account]+movement[account];
  const methodSales=totals(keys);
  let invoiced=0,purchased=0;
  for (const row of rows) {
    if (row.credit==='sales') methodSales[row.debit]+=row.value;
    if (row.debit==='customers') invoiced+=row.value;
    if (row.credit==='suppliers') purchased+=row.value;
  }
  const sum=(type:AccountType,amounts:Record<Account,number>)=>
    keys.reduce((n,k)=>n+(directory[k][2]===type?amounts[k]:0),0);
  const sales=0-movement.sales, income=0-sum('Income',movement), expenses=sum('Expense',movement);
  const priorIncome=0-sum('Income',prior), priorExpenses=sum('Expense',prior);
  const bank=cash.reduce((sum,key)=>sum+closing[key],0);
  return {rows,opening,movement,closing,prior,methodSales,invoiced,purchased,sales,income,expenses,profit:income-expenses,bank,
    keys,directory,cash,priorIncome,priorExpenses};
}
export type Summary=ReturnType<typeof overview>;
