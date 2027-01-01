const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createRequire}=require('node:module');
const {randomUUID}=require('node:crypto');
const {install}=require('./integrate.cjs');

test('station API login, employee provisioning, permissions, password reset and session revocation',{timeout:90000},async t=>{
  const root=process.env.MAESTRO_SERVER;
  if(!root)return t.skip('Set MAESTRO_SERVER to station-server-3001');
  const bin=process.env.PG_BIN||'C:/Program Files/PostgreSQL/16/bin';
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'maestro-isolated-'));
  const dbDir=path.join(work,'pg');
  const pg=(tool,args)=>execFileSync(path.join(bin,tool),args,{windowsHide:true,stdio:tool==='pg_ctl'?'ignore':'pipe'});
  const pgPassword=randomUUID(),port=Number(process.env.MAESTRO_TEST_PORT||56291);
  const pw=path.join(work,'pg.pw');
  fs.writeFileSync(pw,pgPassword,{mode:0o600});
  let started=false,pool,server;
  t.after(async()=>{
    if(server)server.close();
    if(pool)await pool.end();
    if(started&&fs.existsSync(path.join(dbDir,'postmaster.pid')))pg('pg_ctl',['-D',dbDir,'stop','-m','fast','-w']);
    fs.rmSync(work,{recursive:true,force:true});
  });
  try{
    pg('initdb',['-D',dbDir,'--no-sync','--locale=C','--encoding=UTF8','-U','testadmin','-A','scram-sha-256','--pwfile='+pw]);
    fs.unlinkSync(pw);
    pg('pg_ctl',['-D',dbDir,'-l',path.join(work,'log'),'-o','-h 127.0.0.1 -p '+port,'start','-w']);
    started=true;
  }catch(err){throw Error(String(err.stderr)+' '+(fs.existsSync(path.join(work,'log'))?fs.readFileSync(path.join(work,'log'),'utf8'):err.message));}
  install(root,work);
  const host=createRequire(path.resolve(root,'index.js'));
  const express=host('express'),bcrypt=host('bcrypt'),jwt=host('jsonwebtoken');
  pool=new (host('pg').Pool)({host:'127.0.0.1',port,user:'testadmin',password:pgPassword,database:'postgres',ssl:false});
  const db={query:(...args)=>pool.query(...args),transaction:async fn=>{
    const c=await pool.connect();
    try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value;}
    catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
  },queryRemote:async()=>{}};
  await pool.query('CREATE SEQUENCE pts_sales_id_seq; CREATE SEQUENCE pump_report_transactions_id_seq');
  const ddl=fs.readFileSync(path.join(root,'setup-db-complete.sql'),'utf8');
  for(const name of ['companies','stations','roles','users','user_roles','shifts','shift_attendants','attendants','rfid_tags','pumps','tanks','pts_sales','pump_report_transactions']){
    const create=ddl.match(new RegExp('CREATE TABLE IF NOT EXISTS public."'+name+'" [\\s\\S]*?;'))[0];
    await pool.query(create);
  }
  const secret=randomUUID();
  process.env.JWT_SECRET=secret;
  process.env.BCRYPT_ROUNDS='4';
  const service=require(path.join(work,'access/postgres.cjs'))({db,bcrypt,jwt,secret,policy:require(path.join(work,'access/policy.cjs')),rounds:4});
  const bundle=path.join(work,'checkout-bundle'),stage=path.join(work,'checkout-stage');
  require('./packageCheckout.cjs').packageCheckout(bundle);
  const installer=require(path.join(bundle,'stageCheckout.cjs'));
  installer.stage(root,stage);
  execFileSync(process.execPath,['--check',path.join(stage,'index.js')],{windowsHide:true});
  const stationCopy=path.join(work,'station-copy');
  for(const name of ['index.js','middleware/auth.js','utils/database.js']){
    fs.mkdirSync(path.dirname(path.join(stationCopy,name)),{recursive:true});
    fs.copyFileSync(path.join(root,name),path.join(stationCopy,name));
  }
  const backup=installer.install(stationCopy);
  assert.deepEqual(fs.readFileSync(backup),fs.readFileSync(path.join(root,'index.js')));
  const installed=fs.readFileSync(path.join(stationCopy,'index.js'),'utf8');
  assert.equal(installed,fs.readFileSync(path.join(stage,'index.js'),'utf8'));
  assert.ok(installed.indexOf('app.use(authMiddleware);')<installed.indexOf("app.use('/api',cashierCheckout.handle);"));
  assert.ok(installed.includes('await cashierCheckout.migrate();'));
  assert.throws(()=>installer.install(stationCopy),/already installed/);
  const checkout=require(path.join(stationCopy,'maestro-checkout/checkout.cjs'))(db,{bcrypt,jwt,secret});
  await checkout.migrate();await checkout.migrate();
  assert.equal((await pool.query("SELECT to_regclass('maestro_nozzle_rules') AS nozzle")).rows[0].nozzle,null);
  // Load the actual station login router with test-only database and logging adapters.
  const routes=fs.readFileSync(path.join(work,'routes/auth.routes.js'),'utf8');
  const auth={exports:{}};
  new Function('module','require',routes)(auth,id=>id==='../utils/database'?db:id==='../utils/logger'?()=>({info(){},warn(){},error(){},debug(){}}):host(id));
  const app=express();app.use(express.json());
  // Also exercise the original station endpoints without installing access middleware.
  function original(file,extra={},source=root){
    const mod={exports:{}};
    const code=fs.readFileSync(path.join(source,file),'utf8');
    new Function('module','require',code)(mod,id=>extra[id]??(['../utils/db','../utils/database'].includes(id)?db:
      id==='../utils/logger'?()=>({info(){},warn(){},error(){},debug(){}}):host(id)));
    return mod.exports;
  }
  db.queryLocal=db.query;
  const middleware=original('middleware/auth.js');
  let checkoutInstalled=false;
  app.use('/api/register-test',middleware.authMiddleware,(req,res,next)=>checkoutInstalled?
    checkout.handle(req,res,next):res.status(404).json({error:'Not Found',path:req.path}));
  app.use('/api/original/auth',original('routes/auth.routes.js'));
  const scans=[];
  app.use('/api/original/rfid',original('routes/rfid.routes.js'));
  app.use('/api/original/attendants',original('routes/attendants.routes.js',{'../middleware/offline-auth':{
    offlineAuthMiddleware:middleware.authMiddleware,requireRole:middleware.requireRole,
  }}));
  app.use('/api/profile-test',original('routes/attendants.routes.js',{'../middleware/offline-auth':{
    offlineAuthMiddleware:middleware.authMiddleware,requireRole:middleware.requireRole,
  }},work));
  app.use('/api/original/enrollment',original('routes/enrollment.routes.js',{'../services/rfid-reader.service':{
    getPendingEnrollmentScans:()=>scans,removePendingEnrollmentScan:()=>{scans.length=0;},
  }}));
  app.use('/api/original/roles',original('routes/roles.routes.js',{'../middleware/offline-auth':{
    offlineAuthMiddleware:middleware.authMiddleware,requireRole:middleware.requireRole,
  }}));
  app.use('/api/access',service.handle);
  app.use('/api',service.guard);
  app.use('/api/auth',auth.exports);
  app.post('/api/fuel-grades/test',(_req,res)=>res.json({ok:true}));
  app.post('/api/shifts',(_req,res)=>res.json({ok:true}));
  server=await new Promise(resolve=>{const listener=app.listen(0,'127.0.0.1',()=>resolve(listener));});
  const request=async(route,status,body,token,method=body?'POST':'GET',extra={})=>{
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+route,{method,
      headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},body:body?JSON.stringify(body):undefined});
    const json=await res.json();
    assert.equal(res.status,status,route+' '+(json.message||json.error||res.status));
    return json;
  };
  const company=randomUUID(),station=randomUUID(),other=randomUUID(),owner=randomUUID();
  await pool.query("INSERT INTO companies(id,name,code) VALUES($1,'Test','TEST')",[company]);
  await pool.query("INSERT INTO stations(id,company_id,name,code) VALUES($1,$2,'First','A'),($3,$2,'Second','B')",[station,company,other]);
  await pool.query("INSERT INTO users(id,username,station_id,company_id,password_hash) VALUES($1,'owner',$2,$3,$4)",[owner,station,company,await bcrypt.hash('fixture-owner-pass',4)]);
  await pool.query("WITH r AS (INSERT INTO roles(name) VALUES('admin') RETURNING id) INSERT INTO user_roles SELECT $1,id FROM r",[owner]);
  const login=async(username,password,status=200)=>(await request('auth/login',status,{username,password})).token;
  const ts=require('typescript');
  const adapter={exports:{}};
  const source=fs.readFileSync(path.join(__dirname,'../../src/features/access/stationUsers.ts'),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  new Function('exports','require',code)(adapter.exports,()=>require(path.join(work,'access/policy.cjs')));
  const oldLogin=await request('original/auth/login',200,{username:'owner',password:'fixture-owner-pass'});
  {
    const endpoint='register-test/handover/pos';
    const {rows:[shift]}=await pool.query("INSERT INTO shifts(station_id,company_id,created_by,start_datetime) VALUES($1,$2,$3,now()-interval '1 hour') RETURNING id",[station,company,owner]);
    await pool.query(`INSERT INTO pump_report_transactions(company_id,station_id,pump_id,transaction_number,
      fuel_grade_name,amount,volume,price,end_time) VALUES($1,$2,2,23295,'Unleaded',110,3.18,34.59,now())`,[company,station]);
    await request(endpoint,401);
    await request(endpoint,404,null,oldLogin.token);
    checkoutInstalled=true;
    await request(endpoint,401);
    const read=()=>request(endpoint,200,null,oldLogin.token);
    const {unpaid:[ticket]}=await read();
    assert.equal(ticket.qty,1);
    assert.equal(ticket.price,11000);
    const sale={action:'Sale',shift:shift.id,id:'ticket-1',lines:[ticket],discount:0,received:11000,
      counts:{10000:1,1000:1},parts:[{method:'Cash',value:11000}]};
    const post=(body,status)=>request(endpoint+'/sell',status,body,oldLogin.token);
    const regionPath='register-test/handover/region';
    const choose=(country,registered=true,taxFuel=true)=>request(regionPath,200,{country,registered,taxFuel},oldLogin.token);
    const originalRegion=await request(regionPath,200,null,oldLogin.token);
    assert.deepEqual([originalRegion.country,originalRegion.currency.code,originalRegion.vatRate],['ZM','ZMW',16]);
    await request(regionPath,409,{country:'XX',registered:true},oldLogin.token);
    await request(regionPath,403,{country:'BW',stationId:other,registered:true},oldLogin.token);
    for(const [country,code,vat] of [['AO','AOA',14],['BW','BWP',14],['CD','CDF',16],['MW','MWK',17.5],
        ['MZ','MZN',16],['NA','NAD',15],['TZ','TZS',18],['ZW','ZWG',15.5],['ZM','ZMW',16]]){
      const settings=await choose(country);
      assert.deepEqual([settings.currency.code,settings.vatRate],[code,vat]);
      assert.deepEqual((await read()).region,settings);
    }
    const malawi=await choose('MW');
    await post({...sale,region:originalRegion},409);
    await post({...sale,region:{...malawi,vatRate:0}},409);
    await post({...sale,region:malawi},409); // Zambian denominations
    await choose('ZM');
    await post({...sale,received:10000},409);
    assert.equal((await read()).unpaid.length,1);
    const receipt=await post(sale,200);
    assert.equal(receipt.region.currency.code,'ZMW');
    assert.equal(receipt.vat.amount,Math.round(11000*16/116));
    await choose('NA',false);
    assert.equal((await read()).events[0].region.currency.code,'ZMW');
    assert.equal((await read()).region.registered,false);
    await choose('ZM');
    assert.equal(receipt.received,11000);
    assert.equal((await post(sale,200)).id,receipt.id);
    await post({...sale,id:'ticket-2'},409);
    const after=await read();
    assert.equal(after.unpaid.length,0);
    assert.equal(after.paid[0].id,ticket.id);
    assert.equal(after.events.length,1);
    assert.equal((await pool.query('SELECT is_paid FROM pump_report_transactions WHERE id=$1',[ticket.id])).rows[0].is_paid,true);
    await pool.query("UPDATE shifts SET status='closed',end_datetime=now() WHERE id=$1",[shift.id]);
  }
  await service.migrate();await service.migrate();
  const http={
    get:endpoint=>request('original'+endpoint,200,null,oldLogin.token),
    post:(endpoint,body)=>request('original'+endpoint,201,body,oldLogin.token),
  };
  const ids=new Map();
  const local={getItem:key=>ids.get(key),setItem:(key,value)=>ids.set(key,value)};
  const openDirectory=()=>adapter.exports.stationUsers(http,{id:owner,companyId:company,stationId:station},'test',local);
  const input={id:'',username:'operator',name:'Station Operator',stations:[station],active:true,role:'cashier'};
  const password='temporary-station-fixture';
  const registered=await openDirectory().create(input,password);
  assert.equal(registered.warning,'');
  assert.equal(registered.record.role,'cashier');
  assert.equal([...ids.values()][0],JSON.stringify([registered.record.id]));
  const row=(await pool.query('SELECT * FROM users WHERE id=$1',[registered.record.id])).rows[0];
  assert.equal(row.station_id,station);
  assert.equal(row.company_id,company);
  assert.notEqual(row.password_hash,password);
  assert.ok(await bcrypt.compare(password,row.password_hash));
  const reopened=await openDirectory().directory();
  assert.equal(reopened.employees.find(e=>e.username===input.username).role,'cashier');
  const signedIn=await request('original/auth/login',200,{username:input.username,password});
  assert.equal(signedIn.user.id,row.id);
  {
    // Exercise the desktop fallback against the station's unmodified routes. Only the reader is simulated.
    process.env.OFFLINE_STATION_ID=station;
    process.env.OFFLINE_COMPANY_ID=company;
    const imports={'@/lib/api/client':{api:{get:http.get,post:(route,body)=>
      request('original'+route,route==='/enrollment/assign'?200:201,body,oldLogin.token)}},
      './policy':require(path.join(work,'access/policy.cjs'))};
    const load=file=>{
      const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../src',file+'.ts'),'utf8'),
        {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
      const out={};
      new Function('exports','require',code)(out,id=>imports[id]);
      return out;
    };
    imports['@/lib/api/endpoints']=load('lib/api/endpoints');
    for(const name of ['attendants','enrollment','rfidTags'])imports['../'+name+'/api/'+name+'.api']=load('features/'+name+'/api/'+name+'.api');
    const flow=load('features/access/employeeRfid');
    const usersBefore=(await pool.query('SELECT count(*) FROM users')).rows;
    const added=await request('profile-test',201,{company_id:company,station_id:station,full_name:'Profile Test',
      start_date:'2026-10-28',profile_notes:'Morning'},oldLogin.token);
    assert.equal(added.attendant.profile_notes,'Morning');
    assert.ok(added.attendant.start_date);
    const edited=await request('profile-test/'+added.attendant.id,200,{profile_notes:'Night'},oldLogin.token,'PUT');
    assert.equal(edited.attendant.profile_notes,'Night');
    const pumpOnly={company,station,source:'manual',number:'00FA001',label:'',notes:'',country:'Zambia',
      attendantId:'',attendantName:'',tagId:'',email:'',phone:'',nrc:''};
    const pumpId=await flow.assignAttendantCard(pumpOnly,{},'Tommy');
    const pumpProfile=(await http.get('/enrollment/attendants')).attendants.find(a=>a.id===pumpId);
    assert.equal(pumpProfile.full_name,'Tommy');
    assert.equal(pumpProfile.rfid_tag,pumpOnly.number);
    assert.deepEqual((await pool.query('SELECT count(*) FROM users')).rows,usersBefore);
    for(const source of ['manual','scan','registered']){
      const plan={company,station,source,number:'009F'+source.toUpperCase(),label:'Training',notes:'',country:'Zambia',
        attendantId:'',tagId:'',email:'',phone:'',nrc:''};
      if(source==='scan')scans.push({station_id:station,company_id:company,tag_number:plan.number});
      if(source==='registered'){
        plan.tagId=(await http.post('/rfid/tags',{tag_number:plan.number})).tag.id;
        plan.attendantName='Existing attendant';
        plan.attendantId=(await http.post('/attendants',{full_name:plan.attendantName,station_id:station,company_id:company})).attendant.id;
      }
      await flow.inspectCard(plan);
      const {record:employee}=await openDirectory().create({...input,role:'attendant',name:'Operator '+source,username:'operator-'+source},password);
      flow.checkEmployee(plan,employee,imports['./policy'].presets.find(r=>r.id===employee.role),station,company);
      const id=await flow.finishCard(plan,{employee});
      if(plan.attendantId)assert.equal(id,plan.attendantId);
      const result=(await http.get('/enrollment/attendants')).attendants.find(a=>a.id===id);
      assert.equal(result.rfid_tag,plan.number);
      assert.equal(result.tag_number,plan.number);
      // Scans with a label use the RFID route. The enrollment reader drops
      // registered cards on its next pending-list refresh.
      assert.deepEqual((await http.get('/enrollment/pending')).pending,[]);
      assert.equal(scans.length,0);
    }
    delete process.env.OFFLINE_STATION_ID;
    delete process.env.OFFLINE_COMPANY_ID;
  }
  await request('original/auth/login',401,{username:input.username,password:'wrong-password'});
  await assert.rejects(openDirectory().create({...input,stations:[other]},password));
  const admin=await login('owner','fixture-owner-pass');
  await request('handover/region',200,null,admin);
  const authorizedRegion=await request('handover/region',200,{country:'ZM',registered:true,taxFuel:true,vatRate:0,currency:{code:'USD'}},admin);
  assert.deepEqual([authorizedRegion.currency.code,authorizedRegion.vatRate],['ZMW',16]);
  {
    const monitor=require(path.join(work,'access/nozzles.cjs'));
    const fuelService=new (require('node:events').EventEmitter)();
    const stops=[],closes=[];
    const pts={fuelService,authorizePump:async()=>({Transaction:3}),authorizePumpRfid:async()=>({}),
      closeTransaction:async(n,id)=>{closes.push([n,id]);},
      stopPump:async n=>{stops.push(n);if(n===2)throw Error('Controller refused');}};
    const send=(pump,Type,data)=>fuelService.emit('statusUpdate',{pump,status:{Type,Data:{Pump:pump,...data}}});
    const read=()=>request('handover/nozzles',200,null,admin);
    const service=await monitor.start(db,pts,{companyId:company,stationId:station});
    assert.throws(()=>monitor.checkStation(db,{company_id:company,current:other}),/another station/);
    const rules=(await read()).rules;
    assert.equal(rules.stop,120);
    await request('handover/nozzles',400,{rules:{...rules,stop:10}},admin);
    await request('handover/nozzles',400,{rules:{...rules,stop:119}},admin);
    await request('handover/nozzles',200,{rules:{...rules,stop:150}},admin);
    await assert.rejects(pts.authorizePump(1),/unavailable/);
    send(1,'PumpIdleStatus',{NozzleUp:1});
    const first=pts.authorizePump(1);
    await assert.rejects(pts.authorizePumpRfid(1),/incomplete/);
    await first;
    await assert.rejects(pts.authorizePump(1),/incomplete/);
    for(const n of [1,2])for(let i=0;i<2;i++)send(n,'PumpFillingStatus',{Transaction:3,Volume:2,Amount:20,InitialVolume:1});
    send(3,'PumpOfflineStatus',{NozzleUp:0});
    const report=await read();
    assert.deepEqual(stops,[1,2]);
    assert.equal(report.rows.length,2);
    assert.deepEqual(report.events.map(e=>e.kind).sort(),['failed','nonzero','nonzero','requested']);
    await assert.rejects(pts.authorizePumpRfid(1),/incomplete/);
    send(1,'PumpEndOfTransactionStatus',{Transaction:3,Volume:2,Amount:20});
    await assert.rejects(pts.authorizePump(1),/incomplete/);
    send(1,'PumpIdleStatus',{NozzleUp:0});
    await pts.authorizePumpRfid(1);
    await service.stop();
    const reopened=await monitor.start(db,pts,{companyId:company,stationId:station});
    const saved=await read();
    assert.equal(saved.rules.stop,150);
    assert.equal(saved.events.length,4);
    // Feed a full inactivity window without waiting or touching a physical controller.
    const {normalizePump}=require(path.join(work,'access/pumps.cjs'));
    const packet={Type:'PumpIdleStatus',Data:{Pump:4,NozzleUp:1}};
    const time=Date.now();
    for(let seconds=151;seconds>0;seconds--)assert.equal(reopened.watch.observe(normalizePump(packet),time-seconds*1000),undefined);
    send(4,packet.Type,packet.Data);
    send(4,packet.Type,packet.Data);
    assert.deepEqual(stops,[1,2,4]);
    assert.deepEqual((await read()).events.filter(e=>e.pump===4).map(e=>e.kind),['requested','stop','lifted','suspicious','warning']);
    const paused={Type:'PumpFillingStatus',Data:{Pump:5,Transaction:321,Nozzle:1,Volume:10,Amount:350}};
    for(let seconds=151;seconds>0;seconds--)assert.equal(reopened.watch.observe(normalizePump(paused),time-seconds*1000),undefined);
    send(5,paused.Type,paused.Data);
    assert.deepEqual(stops,[1,2,4,5]);
    assert.equal((await read()).rows.find(r=>r.pump===5).closure,'stopping');
    send(5,'PumpEndOfTransactionStatus',paused.Data);
    send(5,'PumpEndOfTransactionStatus',paused.Data);
    assert.deepEqual(closes,[[5,321]]);
    assert.equal((await read()).rows.find(r=>r.pump===5).closure,'closing');
    await assert.rejects(pts.authorizePumpRfid(5),/incomplete/);
    send(5,'PumpIdleStatus',{LastTransaction:321,NozzleUp:0});
    await reopened.stop();
    await pool.query('UPDATE maestro_nozzle_rules SET rules=$1 WHERE company=$2 AND station=$3',[{...rules,stop:60,gap:6},company,station]);
    const afterClosure=await monitor.start(db,pts,{companyId:company,stationId:station});
    assert.deepEqual((await read()).rules,{...rules,stop:120,gap:6});
    const history=(await read()).events.filter(e=>e.pump===5&&e.kind==='closed');
    assert.equal(history.length,1);
    assert.deepEqual([history[0].transaction,history[0].litres,history[0].amount],['321',10,350]);
    await afterClosure.stop();
  }
  {
  const {rows:[shift]}=await pool.query("INSERT INTO shifts(station_id,company_id,created_by,start_datetime) VALUES($1,$2,$3,now()-interval '1 hour') RETURNING id",[station,company,owner]);
  {
    const readStock=async()=> (await request('handover/stock',200,null,admin)).book;
    const submit=async(kind,input,status=200)=>{
      const revision=(await readStock()).revision;
      return request('handover/stock'+(kind==='payment'?'/payment':''),status,{station,revision,kind,input},admin);
    };
    await submit('categories',{name:'Oil'});
    await submit('product',{name:'Oil 1L',sku:'O1',unit:'Each',category:'Oil',price:'50',min:'2'});
    const oilSupplier={name:'Test Oils',contact:'Buyer',phone:'123',category:'Lubricants',code:'SUP-1',terms:'30 Days',
      bank:'Demo Bank',accountName:'Test Oils',accountNumber:'00123',tpin:'00456',email:'buyer@example.com',address:'Station Road'};
    await submit('supplier',oilSupplier);
    assert.deepEqual((await readStock()).suppliers.find(s=>s.name==='Test Oils'),{...oilSupplier,active:true});
    await submit('supplier',{...oilSupplier,name:'Another supplier',code:'sup-1'},409);
    await submit('supplier',{...oilSupplier,original:'Test Oils',active:'0'});
    await submit('order',{supplier:'Test Oils',sku:'O1',qty:'6',cost:'20',location:'Shop',due:'2035-01-01'},409);
    await submit('supplier',{...oilSupplier,original:'Test Oils',active:'1'});
    const prNumber='PR-'+String((await readStock()).revision+1).padStart(4,'0');
    const requested=await submit('request',{number:prNumber,requestDate:'2026-12-29',requestedBy:'Buyer',department:'Shop',ref:'Replenishment',
      lines:JSON.stringify([{sku:'O1',location:'Shop',qty:4,remarks:''},{sku:'O1',location:'Warehouse',qty:2,remarks:'Reserve'}])});
    assert.equal(requested.book.events[0].lines.length,2);
    await submit('requestDecision',{parent:prNumber,decision:'Approved'});
    const enquiry=await submit('rfq',{parent:prNumber+'/2',supplier:'Test Oils',due:'2035-01-01'});
    assert.equal(enquiry.book.events[0].location,'Warehouse');
    const poNumber='PO-'+String(enquiry.book.revision+1).padStart(4,'0');
    const grouped={number:poNumber,supplier:'Test Oils',issued:'2026-12-29',due:'2035-01-01',delivery:'Station',rate:'0',
      lines:JSON.stringify([{sku:'O1',location:'Shop',qty:4,cost:'20',source:prNumber,spec:''},
       {sku:'O1',location:'Warehouse',qty:2,cost:'20',source:prNumber+'/2',rfq:enquiry.book.events[0].id,spec:'Reserve'}])};
    await submit('order',{...grouped,total:'12000'},409);
    const purchase=await submit('order',{...grouped,total:'13920'});
    assert.equal(purchase.book.events[1].id,poNumber+'/2');
    assert.equal(purchase.book.events[1].vat,640);
    await submit('order',{parent:poNumber,decision:'Cancelled'});
    await submit('receive',{parent:poNumber+'/2',batch:'Cancelled',ref:'DN',qty:'1'},409);
    const quoteInput={parent:enquiry.book.events[0].id,supplier:'Test Oils',issued:'2026-12-29',due:'2035-01-01',
      ref:'Supplier-Q1',rate:'0',terms:'30 Days',lines:JSON.stringify([{id:enquiry.book.events[0].id,cost:'20'}])};
    await submit('quote',{...quoteInput,total:'4000'},409);
    const quoteResult=await submit('quote',{...quoteInput,total:'4640'});
    assert.equal(quoteResult.book.events[0].vat,640);
    await submit('quote',{parent:quoteResult.book.events[0].id,decision:'Evaluated'});
    const order=await submit('order',{supplier:'Test Oils',sku:'O1',qty:'6',cost:'20',location:'Shop',due:'2035-01-01'});
    const goods={parent:order.book.events[0].id,batch:'B1',ref:'DN',receivedBy:'Buyer',
      lines:JSON.stringify([{id:order.book.events[0].id,qty:5}])};
    goods.receivedDate=new Date(Date.parse(order.book.events[0].date)+7200000).toISOString().slice(0,10);
    const receipt=await submit('receive',goods);
    assert.equal(receipt.book.events[0].receivedBy,'Buyer');
    await submit('receive',{...goods,lines:JSON.stringify([{id:goods.parent,qty:1}])},409);
    const grn=receipt.book.events[0].id;
    const invoiceInput={grn,receiptIds:JSON.stringify([grn]),ref:'INV1',invoiceDate:goods.receivedDate,due:'2035-02-01',terms:'30 Days'};
    const bill=await submit('invoice',invoiceInput);
    assert.equal(bill.book.events[0].amount,10000);
    await submit('invoice',invoiceInput,409);
    const returnNumber='PRN-'+String((await readStock()).revision+1).padStart(4,'0');
    await submit('return',{number:returnNumber,grn,ref:'Damaged Goods',returnDate:goods.receivedDate,
      draft:'1',lines:JSON.stringify([{id:grn,qty:1}])});
    await submit('return',{parent:returnNumber,decision:'Approved'});
    await submit('payment',{parent:bill.book.events[0].id,amount:'101',ref:'Ref'},409);
    const paymentInput={parent:bill.book.events[0].id,amount:'100',ref:'Ref',paymentDate:goods.receivedDate,method:'Mobile Money',notes:'Settlement'};
    const paymentResult=await submit('payment',paymentInput);
    assert.equal(paymentResult.book.events[0].balanceAfter,0);
    assert.equal(paymentResult.book.events[0].method,'Mobile Money');
    await submit('payment',{cancel:paymentResult.book.events[0].id,reason:'Wrong method'});
    await submit('payment',{...paymentInput,ref:'Ref-2',method:'Cash'});
    await submit('return',{parent:returnNumber,decision:'Posted'},409);
    await submit('return',{parent:returnNumber,decision:'Cancelled'});
    await submit('transfer',{sku:'O1',qty:'2',location:'Shop',to:'Warehouse',destination:randomUUID(),ref:'TR'},409);
    const register=()=>request('handover/pos',200,null,admin);
    assert.equal((await register()).stock[0].stock,5);
    const sale={action:'Sale',shift:shift.id,id:'test-sale',lines:[{shop:true,id:'O1',qty:2,price:5000}],discount:0,parts:[{method:'Cash',value:10000}]};
    const region=await request('handover/region',200,{country:'MW',registered:true,taxFuel:false},admin);
    const regionalSale={...sale,region,received:10500,counts:{10000:1},otherCash:500};
    const savedSale=await request('handover/pos/sell',200,regionalSale,admin);
    assert.equal(savedSale.region.currency.code,'MWK');
    assert.equal(savedSale.vat.amount,Math.round(10000*17.5/117.5));
    await request('handover/region',200,{country:'ZM',registered:true,taxFuel:true},admin);
    assert.equal((await request('handover/pos/sell',200,sale,admin)).region.currency.code,'MWK');
    assert.equal((await register()).stock[0].stock,3);
    assert.equal((await readStock()).events[0].cost,4000);
    await request('handover/pos/sell',409,{...sale,id:'test-sale-2',lines:[{...sale.lines[0],qty:4}]},admin);
    const item={sku:'SVC',name:'Car wash',unit:'Each',category:'Services',newCategory:'1',price:'110',taxPercent:'10',min:'0',service:'1'};
    await submit('productEntry',item);
    const wash=(await register()).stock.find(p=>p.id==='SVC');
    assert.equal(wash.trackStock,false);
    assert.equal(wash.taxPercent,10);
    await submit('productEntry',{...item,editSku:'SVC',newCategory:'0',taxPercent:'0'},409);
    const serviceSale={...sale,id:'wash',lines:[{shop:true,id:'SVC',price:11000,qty:1,taxPercent:10}],parts:[{method:'Cash',value:11000}]};
    await request('handover/pos/sell',409,{...serviceSale,lines:[{...serviceSale.lines[0],taxPercent:0}]},admin);
    assert.deepEqual((await request('handover/pos/sell',200,serviceSale,admin)).vat,{rate:10,amount:1000,taxable:11000});
    const previous=process.env.MAESTRO_CUSTOMERS_SHARED;
    process.env.MAESTRO_CUSTOMERS_SHARED='1';
    try{
      const path='handover/customers';
      const fetchBook=()=>request(path,200,null,admin);
      const write=(kind,fields,version,customer)=>request(path,200,{kind,id:randomUUID(),reason:'test',fields,customer,version},admin);
      const {id}=await write('Create',{name:'Example Ltd',type:'Corporate'});
      await write('Terms',{mode:'Prepaid',auth:'Customer PIN'},1,id);
      await write('Top-up',{method:'Cash',amount:'110'},2,id);
      await write('Credential',{method:'Customer PIN',code:'8264'},3,id);
      await write('Pricing',{method:'Percentage',rate:'10',start:'2020-01-01'},4,id);
      const selection={id,auth:'Customer PIN',proof:'8264'};
      const cart={...serviceSale,id:randomUUID(),selection,parts:[{method:'Account',ref:randomUUID(),value:9900}]};
      await request('handover/pos/sell',409,{...cart,selection:{...selection,proof:'0000'}},admin);
      const receipt=await request('handover/pos/sell',200,cart,admin);
      assert.equal(receipt.customer.name,'Example Ltd');
      assert.equal(receipt.discount,1100);
      assert.equal(receipt.vat.amount,900);
      assert.ok(!receipt.selection);
      await request('handover/pos/sell',200,cart,admin);
      await request('handover/pos/sell',409,{...cart,id:randomUUID()},admin);
      const book=await fetchBook();
      assert.deepEqual(book.secrets,{});
      assert.equal(book.events.length,2);
      assert.equal(book.events[1].balance,-1100);
      assert.equal(book.audit.filter(l=>l.kind==='Rejected').length,2);
    }finally{
      if(previous===undefined)delete process.env.MAESTRO_CUSTOMERS_SHARED;
      else process.env.MAESTRO_CUSTOMERS_SHARED=previous;
    }
    assert.equal((await readStock()).lots.some(l=>l.sku==='SVC'),false);
    await pool.query("INSERT INTO maestro_pos_no_vat(station,kind,product) VALUES($1,'shop','SVC')",[station]);
    assert.equal((await readStock()).products.find(p=>p.sku==='SVC').stationExempt,true);
    assert.equal((await register()).noVat.includes('shop:SVC'),true);
  }
  await pool.query("INSERT INTO pumps(station_id,pts2_pump_id) VALUES($1,1)",[station]);
  const {rows:[tank]}=await pool.query("INSERT INTO tanks(station_id,pts2_tank_id,capacity_liters,fuel_grade) VALUES($1,1,5000,'Diesel') RETURNING id",[station]);
  const calibration='handover/calibration'
  const chart={tankId:tank.id,grade:'Diesel',capacity:5500,initial:100,curve:[[0,0],[100,900],[200,2200]],
    date:'2025-01-01',effective:'2025-01-01',company:'Test',reference:'C001',units:'mm/L',method:'Manual',settling:0,tolerance:20,interpolate:true}
  const save={id:tank.id,chart,revision:0,activate:true,registeredCapacity:5000}
  await request(calibration+'/save',409,{...save,chart:{...chart,curve:[[0,0],[0,1]]}},admin)
  await request(calibration+'/save',409,{...save,chart:{...chart,capacity:2199}},admin)
  assert.equal((await request(calibration,200,null,admin)).tanks[0].capacity,5000)
  await request(calibration+'/save',200,save,admin)
  assert.equal((await request(calibration,200,null,admin)).tanks[0].capacity,5500)
  await request(calibration+'/save',409,save,admin)
  const dip={id:tank.id,version:1,mm:150,reason:'Routine',remarks:'ATG offline'}
  const entry=await request(calibration+'/dip',200,dip,admin)
  assert.equal(entry.litres,1550)
  assert.equal((await request(calibration,200,null,admin)).dips[0].version,1)
  {
    const monitor=require(path.join(work,'access/nozzles.cjs'));
    const fuelService=new (require('node:events').EventEmitter)();
    const pts={fuelService,authorizePump:async()=>({}),authorizePumpRfid:async()=>({}),unlockPump:async()=>{},resumePump:async()=>{}};
    const connect=()=>monitor.start(db,pts,{companyId:company,stationId:station});
    const pump=NozzleUp=>fuelService.emit('statusUpdate',{pump:1,status:{Type:'PumpIdleStatus',Data:{Pump:1,NozzleUp}}});
    const gauge=(mm,litres)=>fuelService.emit('tankUpdate',{tank:1,status:{Probe:1,Status:'OK',ProductHeight:mm,ProductVolume:litres}});
    let service=await connect();
    const endpoint='handover/deliveries';
    const get=()=>request(endpoint,200,null,admin);
    const post=(action,input,status=200)=>request(endpoint+'/'+action,status,input,admin);
    const line={grade:'Diesel',expected:'350',density:'830.2',temperature:'24',water:'Clear',tank:tank.id};
    const form={reference:'INV1',supplier:'Test',note:'DN1',scheduled:'2026-12-28T09:00',truck:'Truck',registration:'ABC',driver:'Driver',
      capacity:'1500',remarks:'',loads:[line,{...line,expected:'300'}],opening:{[tank.id]:{mm:'100',litres:'999'}}};
    const start={confirmed:true,form};
    await post('start',start,409);
    pump(1);gauge(100,895);
    await post('start',start,409);
    pump(0);
    await post('start',{...start,form:{...form,loads:[{...line,water:'Detected'}]}},409);
    const delivery=await post('start',start);
    assert.equal(delivery.receipts.length,1);
    assert.equal(delivery.receipts[0].manualBefore.litres,900);
    assert.equal(delivery.receipts[0].before.litres,895);
    assert.equal(delivery.receipts[0].expected,650);
    const id=delivery.id;
    await post('start',start,409);
    const sale={action:'Sale',shift:shift.id,id:'during-delivery',lines:[{shop:true,id:'O1',qty:1,price:5000}],discount:0,parts:[{method:'Cash',value:5000}]};
    const blocked=async()=>{
      assert.equal((await request('handover/pos',200,null,admin)).offloading,'INV1');
      const refused=await request('handover/pos/sell',409,sale,admin);
      assert.match(refused.message,/Sales paused/);
      for(const method of ['authorizePump','authorizePumpRfid','unlockPump','resumePump'])await assert.rejects(pts[method](1),/Sales paused/);
    };
    await blocked();
    await service.stop();
    service=await connect();
    pump(0);gauge(100,895);
    await blocked();
    await post('capture',{id},409);
    await post('finish',{id});
    await post('capture',{id},409);
    await blocked();
    await service.stop();
    service=await connect();
    pump(0);
    gauge(149,1540);
    await service.driver.capturing;
    assert.equal((await get()).active.receipts[0].after.litres,1540);
    gauge(159,1640);
    assert.equal((await post('capture',{id})).receipts[0].after.litres,1540);
    await post('close',{id,confirmed:true,remarks:'',dips:{}},409);
    await blocked();
    const result=await post('close',{id,confirmed:true,remarks:'Verified',dips:{[tank.id]:{mm:'150'}}});
    assert.deepEqual(result.receipts[0].comparison,{atg:645,dip:650,variance:0,percent:0,difference:5,vsNote:-5,closingMm:1,closingLitres:10});
    assert.equal((await get()).active,null);
    assert.equal((await get()).history[0].id,id);
    assert.equal((await request('handover/pos',200,null,admin)).offloading,null);
    await pts.authorizePump(1);
    await service.stop();
  }
  const read=()=>request('handover',200,null,admin);
  const opening={id:shift.id,totals:{1:120}};
  await request('handover/opening',409,opening,admin);
  await pool.query('UPDATE shifts SET start_datetime=now() WHERE id=$1',[shift.id]);
  await request('handover/opening',409,{...opening,totals:{}},admin);
  await request('handover/opening',200,opening,admin);
  await request('handover/opening',409,opening,admin);
  const before=await read();
  assert.equal(before.pumps[0].opening,120);
  const input={id:shift.id,version:before.version,totals:{[before.pumps[0].id]:122},sources:{[before.pumps[0].id]:"Electronic"},readings:{}};
  await request('handover/close',409,input,admin);
  input.readings[tank.id]={dip:150,water:2,time:new Date(),source:'Manual',remarks:''};
  await pool.query("INSERT INTO pts_sales(station_id,company_id,pump_id,volume,amount,pts_transaction_id,transaction_state) VALUES($1,$2,1,2,60,1,'Pending')",[station,company]);
  await request('handover/close',409,input,admin);
  await pool.query("UPDATE pts_sales SET transaction_state='Completed',end_time=now()");
  await request('handover/close',409,input,admin);
  input.version=(await read()).version;
  input.readings[tank.id].dip=201;
  await request('handover/close',409,input,admin);
  Object.assign(input.readings[tank.id],{dip:150,source:'ATG',manualDip:201});
  await request('handover/close',409,input,admin);
  Object.assign(input.readings[tank.id],{manualDip:155,atgLitres:1550});
  await request('handover/close',409,input,admin)
  input.readings[tank.id].remarks='Investigated';
  await request('handover/close',409,{...input,sources:{}},admin);
  await pool.query(`WITH person AS (INSERT INTO attendants(company_id,station_id,full_name)
    VALUES($1,$2,'Shift Test') RETURNING id)
    INSERT INTO rfid_tags(company_id,station_id,tag_number,attendant_id,assigned_at)
    SELECT $1,$2,'ABC999',id,now() FROM person`,[company,station]);
  const fuel=await pool.query(`INSERT INTO pump_report_transactions(company_id,station_id,pump_id,transaction_number,
    fuel_grade_name,amount,volume,price,end_time,is_paid,tag) VALUES($1,$2,1,23296,'Unleaded',60,2,30,now(),false,'abc999') RETURNING id`,[company,station]);
  const review=await read();
  assert.equal(review.ticketSales.outstanding,60);
  input.version=review.version;
  await request('handover/close',409,input,admin);
  input.attendantCashup=true;
  const {next,opened}=await request('handover/close',200,input,admin);
  const closed=(await request('handover/history',200,null,admin)).items[0].snapshot;
  assert.equal(closed.attendantCashup,true);
  assert.equal(closed.total,60);
  assert.equal(closed.cashupSales,undefined);
  await pool.query("UPDATE rfid_tags SET attendant_id=NULL WHERE tag_number='ABC999'");
  const archived=await request('shifts/'+shift.id+'/pts-sales-records',200,null,admin);
  assert.equal(archived.records[0].attendant_name,'Shift Test');
  assert.equal(archived.records[0].amount,60);
  assert.equal(archived.records[0].IsPaid,false);
  assert.equal(archived.pump_totals[0].total_amount,60);
  assert.equal(closed.transactions,1);
  assert.equal((await pool.query('SELECT is_paid FROM pump_report_transactions WHERE id=$1',[fuel.rows[0].id])).rows[0].is_paid,false);
  assert.equal(opened.id,next);
  const savedTank=(await request('handover/history',200,null,admin)).items[0].snapshot.tanks[0];
  assert.equal(savedTank.manualLitres-savedTank.atgLitres,65);
  assert.notEqual(next,shift.id);
  assert.equal(opened.status,'open');
  assert.equal(opened.end_datetime,null);
  const previous=(await pool.query('SELECT status,end_datetime FROM shifts WHERE id=$1',[shift.id])).rows[0];
  assert.equal(previous.status,'closed');
  assert.equal(previous.end_datetime.toISOString(),opened.start_datetime);
  await request('handover/close',409,input,admin);
  const after=await read();
  assert.equal(after.shift.id,next);
  assert.equal(after.tanks[0].opening,155);
  assert.equal(after.tanks[0].stock,1615);
  const replacement={...save,registeredCapacity:after.tanks[0].capacity,revision:1,activate:false,chart:{...chart,capacity:6000,interpolate:false,curve:[[0,0],[100,990],[200,2400]]}}
  await request(calibration+'/save',409,{...replacement,registeredCapacity:5000},admin)
  const savedDraft=await request(calibration+'/save',200,replacement,admin)
  assert.equal(savedDraft.status,'Draft')
  assert.equal((await read()).tanks[0].capacity,5500)
  const version={id:tank.id,version:2,revision:2}
  await request(calibration+'/activate',409,version,admin)
  await request(calibration+'/approve',200,version,admin)
  await request(calibration+'/activate',200,version,admin)
  await request(calibration+'/dip',409,dip,admin)
  await request(calibration+'/dip',409,{...dip,version:2},admin)
  const archive=await request(calibration,200,null,admin)
  assert.equal(archive.tanks[0].capacity,6000)
  assert.equal(archive.shifts[0].tanks[0].capacity,5500)
  assert.equal(archive.shifts[0].tanks[0].version,1)
  assert.equal(archive.deliveries[0].receipts[0].tank.version,1)
  assert.equal(archive.dips[0].litres,1550)
  assert.deepEqual(archive.tanks[0].versions.map(v=>v.status),['Active','Archived'])
  assert.equal((await read()).tanks[0].stock,1615)
  assert.equal(after.pumps[0].opening,122);
  {
  // ATG records are station-specific suggestions, never registered by a read.
  await pool.query(`CREATE TABLE tank_measurements(station_id uuid,pts2_tank_id int,date_time timestamptz,
    fuel_grade_name text,product_volume numeric,product_height numeric,status text)`)
  await pool.query(`INSERT INTO tank_measurements VALUES
    ($1,2,now(),'Diesel',1100,120,'OK'),($2,3,now(),'Other',100,10,'OK'),
    ($1,4,now()-interval '2 days','Old',100,10,'OK')`,[station,other])
  const candidates=(await request(calibration,200,null,admin)).detected
  assert.deepEqual(candidates.map(t=>t.number),[2])
  const registration={...save,id:'atg-2',registeredCapacity:0,registerFromChart:true,
    chart:{...chart,method:'CSV',tankId:'atg-2',capacity:2200}}
  for(const bad of [{grade:'Wrong'},{reference:''},{curve:[[1,100],[1,200]]},{capacity:900}]){
    await request(calibration+'/save',409,{...registration,chart:{...registration.chart,...bad}},admin)
  }
  assert.equal((await pool.query('SELECT id FROM tanks WHERE pts2_tank_id=2')).rowCount,0)
  await request(calibration+'/save',200,registration,admin)
  await request(calibration+'/save',409,registration,admin)
  const registered=await request(calibration,200,null,admin)
  assert.equal(registered.detected.length,0)
  const added=registered.tanks.find(t=>t.number===2)
  assert.equal(added.capacity,2200)
  assert.equal(added.versions[0].tankId,added.id)
  assert.equal(added.versions[0].status,'Active')
  }
  const paymentSheet={id:shift.id,cash:40,card:20,mobile:0,account:0,notes:''};
  await request('handover/reconcile',409,{...paymentSheet,sheet:{d1:'invalid'}},admin);
  await request('handover/reconcile',409,{...paymentSheet,sheet:{'n:sample:0':'1.5'}},admin);
  const slip={reference:'A012',party:'Terminal 1',detail:'Approved',amount:'10.00'};
  const submitSlips=slips=>({...paymentSheet,sheet:{c0:'40',c1:'20',d4:'2','n:sample:4':'2',
    slips1:JSON.stringify(slips),slips2:'[]',slips3:'[]'}});
  await request('handover/reconcile',409,submitSlips([slip]),admin);
  await request('handover/reconcile',409,submitSlips([slip,slip]),admin);
  await request('handover/reconcile',200,submitSlips([slip,{...slip,reference:'A013'}]),admin);
  const saved=(await request('handover/history',200,null,admin)).items[0].reconciliation;
  assert.equal(JSON.parse(saved.sheet.slips1)[1].reference,'A013');
  await request('handover/reconcile',409,paymentSheet,admin);
  }
  const create={kind:'employee',name:'Test Worker',username:'worker',role:'cashier',active:true,stations:[station],password:'worker-fixture-password'};
  await request('access/directory',401,create);
  await request('access/directory',400,{...create,password:'short'},admin);
  {
    assert.equal((await request('access/me',200,null,admin)).employeeRfid,true);
    const card={station,company,source:'manual',number:' 00aa921 ',label:'Test',country:'Zambia',phone:'123'};
    const person={...create,username:'rfid-test',role:'attendant',card};
    const save=(input,status=200)=>request('access/directory',status,input,admin);
    await save({...person,role:'cashier'},403);
    await save({...person,active:false},403);
    await save({...person,card:{...card,station:other}},403);
    const existingAccount={...create,username:'edit-rfid',role:'attendant'};
    const directory=await save(existingAccount);
    const edit={...existingAccount,id:directory.employees.find(e=>e.username===existingAccount.username).id,card:{...card,number:'EDIT01'}};
    delete edit.password;
    assert.ok((await save(edit)).employees.find(e=>e.id===edit.id).attendantId);
    await save({...edit,card:{...card,number:'EDIT02'}},409);
    assert.equal((await pool.query("SELECT 1 FROM rfid_tags WHERE tag_number='EDIT02'")).rowCount,0);
    const page=await save(person);
    const id=page.employees.find(e=>e.username===person.username).attendantId;
    assert.ok(id);
    assert.equal(JSON.stringify(page).includes('00AA921'),false);
    const linked=await pool.query(`SELECT a.phone,a.tag_number,t.label FROM attendants a JOIN rfid_tags t
      ON t.attendant_id=a.id AND t.tag_number=a.tag_number WHERE a.id=$1`,[id]);
    assert.deepEqual(linked.rows,[{phone:'123',tag_number:'00AA921',label:'Test'}]);
    const next={...person,role:'manager',username:'second-rfid'};
    await save(next,409);
    await save({...next,card:{...card,source:'scan',number:'002',attendantId:id,attendantName:person.name}},409);
    assert.equal((await pool.query("SELECT 1 FROM users WHERE username='second-rfid'")).rowCount,0);
    const profile=(await pool.query(`INSERT INTO attendants(company_id,station_id,full_name) VALUES($1,$2,'Existing') RETURNING id`,[company,station])).rows[0];
    const tag=(await pool.query(`INSERT INTO rfid_tags(company_id,station_id,tag_number,is_active) VALUES($1,$2,'003',false) RETURNING id`,[company,station])).rows[0];
    const existing={...next,card:{...card,attendantId:profile.id,attendantName:'Existing',number:'003',source:'registered',tagId:tag.id}};
    await save(existing,409);
    await pool.query('UPDATE rfid_tags SET is_active=true WHERE id=$1',[tag.id]);
    const saved=await save(existing);
    assert.equal(saved.employees.find(e=>e.username===existing.username).attendantId,profile.id);
    assert.equal((await pool.query('SELECT attendant_id FROM rfid_tags WHERE id=$1',[tag.id])).rows[0].attendant_id,profile.id);
    await save({...person,username:'scan-rfid',card:{...card,source:'scan',number:'004'}});
    const reread=await request('access/directory',200,null,admin);
    assert.equal(reread.employees.find(e=>e.username==='rfid-test').attendantId,id);
  }
  {
    // Add Employee places the chosen home station first, independent of the administrator's current station.
    const input={...create,username:'other-home',active:false,stations:[other,station],
      access:{grant:[],revoke:['dashboard.view'],conditions:{days:[1,2]}}};
    const page=await request('access/directory',200,input,admin);
    const employee=page.employees.find(e=>e.username===input.username);
    assert.equal(employee.active,false);
    assert.deepEqual(employee.access,input.access);
    assert.deepEqual(employee.stations,input.stations);
    const home=await pool.query('SELECT station_id FROM users WHERE id=$1',[employee.id]);
    assert.equal(home.rows[0].station_id,other);
    await login(input.username,input.password,401);
  }
  const result=await request('access/directory',200,create,admin);
  const id=result.employees.find(e=>e.username==='worker').id;
  assert.ok(!JSON.stringify(result).includes(create.password));
  const custom=await request('access/directory',200,{kind:'role',name:'Price supervisor',grants:['forecourt.prices','supervisor.approve','pos.discount']},admin);
  const role=custom.roles.find(r=>r.name==='Price supervisor').id;
  await request('access/directory',200,{...create,username:'supervisor',role,pin:'239618'},admin);
  {
    const operator={...create,username:'limited',access:{grant:['pos.discount'],revoke:['pos.noSale'],
      conditions:{branches:[station],terminals:['POS-1'],maxDiscountPct:5,onExceed:'APPROVAL'}}};
    const page=await request('access/directory',200,operator,admin);
    const person=page.employees.find(u=>u.username==='limited');
    assert.deepEqual(person.access,operator.access);
    const token=await login(operator.username,operator.password);
    await request('access/me',403,null,token);
    const onTill=path=>path+'?_maestroTill=POS-1';
    const session=await request(onTill('access/me'),200,null,token);
    assert.ok(session.grants.includes('pos.discount')&&!session.grants.includes('pos.noSale'));
    await request(onTill('access/audit'),403,null,token);
    const reg=await request(onTill('handover/pos'),200,null,token);
    await request(onTill('handover/pos/sell'),403,{action:'No Sale',shift:reg.shift.id,id:'denied',reason:'test'},token);
    const sale={action:'Sale',shift:reg.shift.id,id:'limit-test',lines:[{shop:true,id:'O1',qty:1,price:5000}],
      discount:500,parts:[{method:'Cash',value:4500}]};
    const challenge=await request(onTill('handover/pos/discount'),428,sale,token);
    assert.equal(challenge.action,'pos.discount');
    assert.equal((await request(onTill('handover/pos'),200,null,token)).stock[0].stock,reg.stock[0].stock);
    await request(onTill('handover/pos/discount'),200,sale,token,'POST',{'X-Supervisor':'supervisor','X-Supervisor-Pin':'239618'});
    await request('access/directory',200,{...operator,id:person.id,access:{...operator.access,conditions:{maxDiscountPct:0,onExceed:'DENY'}}},admin);
    await request(onTill('access/me'),401,null,token);
    const restricted=await login(operator.username,operator.password);
    await request('handover/pos/discount',403,{...sale,id:'refused'},restricted);
    await request('access/directory',400,{...operator,id:person.id,access:{grant:['invented.permission']}},admin);
    const log=await request('access/audit',200,null,admin);
    assert.ok(log.rows.some(r=>r.action==='auth.login'&&r.actor==='limited'));
    assert.ok(log.rows.some(r=>r.action==='pos.noSale'&&r.result==='denied'));
    assert.ok(log.rows.some(r=>r.action==='pos.discount'&&r.result==='approved'));
    assert.ok(!JSON.stringify(log).includes('239618')&&!JSON.stringify(log).includes(create.password));
  }
  await request('access/directory',200,{kind:'rules',rules:['forecourt.prices']},admin);
  await request('fuel-grades/test',428,{},admin);
  await request('fuel-grades/test',403,{},admin,'POST',{'X-Supervisor':'supervisor','X-Supervisor-Pin':'111111'});
  await request('fuel-grades/test',200,{},admin,'POST',{'X-Supervisor':'supervisor','X-Supervisor-Pin':'239618'});
  const worker=await login('worker',create.password);
  await request('handover/nozzles',403,{rules:{}},worker);
  assert.equal((await request('access/me',200,null,worker)).role,'Cashier');
  await request('access/station',403,{id:other},worker);
  await request('access/directory',403,{kind:'password',id:owner,password:'unpermitted-password'},worker);
  await request('shifts',403,{},worker);
  await request('handover/history',403,null,worker);
  await request('handover/reconcile',403,{},worker);
  await request('access/directory',200,{kind:'password',id,password:'changed-worker-password'},admin);
  await request('access/me',401,null,worker);
  await request('auth/refresh',401,{},worker);
  await login('worker',create.password,401);
  const changed=await login('worker','changed-worker-password');
  await request('auth/password',400,{current_password:'changed-worker-password',new_password:'short'},changed,'PUT');
  await request('auth/password',200,{current_password:'changed-worker-password',new_password:'self-updated-password'},changed,'PUT');
  await request('access/me',401,null,changed);
  const current=await login('worker','self-updated-password');
  await request('access/directory',200,{kind:'stations',id,stations:[station,other]},admin);
  await request('access/me',401,null,current);
  const next=await login('worker','self-updated-password');
  const switched=await request('access/station',200,{id:other},next);
  assert.equal(switched.user.stationId,other);
  await request('access/me',200,null,switched.tokens.accessToken);
  await request('access/directory',200,{...create,id,password:undefined,active:false},admin);
  await login('worker','self-updated-password',401);
  await request('access/me',401,null,switched.tokens.accessToken);

});
