'use strict';
const ticketPaid=`(p.is_paid OR EXISTS(SELECT 1 FROM maestro_pos_fuel f WHERE f.station=$1 AND f.ticket=p.id))`;
const ticketScope=`station_id=$1 AND company_id=$2 AND end_time >= $3 AND end_time<date_trunc('milliseconds',now())
        AND amount>0 AND volume>0`;
const {createHash}=require('node:crypto');
function check(ok,message){
  if(!ok) throw Object.assign(new Error(message),{status:409});
}
const positive=n=>Number.isFinite(n)&&n>=0;
const {lookup,closing}=require('./calibration-engine.cjs')
const {tanks:registered,calibrated}=require('./calibration.cjs')
const {checkStation,stationPumps,pumpMeters,fillMeters}=require('./nozzles.cjs')
async function snapshot(c,a,service){
  const args=[a.current,a.company_id];
  const {rows}=await c.query(`SELECT s.*,coalesce(u.full_name,u.username) cashier,h.snapshot previous
    FROM shifts s LEFT JOIN users u ON u.id=s.created_by LEFT JOIN maestro_handovers h ON h.next_id=s.id
    WHERE s.station_id=$1 AND s.company_id=$2 AND s.status='open' FOR UPDATE OF s`,args);
  check(rows.length===1,'Exactly one open shift is required');
  const {previous,...shift}=rows[0];
  // Attendants are identified from the transactions for each shift.
  const attendants=[];
  const tanks=(await registered(c,a,true)).map(calibrated);
  for(const t of tanks){
    const old=previous?.tanks.find(r=>r.id===t.id);
    const first=shift.opening_tanks?.[t.id];
    t.opening=old?.closingDip??old?.dip??first?.mm??t.initial;
    t.openingVersion=old?old.version:first?.version??t.version;
    t.stock=old?.litres??first?.litres??lookup(t,t.opening)?.litres??null;
  }
  const {pumps,registered:listed}=await stationPumps(c,a,service);
  const canClose=a.role.grants.includes('shifts.close');
  const {rows:[tickets]}=await c.query(`SELECT count(*) FILTER(WHERE ${ticketPaid} IS NOT TRUE)::int unpaid,
    count(*)::int transactions,coalesce(sum(amount),0)::float total,
    coalesce(sum(amount) FILTER(WHERE ${ticketPaid} IS NOT TRUE),0)::float outstanding,
    array_agg(distinct pump_id::int ORDER BY pump_id::int) numbers,
    md5(string_agg(jsonb_build_array(id,pump_id,amount,volume,tag,end_time,${ticketPaid})::text,',' ORDER BY id)) fingerprint
    FROM pump_report_transactions p WHERE ${ticketScope}`,[...args,shift.start_datetime]);
  const {unpaid,numbers,...ticketSales}=tickets;
  let inferredPumps=false;
  if(canClose&&unpaid&&!listed){
    // With no controller reading either, fall back to the pumps that sold in this shift or were in the last one.
    inferredPumps=!pumps.length;
    const ids=new Set([...numbers,...(inferredPumps?previous?.pumps??[]:[]).map(p=>p.number)]);
    for(const number of ids)if(Number.isInteger(number)&&number>0&&!pumps.some(p=>p.number===number))pumps.push({id:'pts-'+number,number});
    pumps.sort((x,y)=>x.number-y.number);
  }
  const meters=await pumpMeters(c,a,pumps,service,previous);
  for(const p of pumps){
    Object.assign(p,meters.get(p.number));
    const prior=previous?.pumps.find(r=>r.id===p.id)??previous?.pumps.find(r=>r.number===p.number);
    p.opening=prior?.total??shift.opening_meters?.[p.id]??null;
    p.openingSource=prior?.source??(p.opening==null?null:'Electronic');
  }
  const sales=(await c.query(`SELECT count(*) FILTER(WHERE end_time IS NULL OR lower(transaction_state) NOT IN ('completed','paid','closed'))::int pending,
    count(*)::int transactions, coalesce(sum(amount),0)::float total, count(distinct currency)::int currencies
    FROM pts_sales WHERE station_id=$1 AND company_id=$2 AND (end_time >= $3 OR end_time IS NULL)`,[...args,shift.start_datetime])).rows[0];
  const {rows:[{held,carts}]}=await c.query(`SELECT
    (SELECT count(*)::int FROM maestro_pos h WHERE station=$1 AND company=$2 AND shift=$3 AND entry->>'action'='Hold'
      AND NOT EXISTS(SELECT FROM maestro_pos r WHERE r.station=$1 AND r.company=$2 AND r.shift=$3
        AND r.entry->>'action'='Recall' AND r.entry->>'held'=h.ref)) held,
    (SELECT count(*)::int FROM maestro_pos_carts WHERE station=$1 AND company=$2 AND shift=$3 AND expires>now()) carts`,[...args,shift.id]);
  const result={manualPumpTotals:canClose,unpaid,held,carts,shift,attendants,tanks,pumps,...sales,reader:a.name,readerId:a.id};
  if(canClose&&unpaid)Object.assign(result,{ticketSales,inferredPumps,attendantCashup:true});
  if(process.env.MAESTRO_CUSTOMERS_SHARED==='1'){
    const {rows}=await c.query("SELECT posting FROM maestro_customer_journal WHERE company=$1 AND station=$2 AND posting->>'shift'=$3",[a.company_id,a.current,shift.id]);
    if(rows.length)result.customerSettlements=require('./customer-engine.cjs').settlements(rows.map(r=>r.posting));
  }
  return {...result,version:createHash('sha256').update(JSON.stringify(result)).digest('hex')};
}

