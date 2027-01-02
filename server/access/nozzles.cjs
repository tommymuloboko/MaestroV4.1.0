'use strict';
const {NozzleWatch,defaults,restoreRules,validateRules}=require('./nozzle-engine.cjs');
const {normalizePumpsResponse}=require('./pumps.cjs');
const stations=new WeakMap(),drivers=new WeakMap();
const fail=(status,message,more)=>{throw Object.assign(Error(message),{status,...more});};
const refuse=(reason,repeat=false)=>fail(409,'Pump unavailable or previous transaction incomplete: '+reason,{repeat});
// A card resting on a reader is read again and again. One tap must count once.
const REPEAT_MS=5000;

// Ask the controller for this pump now. The answer goes through the normal status path, so the same checks judge it.
async function readPump(pts,n){
  const service=pts.fuelService,client=service?.ptsClient;
  if(typeof client?.PumpGetStatus!=='function'||typeof service.updatePumpStatus!=='function')return false;
  try{
    const reply=await client.createComplexRequest([{function:client.PumpGetStatus.bind(client),arguments:[n]}]);
    const packet=reply?.Packets?.[0];
    if(packet&&packet.Error!==true&&packet.Data&&service===pts.fuelService)
      service.updatePumpStatus(n,{Id:n,Type:packet.Type,Data:packet.Data});
  }catch(e){console.error('Pump '+n+' status check failed:',e.message);}
  return true;
}
// Stale, unconfirmed or unclosed readings are checked with the controller before refusing. Nothing is assumed.
async function confirm(driver,pts,n){
  const started=Date.now();
  for(let attempt=0;;attempt++){
    const why=driver.watch?driver.watch.refusal(n,Date.now()):{reason:'nozzle protection is not running',stale:false};
    if(!why)return;
    if(!why.stale||attempt===2||(attempt&&Date.now()-started>3000))refuse(why.reason);
    if(attempt)await new Promise(r=>setTimeout(r,500));
    if(!await readPump(pts,n))refuse(why.reason);
  }
}

// Guard the driver itself, including RFID scans and requests from other station services.
function protect(pts){
  if(drivers.has(pts))return drivers.get(pts);
  const driver={busy:new Set(),pending:new Map(),closures:new Map(),probes:new Map(),accepted:new Map()};
  drivers.set(pts,driver);
  pts.canStartDelivery=number=>{
    const n=Number(number);
    return !driver.offload&&!driver.starting&&!driver.closures.has(n)&&!!driver.watch?.canAuthorize(n,Date.now())&&!driver.busy.has(n)&&!driver.pending.has(n);
  };
  for(const method of ['authorizePump','authorizePumpRfid','authorizePumpWithAmount','resumePump','unlockPump']){
    const send=pts[method];
    if(typeof send!=='function')continue;
    pts[method]=async function(number,...args){
      const n=Number(number);
      const authorize=method.startsWith('authorize');
      if(driver.offload||driver.starting)fail(409,'Sales paused for fuel offloading.');
      if(!driver.watch)refuse('nozzle protection is not running');
      if(driver.closures.has(n))refuse('the stopped sale is still being closed');
      if(driver.busy.has(n))refuse('a request for this pump is already in progress',true);
      const tag=method==='authorizePumpRfid'?args[0]:undefined,last=driver.accepted.get(n);
      if(tag&&last?.tag===tag&&Date.now()-last.at<REPEAT_MS)refuse('this card has just authorised the pump',true);
      const waiting=authorize&&driver.pending.get(n);
      if(waiting&&Date.now()-waiting.at<REPEAT_MS)refuse('already authorised, waiting for the pump',true);
      driver.busy.add(n);
      try{
        // An older request clears only on an idle reading, which a slow controller can delay past the sale.
        if(waiting){
          await readPump(pts,n);
          if(driver.pending.has(n))refuse('the last authorisation is still open, hang up the nozzle');
        }
        if(authorize)await confirm(driver,pts,n);
        if(await driver.readLock())fail(409,'Sales paused for fuel offloading.');
        if(driver.closures.has(n))fail(409,'Waiting for controller confirmation of transaction closure.');
        const result=await send.call(pts,n,...args);
        if(!authorize)return result;
        const person=method==='authorizePumpRfid'?pts.getRfidContextForPump?.(n)?.attendant?.name:
          pts.getAuthorizationContext?.(n)?.attendantName;
        driver.pending.set(n,{transaction:result?.Transaction,person,at:Date.now()});
        if(tag)driver.accepted.set(n,{tag,at:Date.now()});
        return result;
      }finally{driver.busy.delete(n);}
    };
  }
  return driver;
}

