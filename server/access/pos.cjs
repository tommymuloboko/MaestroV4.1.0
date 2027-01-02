'use strict';
function check(ok,message){
  if(!ok)throw Object.assign(new Error(message),{status:409});
}
const profiles=require('./countryProfiles.json');
async function region(c,a,change){
  const args=[a.current,a.company_id];
  if(change){
    check(typeof change.country==='string'&&Object.hasOwn(profiles,change.country)&&typeof change.registered==='boolean'&&
      (change.taxFuel===undefined||typeof change.taxFuel==='boolean'),'Check country and VAT status');
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',['region:'+a.current]);
    const saved=await c.query(`INSERT INTO maestro_station_region(station,company,country,registered,changed_by,tax_fuel)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(station) DO UPDATE SET country=excluded.country,
      registered=excluded.registered,changed_by=excluded.changed_by,tax_fuel=excluded.tax_fuel,changed_at=now()
      WHERE maestro_station_region.company=excluded.company`,[...args,change.country,change.registered,a.id,change.taxFuel??true]);
    check(saved.rowCount===1,'Check the selected station');
  }
  const {rows:[record]}=await c.query('SELECT country,registered,tax_fuel FROM maestro_station_region WHERE station=$1 AND company=$2',args);
  const country=record?.country??'ZM';
  check(Object.hasOwn(profiles,country),'Unknown station country');
  const profile=profiles[country];
  return {station:a.current,country,registered:record?.registered??true,configured:!!record,...profile,taxFuel:record?.tax_fuel??true};
}
const methods=['Cash','Card','Mobile Money','Account','MaestroPay'];
const money=n=>Number.isSafeInteger(n)&&n>0&&n<1e12;
const valid=s=>typeof s==='string'&&s.trim().length>0&&s.length<=120;
// Starting an offload and posting a sale take the same transaction-scoped lock.
async function offloading(c,a,serialize=false){
  if(serialize)await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',['offload:'+a.current]);
  const {rows}=await c.query('SELECT reference FROM maestro_fuel_deliveries WHERE station=$1 AND company=$2 AND closed IS NULL',[a.current,a.company_id]);
  return rows[0]?.reference??null;
}
function validate(b,stock,unpaid){
  check(Array.isArray(b.lines)&&b.lines.length&&b.lines.length<=250,'Check cart');
  const seen=new Set();
  let gross=0,shop=0;
  const lines=b.lines.map(line=>{
    const source=(line.shop?stock:unpaid).find(x=>x.id===line.id);
    const key=JSON.stringify([!!line.shop,line.id]);
    check(source&&!seen.has(key)&&money(source.price)&&source.price===line.price,'Price or availability changed. Refresh sale.');
    seen.add(key);
    check(Number.isInteger(line.qty)&&line.qty>0&&line.qty<100000&&(line.shop?source.trackStock===false||line.qty<=source.stock:line.qty===1),'Check quantity');
    check(!source.shop||source.taxPercent===line.taxPercent,'Product VAT changed. Refresh sale.');
    gross+=source.price*line.qty;
    if(line.shop)shop+=source.price*line.qty;
    const saved={...source,qty:line.qty};
    delete saved.image;
    return saved;
  });
  check(Number.isSafeInteger(b.discount)&&b.discount>=0&&b.discount<=shop&&money(gross-b.discount),'Discount must be within shop sales');
  if(b.action==='Sale'){
    check(Array.isArray(b.parts)&&new Set(b.parts.map(p=>p.method)).size===b.parts.length&&b.parts.length&&b.parts.length<=5&&b.parts.every(p=>methods.includes(p.method)&&money(p.value)&&(p.method==='Cash'||valid(p.ref)))&&
      (b.selection||b.parts.reduce((n,p)=>n+p.value,0)===gross-b.discount),'Check tender amounts and references');
  }
  return lines;
}
async function exclusions(c,a){
  const {rows}=await c.query('SELECT kind,product FROM maestro_pos_no_vat WHERE station=$1',[a.current]);
  return rows.map(r=>r.kind+':'+r.product);
}
// Shared by the register and the final shift handover check.
const ticketPaid=`(p.is_paid OR EXISTS(SELECT 1 FROM maestro_pos_fuel f WHERE f.station=$1 AND f.ticket=p.id))`;
const ticketScope=`station_id=$1 AND company_id=$2 AND end_time >= $3 AND end_time<=now()
        AND amount>0 AND volume>0`;
