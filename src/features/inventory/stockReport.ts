import type {Inventory, Movement} from './inventoryData'
import {quantity,type Book} from './stockroom'

export function asInventory(book:Book):Inventory{
 const products=book.products.map(p=>({...p,reorderAt:p.min,stock:quantity(book,p.sku),
  supplier:p.supplier||book.events.find(e=>e.kind==='receive'&&e.sku===p.sku)?.supplier||''}))
 const batches=book.lots.map(l=>({...l,received:book.events.find(e=>e.id===l.source)?.date||'',
  reference:l.batch+' · '+l.location,quantity:l.qty,unitCost:l.cost===null?null:l.cost/100}))
 const movements:Movement[]=[]
 for(const e of book.events){
  // Services count towards sales but have no stock balances.
  const product=products.find(p=>p.sku===e.sku)?.name||e.sku
  const row={id:e.id,sku:e.sku,product,date:e.date,quantity:Math.abs(e.qty),before:e.before,after:e.after,
   expiry:e.expiry,reference:e.kind==='sale'?e.ref:(e.ref||e.id)+' · '+e.location}
  if(e.kind==='sale')movements.push({...row,direction:'Sale',netCents:e.amount,cost:e.cost===null?null:e.cost/100})
  else if(e.before===undefined||e.after===undefined)continue
  else if(e.kind==='count')movements.push({...row,direction:'Stocktake',quantity:e.after})
  else if(e.kind==='transfer'){
   movements.push({...row,direction:'Transfer out'})
   if(e.to&&e.destinationBefore!==undefined)movements.push({...row,id:e.id+'-in',reference:e.ref+' · '+e.to,
    direction:'Transfer in',before:e.destinationBefore,after:e.destinationBefore+e.qty})
  }else movements.push({...row,direction:e.kind==='receive'?'Stock in':e.kind==='return'?'Stock out':e.kind==='incoming'?'Transfer in':e.qty>0?'Adjustment in':'Adjustment out'})
 }
 return {products,batches,movements}
}
