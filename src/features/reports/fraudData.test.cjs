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


const {defaults,outside,reviewSales,importEvents,abnormalLoss,duplicatePayments,offlineSheet}=load('fraudData.ts');
const sale={date_time:'2026-12-20T10:00:00',volume:200,amount:90};
test('hours are inclusive at opening and exclusive at closing',()=>{
  assert.equal(outside('06:00',defaults),false);
  assert.equal(outside('22:00',defaults),true);
  const night={open:'22:00',close:'06:00'};
  assert.equal(outside('04:00',night),false);
  assert.equal(outside('08:00',night),true);
  assert.equal(outside('08:00',{open:'00:00',close:'00:00'}),false);
});
test('configurable thresholds and missing evidence',()=>{
  assert.equal(reviewSales('suspicious-transactions',[sale],defaults).rows.length,1);
  assert.equal(reviewSales('suspicious-transactions',[sale],{...defaults,volume:201}).rows.length,0);
  for(const [slug,fields] of [['unauthorized-fueling',{is_authorized:false}],['container-fueling',{container_fueling:true}],['voided-transactions',{is_voided:true}]]){
    const sheet=reviewSales(slug,[sale,{...sale,...fields}],defaults);
    assert.equal(sheet.rows.length,1);
    assert.match(sheet.note,/Incomplete/);
  }
});
test('station, date and report must match the imported file',()=>{
  const raw=JSON.stringify({station:'S',day:'D',report:'R',events:[{time:'10:00',user:'U',reference:'T',details:'Reason'}]});
  assert.equal(importEvents(raw,'S','D','R').rows.length,1);
  for(const args of [['X','D','R'],['S','X','R'],['S','D','X']])assert.throws(()=>importEvents(raw,...args));
});
test('loss excludes normal losses and gains',()=>{
  assert.deepEqual(abnormalLoss({headers:['Loss (L)','Status'],rows:[[2,'Normal'],[0,'Critical'],[5,'Warning']]}).rows,[[5,'Warning']]);
});
test('duplicate references count distinct completed payments',()=>{
  const p={ref:'1',date:'D',status:'Completed',parts:[{method:'Card',settlementRef:'A'}]};
  assert.equal(duplicatePayments([p,p,{...p,ref:'2',status:'Failed'}],'D').rows.length,0);
  assert.equal(duplicatePayments([p,{...p,ref:'2'}],'D').rows.length,1);
});
test('reconnection does not prove synchronization',()=>{
  const sheet=offlineSheet(['disconnected','connected'].map((status,i)=>({pump:null,status,start:i,end:i})));
  assert.equal(sheet.rows.length,1);
  assert.equal(sheet.rows[0].at(-1),'Unknown');
});
