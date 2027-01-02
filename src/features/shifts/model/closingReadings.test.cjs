const test=require('node:test')
const assert=require('node:assert/strict')
const code=require('esbuild').buildSync({
  stdin:{resolveDir:__dirname,contents:"export {latestGauge,pumpReading,closable,electronicMeters} from './closingReadings';export {closing} from '../../calibration/engine'"},
  platform:'node',bundle:true,format:'cjs',write:false
}).outputFiles[0].text
const lib={exports:{}}
new Function('module','require',code)(lib,require)
const {latestGauge,closing,pumpReading,closable,electronicMeters}=lib.exports

test('missing, stale, offline or incomplete ATG permits chart-based manual closing without an invented variance',()=>{
  const now=Date.parse('2027-01-01T12:00:00Z')
  const opened='2027-01-01T09:00:00Z'
  const gauge={Tank:1,DateTime:'2027-01-01T11:59:00Z',ProductHeight:200,WaterHeight:0,ProductVolume:2000}
  assert.equal(latestGauge([gauge],1,opened,now).source,'ATG')
  for(const rows of [[],[{...gauge,Status:'Offline'}],[{...gauge,ProductVolume:null}],
    [{...gauge,DateTime:'2027-01-01T11:40:00Z'}]]){
    assert.equal(latestGauge(rows,1,opened,now),undefined)
  }
  const tank={version:1,capacity:5000,curve:[[0,0],[500,5000]],interpolate:true}
  const reading={source:'Manual',dip:201,water:0,remarks:'ATG unavailable'}
  const result=closing(tank,reading)
  assert.equal(result.litres,2010)
  assert.equal(result.atgLitres,undefined)
  assert.equal(result.variance,undefined)
  assert.throws(()=>closing(tank,{...reading,remarks:''}),/missing ATG/)
  assert.throws(()=>closing(tank,{...reading,dip:501}),/manual closing dip/)
})

test('server meters fill every pump, including offline ones, and older servers still work',()=>{
  const idle={Type:'PumpIdleStatus',Data:{Pump:1,NozzlePrices:[35,34,0],LastNozzle:2,LastTotalVolume:900}}
  const off={Type:'PumpOfflineStatus',Data:{Pump:2}},filling={Type:'PumpFillingStatus',Data:{Pump:3,Volume:1,Amount:30}}
  const {values,status}=electronicMeters({success:true,data:[idle,off,filling]})
  assert.equal(values.size,0)
  const read=p=>pumpReading(p,status,values)
  assert.deepEqual(read({number:1,meter:1500}),{total:1500,source:'Electronic'})
  assert.deepEqual(read({number:2,meter:700}),{total:700,source:'Last known'})
  assert.equal(read({number:1}).source,'Manual')
  assert.equal(closable({number:1,meter:1500},status),true)
  assert.equal(closable({number:2,meter:700},status),true)
  assert.equal(closable({number:2,meter:null},status),false)
  assert.equal(closable({number:3,meter:700},status),false)
  assert.equal(closable({number:9,meter:700},status),false)
})
