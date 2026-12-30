import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { accessService } from './service.mjs';
import { accessHttp } from './http.mjs';
import { roleFor,routeAllowed } from '../../src/features/access/policy.ts';

const admin={id:'owner',company:'co',station:'one'};
const worker={...admin,id:'staff'};
function setup(setPassword=()=>true){
  const db=new DatabaseSync(':memory:');
  const service=accessService(db,{setPassword,provision:(_,username)=>username});
  service.initialize('co',[{id:'one',name:'A'},{id:'two',name:'B'}],{id:'owner',username:'owner',name:'Owner'});
  const update=body=>service.handle(admin,'POST','/directory',body);
  const employee=(role='cashier',username='staff',other={})=>update({kind:'employee',name:username,username,role,password:'sample-for-tests',stations:['one'],active:true,...other});
  return {service,update,employee};
}
test('presets restrict deep links and unknown roles have no defaults',()=>{
  const allows=(role,path)=>routeAllowed(path,key=>roleFor(role).grants.includes(key),['vat-report']);
  assert.equal(allows('cashier','/pos-terminal'),true);
  assert.equal(allows('cashier','/settings/users'),false);
  assert.equal(allows('cashier','/station-shifts/123/cashup'),false);
  assert.equal(allows('pump_attendant','/me/pumps'),true);
  assert.equal(allows('pump_attendant','/monitoring/pumps'),false);
  assert.equal(allows('accountant','/reports/vat-report'),true);
  assert.equal(allows('accountant','/reports/live-transactions'),false);
  assert.equal(allows('station manager','/monitoring/tanks'),true);
  assert.equal(roleFor('unknown'),undefined);
});
test('Monitoring and bookmarked nozzle links keep the same permissions',()=>{
  for(const path of ['/monitoring','/monitoring/nozzles','/security/nozzles']){
    for(const grant of ['security.view','pumps.configure','pumps.view'])
      assert.equal(routeAllowed(path,action=>action===grant),true);
    assert.equal(routeAllowed(path,action=>action==='pos.sell'),false);
  }
  assert.equal(routeAllowed('/monitoring/pumps',action=>action==='security.view'),false);
  assert.equal(routeAllowed('/security',action=>action==='pumps.view'),false);
});
test('station assignment, revocation and company isolation are checked on every request',async()=>{
  const {service,employee,update}=setup();
  await employee();
  assert.throws(()=>service.authorize(worker,'shifts.close'));
  assert.throws(()=>service.authorize(worker,'pos.sell','two'));
  assert.throws(()=>service.session({...worker,company:'other'}));
  await assert.rejects(service.handle(worker,'POST','/directory',{kind:'rules',rules:[]}));
  await update({kind:'stations',id:'staff',stations:['two']});
  assert.throws(()=>service.session(worker));
  service.authorize({...worker,station:'two'},'pos.sell');
  await employee('cashier','staff',{id:'staff',active:false});
  assert.throws(()=>service.session(worker));
});
test('custom role changes take effect without trusting client role claims',async()=>{
  const {service,employee,update}=setup();
  const data=await update({kind:'role',name:'Reader',grants:['tanks.levels']});
  const role=data.roles.at(-1);
  await employee(role.id);
  service.authorize(worker,'tanks.levels');
  await update({kind:'role',...role,grants:['reports.view']});
  assert.throws(()=>service.authorize({...worker,role:'admin'},'tanks.levels'));
  await assert.rejects(update({kind:'role',id:'admin',name:'Admin',grants:['pos.sell']}));
  await assert.rejects(update({kind:'rules',rules:['unknown']}));
});
test('approval challenge prevents execution, rejects self, accepts another supervisor and excludes PINs from logs',async()=>{
  const {service,employee,update}=setup();
  await employee('manager','staff',{pin:'736201'});
  await employee('manager','boss',{pin:'906372'});
  await update({kind:'rules',rules:['shifts.close']});
  const http=accessHttp(service,()=>worker);
  let calls=0;
  const route=http.protect('shifts.close',()=>({...worker,id:'shift'}),()=>++calls);
  const res={status(code){this.code=code;return this;},json(body){this.body=body;}};
  await route({headers:{}},res);
  assert.equal(res.code,428);
  assert.equal(res.body.action,'shifts.close');
  await route({headers:{'x-supervisor':'staff','x-supervisor-pin':'736201'}},res);
  assert.equal(res.code,403);
  assert.equal(calls,0);
  await route({headers:{'x-supervisor':'boss','x-supervisor-pin':'906372'}},res);
  assert.equal(calls,1);
  const data=await service.handle(admin,'GET','/directory');
  assert.ok(data.logs.some(l=>l.result==='approved'));
  assert.ok(!JSON.stringify(data).includes('906372'));
  assert.ok(!JSON.stringify(data).includes('digest'));
});
test('repeated bad approvals are limited',async()=>{
  const {service,employee,update}=setup();
  await employee('manager');
  await update({kind:'rules',rules:['shifts.close']});
  for(let i=0;i<6;i++) assert.throws(()=>service.authorize(worker,'shifts.close','one',{username:'invalid',pin:'000000'}),{status:i<5?403:429});
});

test('employee passwords go only to the identity provider and resets are restricted',async()=>{
  const calls=[];
  const {service,employee,update}=setup((company,id,password)=>{calls.push([company,id,password]);return true;});
  await assert.rejects(employee('cashier','staff',{password:undefined}),{status:400});
  const created=await employee();
  assert.equal(JSON.stringify(created).includes('sample-for-tests'),false);
  const reset={kind:'password',id:'staff',password:'replacement-for-tests'};
  await assert.rejects(service.handle(worker,'POST','/directory',reset),{status:403});
  await assert.rejects(update({...reset,id:'owner'}),{status:403});
  await assert.rejects(update({...reset,password:'short'}),{status:400});
  const result=await update(reset);
  assert.deepEqual(calls,[['co','staff','sample-for-tests'],['co','staff',reset.password]]);
  assert.equal(JSON.stringify(result).includes(reset.password),false);
  assert.equal(result.logs[0].action,'employee.password.reset');
});
test('failed password storage rolls back employee creation',async()=>{
  const {service,employee}=setup(()=>false);
  await assert.rejects(employee(),{status:503});
  assert.throws(()=>service.session(worker));
});