async function close(c,a,b,service){
  const s=await snapshot(c,a,service);
  check(!s.carts,'Complete or clear all cashier carts before closing');
  check(!s.held,'Recall and complete or void all held sales before closing');
  check(!s.unpaid||s.attendantCashup&&b.attendantCashup===true,'Review the unpaid fuel tickets for Attendant Cash-Up before closing.');
  check(!s.pending,'Complete pending sales before closing');
  check(s.version===b.version&&s.shift.id===b.id,'Shift or sales changed. Refresh and review again.');
  check(s.tanks.length&&s.pumps.length&&s.currencies<=1,'Check operational tanks, pumps and sales currency');
  if(s.unpaid){
    // Freeze the sale identity here. A pump may be shared by several attendants.
    s.cashupSales=(await c.query(`SELECT p.id::text,$4::uuid shift_id,p.pump_id pump,p.nozzle,
      p.transaction_number transaction_no,p.end_time date_time,p.fuel_grade_name fuel_grade,
      p.volume::float volume,p.amount::float amount,p.price::float price,${ticketPaid} AS "IsPaid",
      person.id attendant_id,person.full_name attendant_name
      FROM (SELECT * FROM pump_report_transactions p WHERE ${ticketScope}) p
      LEFT JOIN LATERAL (
        SELECT a.id,a.full_name FROM attendants a
        JOIN rfid_tags r ON r.attendant_id=a.id AND r.station_id=a.station_id
        WHERE a.station_id=$1 AND a.company_id=$2 AND (r.company_id IS NULL OR r.company_id=$2)
          AND upper(trim(r.tag_number))=upper(nullif(trim(p.tag),''))
          AND (r.assigned_at IS NULL OR r.assigned_at<=p.end_time)
          AND (r.is_active OR (to_jsonb(r)->>'deactivated_at')::timestamptz>p.end_time)
        ORDER BY r.assigned_at DESC NULLS LAST,a.id LIMIT 1
      ) person ON true ORDER BY p.end_time,p.id`,[a.current,a.company_id,s.shift.start_datetime,s.shift.id])).rows;
    check(s.cashupSales.length===s.ticketSales.transactions,'Incomplete attendant sales. Refresh and review again.');
    // Pump reports and PTS can describe the same sales. Use one ledger for cash-up.
    s.total=s.ticketSales.total;
    s.transactions=s.ticketSales.transactions;
  }
  const now=(await c.query('SELECT now() AS at')).rows[0].at;
  const sales=(await c.query(`SELECT fuel_grade_name grade,volume::float volume,
    coalesce(to_jsonb(p)->>'tank_id',to_jsonb(p)->>'tank') tank FROM pump_report_transactions p
    WHERE station_id=$1 AND company_id=$2 AND end_time>=$3 AND end_time<$4 AND volume>0`,
    [a.current,a.company_id,s.shift.start_datetime,now])).rows
  for(const t of s.tanks){
    t.sold=0
    for(const row of sales){
      const matching=s.tanks.filter(x=>row.tank?x.id===row.tank||String(x.number)===row.tank:x.grade?.trim().toLowerCase()===row.grade?.trim().toLowerCase())
      if(!matching.length||matching.length>1&&matching.includes(t)){t.sold=null;break}
      if(matching[0]===t)t.sold+=row.volume
    }
    const r=b.readings?.[t.id];
    if(t.stock==null){
      t.opening=r?.initial;
      t.stock=lookup(t,t.opening)?.litres;
      check(positive(t.stock),'Enter the initial opening dip for tank '+t.number);
    }
    check(t.grade&&t.capacity>0&&positive(t.opening)&&r&&positive(r.water)&&r.water<=r.dip&&
      ['Manual','ATG'].includes(r.source)&&typeof r.remarks==='string'&&r.remarks.length<=500,'Check tank '+t.number);
    const time=Date.parse(r.time);
    check(time>=+s.shift.start_datetime&&time<=+now&&(r.source!=='ATG'||+now-time<=900000),'Check reading time for tank '+t.number);
    const result=closing(t,r)
    Object.assign(t,result,{closingDip:result.manualDip,dip:r.dip,water:r.water,time:new Date(time),source:r.source,remarks:r.remarks});
  }
  for(const p of s.pumps){
    const total=b.totals?.[p.id];
    check(positive(total)&&total>=(p.opening??0),'Check pump '+p.number);
    p.total=total;
    const source=b.sources?.[p.id];
    // An offline pump closes on the last meter this server has for it, and on nothing else.
    check(source==='Electronic'||(source==='Last known'&&p.meter!=null&&total===p.meter)||(source==='Manual'&&s.manualPumpTotals&&
      total<1e12&&Number(total.toFixed(3))===total),'Check reading source or precision for pump '+p.number);
    p.source=source;
  }
  s.reviewLater=b.reviewLater===true;
  await c.query("UPDATE shifts SET status='closed',end_datetime=$2,synced=false WHERE id=$1",[b.id,now]);
  const opened=(await c.query(`INSERT INTO shifts(company_id,station_id,start_datetime,created_by,attendant_mode,status,synced)
    VALUES($1,$2,$3,$4,$5,'open',false)
    RETURNING id,company_id,station_id,start_datetime,end_datetime,status,created_by,created_at`,
    [a.company_id,a.current,now,a.id,s.shift.attendant_mode])).rows[0];
  const next=opened.id;
  await c.query('INSERT INTO maestro_handovers(shift_id,next_id,snapshot) VALUES($1,$2,$3)',[b.id,next,s]);
  return {next,opened};
}

