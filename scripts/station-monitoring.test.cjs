const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function load(file, storage, dataset) {
  const {outputText} = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}
  })
  const exports = {}
  new Function('exports','require','localStorage','document',outputText)(
    exports, () => ({}), storage, {documentElement:{dataset}})
  return exports
}

test('live OTP storage removes only known samples and never exposes training orders', () => {
  const data = new Map()
  const dataset = {training:'true'}
  const storage = {
    getItem:key=>data.get(key), setItem:(key,value)=>data.set(key,value), removeItem:key=>data.delete(key)
  }
  const {OtpOrdersStore:orders, clearLegacyOtpSamples} = load('src/features/fuelPos/storage.ts',storage,dataset)
  const samples = orders.list()
  assert.equal(samples.length,4)
  const legacy = 'fuelpos_otp_orders'
  const other = {id:'local', order_number:'123'}
  data.set(legacy,JSON.stringify([...samples,other]))
  dataset.training = 'false'
  clearLegacyOtpSamples()
  assert.deepEqual(JSON.parse(data.get(legacy)),[other])
  orders.add(other)
  assert.deepEqual(orders.list(),[])
  data.set(legacy,JSON.stringify(samples))
  clearLegacyOtpSamples()
  assert.equal(data.has(legacy),false)
  dataset.training = 'true'
  assert.deepEqual(orders.list(),samples)
})

test('active controller alarms override normal levels and clear with the next reading', () => {
  const {normalizePtsTank} = load('src/lib/api/realApiService.ts')
  const read = (Alarms,Status='Online') => normalizePtsTank({Tank:2,TankFillingPercentage:28,Status,Alarms})
  const both = read(['LowProduct','CriticalLowProduct','LowProduct'])
  assert.equal(both.status,'critical')
  assert.equal(both.alarms.length,2)
  assert.equal(read(['LowProduct']).status,'low')
  assert.equal(read([]).status,'normal')
  assert.equal(read(['CriticalLowProduct'],'Offline').status,'offline')
})
