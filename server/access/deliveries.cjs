'use strict';
const {randomUUID}=require('node:crypto');
const {tanks:registered,calibrated}=require('./calibration.cjs')
const {startReadings,finishReceipt}=require('./delivery-engine.cjs');
const {offloading}=require('./pos.cjs');
const {checkStation}=require('./nozzles.cjs');
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{status:409});};
const scope=a=>[a.current,a.company_id];
const decimal=v=>typeof v==='number'?v:typeof v==='string'&&/^-?\d+(\.\d+)?$/.test(v)?Number(v):NaN;

// Consume real probe events. The legacy HTTP list replaces lastUpdate on every read.
function gauge(packet,t,now){
  const p=packet?.status;
  if(!p||now-packet.at>30000||packet.at>now||p.Error||p.InTankDeliveryDetected===true)return;
  if(p.Probe!=null&&Number(p.Probe)!==t.number)return;
  if(!/^(ok|normal|online|active|connected|ready|idle|low|critical|water_detected|overfill)$/i.test(String(p.Status).trim()))return;
  if(p.FuelGradeName&&String(p.FuelGradeName).trim().toLowerCase()!==t.grade.trim().toLowerCase())return;
  const measured=p.DateTime?Date.parse(p.DateTime):packet.at;
  if(!Number.isFinite(measured)||measured>now+5000||now-measured>30000)return;
  const mm=decimal(p.ProductHeight),litres=p.ProductVolume==null?decimal(p.ProductVolumeFloat)*100:decimal(p.ProductVolume);
  if(!Number.isFinite(mm)||mm<0||!Number.isFinite(litres)||litres<0||litres>t.capacity)return;
  const reading={mm,litres,at:packet.at,measured};
  if(Number.isFinite(decimal(p.Temperature)))reading.temperature=decimal(p.Temperature);
  if(Number.isFinite(decimal(p.WaterHeight)))reading.water=decimal(p.WaterHeight);
  return reading;
}

async function site(c,a,service){
  const tanks=(await registered(c,a)).map(calibrated);
  const {rows:pumps}=await c.query('SELECT pts2_pump_id AS number FROM pumps WHERE station_id=$1 AND is_active',[a.current]);
  const now=Date.now();
  let blocked='';
  if(!service)blocked='The station controller service is unavailable.';
  else if(!tanks.length||tanks.some(t=>!t.grade||!Number.isInteger(t.number)||t.number<=0||!(t.capacity>0))||new Set(tanks.map(t=>t.number)).size!==tanks.length)
    blocked='Check tank numbers, products and capacities in station settings.';
  else {
    const {watch,driver}=service;
    const rows=watch.snapshot();
    const idle=n=>rows.some(r=>r.pump===n&&r.position==='Down'&&r.flow==='No flow'&&r.authorization!=='Authorised'&&
      watch.canAuthorize(n,now)&&!r.blocked&&!r.offline);
    if(!pumps.length||driver.pending.size||driver.busy.size||driver.closures.size||!pumps.every(p=>idle(p.number))||rows.some(r=>!idle(r.pump)))
      blocked='Wait for fresh idle readings from every pump, with all nozzles down and no pending authorisations.';
    for(const t of tanks)t.gauge=gauge(driver.probes.get(t.number),t,now);
  }
  return {blocked,tanks,serverTime:now};
}
async function active(c,a){
  const {rows}=await c.query('SELECT delivery FROM maestro_fuel_deliveries WHERE station=$1 AND company=$2 AND closed IS NULL',scope(a));
  return rows[0]?.delivery??null;
}
function closingSample(tanks,r,d){
  const p=tanks.find(t=>t.id===r.tank.id&&t.number===r.tank.number&&t.grade===r.tank.grade)?.gauge;
  if(p&&p.at>(r.readyAt??d.finished)&&p.measured>(r.readyAt??d.finished)&&p.measured>r.before.measured)return p;
}

