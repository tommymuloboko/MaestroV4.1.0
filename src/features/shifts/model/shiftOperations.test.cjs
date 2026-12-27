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


const {buildOperations,delivered,rankSales}=load('shiftOperations.ts',{
  './cashSheet':load('cashSheet.ts'),
  '../../reports/liveRows':load('../../reports/liveRows.ts'),
  '../../reports/pumpData':load('../../reports/pumpData.ts')
});
const start='2026-12-25T18:00:00+02:00',end='2026-12-26T06:00:00+02:00';
test('offloads are assigned once by completion across midnight',()=>{
  const rows=[start,'2026-12-26T01:00:00+02:00',end].map(endTime=>({endTime,volumeDelivered:300}));
  assert.equal(delivered(rows,start,end),600);
});
test('equal sales share medals without reordering the input',()=>{
  const team=[5,7,7,6].map((sales,i)=>({sales,name:String(i)}));
  assert.deepEqual(rankSales(team).map(t=>t.medal),['Gold','Gold','Silver','Bronze']);
  assert.equal(team[0].sales,5);
});
test('reports separate tests, voids, unpaid sales, payouts and manual dips',()=>{
  const time='2026-12-25T23:10:00Z';
  const local={
    'maestro_pump-tests_S_2026-12-26':[{key:'1/1/2/'+time,returned:'Yes'}],
    maestro_report_cash_S_A:{movements:[{kind:'Withdrawn',amount:5},{kind:'Received',amount:4}]}
  };
  global.localStorage={getItem:key=>JSON.stringify(local[key])};
  const sales=[1,2,3,4].map(n=>({pump:1,nozzle:1,transaction_no:n,date_time:time,amount:10,volume:1,
    is_paid:n!==4,is_voided:n===3,attendant_name:'Test'}));
  const {sections,ranked}=buildOperations({station:'S',id:'A',start,end,sales,sheet:{'a:id:4':'2.15'},
    pumps:[{number:1,status:'idle'},{number:2,status:'offline'}],
    tanks:[{number:1,source:'ATG',litres:200,manualDip:125}],offload:30});
  assert.deepEqual(sections[0].rows[0],['1 (P1)','1 (P2)','30.00','1','10.00','7.15']);
  assert.deepEqual(sections[1].rows[0],['200.00','T1 125.00','2.15','5.00','4.00']);
  assert.equal(sections[2].rows[0].at(-1),'Yes');
  assert.equal(ranked[0].sales,20);
  delete global.localStorage;
});

test('sales identify attendants across pumps without crediting unidentified sales to a pump owner',()=>{
  const {identifySales,saleTeam}=load('saleAttendants.ts');
  const {groupSales}=load('cashSheet.ts');
  const tag={tag_number:'ABC',attendant_id:'a',attendant_name:'Alice',assigned_at:start};
  const sale={Pump:1,Volume:2,Amount:10,Tag:'abc',DateTime:end};
  const rows=identifySales([sale,sale,{...sale,Pump:2},{...sale,attendant_id:'b',attendant_name:'Bob'},
    {...sale,DateTime:'2025-01-01',Amount:100}], [tag]);
  assert.equal(saleTeam(rows,'s').length,3);
  const team=groupSales(rows,[{pump_id:1,full_name:'Alice'}]);
  assert.equal(team.find(t=>t.name==='Alice').sales,30);
  assert.equal(team.find(t=>t.name==='Bob').sales,10);
  assert.equal(team.find(t=>t.name==='Unidentified').sales,100);
  assert.equal(rankSales(team).find(t=>t.name==='Alice').medal,'Gold');
});

test('open and closed shifts use one sales source and reject mismatched records',async()=>{
  const sale={shift_id:'a',pump:1,amount:12,volume:3};
  const data={success:true,shift:{id:'a',end_datetime:end},count:1,records:[sale],pump_totals:[]};
  const {storedShiftSales}=load('../api/stationShifts.api.ts',{
    '@/lib/api/client':{api:{get:async()=>data}},
    '@/lib/api/endpoints':{endpoints:{stationShifts:{get:id=>'/shifts/'+id}}}
  });
  let fallback=0;
  const {readSales}=load('../api/stationShifts.hooks.ts',{
    '@/lib/api/errors':{ApiError:Error},
    '@/features/reports/api/ptsLiveReports.api':{getPtsLiveTransactions:async()=>({success:true,transactions:[sale,sale],count:2})},
    './stationShifts.api':{storedShiftSales,getShiftPtsSales:async()=>{fallback++;return {transactions:[],pump_totals:[]}}}
  });
  const live=await readSales('a',start);
  assert.deepEqual(live.pump_totals,[{pump:1,txn_count:2,total_amount:24,total_volume:6}]);
  assert.equal((await readSales('a')).stored,true);
  assert.equal(fallback,0);
  data.records=[{...sale,shift_id:'b'}];
  assert.equal((await readSales('a')).transactions.length,0);
  assert.equal(fallback,1);
});
