import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {availableUnits} from '../inventory/inventoryData';
import type {Inventory,Movement} from '../inventory/inventoryData';
import type {ShopReport} from './shopLibrary';
import type {Sheet} from './fuelData';
import {getLocalDayKey} from '@/lib/utils/dayKey';

const day=(m:Movement)=>getLocalDayKey(new Date(m.date));
const time=(m:Movement)=>new Date(m.date).toLocaleString('en-GB');
export const snapshot=(slug:ShopReport['slug'])=>['low-stock','expired-products','stock-on-hand'].includes(slug);

export function shopSheet(slug:ShopReport['slug'],inventory:Inventory,from:string,to:string,today:string,horizon:number,category=''):Sheet{
  const products=inventory.products.filter(p=>!category||p.category===category);
  const bySku=new Map(products.map(p=>[p.sku,p]));
  const movements=inventory.movements.filter(m=>bySku.has(m.sku)&&day(m)>=from&&day(m)<=to);
  if(slug==='stock-on-hand'||slug==='low-stock'){
    const low=slug==='low-stock';
    return {headers:['SKU','Product','Category','Supplier','Physical','Expired','Available','Reorder point','Status'],
      rows:products.flatMap(p=>{
        if(p.trackStock===false)return [];
        const available=availableUnits(inventory,p,today);
        if(low && available>p.reorderAt)return [];
        return [[p.sku,p.name,p.category,p.supplier,p.stock,p.stock-available,available,p.reorderAt,
          !available?'Out of stock':available<=p.reorderAt?'Low':'In stock']];
      }),
      note:'Available units exclude expired batches. Products without recorded expiry dates are included.'};
  }
  if(slug==='expired-products'){
    const batches=inventory.batches.filter(b=>bySku.has(b.sku)&&b.quantity>0);
    return {headers:['SKU','Product','Receipt','Remaining','Expiry date','Days left','Status'],
      rows:batches.filter(b=>b.expiry).sort((a,b)=>a.expiry.localeCompare(b.expiry)).flatMap(b=>{
        const days=Math.round((Date.parse(b.expiry)-Date.parse(today))/86400000);
        return days<=horizon?[[b.sku,bySku.get(b.sku)!.name,b.reference,b.quantity,b.expiry,days,
          days<0?'Expired':days===0?'Expires today':'Near expiry']]:[];
      }),note:'Includes expired batches and those expiring within '+horizon+' days. Batches without expiry dates excluded: '+batches.filter(b=>!b.expiry).length+'.'};
  }
  if(slug==='stocktake-variance') return {headers:['Date','SKU','Product','System','Physical','Variance','Result','Reference'],
    rows:movements.filter(m=>m.direction==='Stocktake').map(m=>{
      const diff=m.quantity-Number(m.before);
      return [time(m),m.sku,m.product,m.before??null,m.quantity,diff,diff<0?'Shortage':diff>0?'Surplus':'Matched',m.reference];
    }),note:'Physical count less the system quantity at the time of counting.'};
  if(slug==='stock-movement')return {headers:['Date','SKU','Product','Type','Opening','Change','Closing','Reference','Expiry'],
    rows:movements.filter(m=>m.direction!=='Stocktake'&&m.before!=null&&m.after!=null).map(m=>[time(m),m.sku,m.product,m.direction,m.before??null,Number(m.after)-Number(m.before),m.after??null,m.reference,m.expiry||null])};

  const summary=slug==='shop-sales-summary',categories=slug==='category-sales',profit=slug==='product-profitability';
  const sales=movements.filter(m=>m.direction==='Sale');
  const groups=new Map<string,Movement[]>();
  for(const m of sales){
    const key=summary?day(m):categories?bySku.get(m.sku)!.category:m.sku;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(m);
  }
  function totals(items:Movement[]){
    const units=items.reduce((n,m)=>n+m.quantity,0);
    const revenue=items.reduce((n,m)=>n+(m.netCents??Math.round(Number(m.price)*100)*m.quantity),0);
    const cost=items.every(m=>m.cost!=null)?items.reduce((n,m)=>n+Math.round(Number(m.cost)*100),0):null;
    const gross=cost===null?null:revenue-cost;
    const receipts=new Set(items.map(m=>day(m)+'/'+m.reference)).size;
    return profit?[units,revenue/100,cost===null?null:cost/100,gross===null?null:gross/100,
      gross===null||!revenue?null:Math.round(gross*10000/revenue)/100]:
      [receipts,units,revenue/100,...(summary?[Math.round(revenue/receipts)/100]:[])];
  }
  const keys=summary?['Day']:categories?['Category']:['SKU','Product','Category'];
  const rows:Sheet['rows']=[...groups].map(([key,items])=>{
    const p=bySku.get(key);
    return [...(summary||categories?[key]:[key,p!.name,p!.category]),...totals(items)];
  });
  if(sales.length)rows.push(['Total',...keys.slice(1).map(()=>null),...totals(sales)]);
  return {headers:[...keys,...(profit?['Units',`Sales (${stationCurrency.code})`,`Cost (${stationCurrency.code})`,`Gross profit (${stationCurrency.code})`,'Margin (%)']:
      ['Receipts','Units',`Sales (${stationCurrency.code})`,...(summary?[`Average receipt (${stationCurrency.code})`]:[])])],rows,
    note:profit?'Cost uses the earliest expiring batches first, then the oldest receipts. Missing costs leave profit and margin blank.':
      'Sales recorded in Inventory. Lines sharing a reference on the same day count as one receipt.'};
}
