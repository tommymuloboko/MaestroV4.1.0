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


const {liveRows,matches,customWindow,catTime,catStamp,presetDates}=load('liveRows.ts');
const time='2026-12-20T12:00:00Z';
const sale={date_time:time,pump:2,volume:4,amount:120,transaction_no:44,attendant_name:'Jane',tag:'AB12',vehicle_plate:'ABC 123',is_paid:true};
const pump={number:2,status:'fueling',currentTransaction:{transactionNumber:'44',startTime:time,volume:5,amount:150}};
test('active PTS record and pump update are counted once',()=>{
 const rows=liveRows([{...sale,status:'dispensing'}],[pump],0,Infinity);
 assert.equal(rows.length,1);
 assert.equal(rows[0].amount,150);
 assert.equal(rows[0].attendant,'Jane');
 assert.equal(liveRows([sale],[pump],0,Infinity)[0].status,'Completed');
});
test('date boundaries, cancelled sales and search filters',()=>{
 assert.equal(liveRows([sale],[pump],0,10).length,0);
 const [row]=liveRows([{...sale,is_cancelled:true}],[],0,Infinity);
 assert.equal(row.status,'Voided / Cancelled');
 assert.equal(matches(row,{minVolume:'4',maxAmount:'120'},'ab12'),true);
 assert.equal(matches(row,{pump:'2'},'abc 123'),true);
 assert.equal(matches(row,{minAmount:'121'},'jane'),false);
});

test('custom range includes both minutes across midnight and excludes adjacent sales',()=>{
 const range=customWindow({from:'2026-12-19T23:55',to:'2026-12-20T00:05'});
 assert.equal(range.from,'2026-12-19T23:55:00');
 assert.equal(range.to,'2026-12-20T00:05:59');
 const dates=['2026-12-19T23:54:59','2026-12-19T23:55:00','2026-12-20T00:05:59.999','2026-12-20T00:06:00'];
 const rows=liveRows(dates.map(date_time=>({...sale,date_time})),[],catTime(range.from),catTime(range.to)+999);
 assert.deepEqual(rows.map(r=>r.time),dates.slice(1,3));
});

test('CAT timestamps and calendar presets cross year and leap month boundaries',()=>{
  assert.equal(catStamp(catTime('2026-12-31T23:00:00Z')),'2027-01-01T01:00:00');
  assert.equal(catTime('2026-12-20 12:00:00'),Date.parse('2026-12-20T10:00:00Z'));
  assert.deepEqual(presetDates('Last Month','2024-03-03'),{from:'2024-02-01',to:'2024-02-29'});
  assert.equal(presetDates('Last 7 Days','2027-01-02').from,'2026-12-27');
  assert.equal(presetDates('This Week','2026-12-20').from,'2026-12-14');
});
