import {readStation} from './reader.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {dayEndService} from './service.mjs';

const day='2026-12-20';
const actor={station:'S',id:'Manager',canClose:true};
function fixture(){
  const db=new DatabaseSync(':memory:');
  const input={day,station:'S',complete:true,missing:[],allowance:0.2,
    shifts:[{id:'A',cashier:'C',closed:true,expected:100,actual:100,sales:100}],
    fuel:[{ref:'7',pump:1,nozzle:2,grade:'Diesel',amount:100,litres:5,attendant:'J',status:'Completed'}],
    shop:[],tenders:[{ref:'7',amount:100,method:'Cash',status:'Completed'}],
    tanks:[{id:'1',product:'Diesel',opening:10000,received:0,sold:5,closing:9995}],
    meters:[{id:'1/2',opening:30,closing:35}],accounts:[],deliveries:[],expenses:[],discounts:0,refunds:0};
  let now=Date.parse(day+'T21:51Z'),received=false;
  const alerts=[],sent=[];
  const service=dayEndService(db,{
    readStation:()=>input,clock:()=>now,
    notifyManagement:async alert=>{alerts.push(alert);return true;},
    sendReport:async (report,key)=>{sent.push(key);return received;},
  });
  service.setup('S',day,'23:59');
  const request=()=>({day,version:service.validate(actor,day).version,approvals:[],confirm:true});
  return {db,service,input,request,alerts,sent,late:()=>{now+=10*60000;},ack:()=>{received=true;}};
}
test('transactional lock, next opening, immutable history and duplicate confirmation',()=>{
  const {service,request,db}=fixture();
  db.exec("CREATE TABLE sales(station_id TEXT,business_date TEXT);INSERT INTO sales VALUES ('S','2026-12-20')");
  service.guardTable('sales');
  const body=request();
  const closed=service.close(actor,body);
  assert.equal(closed.day,'2026-12-21');
  assert.equal(closed.report.result.net,100);
  assert.deepEqual(JSON.parse(db.prepare('SELECT opening FROM business_days').get().opening),{meters:{'1/2':35},tanks:{1:9995}});
  assert.deepEqual(service.close(actor,body),closed);
  assert.throws(()=>db.exec("UPDATE sales SET business_date='2026-12-21'"),/locked/);
  assert.throws(()=>db.exec('DELETE FROM sales'),/locked/);
  assert.throws(()=>db.exec("INSERT INTO sales VALUES ('S','2026-12-20')"),/locked/);
  db.exec("INSERT INTO sales VALUES ('S','2026-12-21')");
  assert.throws(()=>db.exec('DELETE FROM station_closings'),/Locked/);
});
test('role, confirmation, source version and exception approval gates',()=>{
  const {service,request,input}=fixture();
  const body=request();
  assert.throws(()=>service.close({...actor,canClose:false},body),/authorization/);
  assert.throws(()=>service.close(actor,{...body,confirm:false}),/confirmation/);
  input.shifts[0].actual=90;
  assert.throws(()=>service.close(actor,body),/changed/);
  assert.throws(()=>service.close(actor,request()),/approval/);
  const result=service.close(actor,{...request(),approvals:['Investigated with cashier']});
  assert.equal(result.report.manager,'Manager');
  assert.match(result.report.result.issues[0].message,/shortage/);
});
test('mandatory checks cannot be waived',()=>{
  for(const change of [d=>d.shifts[0].closed=false,d=>d.meters[0].closing=null,d=>d.fuel[0].status='Unpaid',
    d=>d.missing.push('Accounts'),d=>d.tenders[0].method='Card',d=>d.accounts.push({posted:false}),d=>d.tanks[0].closing=null]){
    const {service,request,input}=fixture();change(input);
    assert.throws(()=>service.close(actor,request()),/Mandatory/);
    assert.equal(service.status(actor,day).day,day);
  }
});
test('before-close reminder and overdue management notice delivered once',async()=>{
  const {service,alerts,late}=fixture();
  await service.tick();await service.tick();late();await service.tick();await service.tick();
  assert.deepEqual(alerts.map(a=>a.kind),['reminder','overdue']);
});
test('Central retry preserves original key and waits for acknowledgment',async()=>{
  const {service,request,sent,ack}=fixture();service.close(actor,request());
  await service.tick();assert.equal(service.status(actor,day).pending,1);
  ack();await service.tick();await service.tick();
  assert.equal(sent.length,2);assert.equal(sent[0],sent[1]);
  assert.equal(service.status(actor,day).pending,0);
});
test('failed outbox write rolls back closure and opening together',()=>{
  const {db,service,request}=fixture();
  db.exec("CREATE TRIGGER stop BEFORE INSERT ON day_end_outbox BEGIN SELECT RAISE(ABORT,'failure'); END;");
  assert.throws(()=>service.close(actor,request()),/failure/);
  const current=service.status(actor,day);
  assert.equal(current.day,day);assert.equal(current.report,null);
});

test('station reader distinguishes missing feeds from verified zero activity and carries forward stock',()=>{
  const {db,input}=fixture();
  const feeds=['shifts','fuel','shop','tenders','tanks','meters','deliveries','accounts','expenses'];
  db.exec('CREATE TABLE closing_control(station_id,business_date,revision,refunds,discounts,allowance,coverage)');
  const coverage=Object.fromEntries(feeds.map(name=>[name,true]));
  delete coverage.accounts;
  db.prepare('INSERT INTO closing_control VALUES(?,?,?,?,?,?,?)').run('S',day,1,0,0,0.2,JSON.stringify(coverage));
  input.tanks[0].opening=null;
  for(const name of feeds){
    db.exec('CREATE TABLE closing_'+name+'(station_id,business_date,payload)');
    const insert=db.prepare('INSERT INTO closing_'+name+' VALUES(?,?,?)');
    for(const row of input[name])insert.run('S',day,JSON.stringify(row));
    insert.run('Other',day,'{}');
  }
  const service=dayEndService(db,{readStation,clock:()=>Date.parse(day+'T20:00Z')});
  const checked=service.validate(actor,day);
  assert.equal(checked.result.issues.length,2);
  assert.ok(checked.result.issues.some(i=>i.area==='accounts'&&i.blocking));
  assert.throws(()=>service.close(actor,{day,version:checked.version,confirm:true,approvals:[]}),/Mandatory/);
  const data=readStation(db,'S',day,{tanks:{1:10000},meters:{}});
  assert.equal(data.tanks[0].opening,10000);
  assert.equal(data.fuel.length,1);
  assert.equal(data.shop.length,0);
});
