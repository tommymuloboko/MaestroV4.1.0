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

const { salesSheet, compareSales, priceSheet, seriesFor } = load('fuelData.ts', {
  '@/lib/utils/dayKey': load('../../lib/utils/dayKey.ts'),
});
const period = { from:'2025-12-28', to:'2026-01-02' };
const sale = { date_time:'2025-12-28T18:00:00', pump:1, nozzle:1, fuel_grade:'Diesel', volume:10, amount:275, price:27.5 };
const sales = [sale, {...sale, pump:2, date_time:'2026-01-01T11:00:00'}, {...sale, nozzle:2, fuel_grade:'Premium'}];
const sheet = slug => salesSheet(slug, sales, period, 'Daily', {Diesel:'22'});

test('grades and pumps reconcile and identical nozzle numbers stay separate',()=>{
  assert.deepEqual(sheet('fuel-sales-by-grade').rows[0],['Diesel',2,20,550,27.5]);
  assert.deepEqual(sheet('fuel-sales-by-pump').rows[0],['Pump 1',2,20,550,27.5]);
  assert.equal(sheet('fuel-sales-by-nozzle').rows.length,3);
  assert.equal(sheet('fuel-transactions').rows[0][2],2);
});
test('hourly peak and lowest active hour exclude empty hours',()=>{
  const report=sheet('hourly-sales');
  assert.equal(report.rows.length,24);
  assert.match(report.note,/18:00.*11:00/);
});
test('trends fill empty days and group by calendar boundaries',()=>{
  for(const [interval,count] of [['Daily',6],['Weekly',2],['Monthly',2],['Annual',2]]){
    const result=seriesFor(sales,period,interval);
    assert.equal(result.length,count);
    assert.equal(result.reduce((sum,g)=>sum+g.amount,0),825);
  }
});
test('profitability uses supplied unit costs and preserves missing costs',()=>{
  const {rows}=sheet('fuel-profitability');
  assert.deepEqual(rows[0],['Diesel',20,22,27.5,550,440,110,20]);
  assert.equal(rows[1][6],null);
  assert.equal(rows[1][7],null);
});
test('comparison handles zero baselines and correct percentage direction',()=>{
  assert.deepEqual(compareSales(sales,[sale],period,period).rows[0],['Litres sold',30,10,20,200]);
  assert.equal(compareSales(sales,[],period,period).rows[1][4],null);
});
test('previous prices are specific to each grade and can precede the filter',()=>{
  const log=[{fuel_grade_id:1,created_at:'2025-12-01',new_price:25},
    {fuel_grade_id:2,created_at:'2025-12-06',new_price:28},
    {fuel_grade_id:1,created_at:'2025-12-30',new_price:27,changed_by:'manager'}];
  const report=priceSheet(log,period);
  assert.equal(report.rows.length,1);
  assert.equal(report.rows[0][1],25);
  assert.equal(report.rows[0][4],'manager');
});
