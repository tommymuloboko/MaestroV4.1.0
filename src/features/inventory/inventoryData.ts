import { getLocalDayKey } from '@/lib/utils/dayKey';
export type Product={sku:string;name:string;category:string;supplier:string;stock:number;reorderAt:number;trackStock?:boolean};
export const directions=['Stock in','Stock out','Sale','Transfer in','Transfer out','Adjustment in','Adjustment out','Stocktake'] as const;
export type Direction=typeof directions[number];
export type Movement={id:string;sku:string;product:string;direction:Direction;quantity:number;reference:string;date:string;
  before?:number;after?:number;netCents?:number;price?:number;cost?:number|null;expiry?:string};
export type Batch={sku:string;received:string;reference:string;quantity:number;expiry:string;unitCost:number|null};
export type Inventory={products:Product[];movements:Movement[];batches:Batch[]};
export const incoming=(direction:Direction)=>direction.endsWith(' in');
export function availableUnits(inventory:Inventory,product:Product,today:string){
  return product.stock-inventory.batches.reduce((n,b)=>n+(b.sku===product.sku&&b.expiry&&b.expiry<today?b.quantity:0),0);
}
export const inventoryKey=(station:string)=>'maestro_shop_inventory_'+station;
export function readInventory(key:string):Inventory{
  const data=JSON.parse(localStorage.getItem(key)??'{"products":[],"movements":[],"batches":[]}');
  if(!Array.isArray(data.products)||!Array.isArray(data.movements)||!Array.isArray(data.batches)) throw new Error('Invalid inventory records.');
  return data;
}

export type Entry={sku:string;direction:Direction;quantity:number;reference:string;unitCost:number|'';price:number|'';expiry:string};
export function moveInventory(current:Inventory,entry:Entry,date:string,id:string):Inventory{
  const {sku,direction,quantity,price,unitCost,expiry}=entry;
  const product=current.products.find(p=>p.sku===sku);
  if(!product)throw new Error('Select a product.');
  const count=direction==='Stocktake';
  const receipt=incoming(direction);
  const sale=direction==='Sale';
  if(!Number.isSafeInteger(quantity)||quantity<(count?0:1))throw new Error('Enter a valid whole number of units.');
  if(sale && (price===''||!Number.isFinite(price)||price<0))throw new Error('Enter a valid unit selling price.');
  if(receipt && unitCost!=='' && (!Number.isFinite(unitCost)||unitCost<0))throw new Error('Invalid unit cost.');
  const today=getLocalDayKey(new Date(date));
  if(sale && quantity>availableUnits(current,product,today))throw new Error('Sale exceeds available unexpired stock.');
  const before=product.stock;
  const after=count?before:before+(receipt?quantity:-quantity);
  if(after<0)throw new Error('Quantity exceeds stock on hand.');
  const movement:Movement={id,sku,product:product.name,direction,quantity,reference:entry.reference.trim()||id,date,before,after};
  const batches=current.batches.map(b=>({...b}));
  if(receipt){
    batches.push({sku,received:date,reference:movement.reference,quantity,expiry,unitCost:unitCost===''?null:Math.round(unitCost*100)/100});
    movement.expiry=expiry;
  }else if(!count){
    const lots=batches.filter(b=>b.sku===sku).sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999')||a.received.localeCompare(b.received));
    let remaining=quantity,cost=0,known=true;
    for(const lot of lots){
      if(!remaining)break;
      if(sale && lot.expiry && lot.expiry<today)continue;
      const used=Math.min(lot.quantity,remaining);
      if(lot.unitCost===null)known=false;
      else cost+=Math.round(lot.unitCost*100)*used;
      lot.quantity-=used;
      remaining-=used;
    }
    if(remaining)throw new Error('Available batch quantities do not match stock. Check inventory.');
    if(sale){
      movement.price=Math.round(Number(price)*100)/100;
      movement.cost=known?cost/100:null;
    }
  }
  return {products:current.products.map(p=>p.sku===sku?{...p,stock:after}:p),
    batches:batches.filter(b=>b.quantity>0),movements:[movement,...current.movements]};
}