// Continue collecting after the manager leaves the screen. Only station packets can supply these values.
function onProbe(db,service){
  const {driver,company,station}=service;
  const pending=driver.closing;
  if(!pending?.finished||pending.receipts[0].after||driver.capturing||driver.starting)return;
  if(!pending.receipts.every(r=>driver.probes.get(r.tank.number)?.at>pending.finished))return;
  const a={current:station,company_id:company};
  driver.capturing=db.transaction(async c=>{
    await offloading(c,a,true);
    const d=await active(c,a);
    if(d?.id!==pending.id||d.receipts[0].after)return true;
    const {tanks}=await site(c,a,service);
    for(const r of d.receipts){
      r.after=closingSample(tanks,r,d);
      if(!r.after)return false;
    }
    await c.query('UPDATE maestro_fuel_deliveries SET delivery=$1 WHERE id=$2 AND closed IS NULL',[d,d.id]);
    return true;
  }).then(done=>{if(done&&driver.closing===pending)driver.closing=null;})
    .catch(e=>console.error('Closing delivery ATG capture failed. Retrying on the next probe reading.',e.code??e.name))
    .finally(()=>{driver.capturing=null;});
}
async function handle(db,a,path,body){
  let service;
  try{service=checkStation(db,a);}catch(e){if(e.status!==503)throw e;}
  if(path==='/handover/deliveries'){
    const {rows}=await db.query('SELECT delivery FROM maestro_fuel_deliveries WHERE station=$1 AND company=$2 AND closed IS NOT NULL ORDER BY started DESC',scope(a));
    return {history:rows.map(r=>r.delivery),active:await active(db,a),...await site(db,a,service)};
  }
  check(service,'Station controller unavailable. Check the station service.');
  const action=path.split('/').at(-1),driver=service.driver;
  check(!driver.starting,'A delivery update is already in progress. Refresh the register.');
  // Keep normal, RFID, resume and unlock commands out during the DB commit.
  driver.starting=true;
  try{
    const delivery=await db.transaction(async c=>{
      await offloading(c,a,true);
      const existing=await active(c,a);
      const {blocked,tanks,serverTime:now}=await site(c,a,service);
      const staff=a.name||a.username;
      const actor={id:a.id,name:staff};
      if(action==='start'){
        check(!existing,'A delivery is already open. Resume it from the register.');
        check(!blocked,blocked);
        check(body.confirmed===true,'Confirm the quality and site checks before starting.');
        const f=body.form;
        const receipts=startReadings(f,tanks,now);
        const reference=f.reference.trim().toUpperCase();
        const d={id:randomUUID(),form:f,started:now,operator:staff,startedBy:actor,receipts};
        const inserted=await c.query(`INSERT INTO maestro_fuel_deliveries(station,company,id,reference,delivery)
          VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[...scope(a),d.id,reference,d]);
        check(inserted.rowCount,'Delivery reference already exists. Check the register.');
        return d;
      }
      const d=existing;
      check(d&&body.id===d.id,'This delivery has changed. Refresh the register.');
      if(action==='finish'){
        check(!d.finished,'Offloading already finished.');
        const {rows:sales}=await c.query(`SELECT fuel_grade_name grade,volume::float volume,
          coalesce(to_jsonb(p)->>'tank_id',to_jsonb(p)->>'tank') tank FROM pump_report_transactions p
          WHERE station_id=$1 AND company_id=$2 AND end_time>$3 AND end_time<=$4 AND volume>0`,
          [...scope(a),new Date(d.started),new Date(now)]);
        for(const r of d.receipts){
          r.readyAt=now+(r.tank.settling||0)*60000;
          r.sold=0;
          for(const sale of sales){
            const matches=sale.tank?tanks.filter(t=>t.id===sale.tank||String(t.number)===sale.tank):
              tanks.filter(t=>t.grade.trim().toLowerCase()===sale.grade?.trim().toLowerCase());
            if(matches.length===1&&matches[0].id===r.tank.id)r.sold+=sale.volume;
            else if(!matches.length||matches.length>1&&matches.some(t=>t.id===r.tank.id))r.unallocated=true;
          }
        }
        d.finished=now;d.finishedBy=staff;d.finisher=actor;
      }else if(action==='capture'){
        check(d.finished,'Finish offloading before capturing closing readings.');
        if(d.receipts.every(r=>r.after))return d;
        for(const r of d.receipts){
          const p=closingSample(tanks,r,d);
          check(p,
            'Waiting for a new closing ATG reading for tank '+r.tank.number+'.');
          r.after=p;
        }
      }else{
        check(action==='close'&&d.finished&&body.confirmed===true,'Confirm the closing comparison first.');
        check(!blocked,blocked);
        check(typeof body.remarks==='string'&&body.remarks.length<=1000,'Check closing remarks.');
        for(const r of d.receipts){
          check(r.after,'Waiting for closing ATG readings.');
          check(!r.unallocated||body.remarks.trim(),'Explain unmapped pump sales and account for them in other movements.');
          finishReceipt(r,body.dips?.[r.tank.id],now,body.remarks);
        }
        d.closed=now;d.closedBy=staff;d.closer=actor;d.remarks=body.remarks;
      }
      await c.query('UPDATE maestro_fuel_deliveries SET delivery=$1,closed=$2 WHERE id=$3',[d,d.closed?new Date(d.closed):null,d.id]);
      return d;
    });
    driver.offload=delivery.closed?null:delivery.form.reference;
    driver.closing=delivery.finished&&!delivery.receipts[0].after?delivery:null;
    return delivery;
  }finally{driver.starting=false;}
}
module.exports={handle,gauge,active,onProbe};
