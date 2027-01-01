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
  new Function('exports', 'require', outputText)(out, id => id === '@/config/stationDefaults' ? {defaultCurrency: require('../../../../server/access/countryProfiles.json').ZM.currency} : imports[id]);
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
  assert.deepEqual(team.find(t=>t.name==='Alice').tickets.map(t=>t.Pump),[1,1,2]);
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
  let liveRows=[sale,sale];
  const {readSales}=load('../api/stationShifts.hooks.ts',{
    '@/lib/api/errors':{ApiError:Error},
    '@/features/reports/api/ptsLiveReports.api':{getPtsLiveTransactions:async()=>({success:true,transactions:liveRows,count:liveRows.length})},
    './stationShifts.api':{storedShiftSales,getShiftPtsSales:async()=>{fallback++;return {transactions:[],pump_totals:[]}}}
  });
  const live=await readSales('a',start);
  assert.deepEqual(live.pump_totals,[{pump:1,txn_count:2,total_amount:24,total_volume:6}]);
  assert.equal((await readSales('a')).stored,true);
  assert.equal(fallback,0);
  liveRows=[];
  data.shift={id:'a',status:'open',start_datetime:start};
  assert.equal((await readSales('a',start)).stored,true);
  assert.equal((await readSales('a',end)).transactions.length,0);
  data.shift={id:'a',end_datetime:end};
  data.records=[{...sale,shift_id:'b'}];
  assert.equal((await readSales('a')).transactions.length,0);
  assert.equal(fallback,1);
});

test('cash-up display uses matching summary totals only for the missing debtor column',async()=>{
  const totals={total_card:'2.50',total_cash:'7',total_debtor:'0',total_mobile:'0',
    pts_grand_total:'10',declared_grand_total:'9.50',grand_variance:'-0.50'};
  const summary={success:true,shift:{id:'a'},cashup_per_pump:[{pump_id:1}],grand_totals:totals};
  const failure=Object.assign(Error('column d.company_name does not exist'),{statusCode:500});
  let calls=0;
  const {getShiftCashupView}=load('../api/stationShifts.api.ts',{
    '@/lib/api/client':{api:{get:async path=>{
      if(path==='records')throw failure;
      calls++;return summary;
    }}},
    '@/lib/api/endpoints':{endpoints:{stationShifts:{getCashups:()=>'records',summary:()=>'summary'}}}
  });
  const result=await getShiftCashupView('a');
  assert.equal(result.source,'summary');
  assert.equal(result.cashups.length,1);
  assert.deepEqual(result.totals,{total_card:2.5,total_cash:7,total_debtor:0,total_mobile:0,total_pts:10,total_declared:9.5,total_variance:-0.5});
  await assert.rejects(getShiftCashupView('b'),/Unexpected shift/);
  totals.total_cash=null;
  await assert.rejects(getShiftCashupView('a'),/Invalid shift/);
  failure.statusCode=403;
  await assert.rejects(getShiftCashupView('a'),e=>e===failure);
  assert.equal(calls,3);
});

test('shift IDs start at 001 and follow opening time regardless of list order or pagination',()=>{
  const {shiftLabels}=load('shiftLabels.ts');
  const shifts=Array.from({length:1000},(_,i)=>({id:'s'+i,start_datetime:new Date(i*60000).toISOString()})).reverse();
  const label=shiftLabels(shifts);
  assert.deepEqual(['s0','s1','s9','s99','s999'].map(label),['001','002','010','100','1000']);
  assert.equal(shifts[0].id,'s999');
  assert.equal(shiftLabels(shifts.slice(1))('s1'),'002');
  assert.equal(label('demo-1'),'DEMO-1');
  assert.equal(label('unlisted'),'unlisted');
});

test('opener follows the confirmed opening, never the next signed-in user',t=>{
  const {rememberOpener,openerName}=load('shiftOpener.ts');
  const saved=new Map();
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k)
  }});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage});
  const shift={id:'one',station_id:'A',company_id:'C',start_datetime:start,created_by:null};
  const user={id:'u',name:'Test Manager',username:'manager',stationId:'A',companyId:'C'};
  const next={...user,id:'v',name:'Next User'};
  assert.equal(openerName('server',shift,user),undefined);
  rememberOpener('server',shift,user);
  assert.equal(openerName('server',shift,next),'Test Manager');
  assert.equal(openerName('other',shift,next),undefined);
  assert.equal(openerName('server',{...shift,created_by:'v'},next),'Next User');
  assert.equal(openerName('server',{...shift,created_by:'unknown'},next),undefined);
});