async function start(db,pts,config){
  const driver=protect(pts);
  const {companyId:company,stationId:station}=config??{};
  if(!company||!station||config.isConfigured===false){
    console.error('Nozzle protection awaiting station configuration. New authorisations are blocked.');
    return;
  }
  if(stations.has(db))return stations.get(db);
  const key=[company,station];
  driver.autoClose=typeof pts.stopPump==='function'&&typeof pts.closeTransaction==='function';
  driver.readLock=()=>require('./pos.cjs').offloading(db,{current:station,company_id:company});
  const open=await require('./deliveries.cjs').active(db,{current:station,company_id:company});
  driver.offload=open?.form.reference;
  driver.closing=open?.finished&&!open.receipts[0].after?open:null;
  driver.probes.clear();
  driver.closures.clear();
  const settings=await db.query('SELECT rules FROM maestro_nozzle_rules WHERE company=$1 AND station=$2',key);
  const log=await db.query('SELECT incident FROM maestro_nozzle_incidents WHERE company=$1 AND station=$2 ORDER BY at_ms DESC LIMIT 100',key);
  const events=log.rows.map(r=>r.incident);
  let writes=Promise.resolve();
  const requests=new Set();
  const record=event=>{
    events.unshift(event);
    if(events.length>100)events.pop();
    writes=writes.then(()=>db.query('INSERT INTO maestro_nozzle_incidents(company,station,at_ms,incident) VALUES($1,$2,$3,$4)',
      [...key,event.at,event])).catch(e=>console.error('Nozzle incident storage failed',event.id,e.message));
  };
  const watch=new NozzleWatch(restoreRules(settings.rows[0]?.rules??defaults),record);
  // Only the station that owns the live PTS connection may act. Idle packets
  // contain LAST sale fields, which must never choose a transaction to close.
  const closures=driver.closures;
  const transactionId=value=>{
    const id=Number(value);
    return /^\d+$/.test(String(value))&&Number.isSafeInteger(id)&&id>0?id:undefined;
  };
  function note(job,kind){
    record({...job.event,kind,at:Date.now(),id:job.event.id+'-'+kind});
  }
  function failClose(job){
    if(job.finished||job.phase==='closeFailed')return;
    job.phase='closeFailed';
    note(job,'closeFailed');
  }
  function finalMeters(job,data,prefix=''){
    for(const [field,key] of [['Volume','litres'],['Amount','amount']]){
      const value=data[prefix+field];
      if((typeof value==='number'||(typeof value==='string'&&value.trim()))&&Number.isFinite(Number(value))&&Number(value)>=0){
        job.event[key]=Number(value);
      }
    }
  }
  function send(job,close=false){
    const n=job.event.pump;
    job.inFlight++;
    const command=async()=>{
      try{
        const result=await (close?pts.closeTransaction(n,job.id):pts.stopPump(n));
        if(result===false||result?.success===false||result?.Error)throw Error('Controller rejected command');
        if(!close&&!job.finished&&!job.ended)note(job,'requested');
      }catch{
        if(!job.finished){
          if(close)failClose(job);
          else if(!job.ended){
            note(job,'failed');
            if(job.phase==='stopping')job.phase='closeFailed';
          }
        }
      }finally{
        job.inFlight--;
        if(job.finished&&!job.inFlight&&closures.get(n)===job)closures.delete(n);
      }
    };
    const request=command();
    requests.add(request);
    request.finally(()=>requests.delete(request));
  }
  function followClosure(job,p,{Type,Data},now){
    if(job.finished)return;
    const idle=Type==='PumpIdleStatus'&&p.status==='idle'&&!p.nozzleLifted&&!p.authorized&&!p.deliveryFinished;
    if(idle){
      const last=transactionId(Data.LastTransaction);
      // PTS can auto-close directly from Filling to Idle. With manual
      // acknowledgement an end packet already established the sale identity.
      if(job.id&&(last===job.id||(Data.LastTransaction==null&&job.ended))){
        if(last===job.id)finalMeters(job,Data,'Last');
        note(job,'closed');
      }else failClose(job);
      job.finished=true;
      if(!job.inFlight)closures.delete(p.number);
      return;
    }
    if(job.phase==='closeFailed')return;
    if(p.statusUnknown)return;
    if(p.status==='offline'||p.status==='error'||now-job.since>=watch.rules.communication*1000){
      failClose(job);
      return;
    }
    if(Type!=='PumpEndOfTransactionStatus'&&Type!=='PumpFillingStatus'&&Type!=='PumpTransactionStarted')return;
    if(transactionId(Data.Transaction)!==job.id||
       (p.nozzleNumber&&job.event.nozzle&&p.nozzleNumber!==job.event.nozzle)||
       (job.start&&Data.DateTimeStart&&Data.DateTimeStart!==job.start)){
      failClose(job);
      return;
    }
    if(Type!=='PumpEndOfTransactionStatus'||job.ended)return;
    if(!driver.autoClose){failClose(job);return;}
    job.ended=true;
    job.phase='closing';
    job.since=now;
    finalMeters(job,Data);
    note(job,'closing');
    send(job,true);
  }
  const known=new Set();
  const boot=Date.now();
  let source,reported=false;
  function probe({tank,status}){
    driver.probes.set(Number(tank),{status,at:Date.now()});
    if(driver.closing)require('./deliveries.cjs').onProbe(db,{driver,watch,company,station});
  }
  function packet({pump,status}){
    // Never feed cached HTTP snapshots, unknown message types or mismatched pump numbers to the driver.
    if(!/^Pump\w+Status$|^PumpTransactionStarted$/.test(status?.Type)||status.Error||Number(status.Data?.Pump)!==Number(pump))return;
    let p;
    try{[p]=normalizePumpsResponse([status]);}catch{return;}
    if(!p||(!p.configurationInferred&&!known.has(p.number)))return;
    const n=p.number,now=Date.now();
    known.add(n);
    const pending=driver.pending.get(n);
    if(p.status==='idle'&&!p.deliveryFinished&&!p.nozzleLifted&&!p.authorized)driver.pending.delete(n);
    if(p.status==='fueling')driver.accepted.delete(n);
    const tx=p.currentTransaction;
    if(p.status==='fueling'&&tx&&!tx.attendant){
      const scan=pts.getRfidContextForPump?.(n);
      if(tx.tag&&scan?.tagNumber===tx.tag)tx.attendant=scan.attendant?.name;
      else if(pending?.person&&(!pending.transaction||String(pending.transaction)===tx.transactionNumber))tx.attendant=pending.person;
    }
    const action=watch.observe(p,now);
    const previous=closures.get(n);
    if(previous){
      followClosure(previous,p,status,now);
      if(action!=='nonzero')return;
    }
    if(!action)return;
    const reason=events.find(e=>e.pump===n&&e.kind===action);
    const id=transactionId(tx?.transactionNumber??status.Data.Transaction);
    const job={id,event:{...reason,pump:n,id:reason?.id??[n,now,action].join('-')},
      start:status.Data.DateTimeStart,since:now,phase:'stopping',inFlight:0};
    if(action==='stop'&&(p.status==='fueling'||p.status==='authorized'||p.authorized)){
      closures.set(n,job);
      if(id&&(!reason?.transaction||transactionId(reason.transaction)===id)){
        job.event.transaction=String(id);
      }else{
        job.id=undefined;
        failClose(job);
      }
    }
    // A lift with no open sale still gets the existing stop, never a close.
    send(job);
  }
  function tick(){
    if(pts.fuelService!==source){
      for(const job of closures.values())failClose(job);
      source?.off('statusUpdate',packet);
      source?.off('tankUpdate',probe);
      driver.probes.clear();
      source=pts.fuelService;
      source?.on('statusUpdate',packet);
      source?.on('tankUpdate',probe);
    }
    const now=Date.now();
    watch.tick(now);
    for(const job of closures.values()){
      if(now-job.since>=watch.rules.communication*1000)failClose(job);
    }
    if(!known.size&&!reported&&now-boot>=watch.rules.communication*1000){
      reported=true;
      record({id:'controller-'+boot,at:now,pump:0,kind:'communication',idle:0,interruptions:0});
    }
  }
  driver.watch=watch;
  tick();
  const timer=setInterval(tick,1000);
  timer.unref();
  const service={company,station,watch,events,driver,get feedLost(){return reported&&!known.size;},
    get pumps(){return [...known];},
    async customerPreset(config,litres){
      const {pump,nozzle,attendant}=config;
      const result=await pts.validateAndGetOpenShift(attendant);
      if(!result.success||!result.shift?.id||result.shift.station_id!==station||result.shift.attendant_id!==attendant||!pts.canStartDelivery(pump))fail(409,'Check the attendant, pump and current shift.');
      const shift=result.shift;
      pts.setAuthorizationContext({shiftId:shift.id,attendantId:attendant,attendantName:shift.attendant_name,tagNumber:shift.tag_number,pumpNumber:pump});
      return pts.authorizePump(pump,nozzle,'Volume',litres,null,shift.attendant_name||attendant);
    },
    async stop(){
    clearInterval(timer);
    source?.off('statusUpdate',packet);
    source?.off('tankUpdate',probe);
    driver.watch=undefined;
    await driver.capturing;
    await Promise.allSettled(requests);
    await writes;
    stations.delete(db);
  }};
  stations.set(db,service);
  return service;
}

