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
  const dips = {a:{height:78,litres:290,version:1,chartTank:'a',remarks:'checked'},b:{height:0,litres:0,version:1,chartTank:'b',remarks:'offline'}};
  assert.equal(closing.completeDips([],dips),false);
  assert.equal(closing.completeDips(tanks,{a:dips.a}),false);
  assert.equal(closing.completeDips(tanks,{...dips,b:{height:1,litres:501}}),false);
  const entries = closing.closingEntries(tanks.reverse(),dips);
  assert.equal(entries[0].manual_volume_litres,0);
  assert.equal(entries[0].measured,false);
  assert.equal(entries[1].variance_litres,-10);
});

test('Automatic closing snapshots preserve ATG and pump electronic readings', () => {
  const tanks = [{
    id:'tank-1', name:'Diesel', fuelType:'Diesel', productHeight:1250,
    currentVolume:4200, temperature:21.5, status:'normal', atgSource:'ATG',
  }];
  const pumps = [{
    id:'pump-2', number:2, nozzles:[
      {id:'P2-N1',number:1,fuelType:'Diesel',totalizer:123456.78},
    ],
  }];
  assert.deepEqual(closing.captureAtgReadings(tanks),[{
    tank_id:'tank-1', name:'Diesel', fuel_type:'Diesel', product_height_mm:1250,
    volume_litres:4200, temperature_c:21.5, status:'normal', source:'ATG', measured:true,
  }]);
  assert.deepEqual(closing.capturePumpReadings(pumps),[{
    pump_id:'pump-2', pump_number:2, nozzle_id:'P2-N1', nozzle_number:1,
    fuel_type:'Diesel', totalizer:123456.78,
  }]);
});
