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

const {shiftSheet,isUnclosed}=load('shiftData.ts',{
  '@/features/banking/denominations':load('../banking/denominations.ts')
});
const shift={id:'A',status:'closed',end_datetime:'2026-12-19T12:00:00Z'};
const book={counts:{'50 Ngwee (Coin)':3,'5 Kwacha (Note)':2},movements:[]};
const livePumps=[{pump:1,total_amount:100,total_volume:4,txn_count:2}];
const closed={shift,book,summary:{pts_totals_per_pump:livePumps},closing:{totalSales:125,expectedCash:12,cashup:{shopSales:25}}};
test('X-Read uses active pump sales and Z-Read separates fuel from all sales',()=>{
  const open={...shift,status:'open',end_datetime:null};
  assert.ok(isUnclosed(open));
  assert.equal(isUnclosed(shift),false);
  assert.deepEqual(shiftSheet('x-read',[{shift:open,book,livePumps}]).rows.at(-1),['A','Total fuel',2,4,100]);
  assert.equal(shiftSheet('z-read',[closed]).rows[2][4],125);
});
test('physical counts, shortages and missing values',()=>{
  assert.equal(shiftSheet('cash-denominations',[closed]).rows.at(-1)[4],11.5);
  assert.deepEqual(shiftSheet('cash-variance',[closed]).rows[0].slice(3),[12,11.5,-0.5,'Shortage','Counted']);
  assert.equal(shiftSheet('cashier-cash-up',[{shift,book:{movements:[]}}]).rows[0][4],null);
});
test('safe drops exclude receipts',()=>{
  const entry={shift,book:{movements:[{kind:'Received',amount:20},{kind:'Safe drop',amount:12}]}};
  assert.equal(shiftSheet('safe-drops',[entry]).rows.at(-1)[4],12);
  assert.equal(shiftSheet('cash-movements',[entry]).rows.length,2);
});
test('day end marks incomplete dates provisional and avoids partial totals',()=>{
  const total=shiftSheet('day-end',[closed,{shift:{id:'B',status:'open'},book}]).rows.at(-1);
  assert.equal(total[1],'Provisional');
  assert.equal(total[4],null);
});

test('X-Read requests the current opening window and checks pump counts before reporting',async()=>{
  const {xReadData}=load('shiftData.ts',{'@/features/banking/denominations':load('../banking/denominations.ts')});
  const active={...shift,status:'open',start_datetime:'2026-12-27T14:21:54.705Z',end_datetime:null};
  const sales={transactions:[{pump:2,volume:3.18,amount:110}],pump_totals:[{pump:2,txn_count:1,total_volume:3.18,total_amount:110}]};
  const data=await xReadData(active,async(id,opened)=>{
    assert.equal(id,active.id);
    assert.equal(opened,active.start_datetime);
    return sales;
  });
  assert.deepEqual(shiftSheet('x-read',[data],()=> '001').rows.at(-1),['001','Total fuel',1,3.18,110]);
  await assert.rejects(xReadData(active,async()=>({...sales,pump_totals:[]})),/Incomplete pump totals/);
  await assert.rejects(xReadData(shift,async()=>sales),/open shift/);
});
