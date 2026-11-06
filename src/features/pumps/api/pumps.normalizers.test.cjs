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
      throw new Error(`Unexpected module: ${id}`);
    },
  });
  const service = new serviceExports.RealApiService();
  assert.equal((await service.getPumps())[0].currentTransaction.volume, 12.5);
  assert.equal((await service.getPump('2')).number, 2);
  assert.equal((await service.getPumpTransactions('2'))[0].id, 'tx-15');
  assert.deepEqual(calls, ['/pts/pumps', '/pts/pumps/2', '/pts/pumps/2/transactions']);
});