async function handle(db,a,path,b){
  const registered=b.selection&&b.action==='Sale';
  if(registered)await require('./customers.cjs').attempt(db,a);
  return db.transaction(async c=>{
    const args=[a.current,a.company_id];
    const {rows:shifts}=await c.query("SELECT id,start_datetime,end_datetime FROM shifts WHERE station_id=$1 AND company_id=$2 AND status='open' FOR UPDATE",args);
    check(shifts.length<2&&!shifts[0]?.end_datetime,'Check the open station shift');
    const shift=shifts[0];
    check(shift,'Open a station shift first');
    const scope=[...args,shift.id];
    const journal="FROM maestro_pos WHERE station=$1 AND company=$2 AND shift=$3";
    const inventory=require('./stockroom.cjs');
    let book;
    const load=async(history=false)=> {
      book=await inventory.lock(c,a.company_id,a.current);
      const stock=inventory.list(book,new Date().toISOString());
      const tickets=(await c.query(`SELECT p.id::text id,p.end_time AS time,
        ${ticketPaid} paid,p.pump_id pump,coalesce(to_jsonb(p)->>'nozzle',to_jsonb(p)->>'nozzle_number') nozzle,p.transaction_number::text ticket,
        coalesce(p.fuel_grade_name,'Fuel') name,
        coalesce(person.full_name,p.pts_user_id::text,'Unassigned') attendant,
        person.id "attendantId",person.num "attendantNo",
        p.volume::float litres,round(p.price*100)::int "unitPrice",round(p.amount*100)::int price FROM pump_report_transactions p
        LEFT JOIN LATERAL (
          SELECT string_agg(matches.full_name,', ' ORDER BY matches.full_name) full_name,
            CASE WHEN count(*)=1 THEN min(matches.id::text) END id,
            CASE WHEN count(*)=1 THEN min(matches.num) END num
          FROM (
            SELECT a.id,a.full_name,to_jsonb(a)->>'attendant_no' num,
              dense_rank() OVER (ORDER BY coalesce(a.tag_number=nullif(p.tag,''),false) DESC) priority
            FROM attendants a WHERE a.station_id=$1 AND a.company_id=$2
              AND (a.tag_number=nullif(p.tag,'') OR EXISTS (
                SELECT 1 FROM shift_attendants sa WHERE sa.shift_id=$4 AND sa.pump_id=p.pump_id AND sa.attendant_id=a.id
              ))
          ) matches WHERE matches.priority=1
        ) person ON true
        WHERE ${ticketScope}
        ORDER BY end_time DESC ${history?'':'FOR UPDATE OF p'}`,[...args,shift.start_datetime,shift.id])).rows;
      return {stock,unpaid:tickets.filter(t=>!t.paid).map(t=>({...t,qty:1})),paid:history?tickets.filter(t=>t.paid).map(t=>({...t,qty:1})):[]};
    };
    if(path==='/handover/pos'){
      const events=(await c.query('SELECT entry '+journal+' ORDER BY recorded DESC',scope)).rows.map(x=>x.entry)
        .filter(e=>e.action!=='Sale'||a.role.grants.includes('pos.reprint'))
        .map(e=>e.action==='Sale'?{...e,parts:e.parts.map(({method,value})=>({method,value}))}:e);
      return {shift,events,offloading:await offloading(c,a),noVat:await exclusions(c,a),region:await region(c,a),...await load(true)};
    }
    check(b.shift===shift.id&&valid(b.id),'Refresh shift');
    async function markActive(terminal){
      check(valid(terminal),'Cart terminal required');
      await c.query(`INSERT INTO maestro_pos_carts VALUES($1,$2,$3,$4,$5,now()+interval '2 minutes')
        ON CONFLICT(station,shift,operator_id,terminal) DO UPDATE SET expires=excluded.expires`,[...scope,a.id,terminal]);
    }
    if(path==='/handover/pos/cart'){
      check(typeof b.active==='boolean','Cart status required');
      const params=[...scope,a.id,b.id];
      if(b.active)await markActive(b.id);
      else await c.query('DELETE FROM maestro_pos_carts WHERE station=$1 AND company=$2 AND shift=$3 AND operator_id=$4 AND terminal=$5',params);
      return {active:b.active};
    }
    const prior=(await c.query('SELECT entry '+journal+' AND ref=$4',[...scope,b.id])).rows[0];
    if(prior){check(prior.entry.operator===a.id&&prior.entry.action===b.action,'Duplicate reference');return prior.entry}
    const e={id:b.id,shift:shift.id,operator:a.id,cashier:a.name,time:new Date().toISOString(),action:b.action};
    const routes={Sale:b.discount?'discount':'sell',Hold:'sell',Recall:'sell','No Sale':'sell',Void:'void','Pay In':'cash','Pay Out':'cash','Safe Drop':'cash'};
    check(Object.hasOwn(routes,b.action)&&path==='/handover/pos/'+routes[b.action],'Invalid operation');
    if(b.action==='Sale'&&process.env.MAESTRO_CUSTOMERS_SHARED==='1'&&b.parts?.some(p=>p.method==='Account'))check(registered,'Select a registered customer.');
    if(b.action==='Sale')check(!await offloading(c,a,true),'Sales paused for fuel offloading. Keep the cart and retry after reconciliation.');
    if(b.action==='Sale'||b.action==='Hold'){
      const {stock,unpaid}=await load();
      e.lines=validate(b,stock,unpaid);
      e.discount=b.discount;
      if(b.action==='Sale'&&b.discount){
        const subtotal=e.lines.reduce((sum,line)=>sum+(line.shop?line.price*line.qty:0),0);
        a.checkLimit('maxDiscountPct',b.discount,subtotal);
      }
      if(b.action==='Sale'){
        // Unit prices include VAT. Only shop items participate in the cart discount.
        await c.query('SELECT pg_advisory_xact_lock_shared(hashtext($1))',['region:'+a.current]);
        e.region=await region(c,a);
        if(b.region||e.region.country!=='ZM'||!e.region.registered||!e.region.taxFuel){
          check(b.region?.country===e.region.country&&b.region?.currency?.code===e.region.currency.code&&
            b.region?.vatRate===e.region.vatRate&&b.region?.registered===e.region.registered&&b.region?.taxFuel===e.region.taxFuel,
            'Station currency or VAT changed. Refresh the sale and confirm payment again.');
        }

        e.parts=b.parts.map(({method,value,ref})=>({method,value,ref:method==='Cash'?'':ref.trim()}));
        const publish=registered?await require('./customers.cjs').prepare(c,a,b,e):null;
        e.vat=require('./vat.cjs').cartVat(e.lines,e.discount,e.region,await exclusions(c,a));
        check(b.counts==null||b.received!=null,'Missing cash received');
        if(b.received!=null){
          check(e.parts.length===1&&e.parts[0].method==='Cash'&&money(b.received)&&b.received>=e.parts[0].value,'Check cash received');
          e.received=b.received;
          if(b.counts!=null){
            const faces=e.region.notes.map(note=>String(note*100));
            if(e.region.country==='ZM')faces.push('500','200','100','50','10','5');
            const other=b.otherCash??0;
            check(other===0||(e.region.country!=='ZM'&&money(other)),'Check other cash');
            const entries=Object.entries(b.counts);
            check(!Array.isArray(b.counts)&&entries.every(([face,qty])=>faces.includes(face)&&Number.isInteger(qty)&&qty>0&&qty<=9999999)&&
              entries.reduce((sum,[face,qty])=>sum+Number(face)*qty,other)===b.received,'Check denomination counts');
            e.counts=b.counts;
            if(other)e.otherCash=other;
          }
          check(typeof (b.notes??'')==='string'&&(b.notes??'').length<=250,'Check payment notes');
          e.notes=b.notes??'';
        }
        const info=await c.query(`SELECT name AS "stationName",location,coalesce(to_jsonb(s)->>'phone',to_jsonb(s)->>'telephone') phone
          FROM stations s WHERE id=$1 AND company_id=$2`,args);
        Object.assign(e,info.rows[0]);
        for(const part of e.parts)if(part.ref){
          await c.query('INSERT INTO maestro_pos_refs(station,method,reference) VALUES($1,$2,$3)',[a.current,part.method,part.ref.toLowerCase()]);
        }
        if(e.lines.some(l=>l.shop)){
          inventory.sell(book,e.lines,registered?e.lines.reduce((n,l)=>n+(l.shop?l.rebate:0),0):e.discount,e.id,e.cashier,e.time);
          await inventory.save(c,a.company_id,a.current,book);
        }
        if(publish)await publish(book);
        for(const l of e.lines){
          if(!l.shop){
            const paid=await c.query("UPDATE pump_report_transactions SET is_paid=true WHERE station_id=$1 AND company_id=$2 AND id::text=$3 AND is_paid=false",[...args,l.id]);
            check(paid.rowCount===1,'Sale unavailable');
            await c.query('INSERT INTO maestro_pos_fuel VALUES($1,$2,$3)',[a.current,l.id,e.id]);
          }
        }
      }
    }else if(b.action==='Recall'){
      const held=await c.query("SELECT 1 "+journal+" AND ref=$4 AND entry->>'action'='Hold' AND NOT EXISTS(SELECT 1 "+journal+" AND entry->>'held'=$4)",[...scope,b.held]);
      check(held.rowCount,'Already recalled');
      // Replace the hold with an active cart under the same shift lock.
      await markActive(b.terminal);
      e.held=b.held;
    }else {
      check(valid(b.reason),'Enter a reason');
      e.reason=b.reason;
      if(routes[b.action]==='cash'){check(money(b.value),'Enter amount');e.value=b.value}
    }
    await c.query('INSERT INTO maestro_pos(station,company,shift,ref,entry) VALUES($1,$2,$3,$4,$5)',[...scope,e.id,e]);
    return e;
  }).catch(async err=>{
    if(registered)await require('./customers.cjs').rejected(db,a,b.selection.id,err);
    throw err;
  });
}
module.exports={handle,validate,region,ticketPaid,ticketScope,offloading};
