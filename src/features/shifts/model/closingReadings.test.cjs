const test=require('node:test')
const assert=require('node:assert/strict')
const code=require('esbuild').buildSync({
  stdin:{resolveDir:__dirname,contents:"export {latestGauge} from './closingReadings';export {closing} from '../../calibration/engine'"},
  platform:'node',bundle:true,format:'cjs',write:false
}).outputFiles[0].text
const lib={exports:{}}
new Function('module','require',code)(lib,require)
const {latestGauge,closing}=lib.exports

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