function validSlips(raw,expected,card){
  let rows;
  try{rows=JSON.parse(raw)}catch{return false}
  if(!Array.isArray(rows))return false;
  const seen=new Set();
  let total=0;
  for(const row of rows){
    if(!row||typeof row!=='object'||Object.keys(row).length!==4||
      !['reference','party','detail','amount'].every(key=>typeof row[key]==='string'&&row[key].length<=100)||
      !row.reference.trim()||!row.party.trim()||row.reference.length>60||
      !/^[0-9]{1,9}[.][0-9]{2}$/.test(row.amount)||Number(row.amount)<=0)return false;
    if(card&&[row.reference,row.party,row.detail].some(text=>/[0-9]{13,}/.test(text.replace(/[ -]/g,''))))return false;
    const key=JSON.stringify([row.party.trim().toLowerCase(),row.reference.trim().toLowerCase()]);
    if(seen.has(key))return false;
    seen.add(key);
    total+=Math.round(Number(row.amount)*100);
  }
  return total===Math.round(expected*100);
}

async function handle(db,a,path,b){
  // Without this station's live controller, the pumps come from the database and the shift records.
  let service;
  try{service=checkStation(db,a)}catch{}
  if(path==='/handover'||path==='/handover/opening')await fillMeters(db,a,service);
  return db.transaction(async c=>{
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    if(path==='/handover')return snapshot(c,a,service);
    if(path==='/handover/opening'){
      const s=await snapshot(c,a,service);
      check(s.shift.id===b.id&&s.shift.created_by===a.id&&!s.shift.opening_meters&&
        !s.transactions&&!s.pending&&Math.abs(Date.now()-Date.parse(s.shift.start_datetime))<60000,
        'Opening capture requires a newly opened shift without sales');
      const meters={};
      for(const p of s.pumps){
        const value=p.meter??b.totals?.[p.number];
        check(p.opening==null&&positive(value),'Missing or existing opening for pump '+p.number);
        meters[p.id]=value;
      }
      check(s.pumps.length,'No active pumps');
      const readings={}
      for(const t of s.tanks){
        const input=b.readings?.[t.id]??{mm:t.initial,version:t.version}
        const value=lookup(t,input.mm)
        check(t.version&&t.version===input.version&&value,'Check opening dip and version for tank '+t.number)
        readings[t.id]={mm:input.mm,version:t.version,litres:value.litres}
      }
      await c.query('UPDATE shifts SET opening_meters=$2,opening_tanks=$3 WHERE id=$1',[b.id,meters,readings]);
      return {saved:true};
    }
    if(path==='/handover/close')return close(c,a,b,service);
    if(path==='/handover/charts')return {tanks:(await registered(c,a)).map(calibrated)};
    if(path==='/handover/chart-test'){
      const start=Date.parse(b.start),end=Date.parse(b.end);
      check(start<end&&end-start<=31*86400000,'Choose a period of up to 31 days.');
      const tank=(await c.query('SELECT pts2_tank_id number FROM tanks WHERE station_id=$1 AND id=$2 AND is_active',[a.current,b.id])).rows[0];
      check(tank,'Unknown tank');
      check((await c.query("SELECT to_regclass('tank_measurements') available")).rows[0].available,'No ATG history available.');
      const {rows}=await c.query(`WITH valid AS (
        SELECT date_time AS time,product_height::float mm,product_volume::float litres
        FROM tank_measurements WHERE station_id=$1 AND pts2_tank_id=$2
        AND date_time BETWEEN $3 AND LEAST($4::timestamptz,now())
        AND product_height>=0 AND product_volume>=0
        AND lower(trim(status)) IN ('ok','normal','online','active','connected','low','critical','overfill','water_detected','ready','idle')
      ) (SELECT * FROM valid ORDER BY time LIMIT 1) UNION ALL (SELECT * FROM valid ORDER BY time DESC LIMIT 1)
      ORDER BY time`,[a.current,tank.number,new Date(start),new Date(end)]);
      check(rows.length===2&&+rows[1].time>+rows[0].time,'Two valid ATG samples are required. Try a wider period or enter readings manually.');
      const lines=(await c.query(`SELECT pump_id pump,nozzle,coalesce(fuel_grade_name,'Unknown') grade,
        sum(volume)::float litres,count(*)::int tickets FROM pump_report_transactions
        WHERE station_id=$1 AND company_id=$2 AND end_time>$3 AND end_time<=$4 AND volume>0
        GROUP BY 1,2,3 ORDER BY 1,2,3`,[a.current,a.company_id,rows[0].time,rows[1].time])).rows;
      return {opening:rows[0],closing:rows[1],lines};
    }
    if(path==='/handover/deposit'){
      check([b.bank,b.reference,b.depositedBy].every(v=>typeof v==='string'&&v.trim()&&v.length<=150)&&positive(b.amount)&&b.amount>0,'Check deposit details');
      const result=await c.query(`UPDATE maestro_handovers h SET deposit=jsonb_build_object(
        'id',s.id,'shift_number',s.id,'shift_date',s.start_datetime::date,'reference',$4::text,'bank',$5::text,
        'amount',$6::numeric,'depositedBy',$7::text,'status','pending','recorded_at',now(),'preparedBy',$8::uuid)
        FROM shifts s WHERE s.id=h.shift_id AND s.id=$1 AND s.station_id=$2 AND s.company_id=$3 AND s.status='reconciled'
        AND h.deposit IS NULL AND (h.reconciliation->>'cash')::numeric=$6 RETURNING h.deposit`,
        [b.id,a.current,a.company_id,b.reference,b.bank,b.amount,b.depositedBy,a.id]);
      check(result.rowCount,'Check the reconciled cash amount or refresh to see an existing deposit');
      return result.rows[0];
    }
    if(path==='/handover/reconcile'){
      const row=(await c.query(`SELECT h.snapshot FROM maestro_handovers h JOIN shifts s ON s.id=h.shift_id
        WHERE s.id=$1 AND station_id=$2 AND company_id=$3 AND status='closed' FOR UPDATE OF s`,[b.id,a.current,a.company_id])).rows[0];
      check(row,'Closed shift unavailable');
      const {cash,card,mobile,account,notes,sheet}=b;
      if(sheet!==undefined){
        check(sheet&&typeof sheet==='object'&&!Array.isArray(sheet)&&Object.keys(sheet).length<=2000&&
          Object.entries(sheet).every(([k,v])=>typeof v==='string'&&(k==='notes'?v===notes:
            /^slips[123]$/.test(k)?validSlips(v,[card,mobile,account][Number(k.at(-1))-1],k==='slips1'):
            /^n:.{1,160}:(?:[0-9]|10|11)$/.test(k)?/^[0-9]{1,7}$/.test(v):
            /^(a:.{1,160}:[0-5]|c[0-3]|d[0-7])$/.test(k)&&/^(?:[0-9]{1,10}(?:[.][0-9]{0,2})?)?$/.test(v))),
          'Invalid cash-up breakdown');
      }
      check([cash,card,mobile,account].every(x=>positive(x)&&x<1e10&&Number(x.toFixed(2))===x),'Check declared amounts');
      const expected=Number((row.snapshot.total-card-mobile-account).toFixed(2));
      const variance=Number((cash-expected).toFixed(2));
      check(expected>=0&&typeof notes==='string'&&notes.length<=500&&(!variance||notes.trim()),'Explain the variance and check non-cash sales');
      await c.query('UPDATE maestro_handovers SET reconciliation=$2 WHERE shift_id=$1',[b.id,{cash,card,mobile,account,expected,variance,notes,sheet,by:a.name,user:a.id,time:new Date()}]);
      await c.query("UPDATE shifts SET status='reconciled',synced=false WHERE id=$1",[b.id]);
      return {variance};
    }
    return {items:(await c.query(`SELECT s.id,s.start_datetime,s.end_datetime,s.status,h.snapshot-'cashupSales' AS snapshot,h.reconciliation,h.deposit FROM maestro_handovers h
      JOIN shifts s ON h.shift_id=s.id WHERE station_id=$1 AND company_id=$2 ORDER BY end_datetime DESC`,[a.current,a.company_id])).rows};
  });
}
module.exports={handle};
