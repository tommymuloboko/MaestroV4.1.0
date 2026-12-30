const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {supportStore}=require('../electron/support.cjs');
const password='fixture-only-12345';
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'maestro-support-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('migration, password verification, single use, expiry and persistence',async t=>{
  const folder=fixture(t);
  let now=0;
  const store=supportStore(folder,()=>now);
  assert.equal(store.address('existing'),'existing');
  assert.equal(store.save('other',''),false);
  assert.ok((await store.unlock(password)).error);
  assert.ok((await store.setup('','short')).error);
  assert.ok((await store.setup('',password)).saved);
  assert.ok((await store.setup('wrong','another-test-password')).error);
  assert.ok((await store.unlock('wrong')).error);
  const first=await store.unlock(password);
  now+=120001;
  assert.equal(store.save('changed',first.key),false);
  const cancelled=await store.unlock(password);
  store.lock();
  assert.equal(store.save('changed',cancelled.key),false);
  assert.equal(store.address('override'),'existing');
  const valid=await store.unlock(password);
  assert.equal(store.save('changed',valid.key),true);
  assert.equal(store.save('again',valid.key),false);
  assert.equal(supportStore(folder).address('override'),'changed');
  assert.ok(!fs.readFileSync(path.join(folder,'station-connection.json'),'utf8').includes(password));
});
test('failed attempts survive restart and a verified password change invalidates the old password',async t=>{
  const folder=fixture(t);
  let now=0;
  const store=supportStore(folder,()=>now);
  store.address(null);
  await store.setup('',password);
  for(let i=0;i<5;i++) await store.unlock('no');
  const restart=supportStore(folder,()=>now);
  assert.match((await restart.unlock(password)).error,/Too many/);
  now+=60001;
  assert.ok((await restart.setup(password,'new-fixture-password')).saved);
  assert.ok((await restart.unlock(password)).error);
  assert.ok((await restart.unlock('new-fixture-password')).key);
});

test('recovery verifies the same administrator and preserves the station',async t=>{
  const store=supportStore(fixture(t));
  const station='https://station.invalid';
  store.address(station);
  await store.setup('',password);
  const session={token:'test-session',station:'A'};
  const user={id:'one',username:'admin',is_active:true,company_id:'company'};
  let fresh=user;
  const next='replacement-fixture-123';
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(options.redirect,'error');
    assert.equal(new URL(url).origin,station);
    if(url.endsWith('/auth/me'))return Response.json({user});
    if(url.endsWith('/auth/login'))return Response.json({user:fresh,token:'fresh'});
    assert.ok(url.endsWith('/access/me'));
    return Response.json({administrator:true,grants:['settings.stations'],stations:[{id:'A'}]});
  });
  const reset=(open=true)=>store.recover(session,'admin','fixture-login',next,()=>open);
  fresh={...user,id:'other'};
  assert.ok((await reset()).error);
  fresh=user;
  assert.ok((await reset(false)).error);
  assert.ok((await store.unlock(password)).key);
  assert.ok((await reset()).saved);
  assert.equal(store.address(),station);
  assert.ok((await store.unlock(password)).error);
  assert.ok((await store.unlock(next)).key);
});

test('login screen reset requires a fresh administrator with station access',async t=>{
  const store=supportStore(fixture(t));
  store.address('https://station.invalid');
  await store.setup('',password);
  const user={id:'1',username:'admin',is_active:true,company_id:'C',station_id:'A'};
  const policy={administrator:false,grants:['settings.stations'],stations:[{id:'A'}]};
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url.endsWith('/auth/login'))return JSON.parse(options.body).password==='valid'
      ?Response.json({user,token:'fresh'}):new Response(null,{status:401});
    assert.equal(options.headers.Authorization,'Bearer fresh');
    return Response.json(url.endsWith('/auth/me')?{user}:policy);
  });
  const next='new-password-fixture';
  const reset=(pass='valid',open=true)=>store.recover({fromLogin:true},'admin',pass,next,()=>open);
  assert.ok((await reset('wrong')).error);
  assert.ok((await reset()).error);
  policy.administrator=true;
  policy.grants=[];
  assert.ok((await reset()).error);
  policy.grants=['settings.stations'];
  assert.ok((await reset('valid',false)).error);
  assert.ok((await store.unlock(password)).key);
  assert.ok((await reset()).saved);
  assert.ok((await store.unlock(password)).error);
  assert.ok((await store.unlock(next)).key);
});

test('Mumbwa recovery checks prior station before sending credentials and keeps the address',async t=>{
  const folder=fixture(t), store=supportStore(folder);
  const saved='https://suryaenergyzm.uk';
  store.address(saved);
  await store.setup('',password);
  const session={fromLogin:true};
  assert.equal(store.recoveryAddress(session),null);
  const file=path.join(folder,'station-connection.json');
  const state=JSON.parse(fs.readFileSync(file));
  state.resets=[{station:'A',result:'completed'}];
  fs.writeFileSync(file,JSON.stringify(state));
  session.recoveryAddress=store.recoveryAddress(session);
  assert.equal(session.recoveryAddress,'https://mumbward.suryaenergyzm.uk');
  let station='B',logins=0;
  const user={id:'1',username:'admin',is_active:true,company_id:'C',station_id:'A'};
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(new URL(url).origin,session.recoveryAddress);
    assert.equal(options.redirect,'error');
    if(url.endsWith('/health'))return Response.json({status:'ok',station:{configured:true,station_id:station,company_id:'C'}});
    if(url.endsWith('/auth/login')){logins++;return Response.json({user,token:'fresh'});}
    if(url.endsWith('/auth/me'))return Response.json({user});
    return Response.json({administrator:true,grants:['settings.stations'],stations:[{id:'A'}]});
  });
  const reset=()=>store.recover(session,'admin','fixture-login','new-fixture-support',()=>true);
  assert.ok((await reset()).error);
  assert.equal(logins,0);
  station='A';
  user.company_id='other';
  assert.ok((await reset()).error);
  user.company_id='C';
  assert.ok((await reset()).saved);
  assert.equal(store.address(),saved);
  assert.ok((await store.unlock('new-fixture-support')).key);
});
