'use strict'
const {randomUUID}=require('node:crypto')
const {legacy,calibrated,revise,recordDip}=require('./calibration-engine.cjs')
const {checkStation}=require('./nozzles.cjs')
function check(ok,message){if(!ok)throw Object.assign(Error(message),{status:409})}
async function tanks(c,a,lock=false){
  const {rows}=await c.query(`SELECT t.id,pts2_tank_id number,fuel_grade grade,capacity_liters::float capacity,
    to_jsonb(t) meta,m.curve,m.initial_mm::float initial,v.versions
    FROM tanks t LEFT JOIN maestro_tank_charts m ON m.tank_id=t.id
    LEFT JOIN maestro_calibrations v ON v.tank=t.id
    WHERE t.station_id=$1 AND t.is_active ORDER BY pts2_tank_id,t.id ${lock?'FOR UPDATE OF t':''}`,[a.current])
  return rows.map(({meta,curve,initial,versions,...t})=>({...t,
    height:Number(meta.height_mm||meta.diameter_mm||meta.tank_height_mm)||undefined,
    shape:meta.shape||meta.tank_shape,length:Number(meta.length_mm||meta.tank_length_mm)||undefined,
    reference:meta.tank_reference||meta.tank_name||meta.name,
    versions:versions??(curve?[legacy(t,curve,initial)]:[])
  }))
}
async function gauges(c,a,db,list){
  let service
  try{service=checkStation(db,a)}catch(e){if(e.status!==503)throw e}
  const {gauge}=require('./deliveries.cjs')
  for(const t of list)t.gauge=gauge(service?.driver.probes.get(t.number),t,Date.now())
  if(list.every(t=>t.gauge))return
  if(!(await c.query("SELECT to_regclass('tank_measurements') available")).rows[0].available)return
  const {rows}=await c.query(`SELECT DISTINCT ON (pts2_tank_id) pts2_tank_id number,date_time at,product_height::float mm,
    product_volume::float litres,status FROM tank_measurements WHERE station_id=$1 AND date_time BETWEEN now()-interval '15 minutes' AND now()
    ORDER BY pts2_tank_id,date_time DESC`,[a.current])
  for(const t of list){
    const p=rows.find(r=>r.number===t.number)
    if(!t.gauge&&p&&Number.isFinite(p.litres)&&p.litres>=0&&p.litres<=t.capacity&&Number.isFinite(p.mm)&&p.mm>=0&&
      /^(ok|normal|online|active|connected|ready|idle|low|critical|water_detected|overfill)$/i.test(p.status))
      t.gauge={mm:p.mm,litres:p.litres,at:+new Date(p.at)}
  }
}
async function handle(db,a,action,b){
  return db.transaction(async c=>{
    const by=a.name||a.username,can=k=>a.role.grants.includes(k)
    const time=new Date().toISOString()
    if(action)await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',['calibration:'+a.current])
    const list=await tanks(c,a,!!action)
    if(!action){
      await gauges(c,a,db,list)
      const history=can('tanks.charts')||can('tanks.recordDip')||can('tanks.approveVariance')
      const dips=history?(await c.query('SELECT entry FROM maestro_manual_dips WHERE station=$1 ORDER BY recorded DESC',[a.current])).rows.map(r=>r.entry):[]
      const shifts=can('tanks.charts')?(await c.query(`SELECT s.id,s.start_datetime,s.end_datetime,h.snapshot->'tanks' tanks,h.snapshot->>'reader' reader
        FROM maestro_handovers h JOIN shifts s ON h.shift_id=s.id WHERE station_id=$1 AND company_id=$2 ORDER BY end_datetime DESC`,[a.current,a.company_id])).rows:[]
      const deliveries=can('tanks.charts')?(await c.query(`SELECT delivery->'receipts' receipts,delivery->>'operator' operator,reference,delivery->>'remarks' remarks
        FROM maestro_fuel_deliveries WHERE station=$1 AND company=$2 AND closed IS NOT NULL ORDER BY started DESC`,[a.current,a.company_id])).rows:[]
      for(const t of list){
        t.versions=can('tanks.charts')?t.versions.map(({pdf,...v})=>v):t.versions.filter(v=>v.status==='Active').map(({pdf,...v})=>v)
      }
      return {tanks:list,dips,shifts,deliveries}
    }
    if(action==='variance'){
      const updated=await c.query(`UPDATE maestro_manual_dips SET entry=entry||jsonb_build_object('approval',$3::text)
        WHERE station=$1 AND ref=$2 AND NOT entry?'approval' AND abs((entry->>'variance')::numeric)>(entry->>'tolerance')::numeric RETURNING entry`,
        [a.current,b.ref,by+' · '+time])
      check(updated.rowCount,'Check pending variance.')
      return updated.rows[0].entry
    }
    const t=list.find(t=>t.id===b.id)
    check(t,'Tank not registered at this station.')
    if(action==='certificate'){
      const v=t.versions.find(v=>v.version===b.version)
      check(v?.pdf,'No certificate for this version.')
      return {pdf:v.pdf,filename:v.filename}
    }
    if(action==='dip'){
      await gauges(c,a,db,[t])
      const entry=recordDip(t,b,by,time,'DIP-'+randomUUID().slice(0,12).toUpperCase())
      await c.query('INSERT INTO maestro_manual_dips(station,ref,entry) VALUES($1,$2,$3)',[a.current,entry.ref,entry])
      return entry
    }
    check(['save','approve','activate','archive'].includes(action),'Unknown calibration action.')
    const today=(await c.query('SELECT current_date::text today')).rows[0].today
    const registeredCapacity=t.capacity
    const v=revise(t,action,b,by,time,today,can)
    if(t.capacity!==registeredCapacity){
      const updated=await c.query(`UPDATE tanks SET capacity_liters=$3 WHERE id=$1 AND station_id=$2 AND is_active
        RETURNING capacity_liters::float capacity`,[t.id,a.current,t.capacity])
      check(updated.rows[0]?.capacity===t.capacity,'Could not save the exact tank capacity.')
    }
    await c.query(`INSERT INTO maestro_calibrations(tank,versions) VALUES($1,$2) ON CONFLICT(tank)
      DO UPDATE SET versions=excluded.versions`,[t.id,JSON.stringify(t.versions)])
    return {version:v.version,status:v.status}
  })
}
module.exports={tanks,calibrated,handle}