function checkStation(db,actor){
  const service=stations.get(db);
  if(!service)fail(503,'Nozzle monitoring is unavailable on this service.');
  if(service.company!==actor.company_id||service.station!==actor.current)fail(403,'Controller belongs to another station.');
  return service;
}
// Station pumps: those in the database, plus any other pump the PTS-2 shows. Empty controller slots are never included.
// A pump switched off in the database stays out.
async function stationPumps(c,a,service){
  const {rows}=await c.query('SELECT id,pts2_pump_id number,is_active FROM pumps WHERE station_id=$1 ORDER BY pts2_pump_id,id',[a.current]);
  const pumps=rows.filter(r=>r.is_active).map(({id,number})=>({id,number}));
  for(const number of service?.pumps??[])if(!rows.some(r=>r.number===number))pumps.push({id:'pts-'+number,number});
  return {pumps:pumps.sort((x,y)=>x.number-y.number),registered:rows.length>0};
}
async function handle(db,actor,method,body){
  const {company,station,watch,events,driver,feedLost}=checkStation(db,actor);
  if(method==='POST'){
    if(!actor.role.grants.includes('pumps.stop'))fail(403,'Pump stop permission is required.');
    let rules;
    try{rules=validateRules(body?.rules);}catch(e){fail(400,e.message);}
    await db.query(`INSERT INTO maestro_nozzle_rules(company,station,rules,changed_by) VALUES($1,$2,$3,$4)
      ON CONFLICT(company,station) DO UPDATE SET rules=excluded.rules,changed_by=excluded.changed_by,changed_at=now()`,
      [company,station,rules,actor.id]);
    watch.rules=rules;
  }
  const rows=watch.snapshot();
  for(const row of rows){
    const job=driver.closures.get(row.pump);
    if(job){
      row.blocked=true;
      row.safetyBlock=true;
      row.closure=job.phase;
    }
    if(driver.pending.has(row.pump)){
      row.blocked=true;
      if(row.authorization==='Unknown'&&!row.offline)row.authorization='Authorised';
    }
  }
  return {station,now:Date.now(),rules:watch.rules,rows,events,feedLost,autoClose:driver.autoClose};
}
module.exports={protect,start,checkStation,stationPumps,handle,stop:db=>stations.get(db)?.stop()};
