const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'closingValues.ts'),'utf8');
const closing = {};
new Function('exports',ts.transpileModule(source,{compilerOptions:{
  module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022
}}).outputText)(closing);

test('Money Sold is compared once with all four payment types in cents', () => {
  const values = {moneySold:10.3,cashSales:0.1,cardSales:0.2,creditSales:4,mobileMoney:6};
  assert.equal(closing.completePayments(values),true);
  assert.deepEqual(closing.paymentSummary(values),{total:10.3,difference:0});
  assert.equal(closing.paymentSummary({...values,moneySold:11}).difference,-0.7);
  assert.equal(closing.paymentSummary({...values,moneySold:10}).difference,0.3);
  for (const bad of [undefined,-1,NaN,Infinity]) {
    assert.equal(closing.completePayments({...values,creditSales:bad}),false);
  }
});

test('Closing dips follow tank IDs even for the same grade and reordered tanks', () => {
  const tank = {fuelType:'Diesel',capacity:500,currentVolume:300,productHeight:80};
  const tanks = [{...tank,id:'a'},{...tank,id:'b',status:'offline'}];
  const dips = {a:{height:78,litres:290},b:{height:0,litres:0}};
  assert.equal(closing.completeDips([],dips),false);
  assert.equal(closing.completeDips(tanks,{a:dips.a}),false);
  assert.equal(closing.completeDips(tanks,{...dips,b:{height:1,litres:501}}),false);
  const entries = closing.closingEntries(tanks.reverse(),dips);
  assert.equal(entries[0].manual_volume_litres,0);
  assert.equal(entries[0].measured,false);
  assert.equal(entries[1].variance_litres,10);
});
