const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(name, imports = {}) {
  const source = readFileSync(path.join(__dirname, name), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const out = {};
  new Function('exports', 'require', outputText)(out, id => imports[id]);
  return out;
}


const {forecastNotices,reminders,equipment,shortages,discrepancies}=load('alerts.ts',{
  '@/routes/paths':load('../../routes/paths.ts'),
  '../reports/pumpData':load('../reports/pumpData.ts'),
  '../reports/tankData':load('../reports/tankData.ts'),
});
test('cash-up starts ten minutes before midnight and stops at shift change',()=>{
  const shifts=[{start:'00:00',end:'08:00'},{start:'08:00',end:'00:00'}];
  const at=time=>reminders(new Date('2026-12-'+time),shifts);
  assert.equal(at('19T23:49:59').length,0);
  assert.equal(at('19T23:50:00')[0].title,'Cash-up reminder');
  assert.equal(at('19T23:59:59')[0].id,at('19T23:50:00')[0].id);
  assert.deepEqual(at('20T00:00:00').map(n=>n.title),['Open shift reminder','Close shift reminder']);
  assert.equal(at('20T00:10:00').length,0);
});
test('offline gauges suppress invalid stock warnings',()=>{
  const tanks=[{status:'offline',number:1,currentLevel:0,lowThreshold:20},{status:'low',currentLevel:9,number:2,waterHeight:5}];
  const items=equipment(tanks,[{number:3,status:'offline'}],{is_active:true,connected:false},[{id:2,message:'Alarm'}]);
  assert.deepEqual(items.map(n=>n.title),['ATG offline','Low stock','Abnormal water level','Pump offline','Tag reader offline','Tank exception']);
  assert.equal(equipment([],[],{is_active:false,connected:false},[{isAcknowledged:true}]).length,0);
});
test('offloading shortages',()=>{
  const item=shortages({'1/2026-12-19T12:00:00':{note:1000,atg:980,meter:999,dip:1010}})[0];
  assert.match(item.message,/ATG 20 L short, Meter 1 L short/);
  assert.match(item.to,/day=2026-12-19/);
  assert.equal(shortages({x:{note:500,meter:500,dip:501}}).length,0);
});
test('offline sales, totalizer differences, loss and gain',()=>{
  const day='2026-12-19';
  const sales=[1,2].map(i=>({date_time:day+'T0'+i+':00:00',pump:1,nozzle:1,fuel_grade:'Diesel',volume:10,total_volume:100+i*12,is_offline:i===1}));
  const history=closing=>({tank:{number:1,fuelType:'Diesel'},deliveries:[],readings:[{DateTime:day+'T00:00:00',ProductVolume:100},{DateTime:day+'T03:00:00',ProductVolume:closing}]});
  assert.deepEqual(discrepancies(day,sales,[history(77)]).map(n=>n.title),['Offline sales exception','Totalizer difference','Possible stock loss']);
  assert.equal(discrepancies(day,sales,[history(81)]).at(-1).title,'Possible stock gain');
  assert.equal(discrepancies(day,sales,[history(80)]).length,2);
});

test('stock forecast alerts cover the next 24 hours, due stock and missing or stale data',()=>{
  const now=Date.parse('2026-12-20T12:00:00Z');
  const history={tank:{name:'Tank 1',number:1,fuelType:'Diesel',capacity:1000,lowThreshold:20},
    readings:[{DateTime:'2026-12-19T12:00:00Z',ProductVolume:400},{DateTime:'2026-12-20T12:00:00Z',ProductVolume:300}]};
  const sales=[{date_time:'2026-12-20T08:00:00Z',volume:100,fuel_grade:'Diesel'}];
  const [alert]=forecastNotices([history],sales,now);
  assert.equal(alert.to,'/reports/stock-forecast');
  assert.equal(alert.facts[1][1],'100 L');
  assert.match(alert.message,/Replenish by/);
  assert.equal(forecastNotices([history],[],now).length,0);
  assert.equal(forecastNotices([{...history,shared:true}],sales,now).length,0);
  assert.equal(forecastNotices([history],sales,now+86400001).length,0);
  history.readings[1].ProductVolume=301;
  assert.equal(forecastNotices([history],sales,now).length,0);
  history.readings[1].ProductVolume=190;
  assert.match(forecastNotices([history],sales,now)[0].message,/Replenishment due/);
});
