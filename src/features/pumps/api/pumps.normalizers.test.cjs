const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = readFileSync(path.join(__dirname, 'pumps.normalizers.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const exportsObject = {};
vm.runInNewContext(outputText, { exports: exportsObject });
const { normalizePump, normalizePumpsResponse, normalizePumpStatus, normalizePumpTransactions } = exportsObject;
const display = {};
vm.runInNewContext(ts.transpileModule(readFileSync(path.join(__dirname,'pumpDisplay.ts'),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,{exports:display});

const packet = {
  pump: 2,
  Type: 'PumpFillingStatus',
  lastUpdate: '2026-11-03T13:00:00Z',
  Data: {
    Pump: 2,
    Volume: 12.5,
    Amount: 250,
    FuelGradeName: 'Diesel',
    FuelGradeId: 1,
    Nozzle: 1,
    NozzlePrices: [20, 0],
    LastNozzle: 1,
    LastFuelGradeName: 'Diesel',
    LastVolume: 4,
    LastAmount: 80,
    LastTotalVolume: 1200,
  },
};

test('list envelopes and bare arrays retain controller pump data', () => {
  for (const payload of [[packet], { data: [packet] }, { pumps: [packet] }, { data: { pumps: [packet] } }]) {
    const [pump] = normalizePumpsResponse(payload);
    assert.equal(pump.id, '2');
    assert.equal(pump.number, 2);
    assert.equal(pump.status, 'fueling');
    assert.equal(pump.currentTransaction.volume, 12.5);
    assert.equal(pump.currentTransaction.amount, 250);
    assert.equal(pump.nozzles.length, 1);
    assert.equal(pump.nozzles[0].totalizer, 1200);
    assert.equal(pump.lastUpdated, packet.lastUpdate);
  }
});

test('single pump envelopes and normalized pumps use the same converter', () => {
  const pump = normalizePump({ data: packet });
  assert.equal(normalizePump(pump).currentTransaction.volume, 12.5);
  assert.equal(normalizePump({ pump: packet }).number, 2);
});

test('docking, totals, a direct idle and a confirmed offline reading have separate meanings',()=>{
  const {reconcilePumpReadings}=exportsObject;
  const last=normalizePump(packet);
  for(const signal of [{NozzleUp:0},{NozzleDown:1},{NozzleReturned:true},{nozzleLifted:false}]){
    const [down]=reconcilePumpReadings([last],[normalizePump({number:2,...signal})]);
    assert.equal(display.pumpPhase(down),'Closed');
    assert.equal(down.currentTransaction.amount,250);
  }
  const [idle]=reconcilePumpReadings([last],[normalizePump({Type:'PumpIdleStatus',Data:{Pump:2}})]);
  assert.equal(display.pumpPhase(idle),'Ready');
  idle.sampledAt=1000;
  const [after]=reconcilePumpReadings([idle],[normalizePump({Type:'PumpTotals',Data:{Pump:2,Volume:123456}})]);
  assert.equal(display.pumpPhase(after),'Ready');
  assert.equal(after.sampledAt,1000);
  assert.equal(after.currentTransaction.volume,12.5);
  const [offline]=reconcilePumpReadings([after],[normalizePump({Type:'PumpOfflineStatus',Data:{Pump:2,State:'Finished',NozzleUp:0}})]);
  assert.equal(display.pumpPhase(offline),'Offline');
});

test('replayed snapshots never count as fresh broadcasts, real changes and live repeats do',()=>{
  const {reconcilePumpReadings}=exportsObject;
  const at=(sampledAt,volume=12.5)=>({...normalizePump({...packet,Data:{...packet.Data,Volume:volume}}),sampledAt});
  const streamed=reconcilePumpReadings([at(0)],[at(1000)]);
  const cached=reconcilePumpReadings(streamed,[at(6000)],'snapshot');
  assert.equal(cached[0].sampledAt,1000);
  assert.equal(reconcilePumpReadings(cached,[at(9000)])[0].sampledAt,9000);
  assert.equal(reconcilePumpReadings(cached,[at(9500,13)],'snapshot')[0].sampledAt,9500);
  assert.equal(reconcilePumpReadings([at(0)],[at(4500)],'snapshot')[0].sampledAt,4500);
});

test('resolved status takes precedence and calling remains distinct', () => {
  assert.equal(normalizePump({ ...packet, _resolvedStatus: 'calling' }).status, 'calling');
  assert.equal(normalizePumpStatus('PumpNozzleUpStatus'), 'calling');
  assert.equal(normalizePumpStatus('PumpAuthorizedStatus'), 'authorized');
  assert.equal(normalizePumpStatus('PumpOfflineStatus'), 'offline');
  assert.equal(normalizePumpStatus('PumpFaultStatus'), 'error');
  assert.equal(normalizePumpStatus('unexpected'), undefined);
});

test('idle packets show last transaction rather than active values', () => {
  const pump = normalizePump({ ...packet, Type: 'PumpIdleStatus' });
  assert.equal(pump.currentTransaction.volume, 4);
  assert.equal(pump.currentTransaction.amount, 80);
});

test('PTS nozzle lift, dispensing, suspension, finish and dock are distinct from unpaid tickets',()=>{
  const view=(Type,fields)=>display.pumpDisplay(normalizePump({Type,Data:{...packet.Data,...fields}}));
  const lifted=view('PumpIdleStatus',{NozzleUp:1});
  assert.equal(lifted.phase,'Lifted');
  assert.equal(lifted.nozzle,1);
  assert.equal(lifted.reading.volume,0);
  assert.equal(lifted.reading.amount,0);
  assert.equal(view('PumpFillingStatus',{Volume:0,Amount:0,FlowRate:0}).phase,'Lifted');
  const flowing=view('PumpFillingStatus',{Transaction:12,FlowRate:27});
  assert.equal(flowing.phase,'Fueling');
  assert.equal(flowing.reading.amount,250);
  assert.notEqual(flowing.sale,view('PumpFillingStatus',{Transaction:13}).sale);
  assert.equal(view('PumpFillingStatus',{IsSuspended:true}).phase,'Paused');
  assert.equal(view('PumpFillingStatus',{FlowRate:0}).phase,'Paused');
  const end=view('PumpEndOfTransactionStatus',{Volume:13.01,Amount:260.2});
  assert.equal(end.phase,'Finished');
  assert.equal(end.reading.volume,13.01);
  const docked=view('PumpIdleStatus',{NozzleUp:0,LastVolume:13.02,LastAmount:260.4});
  assert.equal(docked.phase,'Closed');
  assert.equal(docked.reading.amount,260.4);
  assert.equal(docked.sale,undefined);
  assert.equal(view('PumpOfflineStatus',{NozzleUp:1}).phase,'Offline');
  assert.equal(view('PumpFaultStatus',{NozzleUp:0}).phase,'Error');
  assert.equal(view('PumpIdleStatus',{}).phase,'Ready');
});

test('compact WebSocket events reset old sale data and close without losing final readings',()=>{
  const merge=exportsObject.mergePumpStatus;
  const up=merge(normalizePump(packet),{status:'PumpNozzleUpStatus',nozzle:1});
  const start=merge(up,{status:'fueling'});
  assert.equal(start.currentTransaction,undefined);
  const flow=merge(start,{status:'fueling',volume:'3.2',amount:'64',fuelType:'Diesel'});
  assert.equal(flow.currentTransaction.volume,3.2);
  const returned=merge(flow,{status:'PumpNozzleDownStatus'});
  const down=display.pumpDisplay(returned);
  assert.equal(down.phase,'Closed');
  assert.equal(down.reading.amount,64);
  assert.equal(merge(returned,{status:'Unknown'}),returned);
  assert.equal(display.pumpPhase(merge(flow,{nozzleReturned:true})),'Closed');
});

test('idle label and fuel colours follow the selected nozzle and delivery phase',()=>{
  assert.equal(display.phaseLabels.Ready,'Online (Idle)');
  for(const phase of ['Lifted','Fueling']){
    assert.equal(display.deliveryStyle(phase,'Unleaded')['--fuel-colour'],'rgb(66, 201, 46)');
    assert.equal(display.deliveryStyle(phase,'Diesel')['--fuel-colour'],'rgb(127, 34, 205)');
  }
  assert.equal(display.deliveryStyle('Ready','Diesel'),undefined);
  assert.equal(display.deliveryStyle('Closed','Unleaded'),undefined);
  const pump=normalizePump({...packet,Data:{...packet.Data,Volume:0,Amount:0,FuelGradeName:'Unleaded'}});
  assert.equal(display.pumpDisplay(pump).product,'Unleaded');
});

test('meter readings advance together and never exceed the latest confirmed totals',()=>{
  const from={volume:3,amount:60},to={volume:5,amount:100};
  for(const [t,v] of [[-.1,3],[0,3],[.25,3.5],[.5,4],[1,5],[3,5]]){
    const result=display.meterAt(from,to,t);
    assert.equal(result.volume,v);
    assert.equal(result.amount,v*20);
  }
  assert.equal(display.meterAt(to,from,.1),from);
});

test('malformed controller responses fail rather than appearing empty', () => {
  for (const payload of [null, {}, { success: false }, { data: [null] }, { data: [{ pump: 'bad' }] }]) {
    assert.throws(() => normalizePumpsResponse(payload));
  }
  assert.equal(normalizePumpsResponse({ data: [] }).length, 0);
});

test('controller transaction packets preserve numeric values and totalizers', () => {
  const [row] = normalizePumpTransactions({ data: [{
    Pump: 2, Transaction: 15, DateTime: packet.lastUpdate, FuelGradeName: 'Diesel',
    Volume: '12.5', Amount: '250', Price: '20', TotalVolume: 1200,
  }] });
  assert.equal(row.Volume, 12.5);
  assert.equal(row.Amount, 250);
  assert.equal(row.TotalVolume, 1200);
  assert.equal(row.Transaction, '15');
});

test('normalized transaction responses do not invent missing totalizers', () => {
  const [row] = normalizePumpTransactions([{
    pumpId: '2', transactionNumber: '15', timestamp: packet.lastUpdate,
    fuelType: 'Diesel', volume: 12.5, amount: 250, unitPrice: 20,
  }]);
  assert.equal(row.FuelGradeName, 'Diesel');
  assert.equal(row.TotalVolume, undefined);
  assert.throws(() => normalizePumpTransactions({ data: [{}] }));
  assert.throws(() => normalizePumpTransactions({ success: false }));
});

test('pump service calls the controller list, detail, and transaction endpoints', async () => {
  const endpointExports = {};
  const endpointSource = readFileSync(path.join(__dirname, '..', '..', '..', 'lib', 'api', 'endpoints.ts'), 'utf8');
  vm.runInNewContext(ts.transpileModule(endpointSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { exports: endpointExports });

  const calls = [];
  const transaction = { id: 'tx-15' };
  const api = {
    get: async (url) => {
      calls.push(url);
      if (url === '/pts/tanks') return {
        configuration:{Probes:[{Id:3},{Id:7},{Id:9,Enabled:false}]},
        data:[{Probe:3,Status:'OK',ProductVolume:600},{Probe:3,Status:'OK',ProductVolume:650},{Probe:8,Status:'OK'}]
      };
      if (url === '/pts/pumps') return { data: [packet] };
      if (url === '/pts/pumps/2') return { data: packet };
      if (url === '/pts/pumps/2/transactions') return [transaction];
      throw new Error(`Unexpected API request: ${url}`);
    },
  };
  const serviceExports = {};
  const serviceSource = readFileSync(path.join(__dirname, '..', '..', '..', 'lib', 'api', 'realApiService.ts'), 'utf8');
  vm.runInNewContext(ts.transpileModule(serviceSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports: serviceExports,
    require: (id) => {
      if (id === './client') return { api };
      if (id === './endpoints') return endpointExports;
      if (id === '@/features/pumps/api/pumps.normalizers') return exportsObject;
      if (id === '@/lib/storage/secureStore') return {};
        if (id === '@/config/stationDefaults') return {defaultCurrency:{symbol:'K',code:'ZMW'}};
      throw new Error(`Unexpected module: ${id}`);
    },
  });
  const service = new serviceExports.RealApiService();
  assert.equal((await service.getPumps())[0].currentTransaction.volume, 12.5);
  assert.equal((await service.getPump('2')).number, 2);
  assert.equal((await service.getPumpTransactions('2'))[0].id, 'tx-15');
  const tanks=await service.getTanks();
  assert.equal(tanks.length,2);
  assert.equal(tanks[0].number,3);
  assert.equal(tanks[0].currentVolume,650);
  assert.equal(tanks[1].number,7);
  assert.equal(tanks[1].status,'offline');
  assert.deepEqual(calls, ['/pts/pumps', '/pts/pumps/2', '/pts/pumps/2/transactions','/pts/tanks']);
});

test('controller roster includes configured offline pumps, excludes disabled and unconfigured slots',()=>{
  const pumps=normalizePumpsResponse({configuration:{Pumps:[{Id:5},{Id:2},{Id:4,Enabled:false}]},data:[packet,packet,{pump:4},{pump:7}]});
  assert.equal(pumps.length,2);
  assert.equal(pumps[0].number,2);
  assert.equal(pumps[0].status,'fueling');
  assert.equal(pumps[1].number,5);
  assert.equal(pumps[1].status,'offline');
  assert.equal(normalizePumpsResponse({configuredPumps:[],data:[packet]}).length,0);
  assert.equal(normalizePumpsResponse([packet,packet,{pump:5},{pump:0}]).length,2);
});
test('partial broadcasts neither add unconfigured devices nor remove missing ones',()=>{
  const pumps=normalizePumpsResponse({configuredPumps:[2,9]});
  const updated=exportsObject.mergeEquipment(pumps,normalizePumpsResponse([packet,{pump:4}]));
  assert.equal(updated.length,2);
  assert.equal(updated[0].status,'fueling');
  assert.equal(updated[1].number,9);
  assert.equal(exportsObject.mergeEquipment(undefined,updated),undefined);
});

test('20 status slots never produce a 20-pump outage without a roster',()=>{
  const data=Array.from({length:20},(_,i)=>({pump:i+1,Type:'PumpOfflineStatus'}));
  const {pumpAlertData,applyPumpConfiguration,readPumpConfiguration}=exportsObject;
  const statuses=normalizePumpsResponse(data);
  assert.equal(pumpAlertData(statuses),undefined);
  const Packets=[{Type:'PumpsConfiguration',Data:{Pumps:[{Id:2},{Id:7},{Id:8,Enabled:false}]}}];
  const ids=readPumpConfiguration({Packets});
  const live=normalizePumpsResponse({Packets,data});
  for(const list of [live,applyPumpConfiguration(statuses,ids),applyPumpConfiguration(live,[9])]){
    const alert=pumpAlertData(list);
    assert.equal(alert.total,2);
    assert.equal(alert.reported.map(p=>p.number).join(','),'2,7');
  }
});
test('missing status does not imply an outage and broadcasts retain configuration',()=>{
  const pumps=normalizePumpsResponse({configuredPumps:[2,5,9],data:[{pump:2,state:'ready'},{pump:5,state:'unknown'}]});
  const {pumpAlertData,mergeEquipment}=exportsObject;
  assert.equal(pumpAlertData(pumps).unknown,2);
  const updated=mergeEquipment(pumps,normalizePumpsResponse([{pump:9,Type:'PumpOfflineStatus'},{pump:20,status:'offline'}]));
  const alert=pumpAlertData(updated);
  assert.equal(alert.total,3);
  assert.equal(alert.unknown,1);
  assert.equal(alert.reported.filter(p=>p.status==='offline').map(p=>p.number).join(','),'9');
});
test('explicit configuration flags exclude unused status slots',()=>{
  const list=normalizePumpsResponse([{pump:2,is_configured:1,status:'offline'},{pump:3,configured:false},{pump:7}]);
  assert.equal(exportsObject.pumpAlertData(list).total,1);
});

test('20 status slots yield exactly the six PTS-2 IDs, including offline and missing readings',()=>{
  const {applyPumpConfiguration,pumpAlertData}=exportsObject;
  const data=Array.from({length:20},(_,i)=>({pump:i+1,status:i===6?'offline':'idle'}));
  const ids=[1,3,5,7,12,22];
  const statuses=normalizePumpsResponse(data);
  assert.equal(applyPumpConfiguration(statuses,null).length,20);
  assert.equal(pumpAlertData(applyPumpConfiguration(statuses,null)),undefined);
  const configured=normalizePumpsResponse({configuration:{Packets:[{Type:'PumpsConfiguration',Data:{Pumps:ids.map(Id=>({Id}))}}]},data});
  for(const list of [configured,applyPumpConfiguration(statuses,ids),applyPumpConfiguration(configured,[4])]){
    assert.equal(list.map(p=>p.number).join(','),ids.join(','));
    const info=pumpAlertData(list);
    assert.equal(info.total,6);
    assert.equal(info.unknown,1);
    assert.equal(info.reported.filter(p=>p.status==='offline')[0].number,7);
  }
});
test('dispensing gauge uses the volume preset supplied by PTS-2',()=>{
  const pump=normalizePump({...packet,Data:{...packet.Data,PresetVolume:20,Volume:5.78}});
  assert.equal(Math.round(pump.currentTransaction.volume/pump.currentTransaction.targetVolume*100),29);
});

test('saved pump numbers constrain status slots and yield to the controller roster',()=>{
  const {applyPumpConfiguration}=exportsObject;
  const data=Array.from({length:20},(_,i)=>({pump:i+1,status:i===4?'offline':'idle'}));
  const list=applyPumpConfiguration(normalizePumpsResponse(data),[1,2,3,4,5,6]);
  assert.equal(list.map(p=>p.number).join(','),'1,2,3,4,5,6');
  assert.equal(list[4].status,'offline');
  assert.equal(applyPumpConfiguration(normalizePumpsResponse({configuredPumps:[2,9],data}),[1,2]).map(p=>p.number).join(','),'2,9');
});

test('status-only PTS-2 slots: priced or active pumps count, empty offline slots do not',()=>{
  const {applyPumpConfiguration,pumpAlertData}=exportsObject;
  const empty=n=>({pump:n,Type:'PumpOfflineStatus',Data:{Pump:n,LastPrice:0,LastTransaction:0}});
  const data=[
    {pump:1,Type:'PumpOfflineStatus',Data:{Pump:1,State:'Finished',LastPrice:38.18,LastTransaction:0,LastTotalVolume:0}},
    {pump:21,Type:'PumpTotals',Data:{Pump:21,Nozzle:1,Transaction:7390,Volume:317260.99}},
    {pump:2,Type:'PumpFillingStatus',Data:{Pump:2,Nozzle:1,Volume:3,Amount:100,Transaction:5}},
    {pump:3,Type:'PumpIdleStatus',Data:{Pump:3,NozzlePrices:[34.63,0],LastTransaction:9}},
    ...Array.from({length:17},(_,i)=>empty(i+4)),
  ];
  const statuses=normalizePumpsResponse({success:true,data});
  const list=applyPumpConfiguration(statuses,null);
  assert.equal(list.map(p=>p.number).join(','),'1,2,3,21');
  assert.equal(list[0].status,'offline');
  assert.equal(pumpAlertData(list).total,4);
  assert.equal(applyPumpConfiguration(statuses,[2]).map(p=>p.number).join(','),'2');
  const fallback=applyPumpConfiguration(normalizePumpsResponse({success:true,data:data.slice(4)}),null);
  assert.equal(fallback.length,17);
  assert.equal(pumpAlertData(fallback),undefined);
});

test('exclude missing readings from reported pumps during and after dispensing',()=>{
  const read=(first,second)=>exportsObject.pumpAlertData(normalizePumpsResponse({
    configuredPumps:[1,2,3,4],
    data:[{pump:1,status:first},{pump:2,status:second},{pump:3,status:'offline'}],
  }));
  for(const info of [read('dispensing','fueling'),read('idle','PumpFillingStatus'),read('idle','idle')]){
    assert.equal(info.reported.some(p=>p.number===4),false);
    assert.equal(info.unknown,1);
    assert.equal(info.reported.find(p=>p.number===3).status,'offline');
  }
});

const lookup={};
vm.runInNewContext(ts.transpileModule(readFileSync(path.join(__dirname,'dispensingAttendant.ts'),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,{exports:lookup});
test('dispensing names resolve from live identity, active tag and staff ID',()=>{
  const resolve=(fields,staff=[],tags=[])=>lookup.dispensingAttendant(normalizePump({...packet,Data:{...packet.Data,...fields}}),staff,tags,[]);
  assert.equal(resolve({attendant_name:'Jane'}),'Jane');
  assert.equal(resolve({AttendantId:7},[{id:'7',full_name:'Sam'}]),'Sam');
  const tag={tag_number:'AB12',attendant_name:'Chris',is_active:true};
  assert.equal(resolve({Tag:'ab12'},[],[tag]),'Chris');
  assert.equal(resolve({Tag:'ab12'},[],[{...tag,is_active:false}]),undefined);
  assert.equal(resolve({LastTag:'AB12'},[],[tag]),undefined);
});
test('RFID fallback requires the same sale and pump and excludes closed transactions',()=>{
  const pump=normalizePump({...packet,Data:{...packet.Data,Transaction:37}});
  const row={pump_name:'Pump 02',pts_transaction_number:'37',attendant_name:'Jane',status:'active'};
  const resolve=(override)=>lookup.dispensingAttendant(pump,[],[],[{...row,...override}]);
  assert.equal(resolve({}),'Jane');
  assert.equal(resolve({pts_transaction_number:'36'}),undefined);
  assert.equal(resolve({pump_name:'Pump 01'}),undefined);
  assert.equal(resolve({status:'completed'}),undefined);
});
test('live pump updates keep slots that are not on the controller hidden',()=>{
  const {applyPumpConfiguration,mergeEquipment}=exportsObject;
  const idle=n=>({pump:n,Type:'PumpIdleStatus',Data:{Pump:n,NozzlePrices:[38.18,0],LastVolume:1,LastAmount:38.18}});
  const empty=n=>({pump:n,Type:'PumpOfflineStatus',Data:{Pump:n,NozzleUp:0,LastVolume:0,LastAmount:0}});
  const cached=applyPumpConfiguration(normalizePumpsResponse({success:true,data:[idle(1),idle(2),empty(3),empty(4)]}),null);
  assert.equal(cached.map(p=>p.number).join(','),'1,2');
  const raw=normalizePumpsResponse({success:true,data:[idle(1),idle(2),empty(3),empty(4)]});
  const live=normalizePump({pump:1,Type:'PumpFillingStatus',Data:{Pump:1,Nozzle:1,Volume:2,Amount:76.36,Price:38.18}});
  assert.equal(applyPumpConfiguration(mergeEquipment(raw,[live]),null).map(p=>p.number).join(','),'1,2');
  const both=mergeEquipment(mergeEquipment(raw,[live]),[normalizePump(idle(2))]);
  assert.equal(applyPumpConfiguration(both,null).map(p=>p.number).join(','),'1,2');
});
