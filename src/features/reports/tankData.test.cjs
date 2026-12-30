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

const {tankSheet,dipSheet,deliveryKey}=load('tankData.ts');
const {detectDeliveries,deliveriesForTank}=load('../tanks/deliveryData.ts');
const tank={number:1,name:'Tank 1',fuelType:'Diesel',capacity:5000,lowThreshold:20};
const readings=[2000,2500,2380].map((ProductVolume,i)=>({ProductVolume,Tank:1,DateTime:'2026-12-1'+(i+1)+'T00:00:00',Temperature:21+i,WaterHeight:i}));
const deliveries=detectDeliveries(readings);
const history={tank,readings,deliveries,shared:false,scanned:true};
test('only usable deliveries for this tank count, and missing readings stay unknown',()=>{
  const at='2026-12-30T11:30:00Z'
  const valid={Tank:1,StartDateTime:at,EndDateTime:at,VolumeDelivered:'1750'}
  const rows=deliveriesForTank([null,{},valid,{...valid,Tank:2},{...valid,VolumeDelivered:'bad'},
    {...valid,StartDateTime:undefined},{...valid,EndDateTime:'not a time'}],tank)
  assert.equal(rows.length,1)
  assert.equal(rows[0].volumeDelivered,1750)
  assert.equal(rows[0].fuelGrade,'Diesel')
  assert.equal(rows[0].volumeBefore,null)
  assert.equal(rows[0].durationMinutes,null)
  assert.deepEqual(deliveriesForTank([{Tank:1}],tank),[])
})
test('the measurement fallback sorts usable readings chronologically and ignores incomplete samples',()=>{
  assert.deepEqual(detectDeliveries([null,{},...readings.slice().reverse(),
    {DateTime:'not a date',ProductVolume:9000},{DateTime:readings[0].DateTime,ProductVolume:null}]),deliveries)
})
const sales=[{fuel_grade:'Diesel',date_time:readings[2].DateTime,volume:100},{fuel_grade:'Diesel',date_time:readings[0].DateTime,volume:20}];
const row=(slug,h=history)=>tankSheet(slug,[h],sales,{}).rows[0].slice(2);
test('balances match the ATG window and signed differences',()=>{
  assert.deepEqual(row('tank-stock-summary'),[2000,500,100,2380]);
  assert.deepEqual(row('wet-stock-reconciliation'),[2400,2380,-20]);
  assert.deepEqual(row('fuel-loss-gain'),[2400,2380,20,0,100,'20.00%','Severe','Escalate to management']);
  assert.deepEqual(row('tank-pump-sales'),[120,100,20,'20.00%','Severe','Escalate to management']);
  assert.equal(row('tank-stock-summary',{...history,shared:true})[2],null);
  assert.equal(row('stock-forecast')[2],50);
});
test('receipt and measurement reports retain individual readings',()=>{
  assert.equal(row('fuel-deliveries')[4],500);
  const receipts={[deliveryKey(deliveries[0])]:{note:510,meter:508,dip:504}};
  assert.deepEqual(tankSheet('offloading-reconciliation',[history],sales,receipts).rows[0].slice(-3),[-10,-2,-6]);
  for(const [slug,col,expected] of [['water-detection',5,'Water detected'],['tank-temperature',4,1],['atg-readings',4,2380],['tank-stock-movement',4,-120]]){
    assert.equal(tankSheet(slug,[history],sales,{}).rows[2][col],expected);
  }
});
test('manual dips suppress unverified automatic values',()=>{
  const entry={manual_volume_litres:100,atg_volume_litres:105,measured:false};
  const dips=[{recorded_at:readings[0].DateTime,tanks:[entry]}];
  assert.equal(dipSheet(false,dips).rows[0].at(-1),100);
  assert.equal(dipSheet(true,dips).rows[0].at(-1),null);
  entry.measured=true;
  assert.equal(dipSheet(true,dips).rows[0].at(-1),5);
});

const {rateVariance,validLimits}=load('tankData.ts');
test('limits include the exact boundary and apply equally to gains and losses',()=>{
  for(const [litres,status] of [[0,'Normal'],[2,'Normal'],[2.001,'Warning'],[5,'Warning'],[5.001,'Critical'],[10,'Critical'],[10.001,'Severe']]){
    assert.equal(rateVariance(litres,1000)[1],status);
    assert.deepEqual(rateVariance(-litres,1000),rateVariance(litres,1000));
  }
  assert.equal(rateVariance(2.001,1000)[0],'0.2001%');
  assert.equal(rateVariance(2,1000)[0],'0.20%');
});
test('missing inputs and zero sales are unrated',()=>{
  for(const pair of [[null,100],[5,null],[10,0],[0,0]]) assert.equal(rateVariance(...pair)[1],'Unrated');
});
test('custom limits validate and update recommendations',()=>{
  assert.equal(validLimits([0.3,0.7,1.1]),true);
  for(const limits of [[0.2,0.2,1],[0.5,0.2,1],[-1,1,2],[1,2],[0.001,0.2,1]]) assert.equal(validLimits(limits),false);
  assert.deepEqual(rateVariance(3,1000,[0.3,0.7,1.1]),['0.30%','Normal','Acceptable operational variance']);
});
