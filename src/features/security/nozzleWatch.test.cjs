const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
function load(file,imports={}){
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,file),'utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function('exports','require','module',code)(mod.exports,key=>imports[key],mod);
  return mod.exports;
}
const {NozzleWatch,defaults,restoreRules,validateRules,activeCommunicationAlerts}=load('nozzleWatch.ts');
const {normalizePump}=load('../pumps/api/pumps.normalizers.ts');
const {observedChanges,pumpActivity}=load('nozzleActivity.ts',{'./nozzleWatch':load('nozzleWatch.ts')});
const station=load('../../../server/access/nozzles.cjs',{
  './nozzle-engine.cjs':{NozzleWatch,defaults,restoreRules,validateRules},
  './pumps.cjs':load('../pumps/api/pumps.normalizers.ts'),
  './deliveries.cjs':{active:async()=>null},
  './pos.cjs':{offloading:async()=>false},
});

async function controller(t,overrides={}){
  let now=0;
  t.mock.method(Date,'now',()=>now);
  const commands=[];
  const pts={fuelService:new (require('node:events').EventEmitter)(),
    stopPump:async n=>commands.push(['stop',n]),
    closeTransaction:async(n,id)=>commands.push(['close',n,id]),
    authorizePump:async()=>({}),resumePump:async()=>{},unlockPump:async()=>{},...overrides};
  const db={query:async()=>({rows:[]})};
  const service=await station.start(db,pts,{companyId:'company',stationId:'site'});
  t.after(()=>service.stop());
  const report=()=>station.handle(db,{company_id:'company',current:'site'},'GET');
  const send=(second,Type,fields={})=>{
    now=second*1000;
    pts.fuelService.emit('statusUpdate',{pump:1,status:{Type,Data:{Pump:1,...fields}}});
  };
  const fill=(second,fields={})=>send(second,'PumpFillingStatus',{Transaction:42,Nozzle:1,Volume:12,Amount:420,FlowRate:0,...fields});
  const at=second=>{now=second*1000};
  const pause=(end=121)=>{for(let i=0;i<=end;i++)fill(i)};
  const end=(second,id=42)=>send(second,'PumpEndOfTransactionStatus',{Transaction:id,Nozzle:1,Volume:12.1,Amount:423.5});
  return {pts,report,commands,send,fill,pause,end,at,events:service.events};
}

