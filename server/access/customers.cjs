'use strict';
const model=require('./customer-engine.cjs');
const {randomBytes,scryptSync,timingSafeEqual,randomUUID,createHash}=require('node:crypto');
const {check}=model;
function hash(s){
 const salt=randomBytes(16).toString('hex');
 return salt+':'+scryptSync(s,salt,32).toString('hex');
}
function verify(s,stored){
 const [salt,key]=stored.split(':');
 return timingSafeEqual(Buffer.from(key,'hex'),scryptSync(s,salt,32));
}
const fingerprint=s=>createHash('sha256').update(s).digest('hex');
function enabled(){
 check(process.env.MAESTRO_CUSTOMERS_SHARED==='1','Connect checkout to the shared company database and enable Customers. Offline account spending is disabled.');
}
async function load(c,a,shift,write,currency){
 enabled();
 const time=new Date();
 const ctx={actor:a.id,user:a.name,station:a.current,shift,time:time.toISOString(),day:model.dayKey(time),grants:a.role.grants};
 if(!currency)currency=(await require('./pos.cjs').region(c,a)).currency.code;
 if(write)await c.query('INSERT INTO maestro_customers(company,book) VALUES($1,$2) ON CONFLICT DO NOTHING',[a.company_id,model.empty(currency)]);
 const {rows}=await c.query('SELECT book FROM maestro_customers WHERE company=$1'+(write?' FOR UPDATE':''),[a.company_id]);
 const book=rows[0]?.book??model.empty(currency);
 check(currency===book.currency,'Customer currency does not match this station.');
 return {book,ctx};
}
async function save(c,a,book){
 const posting=book.events.at(-1);
 const appended=book.audit.slice(book.audit.at(-1).kind==='Preset settled'?-2:-1);
 for(const log of appended)await c.query('INSERT INTO maestro_customer_journal(company,station,reference,change,posting) VALUES($1,$2,$3,$4,$5)',
  [a.company_id,a.current,log.id,log,posting?.id===log.id?posting:null]);
 await c.query('UPDATE maestro_customers SET book=$2,updated_at=now() WHERE company=$1',[a.company_id,book]);
}
async function attempt(db,a){
 enabled();
 const {rows}=await db.query(`INSERT INTO maestro_customer_attempts AS t VALUES($1,$2,now(),1)
  ON CONFLICT(company,operator_id) DO UPDATE SET
   attempts=CASE WHEN t.started<now()-interval '5 minutes' THEN 1 ELSE t.attempts+1 END,
   started=CASE WHEN t.started<now()-interval '5 minutes' THEN now() ELSE t.started END
  RETURNING attempts`,[a.company_id,a.id]);
 check(rows[0].attempts<=8,'Too many verification attempts. Retry in five minutes.');
}
async function reset(c,a){
 await c.query('DELETE FROM maestro_customer_attempts WHERE company=$1 AND operator_id=$2',[a.company_id,a.id]);
}
async function rejected(db,a,id,error){
 if(!id||error.status!==409||process.env.MAESTRO_CUSTOMERS_SHARED!=='1')return;
 await db.transaction(async c=>{
  const {book,ctx}=await load(c,a,'',true);
  if(!book.people.some(p=>p.id===id))return;
  model.audit(book,ctx,randomUUID(),id,'Rejected',error.message,'','');
  await save(c,a,book);
 }).catch(()=>{});
}
// Only explicitly configured, monitored station nozzles can accept a volume preset.
// Never override a controller price with a value received from the browser.
async function options(db,c,a){
 if(!process.env.MAESTRO_CUSTOMER_NOZZLES||!['pos.sell','pumps.authorize','customers.balance'].every(p=>a.role.grants.includes(p)))return [];
 const configured=JSON.parse(process.env.MAESTRO_CUSTOMER_NOZZLES);
 const mapping=configured[a.current];
 if(!Array.isArray(mapping))return [];
 let service;
 try{service=require('./nozzles.cjs').checkStation(db,a)}catch{return []}
 if(service.feedLost||!service.customerPreset)return [];
 const {rows}=await c.query(`SELECT sa.pump_id AS pump,sa.attendant_id AS attendant,t.full_name AS name FROM shift_attendants sa
  JOIN shifts s ON s.id=sa.shift_id JOIN attendants t ON t.id=sa.attendant_id
  WHERE s.company_id=$1 AND s.station_id=$2 AND s.status='open' AND s.end_datetime IS NULL
    AND t.company_id=s.company_id AND t.station_id=s.station_id AND t.is_active`,[a.company_id,a.current]);
 return mapping.flatMap(({pump,nozzle,product,price})=>{
  if(![pump,nozzle,price].every(n=>Number.isSafeInteger(n)&&n>0)||!product)return [];
  return rows.filter(r=>r.pump===pump).map(({attendant,name})=>({pump,nozzle,product,price,attendant,name}));
 });
}
async function preset(db,a,b){
 check(['customers.view','customers.balance','pos.sell','pumps.authorize'].every(k=>a.role.grants.includes(k)),'Customer pump access required.');
 check(typeof b.id==='string'&&/^[a-zA-Z0-9-]{8,60}$/.test(b.id)&&Number.isFinite(b.litres)&&b.litres>0&&b.litres<=99999&&Number(b.litres.toFixed(2))===b.litres,'Check the preset volume.');
 await attempt(db,a);
 const result=await db.transaction(async c=>{
  const {rows}=await c.query("SELECT id FROM shifts WHERE company_id=$1 AND station_id=$2 AND status='open' AND end_datetime IS NULL FOR UPDATE",[a.company_id,a.current]);
  check(rows.length===1&&!await require('./pos.cjs').offloading(c,a,true),'Check the open shift and fuel delivery status.');
  const config=(await options(db,c,a)).find(x=>x.pump===b.pump&&x.nozzle===b.nozzle&&x.attendant===b.attendant&&x.price===b.price&&x.product===b.product);
  check(config,'Preset is unavailable. Refresh nozzle and attendant details.');
  const {book,ctx}=await load(c,a,rows[0].id,true);
  const p=b.selection,customer=model.find(book,p.id);
  check(!book.people.some(x=>x.hold?.station===ctx.station&&x.hold.pump===b.pump)&&!customer.hold,'There is already a pending preset.');
  check(!Number(p.redeem)&&customer.terms.mode!=='Cash','Presets require a funded account and no redemption.');
  const lines=[{id:config.product,name:config.product,pump:config.pump,qty:1,litres:b.litres,price:Math.round(config.price*b.litres)}];
  const {total}=model.quote(book,p,lines,ctx.day);
  model.settle(structuredClone(book),ctx,{id:b.id,customer:p,lines,parts:[{method:'Account',value:total}]},verify,true);
  customer.hold={id:b.id,station:ctx.station,pump:b.pump,nozzle:b.nozzle,product:b.product,litres:b.litres,total,time:ctx.time,vehicle:p.vehicle,driver:p.driver};
  customer.version++;
  model.audit(book,ctx,b.id,p.id,'Fuel preset','Assigned attendant '+config.name,'',customer.hold);
  await save(c,a,book);
  await reset(c,a);
  return {config,shift:ctx.shift,total};
 }).catch(async err=>{await rejected(db,a,b.selection?.id,err);throw err});
 // Keep the hold if the controller response is lost. Never repeat an uncertain command.
 try{
  await require('./nozzles.cjs').checkStation(db,a).customerPreset(result.config,b.litres);
 }catch{check(false,'Preset not confirmed. Check the actual pump and have a manager review the account hold.')}
 return {total:result.total};
}
async function handle(db,a,method,b){
 check(a.role.grants.includes('customers.view'),'Customer access required.');
 if(method==='POST'&&b.kind==='Preset')return preset(db,a,b);
 const scan=b.kind==='Scan',test=b.kind==='Check';
 if(scan||test)await attempt(db,a);
 return db.transaction(async c=>{
  let shift='';
  if(method==='POST'&&!scan){
   const {rows}=await c.query("SELECT id FROM shifts WHERE station_id=$1 AND company_id=$2 AND status='open' AND end_datetime IS NULL FOR UPDATE",[a.current,a.company_id]);
   if(rows.length===1)shift=rows[0].id;
  }
  const {book,ctx}=await load(c,a,shift,method==='POST'&&!test&&!scan);
  if(method==='GET')return {...model.view(book,ctx),presets:await options(db,c,a)};
  if(scan){
   const code=String(b.code||'').trim();
   check(code&&code.length<=150,'Scan a customer credential.');
   const token=fingerprint(code);
   for(const p of book.people){
    const v=p.vehicles.find(x=>x.tag===code),d=p.drivers.find(x=>x.tag===code);
    const auth=v?'Vehicle RFID':d?'Driver RFID':['RFID','Customer card','QR'].find(key=>book.secrets[p.id+':'+key]?.lookup===token);
    if(auth){
     check(model.view(book,ctx).people.some(x=>x.id===p.id),'Account unavailable.');
     await reset(c,a);
     return {id:p.id,auth,vehicle:v?.id,driver:d?.id};
    }
   }
   check(false,'Unknown credential.');
  }
  if(test){
   check(a.role.grants.includes('pos.sell'),'Cashier access required.');
   const {product,litres,price,pump}=b;
   check(typeof product==='string'&&product.length&&product.length<100&&Number.isFinite(litres)&&litres>0&&Number.isSafeInteger(price)&&price>0,'Check product, volume and price.');
   const lines=[{name:product,id:product,pump,qty:1,litres,price:Math.round(litres*price)}];
   const {total}=model.quote(book,b.selection,lines,ctx.day);
   const parts=[{method:model.find(book,b.selection.id).terms.mode==='Cash'?'Cash':'Account',value:total}];
   model.settle(book,ctx,{id:randomUUID(),customer:b.selection,lines,parts},verify,true);
   await reset(c,a);
   return {total};
  }
  const count=book.audit.length;
  const id=model.apply(book,ctx,b,hash);
  if(book.audit.length>count){
   if(b.kind==='Credential'&&['RFID','Customer card','QR'].includes(b.fields.method)){
    const lookup=fingerprint(b.fields.code.trim());
    check(!Object.values(book.secrets).some(x=>x.lookup===lookup),'Credential already in use.');
    book.secrets[id+':'+b.fields.method].lookup=lookup;
   }
   await save(c,a,book);
  }
  return {id};
 }).catch(async err=>{if(test)await rejected(db,a,b.selection?.id,err);throw err});
}
async function prepare(c,a,b,e){
 check(!b.discount,'Remove manual discounts for registered sales.');
 const {book,ctx}=await load(c,a,e.shift,true,e.region.currency.code);
 const {q,receipt,e:posting}=model.settle(book,ctx,{id:e.id,lines:e.lines,parts:e.parts,customer:b.selection},verify);
 e.customer=receipt;e.lines=q.items;e.discount=q.saving+q.reward;
 await reset(c,a);
 return async inventory=>{
  posting.tax=e.vat.amount;
  for(const item of posting.items)if(item.shop)item.cost=inventory.events.find(x=>x.kind==='sale'&&x.ref===e.id&&x.sku===item.id)?.cost??null;
  await save(c,a,book);
 };
}
module.exports={handle,prepare,attempt,rejected};
