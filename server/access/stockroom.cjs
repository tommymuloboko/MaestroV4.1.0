'use strict';
const {emptyBook,post,shopItems,sell}=require('./stock-engine.cjs');
function check(ok,message){
 if(!ok)throw Object.assign(new Error(message),{status:409});
}
// Keep lock order deterministic for concurrent transfers between stations.
async function lock(c,company,station){
 const args=[company,station];
 const inserted=await c.query('INSERT INTO maestro_stockroom(company,station,book) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[...args,emptyBook()]);
 const {rows:[{book}]}=await c.query('SELECT book FROM maestro_stockroom WHERE company=$1 AND station=$2 FOR UPDATE',args);
 if(inserted.rowCount){
  const {rows}=await c.query('SELECT * FROM maestro_pos_products WHERE company=$1 AND station=$2 FOR UPDATE',args);
  for(const p of rows){
   const category=p.category||'Other';
   if(!book.categories.includes(category))book.categories.push(category);
   book.products.push({sku:p.sku,name:p.name,unit:'Each',category,price:p.price,brand:'',barcode:p.barcode||'',min:0});
   if(p.stock)book.lots.push({sku:p.sku,location:'Shop',batch:'Opening',source:'Opening',expiry:'',cost:null,qty:p.stock});
  }
  if(rows.length)await save(c,company,station,book);
 }
 return book;
}
async function save(c,company,station,book){
 await c.query('UPDATE maestro_stockroom SET book=$3 WHERE company=$1 AND station=$2',[company,station,book]);
}
async function handle(db,a,path,body,method){
 return db.transaction(async c=>{
  const current=a.current,company=a.company_id;
  const stations=a.stations;
  const read=method==='GET';
  const dest=!read&&body.kind==='transfer'?body.input?.destination:'';
  if(dest)check(dest!==current&&stations.some(s=>s.id===dest),'Select an assigned destination station.');
  const books=new Map();
  for(const id of [current,dest].filter(Boolean).sort())books.set(id,await lock(c,company,id));
  const book=books.get(current);
  const {rows}=await c.query("SELECT product FROM maestro_pos_no_vat WHERE station=$1 AND kind='shop'",[current]);
  const exempt=new Set(rows.map(r=>r.product));
  if(!read){
   check(body.station===current&&body.revision===book.revision,'Stock changed. Refresh and check your entry before saving.');
   check(typeof body.kind==='string'&&body.input&&typeof body.input==='object'&&!Array.isArray(body.input),'Invalid entry.');
   check((body.kind==='payment')===(path==='/handover/stock/payment'),'Incorrect posting route.');
   const input={...body.input,origin:stations.find(s=>s.id===current).name,destination:stations.find(s=>s.id===dest)?.name};
   const previous=body.kind==='price'||(body.kind==='productEntry'&&input.editSku)?book.products.find(p=>p.sku===(body.kind==='price'?input.sku:input.editSku))?.price:undefined;
   if(['order','quote'].includes(body.kind)&&input.lines!==undefined){
    const region=await require('./pos.cjs').region(c,a);
    input.rate=String(region.registered?region.vatRate:0);
   }
   post(book,body.kind,input,a.name||a.id,new Date().toISOString(),books.get(dest),exempt);
   if(previous!==undefined&&previous>book.events[0].amount)a.checkLimit('maxPriceDropPct',previous-book.events[0].amount,previous);
   for(const [id,value] of books)await save(c,company,id,value);
  }
  // Project existing station exclusions for display without copying them into product settings.
  const products=book.products.map(p=>exempt.has(p.sku)?{...p,stationExempt:true}:p);
  const suppliers=a.role.grants.includes('inventory.supplier')?book.suppliers:
   book.suppliers.map(({bank,accountName,accountNumber,tpin,...profile})=>profile);
  return {book:{...book,products,suppliers},stations,station:current};
 });
}
module.exports={lock,save,sell,list:shopItems,handle};
