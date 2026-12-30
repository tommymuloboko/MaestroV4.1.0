import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type {Sheet} from './fuelData';
import type {FinanceReport} from './financeLibrary';
import type {FuelInvoice} from '../fuelPos/types';
import type {Inventory} from '../inventory/inventoryData';
import type {PtsSummaryResponse} from './api/ptsLiveReports.api';
import {getLocalDayKey} from '@/lib/utils/dayKey';

export type DocumentType='Invoice'|'Credit note'|'Receipt'|'Discount'|'Fiscal status';
export type Entry={
  type:DocumentType;date:string;ref:string;customer:string;operator:string;
  original:string;amount:number;taxable:number;other:number;vat:number;
  detail:string;approver:string;status:string;
};
const key=(station:string)=>'maestro_finance_'+station;
export function readEntries(station:string):Entry[]{
  const entries=JSON.parse(localStorage.getItem(key(station))??'[]');
  if(!Array.isArray(entries))throw new Error('Invalid finance register');
  return entries;
}
const cents=(value:number)=>Math.round(value*100);
const total=(values:number[])=>values.reduce((n,v)=>n+cents(v),0)/100;
export function addEntry(station:string,e:Entry){
  const entries=readEntries(station);
  if(!e.ref||!e.customer||!e.date)throw new Error('Provide a reference, customer and date.');
  if(entries.some(r=>r.type===e.type&&r.ref===e.ref))throw new Error('That reference is already recorded.');
  if([e.amount,e.taxable,e.other,e.vat].some(n=>!Number.isFinite(n)||n<0))throw new Error('Check the amounts.');
  if(e.type!=='Fiscal status'&&e.amount<=0)throw new Error('Enter a positive amount.');
  if(e.type==='Credit note'||e.type==='Fiscal status'){
    const original=entries.find(r=>r.type==='Invoice'&&r.ref===e.original);
    if(!original||original.customer!==e.customer||original.date>e.date)throw new Error('Select a valid earlier invoice for this customer.');
    if(e.type==='Credit note'){
      const prior=entries.filter(r=>r.type==='Credit note'&&r.original===original.ref);
      for(const field of ['taxable','other','vat'] as const){
        if(cents(total([...prior,e].map(r=>r[field])))>cents(original[field]))throw new Error('Credit exceeds the remaining invoice amount for '+field+'.');
      }
    }
  }
  if(e.type==='Discount'&&e.status==='Approved'&&!e.approver)throw new Error('Enter the approver.');
  localStorage.setItem(key(station),JSON.stringify([...entries,e]));
}

export function salesFinance(fuel:PtsSummaryResponse,stock:Inventory,from:string,to:string,profit:boolean,costs:Record<string,string>):Sheet{
  const sales=stock.movements.filter(m=>m.direction==='Sale'&&getLocalDayKey(new Date(m.date))>=from&&getLocalDayKey(new Date(m.date))<=to);
  const shop=total(sales.map(m=>Number(m.price)*m.quantity));
  const revenue=Number(fuel.totals.total_amount);
  const combined=total([revenue,shop]);
  const note='PTS fuel amounts and shop sales recorded in Inventory on this device. No additional discount or tax deductions.';
  if(!profit)return {headers:['Source',`Sales (${stationCurrency.code})`],rows:[['Fuel',revenue],['Shop',shop],['Total',combined]],note};
  const grades=fuel.by_fuel_grade;
  const complete=grades.every(g=>!Number(g.volume)||(!!costs[g.fuel_grade]&&Number.isFinite(Number(costs[g.fuel_grade]))&&Number(costs[g.fuel_grade])>=0));
  const fuelCost=complete&&cents(total(grades.map(g=>Number(g.amount))))===cents(revenue)?
    total(grades.map(g=>Number(g.volume)*Number(costs[g.fuel_grade]||0))):null;
  const shopCost=sales.every(m=>m.cost!=null)?total(sales.map(m=>Number(m.cost))):null;
  function row(name:string,amount:number,cost:number|null){
    const gross=cost==null?null:total([amount,-cost]);
    return [name,amount,cost,gross,gross===null||!amount?null:Math.round(gross*10000/amount)/100];
  }
  return {headers:['Source',`Revenue (${stationCurrency.code})`,`Cost of goods (${stationCurrency.code})`,`Gross profit (${stationCurrency.code})`,'Margin (%)'],
    rows:[row('Fuel',revenue,fuelCost),row('Shop',shop,shopCost),row('Total',combined,fuelCost===null||shopCost===null?null:total([fuelCost,shopCost]))],
    note:note+' Fuel costs use entered unit costs. Incomplete costs or unmatched fuel totals leave profit blank.'};
}