test('a pause exceeding 120s stops once, closes only the ended sale and waits for idle before release',async t=>{
  const {pts,report,commands,send,fill,pause,end,events}=await controller(t);
  pause(120);
  assert.deepEqual(commands,[]);
  fill(120.001);fill(122);
  assert.deepEqual(commands,[['stop',1]]);
  assert.equal((await report()).rows[0].closure,'stopping');
  await assert.rejects(pts.resumePump(1),/incomplete/);
  await assert.rejects(pts.unlockPump(1),/incomplete/);
  end(123);end(124);
  assert.deepEqual(commands,[['stop',1],['close',1,42]]);
  const data=await report();
  assert.equal(data.autoClose,true);
  const item=pumpActivity(data.rows[0],data.now,data.rules,true);
  assert.equal(item.blocked,true);
  assert.equal(item.alert,'closing');
  assert.equal(events.some(e=>e.kind==='closed'),false);
  await assert.rejects(pts.authorizePump(1),/incomplete/);
  send(125,'PumpIdleStatus',{NozzleUp:0,LastTransaction:42});
  send(126,'PumpIdleStatus',{NozzleUp:0,LastTransaction:42});
  const closed=events.filter(e=>e.kind==='closed');
  assert.equal(closed.length,1);
  assert.deepEqual([closed[0].transaction,closed[0].litres,closed[0].amount],['42',12.1,423.5]);
  assert.ok(pts.canStartDelivery(1));
});
test('PTS auto-close goes straight to idle without a second controller command',async t=>{
  const {commands,send,pause,events,pts}=await controller(t);
  pause();
  send(122,'PumpIdleStatus',{NozzleUp:0,LastTransaction:42,LastVolume:12,LastAmount:420});
  assert.deepEqual(commands,[['stop',1]]);
  assert.equal(events[0].kind,'closed');
  assert.equal(pts.canStartDelivery(1),false);
  await Promise.resolve();
  assert.equal(pts.canStartDelivery(1),true);
});
test('never issue a close on mismatched, expired or unverified end packets',async t=>{
  for(const mode of ['mismatch','expired','offline','missing','nozzle']){
    await t.test(mode,async t=>{
      const {commands,send,pause,end,events}=await controller(t);
      pause();
      if(mode==='offline')send(122,'PumpOfflineStatus');
      if(mode==='nozzle')send(122,'PumpEndOfTransactionStatus',{Transaction:42,Nozzle:2});
      end(mode==='expired'?142:123,mode==='mismatch'?43:mode==='missing'?null:42);
      assert.deepEqual(commands,[['stop',1]]);
      assert.ok(events.some(e=>e.kind==='closeFailed'));
      assert.ok(!events.some(e=>e.kind==='closed'));
    });
  }
});
test('a rejected close remains blocked, visible and is not repeatedly sent',async t=>{
  let attempts=0;
  const {report,pause,end,events,pts}=await controller(t,{closeTransaction:async()=>{attempts++;throw Error('refused')}});
  pause();end(122);await Promise.resolve();end(123);
  const data=await report();
  assert.equal(attempts,1);
  assert.equal(data.rows[0].closure,'closeFailed');
  assert.equal(pts.canStartDelivery(1),false);
  assert.ok(!events.some(e=>e.kind==='closed'));
});
test('fresh flow cancels the timeout and a normal end never force-closes',async t=>{
  const {commands,fill,pause,end}=await controller(t);
  pause(120);fill(121,{Volume:13,Amount:455});end(122);
  assert.deepEqual(commands,[]);
});
test('lifted nozzle with last sale totals cannot close that old transaction',async t=>{
  const {commands,send,end}=await controller(t);
  for(let i=0;i<=122;i++)send(i,'PumpIdleStatus',{NozzleUp:1,LastTransaction:42,LastVolume:5});
  end(123);
  assert.deepEqual(commands,[['stop',1]]);
});
test('a missing active transaction number never selects the last sale and requires review',async t=>{
  const {commands,fill,send,end,report,events}=await controller(t);
  for(let i=0;i<=121;i++)fill(i,{Transaction:undefined,LastTransaction:42});
  end(122);
  assert.deepEqual(commands,[['stop',1]]);
  assert.equal((await report()).rows[0].closure,'closeFailed');
  send(123,'PumpIdleStatus',{NozzleUp:0});
  assert.ok(!events.some(e=>e.kind==='closed'));
});
test('unchanged readings after an acknowledged stop require operator review at timeout',async t=>{
  const {commands,fill,pause,end,report}=await controller(t);
  pause();
  await Promise.resolve();
  for(let i=122;i<=133;i++)fill(i);
  assert.equal((await report()).rows[0].closure,'closeFailed');
  end(134);
  assert.deepEqual(commands,[['stop',1]]);
});
function scenario(rules={}){
  const events=[];
  const watch=new NozzleWatch({...defaults,...rules},e=>events.push(e.kind));
  const send=(sec,Type,data={})=>watch.observe(normalizePump({Type,Data:{Pump:1,...data}}),sec*1000);
  return {watch,send,events,row:()=>watch.snapshot()[0],
    fill:(sec,Volume,other)=>send(sec,'PumpFillingStatus',{Volume,Amount:Volume*10,Transaction:1,FlowRate:sec===0?18:0,...other}),
    lift:sec=>send(sec,'PumpIdleStatus',{NozzleUp:2,LastVolume:79,LastAmount:450})};
}
test('lifted is not flowing, exact thresholds, single stop and manager alert',()=>{
  const {events,row,lift,send,watch}=scenario();
  for(let i=0;i<=121;i++){
    assert.equal(lift(i),i===121?'stop':undefined);
    if(i===14)assert.deepEqual(events,[]);
    if(i===15)assert.deepEqual(events,['warning']);
    if(i===30)assert.deepEqual(events,['warning','suspicious']);
  }
  assert.deepEqual(events,['warning','suspicious','lifted','stop']);
  assert.equal(row().litres,undefined);
  assert.equal(row().position,'Up');
  assert.equal(row().flow,'No flow');
  assert.equal(watch.canAuthorize(1,121000),false);
  send(122,'PumpIdleStatus',{NozzleUp:0});
  assert.equal(row().position,'Down');
  assert.ok(watch.canAuthorize(1,122000));
});
test('unchanged litres override stale rate, qualifying pauses count once and prolonged resumption flags',()=>{
  const {events,fill,row}=scenario({interruptions:2});
  fill(0,0);fill(1,1,{AttendantName:'Jane',Authorized:true});
  assert.equal(row().flow,'Flowing');
  assert.equal(row().authorization,'Authorised');
  for(let i=2;i<=31;i++)fill(i,1,{FlowRate:18});
  assert.equal(row().interruptions,1);
  assert.equal(row().attendant,'Jane');
  fill(32,2);
  fill(34,2);fill(35,3);fill(39,3);fill(41,3);
  assert.deepEqual(events,['warning','suspicious','resumed','interruptions']);
  assert.equal(row().interruptions,2);
  assert.equal(row().lastFlow,35000);
  assert.equal(row().amount,30);
});
test('outage or incomplete telemetry cannot trigger a stop or count time disconnected',()=>{
  const {events,fill,watch,send,row}=scenario();
  fill(0,1);fill(2,1);watch.tick(14000);watch.tick(61000);
  assert.deepEqual(events,['communication']);
  assert.equal(fill(62,1),undefined);
  for(let i=63;i<=135;i++)send(i,'PumpFillingStatus',{Volume:1});
  assert.equal(row().flow,'Unknown');
  assert.equal(fill(136,2),undefined);
  assert.deepEqual(events,['communication']);
  assert.equal(watch.canAuthorize(1,136000),false);
});
test('a queued inactivity stop needs a fresh still-inactive reading',()=>{
  const {watch,fill,events}=scenario();
  for(let sec=0;sec<=120;sec++)assert.equal(fill(sec,1),undefined);
  watch.tick(121000);
  assert.deepEqual(events,['warning','suspicious','lifted','stop']);
  assert.equal(fill(122,2),undefined);
  for(let sec=123;sec<=242;sec++)assert.equal(fill(sec,2),undefined);
  assert.equal(fill(243,2),'stop');
  assert.equal(fill(244,2),undefined);
});
test('first positive delivery after waiting cancels the pre-flow stop even without a reported rate',()=>{
  const {watch,fill,lift,row}=scenario();
  for(let sec=0;sec<=120;sec++)lift(sec);
  watch.tick(121000);
  assert.equal(fill(122,1,{FlowRate:undefined}),undefined);
  assert.equal(row().flow,'Flowing');
  assert.equal(row().interruptions,0);
});
test('a new zeroed transaction gets a fresh interval after waiting for authorisation',()=>{
  const {watch,fill,lift}=scenario();
  for(let sec=0;sec<=120;sec++)lift(sec);
  watch.tick(121000);
  assert.equal(fill(122,0),undefined);
  assert.equal(fill(123,1),undefined);
});
test('active fueling can continue for minutes and resets the timer even on amount-only updates',async t=>{
  const {commands,fill,events}=await controller(t);
  for(let sec=0;sec<=360;sec++)fill(sec,{Volume:sec/10,Amount:sec*3});
  for(let sec=361;sec<=480;sec++)fill(sec,{Volume:36,Amount:1080});
  for(let sec=481;sec<=601;sec++)fill(sec,{Volume:36,Amount:1081});
  assert.deepEqual(commands,[]);
  assert.ok(!events.some(e=>e.kind==='stop'));
  fill(602,{Volume:36,Amount:1081});
  assert.deepEqual(commands,[['stop',1]]);
});
test('a positive flow signal protects a delivery with stalled counters until a full quiet interval passes',async t=>{
  const {commands,fill,events}=await controller(t);
  for(let sec=0;sec<=150;sec++)fill(sec,{FlowRate:10});
  for(let sec=151;sec<=270;sec++)fill(sec);
  assert.deepEqual(commands,[]);
  assert.ok(events.some(e=>e.kind==='suspicious'));
  fill(271);
  assert.deepEqual(commands,[['stop',1]]);
});
test('shorter saved limits increase to 120 while longer limits and other settings survive',()=>{
  assert.equal(defaults.stop,120);
  assert.deepEqual(restoreRules({...defaults,stop:60,warning:12}),{...defaults,warning:12});
  assert.equal(restoreRules({...defaults,stop:180}).stop,180);
  assert.throws(()=>validateRules({...defaults,stop:119}),/at least 120/);
  const {fill}=scenario({stop:180});
  for(let sec=0;sec<=180;sec++)assert.equal(fill(sec,1),undefined);
  assert.equal(fill(181,1),'stop');
});
test('first observed reading mid-sale is not an opening reading, overlapping sale is flagged',()=>{
  const {fill,watch,events,send}=scenario();
  assert.equal(fill(0,18),undefined);
  assert.equal(watch.canAuthorize(1,0),false);
  assert.equal(fill(1,19,{Transaction:2,StartAmount:100}),'nonzero');
  assert.equal(fill(2,20,{Transaction:2,StartAmount:100}),undefined);
  assert.deepEqual(events,['unfinished','nonzero']);
  send(3,'PumpIdleStatus',{NozzleUp:0});
  assert.equal(send(4,'PumpTransactionStarted',{Transaction:3,Volume:0.1,Amount:1}),'nonzero');
});
test('freshness, closed transaction and authorisation are independent by pump',()=>{
  const {watch,send,fill}=scenario();
  fill(0,0);
  send(1,'PumpEndOfTransactionStatus',{NozzleUp:0,Volume:1,Amount:20});
  send(2,'PumpIdleStatus',{Pump:2,NozzleUp:0});
  assert.equal(watch.canAuthorize(1,2000),false);
  assert.equal(watch.canAuthorize(2,2000),true);
  assert.equal(watch.canAuthorize(2,14000),false);
  send(3,'PumpIdleStatus',{Pump:2,Authorized:true});
  assert.equal(watch.canAuthorize(2,3000),false);
});
test('rules enforce positive values and escalation order',()=>{
  for(const invalid of [{warning:0},{gap:NaN},{stop:30},{lifted:1.3},{interruptions:-1},{warning:31}])
    assert.throws(()=>validateRules({...defaults,...invalid}));
});
test('an invalid meter sample cancels a queued stop until a complete new interval',()=>{
  const {watch,fill,send}=scenario();
  for(let sec=0;sec<=120;sec++)fill(sec,1);
  watch.tick(121000);
  send(122,'PumpFillingStatus',{Volume:1});
  for(let sec=123;sec<=243;sec++)assert.equal(fill(sec,1),undefined);
  assert.equal(fill(244,1),'stop');
  for(let sec=245;sec<=365;sec++)assert.equal(fill(sec,2),undefined);
  assert.equal(fill(366,2),'stop');
});
test('a finished sale and a new one do not share elapsed time, nozzle or attendant',()=>{
  const {fill,row,send}=scenario();
  fill(0,1,{Nozzle:1,AttendantName:'First'});
  send(1,'PumpEndOfTransactionStatus',{Volume:1,Amount:10});
  fill(3,2,{Transaction:2,Nozzle:2});
  assert.equal(row().started,3000);
  assert.equal(row().attendant,undefined);
  assert.equal(row().nozzle,2);
  assert.equal(row().ended,undefined);
});
test('end, totals and idle without a nozzle number keep the nozzle down',()=>{
  const {fill,send,watch,row,events}=scenario();
  fill(0,1);
  send(1,'PumpEndOfTransactionStatus',{Volume:2,Amount:70});
  assert.equal(row().position,'Down');
  assert.equal(watch.canAuthorize(1,1000),false);
  send(2,'PumpTotals',{Volume:448888});
  assert.equal(row().position,'Down');
  assert.equal(row().amount,70);
  assert.equal(watch.canAuthorize(1,2000),false);
  send(3,'PumpIdleStatus');
  assert.equal(row().position,'Down');
  assert.equal(watch.canAuthorize(1,3000),true);
  assert.deepEqual(events,[]);
});
test('a returned nozzle signal confirms communication without releasing a sale',()=>{
  const {fill,send,watch,row,events}=scenario({communication:5});
  fill(0,1);
  for(let i=1;i<12;i++)send(i,'Partial',{NozzleReturned:true});
  assert.equal(row().position,'Down');
  assert.equal(row().flow,'No flow');
  assert.equal(watch.canAuthorize(1,11000),false);
  assert.deepEqual(events,[]);
  send(12,'PumpIdleStatus');
  assert.equal(watch.canAuthorize(1,12000),true);
});
test('missing status waits for the configured timeout, faults and reconnection clear the outage',()=>{
  const {fill,send,watch,row,events}=scenario({communication:5,warning:1,suspicious:2});
  fill(0,1);
  for(let i=1;i<=4;i++)assert.equal(send(i,'PumpTotals'),undefined);
  assert.deepEqual(events,[]);
  watch.tick(5000);
  send(6,'PumpTotals');
  assert.equal(row().offline,true);
  assert.deepEqual(events,['communication']);
  send(7,'PumpFaultStatus',{State:'Finished'});
  assert.equal(row().offline,false);
  assert.equal(watch.canAuthorize(1,7000),false);
  send(8,'PumpOfflineStatus',{State:'Finished',NozzleUp:0});
  assert.equal(row().offline,true);
  assert.deepEqual(events,['communication','communication']);
  send(9,'PumpIdleStatus');
  assert.equal(row().offline,false);
  assert.equal(row().position,'Down');
  assert.equal(row().alert,undefined);
});
test('show only current communication alerts, keeping recovered incidents in history',()=>{
  const events=[{kind:'communication',pump:1,at:8,id:'new'},{kind:'communication',pump:1,at:5,id:'old'},
    {kind:'communication',pump:0,at:4,id:'startup'}];
  assert.deepEqual([...activeCommunicationAlerts(events,[])],[]);
  assert.deepEqual([...activeCommunicationAlerts(events,[],true)],['startup']);
  assert.deepEqual([...activeCommunicationAlerts(events,[{pump:1,offline:true,seen:7}])],['new']);
  assert.deepEqual([...activeCommunicationAlerts(events,[{pump:1,offline:false,seen:9}])],[]);
  assert.equal(events.length,3);
});
test('live status distinguishes a normal sale, a local warning and a station safety block',()=>{
  const {fill,row,send,watch}=scenario();
  const view=(sec,station=true)=>pumpActivity(row(),sec*1000,watch.rules,station);
  fill(0,1,{AttendantName:'Janet',FlowRate:23.47});
  assert.equal(row().flowRate,23.47);
  assert.equal(row().blocked,true);
  assert.equal(view(0).status,'dispensing');
  assert.equal(view(0).blocked,false);
  for(let i=1;i<=121;i++){
    fill(i,1);
    assert.equal(row().flowRate,undefined);
    if(i===14)assert.equal(view(i).alert,undefined);
    if(i===15)assert.equal(view(i).status,'inactivity');
    if(i===30)assert.equal(view(i).suspicious,true);
    if(i===120)assert.equal(view(i).blocked,false);
  }
  assert.equal(view(121).status,'blocked');
  assert.equal(view(121,false).blocked,false);
  assert.equal(view(121,false).alert,'stop');
  send(122,'PumpIdleStatus',{NozzleUp:0,LastNozzle:2});
  assert.equal(row().nozzle,2);
  assert.equal(view(122).alert,undefined);
  assert.equal(view(122).status,'idle');
  assert.equal(view(122).suspicious,false);
});
test('routine events cover lift, actual flow, a sustained pause, resume and a single sale completion',()=>{
  const {fill,send,lift,watch}=scenario();
  let previous=[];
  function next(){
    const rows=watch.snapshot();
    const events=observedChanges(previous,rows,watch.rules.gap);
    previous=rows;
    return events.map(e=>e.kind);
  }
  send(0,'PumpIdleStatus');assert.deepEqual(next(),[]);
  lift(1);assert.deepEqual(next(),['liftedNozzle']);
  fill(2,1);assert.deepEqual(next(),['started']);
  fill(3,1);assert.deepEqual(next(),[]);
  fill(4,2);assert.deepEqual(next(),[]);
  fill(8,2);assert.deepEqual(next(),['paused']);
  fill(9,2);assert.deepEqual(next(),[]);
  fill(10,3);assert.deepEqual(next(),['flowingAgain']);
  send(11,'PumpEndOfTransactionStatus',{Volume:3,Amount:30});assert.deepEqual(next(),['completed']);
  send(12,'PumpIdleStatus');assert.deepEqual(next(),[]);
  lift(13);next();
  send(14,'PumpIdleStatus');assert.deepEqual(next(),['docked']);
});
test('an offline pump cannot display a live flow rate or fabricate a sale on recovery',()=>{
  const {fill,watch,row,send}=scenario();
  fill(0,1);
  watch.tick(12000);
  const before=watch.snapshot();
  assert.equal(row().flowRate,undefined);
  assert.equal(pumpActivity(row(),12000,defaults,true).status,'offline');
  send(13,'PumpIdleStatus');
  assert.deepEqual(observedChanges(before,watch.snapshot(),4).map(e=>e.kind),['restored']);
});
test('no flow distinguishes idle, waiting, explicit denial and a preauthorised pump',()=>{
  const {send,lift,row,watch}=scenario();
  const label=()=>pumpActivity(row(),row().seen,watch.rules,false).authorisation;
  send(0,'PumpIdleStatus',{NozzleUp:0,LastNozzle:1,LastVolume:23});
  assert.equal(label(),'Idle');
  assert.equal(watch.canAuthorize(1,0),true);
  lift(1);
  assert.equal(label(),'Pending');
  send(2,'PumpIdleStatus',{NozzleUp:1,Authorized:false});
  assert.equal(label(),'Not authorised');
  send(3,'PumpAuthorizedStatus',{NozzleUp:1});
  assert.equal(label(),'Authorised');
  assert.equal(watch.canAuthorize(1,3000),false);
  send(4,'PumpIdleStatus');
  assert.equal(label(),'Idle');
});
test('a pause retains the confirmed status only for the same delivery',()=>{
  const {fill,send,watch,row}=scenario();
  const label=()=>pumpActivity(row(),row().seen,watch.rules,true).authorisation;
  fill(0,2,{Authorized:true});
  fill(1,2,{FlowRate:0,IsSuspended:true});
  assert.equal(row().flow,'No flow');
  assert.equal(label(),'Authorised');
  assert.equal(watch.canAuthorize(1,1000),false);
  fill(2,2,{Authorized:false});
  fill(3,2);
  assert.equal(label(),'Not authorised');
  fill(4,1,{Transaction:2});
  assert.equal(label(),'Unconfirmed');
  send(5,'PumpEndOfTransactionStatus',{NozzleUp:0,Volume:1,Amount:10});
  assert.equal(label(),'Closing');
  assert.equal(watch.canAuthorize(1,5000),false);
  send(6,'PumpIdleStatus',{NozzleUp:0});
  assert.equal(label(),'Idle');
});
test('a communication loss clears authorisation evidence even with the same sale number',()=>{
  const {fill,watch,row}=scenario();
  fill(0,2,{Authorized:true});
  watch.tick(12000);
  assert.equal(pumpActivity(row(),12000,watch.rules,false).authorisation,'—');
  fill(13,2);
  assert.equal(pumpActivity(row(),13000,watch.rules,false).authorisation,'Unconfirmed');
});

