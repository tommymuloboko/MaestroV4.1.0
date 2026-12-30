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
  new Function('exports', 'require', outputText)(out, id => id === '@/config/stationDefaults' ? {defaultCurrency: require('../../../server/access/countryProfiles.json').ZM.currency} : imports[id]);
  return out;
}

const {pumpSheet,observe,transactionKey}=load('pumpData.ts');
const day='2026-12-19';
const a={pump:2,nozzle:1,fuel_grade:'Diesel',transaction_no:1,date_time_start:day+'T00:00:00',date_time:day+'T00:01:00',volume:5,total_volume:105,amount:100,is_paid:false};
const b={...a,transaction_no:2,date_time_start:day+'T00:00:30',date_time:day+'T00:02:00',volume:10,total_volume:117,is_paid:true,attendant_id:'a'};
test('totalizers use chronological nozzle readings and detect gaps and resets',()=>{
  assert.deepEqual(pumpSheet('pump-totalizers',[b,a],day).rows[0].slice(3,6),[100,117,17]);
  assert.deepEqual(pumpSheet('pump-reconciliation',[b,a],day).rows[0].slice(3),[17,15,2]);
  assert.equal(pumpSheet('pump-reconciliation',[a,{...b,total_volume:10}],day).rows[0][5],null);
  assert.equal(pumpSheet('pump-totalizers',[a,{...b,nozzle:2}],day).rows.length,2);
});
test('performance counts overlapping intervals once',()=>{
  const now=Date.parse(day+'T00:04:00');
  assert.deepEqual(pumpSheet('pump-performance',[a,b],day,[],[],now).rows[0],[2,2,15,200,2,50]);
});
test('payment status, attendant and local labels filter independent records',()=>{
  assert.equal(pumpSheet('live-transactions',[a,b],day).rows[0][1],'2');
  assert.equal(pumpSheet('unpaid-transactions',[a,b,{...b,is_paid:null}],day).rows.length,1);
  assert.equal(pumpSheet('unassigned-transactions',[a,b],day).rows.length,1);
  for(const slug of ['pump-tests','manual-transactions']){
    assert.equal(pumpSheet(slug,[a,b],day,[],[transactionKey(b)]).rows[0][1],'2');
    assert.equal(pumpSheet(slug,[a,b],day).rows.length,0);
  }
});
test('downtime excludes observation gaps and WebSocket events',()=>{
  const log=[];
  observe(log,1,'idle',0);
  observe(log,1,'offline',60000);
  observe(log,1,'offline',120000);
  observe(log,1,'idle',360000);
  observe(log,null,'disconnected',360000);
  assert.equal(pumpSheet('pump-communication',[],day,log).rows.length,4);
  assert.deepEqual(pumpSheet('pump-downtime',[],day,log).rows,[[1,2,1,0,50]]);
});