export function registerSheet(slug:FinanceReport['slug'],entries:Entry[],from:string,to:string,customer:string):Sheet{
  const all=entries.filter(e=>!customer||e.customer===customer).sort((a,b)=>a.date.localeCompare(b.date));
  const period=all.filter(e=>e.date>=from&&e.date<=to);
  const docs=period.filter(e=>e.type==='Invoice'||e.type==='Credit note');
  const signed=(e:Entry)=>e.type==='Invoice'?e.amount:e.type==='Credit note'||e.type==='Receipt'?-e.amount:0;
  switch(slug){
    case 'vat-report':{
      const values=docs.map(e=>[e.taxable,e.other,e.vat,e.amount].map(v=>e.type==='Credit note'?-v:v));
      const rows:Sheet['rows']=docs.map((e,i)=>[e.date,e.type,e.ref,e.customer,...values[i]]);
      if(rows.length)rows.push(['Total',null,null,null,...[0,1,2,3].map(i=>total(values.map(v=>v[i])))]);
      return {headers:['Date','Type','Reference','Customer','Taxable excl. VAT','Other sales','VAT','Total incl. VAT'],rows,
        note:'Recorded invoice amounts less credit notes. VAT is taken from the documents. No statutory rate is assumed.'};
    }
    case 'invoice-report':return {headers:['Issued','Invoice','Customer','Taxable','Other','VAT','Total','Recorded by'],
      rows:docs.filter(e=>e.type==='Invoice').map(e=>[e.date,e.ref,e.customer,e.taxable,e.other,e.vat,e.amount,e.operator])};
    case 'credit-notes':return {headers:['Issued','Credit note','Invoice','Customer','Credit incl. VAT','VAT','Reason','Recorded by'],
      rows:docs.filter(e=>e.type==='Credit note').map(e=>[e.date,e.ref,e.original,e.customer,e.amount,e.vat,e.detail,e.operator])};
    case 'discounts':return {headers:['Date','Reference','Customer','Amount','Reason','Status','Approved by','Recorded by'],
      rows:period.filter(e=>e.type==='Discount').map(e=>[e.date,e.ref,e.customer,e.amount,e.detail,e.status,e.approver||null,e.operator]),
      note:'Discount register only. These amounts are not subtracted again from invoices.'};
    case 'zra-smart-invoice':return {headers:['Issued','Invoice','Customer','Total','Status date','External reference','Status','Details'],
      rows:docs.filter(e=>e.type==='Invoice').map(e=>{
        const latest=all.filter(r=>r.type==='Fiscal status'&&r.original===e.ref).at(-1);
        return [e.date,e.ref,e.customer,e.amount,latest?.date??null,latest?.ref??null,latest?.status??'Unknown',latest?.detail??null];
      }),note:'Invoices issued in this period with their latest manually recorded external status. Maestro does not submit to or verify with ZRA.'};
    case 'accounts-receivable':{
      const rows:Sheet['rows']=[];
      for(const name of new Set(all.map(e=>e.customer))){
        const balance=total(all.filter(e=>e.customer===name&&e.date<=to).map(signed));
        if(balance>0)rows.push([name,balance]);
      }
      if(rows.length)rows.push(['Total',total(rows.map(r=>Number(r[1])))]);
      return {headers:['Customer',`Outstanding (${stationCurrency.code})`],rows,note:'Positive balances from registered invoices less receipts and credit notes.'};
    }
    case 'customer-statement':{
      const headers=['Date','Type','Reference','Debit','Credit','Balance'];
      if(!customer)return {headers,rows:[],note:'Choose a customer to see their statement.'};
      let balance=total(all.filter(e=>e.date<from).map(signed));
      const rows:Sheet['rows']=[[from,'Opening balance',null,null,null,balance]];
      for(const e of period){
        const amount=signed(e);
        if(!amount)continue;
        balance=total([balance,amount]);
        rows.push([e.date,e.type,e.ref,amount>0?amount:null,amount<0?-amount:null,balance]);
      }
      rows.push([to,'Closing balance',null,null,null,balance]);
      return {headers,rows,note:'Balances use this station’s local invoice, credit note and receipt records.'};
    }
    default:throw new Error('Unsupported register report');
  }
}

export function invoiceSheet(invoices:FuelInvoice[],from:string,to:string):Sheet{
  return {headers:['Issued','Invoice','Customer','Due','Subtotal','VAT','Total','Paid','Balance','Status'],
    rows:invoices.filter(i=>!/^inv-00[12]$/.test(i.id)&&i.issued_date>=from&&i.issued_date<=to)
      .map(i=>[i.issued_date,i.invoice_number,i.account_name,i.due_date,i.subtotal,i.vat_amount,i.total_amount,i.amount_paid,total([i.total_amount,-i.amount_paid]),i.status]),
    note:'Fuel POS invoices on this device across accounts. Sample invoices excluded.'};
}
