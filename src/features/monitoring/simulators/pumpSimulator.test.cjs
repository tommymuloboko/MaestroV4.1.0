const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'pumpSimulator.ts'), 'utf8');
const simulator = {};
new Function('exports', ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} }).outputText)(simulator);

test('demo pumps start dispensing and increase volume, amount, and electronic totalizer', () => {
  const pumps = simulator.createInitialSimPumps();
  const dispenser = pumps.find(pump => pump.status === 'fueling');
  assert.ok(dispenser);
  assert.ok(dispenser.currentTransaction.targetVolume > 0);
  const before = dispenser.nozzles.reduce((total, item) => total + item.totalizer, 0);

  const next = simulator.tickSimPumps(pumps).find(pump => pump.id === dispenser.id);
  assert.equal(next.status, 'fueling');
  assert.ok(next.currentTransaction.volume > 0);
  assert.ok(next.currentTransaction.amount > 0);
  assert.ok(next.nozzles.reduce((total, item) => total + item.totalizer, 0) > before);
});