// A controller that answers a direct question for one pump, as the station's fuel service does.
async function tagged(t,answer){
  let asked=0;
  const sent=[],{EventEmitter}=require('node:events');
  const fuelService=Object.assign(new EventEmitter(),{
    ptsClient:{PumpGetStatus(){},createComplexRequest:async()=>{asked++;return answer(asked)}},
    updatePumpStatus(pump,status){this.emit('statusUpdate',{pump,status})},
  });
  const c=await controller(t,{fuelService,authorizePumpRfid:async(n,tag)=>{sent.push([n,tag]);return {Transaction:42}}});
  return {...c,sent,asked:()=>asked};
}
const reply=(Type,fields={})=>({Packets:[{Id:1,Type,Data:{Pump:1,...fields}}]});
test('a tag after silent readings asks the controller and is accepted when the pump is idle',async t=>{
  const c=await tagged(t,()=>reply('PumpIdleStatus',{NozzleUp:0}));
  c.send(0,'PumpIdleStatus',{NozzleUp:0});
  await c.pts.authorizePumpRfid(1,'AA');
  assert.equal(c.asked(),0);
  c.send(1,'PumpIdleStatus',{NozzleUp:0});
  c.at(40);
  await c.pts.authorizePumpRfid(1,'AA');
  assert.equal(c.asked(),1);
  assert.equal(c.sent.length,2);
});
test('a tag is still refused, with the reason, when the controller does not confirm idle',async t=>{
  const c=await tagged(t,()=>{throw Error('timeout')});
  c.send(0,'PumpIdleStatus',{NozzleUp:0});
  c.at(40);
  await assert.rejects(c.pts.authorizePumpRfid(1,'AA'),e=>/no controller reading for 40 s/.test(e.message)&&!e.repeat);
  const busy=await tagged(t,()=>reply('PumpFillingStatus',{Transaction:7,Nozzle:1,Volume:1,Amount:30,FlowRate:9}));
  busy.send(0,'PumpIdleStatus',{NozzleUp:0});
  busy.at(40);
  await assert.rejects(busy.pts.authorizePumpRfid(1,'AA'),/the pump is dispensing/);
  assert.deepEqual([...c.sent,...busy.sent],[]);
});
test('a missed idle reading after a sale is checked, a lifted nozzle is not overruled',async t=>{
  let up=1;
  const c=await tagged(t,()=>reply('PumpIdleStatus',{NozzleUp:up,LastTransaction:42}));
  c.send(0,'PumpIdleStatus',{NozzleUp:0});
  c.fill(1,{FlowRate:20});
  c.send(2,'PumpTotals',{});
  await assert.rejects(c.pts.authorizePumpRfid(1,'AA'),/hang up the nozzle/);
  up=0;
  await c.pts.authorizePumpRfid(1,'AA');
  assert.equal(c.sent.length,1);
});
test('repeat reads of one card are marked, and a stalled reading does not swallow the next tap',async t=>{
  const c=await tagged(t,()=>reply('PumpIdleStatus',{NozzleUp:0}));
  c.send(0,'PumpIdleStatus',{NozzleUp:0});
  const first=c.pts.authorizePumpRfid(1,'AA');
  await assert.rejects(c.pts.authorizePumpRfid(1,'AA'),e=>e.repeat===true);
  await first;
  await assert.rejects(c.pts.authorizePumpRfid(1,'AA'),e=>e.repeat===true);
  c.at(30);
  await c.pts.authorizePumpRfid(1,'AA');
  assert.equal(c.sent.length,2);
});
