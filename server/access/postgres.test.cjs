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
  for(const name of ['companies','stations','roles','users','user_roles','shifts','shift_attendants','attendants','pumps','tanks','pts_sales','pump_report_transactions']){
    const create=ddl.match(new RegExp('CREATE TABLE IF NOT EXISTS public."'+name+'" [\\s\\S]*?;'))[0];
    await pool.query(create);
  }
  const secret=randomUUID();
  process.env.JWT_SECRET=secret;
  process.env.BCRYPT_ROUNDS='4';
  const service=require(path.join(work,'access/postgres.cjs'))({db,bcrypt,jwt,secret,policy:require(path.join(work,'access/policy.cjs')),rounds:4});
  await service.migrate();await service.migrate();
  // Load the actual station login router with test-only database and logging adapters.
  const routes=fs.readFileSync(path.join(work,'routes/auth.routes.js'),'utf8');
  const auth={exports:{}};
  new Function('module','require',routes)(auth,id=>id==='../utils/database'?db:id==='../utils/logger'?()=>({info(){},warn(){},error(){},debug(){}}):host(id));
  const app=express();app.use(express.json());
  // Also exercise the original station endpoints without installing access middleware.
  function original(file,extra={}){
    const mod={exports:{}};
    const code=fs.readFileSync(path.join(root,file),'utf8');
    new Function('module','require',code)(mod,id=>extra[id]??(['../utils/db','../utils/database'].includes(id)?db:
      id==='../utils/logger'?()=>({info(){},warn(){},error(){},debug(){}}):host(id)));
    return mod.exports;
  }
  db.queryLocal=db.query;
  const middleware=original('middleware/auth.js');
  app.use('/api/original/auth',original('routes/auth.routes.js'));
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
  await request('original/auth/login',401,{username:input.username,password:'wrong-password'});
  await assert.rejects(openDirectory().create({...input,stations:[other]},password));
  const admin=await login('owner','fixture-owner-pass');
  {
  const {rows:[shift]}=await pool.query("INSERT INTO shifts(station_id,company_id,created_by,start_datetime) VALUES($1,$2,$3,now()-interval '1 hour') RETURNING id",[station,company,owner]);
  await pool.query("INSERT INTO pumps(station_id,pts2_pump_id) VALUES($1,1)",[station]);
  const {rows:[tank]}=await pool.query("INSERT INTO tanks(station_id,pts2_tank_id,capacity_liters,fuel_grade) VALUES($1,1,5000,'Diesel') RETURNING id",[station]);
  await request('handover/chart',200,{id:tank.id,initial:100,curve:[[0,0],[100,900],[200,2200]]},admin);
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
  input.readings[tank.id].manualDip=155;
  await request('handover/close',409,{...input,sources:{}},admin);
  const {next,opened}=await request('handover/close',200,input,admin);
  assert.equal(opened.id,next);
  const savedTank=(await request('handover/history',200,null,admin)).items[0].snapshot.tanks[0];
  assert.equal(savedTank.manualLitres-savedTank.litres,65);
  assert.notEqual(next,shift.id);
  assert.equal(opened.status,'open');
  assert.equal(opened.end_datetime,null);
  const previous=(await pool.query('SELECT status,end_datetime FROM shifts WHERE id=$1',[shift.id])).rows[0];
  assert.equal(previous.status,'closed');
  assert.equal(previous.end_datetime.toISOString(),opened.start_datetime);
  await request('handover/close',409,input,admin);
  const after=await read();
  assert.equal(after.shift.id,next);
  assert.equal(after.tanks[0].opening,150);
  assert.equal(after.tanks[0].stock,1550);
  assert.equal(after.pumps[0].opening,122);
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
  const result=await request('access/directory',200,create,admin);
  const id=result.employees.find(e=>e.username==='worker').id;
  assert.ok(!JSON.stringify(result).includes(create.password));
  const custom=await request('access/directory',200,{kind:'role',name:'Price supervisor',grants:['forecourt.prices','supervisor.approve']},admin);
  const role=custom.roles.find(r=>r.name==='Price supervisor').id;
  await request('access/directory',200,{...create,username:'supervisor',role,pin:'239618'},admin);
  await request('access/directory',200,{kind:'rules',rules:['forecourt.prices']},admin);
  await request('fuel-grades/test',428,{},admin);
  await request('fuel-grades/test',403,{},admin,'POST',{'X-Supervisor':'supervisor','X-Supervisor-Pin':'111111'});
  await request('fuel-grades/test',200,{},admin,'POST',{'X-Supervisor':'supervisor','X-Supervisor-Pin':'239618'});
  const worker=await login('worker',create.password);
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
