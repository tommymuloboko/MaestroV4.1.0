import {createHash} from 'node:crypto';
import {buildClosing} from '../../src/features/dayEnd/closing.ts';

const encode=JSON.stringify;
const dayAfter=day=>new Date(Date.parse(day+'T00:00Z')+86400000).toISOString().slice(0,10);
const cutoff=(day,time)=>Date.parse(day+'T'+time+':00+02:00');
function requireValue(condition,message){
  if(!condition)throw new Error(message);
}

// Use the station's existing synchronous SQLite connection. All writes and
// authoritative reads must participate in the same transaction.
export function dayEndService(db,{readStation,sendReport,notifyManagement,clock=Date.now}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS business_days(station TEXT PRIMARY KEY,day TEXT NOT NULL,closing TEXT NOT NULL,opening TEXT);
    CREATE TABLE IF NOT EXISTS station_closings(station TEXT,day TEXT,report TEXT NOT NULL,PRIMARY KEY(station,day));
    CREATE TABLE IF NOT EXISTS day_end_outbox(id TEXT PRIMARY KEY,kind TEXT,station TEXT,day TEXT,payload TEXT,sent TEXT);
    CREATE TRIGGER IF NOT EXISTS immutable_close BEFORE UPDATE ON station_closings BEGIN SELECT RAISE(ABORT,'Locked day'); END;
    CREATE TRIGGER IF NOT EXISTS retain_close BEFORE DELETE ON station_closings BEGIN SELECT RAISE(ABORT,'Locked day'); END;
  `);
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const value=fn();db.exec('COMMIT');return value;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }
  function setup(station,day,closing='23:59'){
    requireValue(station&&/^\d{4}-\d\d-\d\d$/.test(day)&&new Date(day).toISOString().slice(0,10)===day&&/^([01]\d|2[0-3]):[0-5]\d$/.test(closing),'Invalid station schedule');
    db.prepare('INSERT OR IGNORE INTO business_days(station,day,closing) VALUES(?,?,?)').run(station,day,closing);
  }
  function get(station){
    const record=db.prepare('SELECT * FROM business_days WHERE station=?').get(station);
    requireValue(record,'Station schedule not provisioned');
    return record;
  }
  function assertWritable(station,day){
    requireValue(day>=get(station).day,'Business day locked');
  }
  function guardTable(table,stationColumn='station_id',dateColumn='business_date'){
    for(const name of [table,stationColumn,dateColumn]){
      requireValue(/^[A-Za-z_][A-Za-z0-9_]*$/.test(name),'Invalid identifier');
    }
    const fields=db.prepare('PRAGMA table_info("'+table+'")').all().map(c=>c.name);
    requireValue(fields.includes(stationColumn)&&fields.includes(dateColumn),'Unknown business day columns');
    for(const [operation,records] of [['INSERT',['NEW']],['UPDATE',['NEW','OLD']],['DELETE',['OLD']]]){
      const checks=records.map(row=>row+'."'+dateColumn+'" IS NULL OR '+row+'."'+dateColumn+'" < (SELECT day FROM business_days WHERE station='+row+'."'+stationColumn+'")');
      db.exec('CREATE TRIGGER IF NOT EXISTS "daylock_'+table+'_'+operation+'" BEFORE '+operation+' ON "'+table+'" WHEN '+checks.join(' OR ')+
        " BEGIN SELECT RAISE(ABORT,'Business day locked'); END;");
    }
  }
  function status(actor,day){
    const current=get(actor.station);
    const report=db.prepare('SELECT report FROM station_closings WHERE station=? AND day=?').get(actor.station,day);
    const sync=db.prepare("SELECT sent FROM day_end_outbox WHERE station=? AND day=? AND kind='report'").get(actor.station,day);
    const pending=db.prepare("SELECT count(*) n FROM day_end_outbox WHERE station=? AND kind='report' AND sent IS NULL").get(actor.station).n;
    return {station:actor.station,day:current.day,closing:current.closing,canClose:actor.canClose===true,
      report:report?JSON.parse(report.report):null,syncedAt:sync?.sent??null,pending};
  }
  function snapshot(actor,day){
    const current=get(actor.station);
    requireValue(cutoff(day,'00:00')<=clock(),'Business day has not started');
    requireValue(current.day===day,'Validate the oldest open day first');
    const prior=current.opening?JSON.parse(current.opening):undefined;
    const data=readStation(db,actor.station,day,prior);
    requireValue(data?.complete===true&&data.station===actor.station&&data.day===day,'Station records not ready');
    const result=buildClosing(data,prior);
    requireValue([result.net,result.litresSold,result.payments].every(Number.isFinite),'Invalid station totals');
    const version=createHash('sha256').update(encode({current,data,result})).digest('hex');
    return {station:actor.station,day,version,result,canClose:actor.canClose===true};
  }
  function queue(kind,station,day,payload){
    const id=encode([kind,station,day]);
    db.prepare('INSERT OR IGNORE INTO day_end_outbox(id,kind,station,day,payload) VALUES(?,?,?,?,?)').run(id,kind,station,day,encode(payload));
  }
  function close(actor,{day,version,approvals,confirm}){
    requireValue(actor.canClose===true&&actor.id&&confirm===true,'Manager authorization and confirmation required');
    return transaction(()=>{
      const existing=status(actor,day);
      if(existing.report){
        requireValue(existing.report.version===version,'Business day already closed');
        return existing;
      }
      const checked=snapshot(actor,day);
      requireValue(checked.version===version,'Station data changed. Validate again.');
      const issues=checked.result.issues;
      requireValue(!issues.some(i=>i.blocking),'Mandatory validation failed');
      requireValue(Array.isArray(approvals)&&approvals.length===issues.length&&issues.every((_,i)=>typeof approvals[i]==='string'&&approvals[i].trim()),'Every exception requires an approval reason');
      const report={...checked,approvals,manager:actor.id,closedAt:new Date(clock()).toISOString(),next:dayAfter(day)};
      db.prepare('INSERT INTO station_closings VALUES(?,?,?)').run(actor.station,day,encode(report));
      db.prepare('UPDATE business_days SET day=?,opening=? WHERE station=?').run(report.next,encode(report.result.carry),actor.station);
      queue('report',actor.station,day,report);
      return status(actor,day);
    });
  }
  let running=false;
  async function tick(){
    if(running)return;
    running=true;
    try{
      for(const {station,day,closing} of db.prepare('SELECT * FROM business_days').all()){
        for(let date=day;cutoff(date,closing)<=clock()+600000;date=dayAfter(date)){
          const due=cutoff(date,closing);
          const kind=clock()>=due?'overdue':'reminder';
          queue(kind,station,date,{kind,station,day:date,closing});
        }
      }
      for(const row of db.prepare('SELECT * FROM day_end_outbox WHERE sent IS NULL ORDER BY rowid').all()){
        try{
          const obsolete=row.kind!=='report'&&(row.day<get(row.station).day||
            (row.kind==='reminder'&&clock()>=cutoff(row.day,get(row.station).closing)));
          const deliver=row.kind==='report'?sendReport:notifyManagement;
          if(obsolete||await deliver(JSON.parse(row.payload),row.id)===true)
            db.prepare('UPDATE day_end_outbox SET sent=? WHERE id=?').run(new Date(clock()).toISOString(),row.id);
        }catch{ /* Keep the original id for an idempotent retry on the next tick. */ }
      }
    }finally{running=false;}
  }
  function mount(router,identity){
    function action(fn){
      return (req,res)=>{
        const actor=identity(req);
        if(!actor?.station||!actor.id||!actor.canView)return res.status(403).json({message:'Day End permission required'});
        try{res.json(fn(actor,req));}
        catch(e){res.status(409).json({message:e.message});}
      };
    }
    router.get('/day-end/status',action((a,r)=>status(a,r.query.day||get(a.station).day)));
    router.post('/day-end/validate',action((a,r)=>transaction(()=>snapshot(a,r.body.day))));
    router.post('/day-end/close',action((a,r)=>close(a,r.body)));
    router.post('/day-end/schedule',action((a,r)=>{
      requireValue(a.canClose===true&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.body.closing),'Invalid schedule or permission');
      db.prepare('UPDATE business_days SET closing=? WHERE station=?').run(r.body.closing,a.station);
      return status(a,get(a.station).day);
    }));
    const run=()=>void tick().catch(e=>console.error('Day End worker',e.message));
    run();
    const timer=setInterval(run,60000);
    return ()=>clearInterval(timer);
  }
  return {setup,status,guardTable,assertWritable,validate:(a,day)=>transaction(()=>snapshot(a,day)),close,tick,mount};
}
