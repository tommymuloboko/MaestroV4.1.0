const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const policy={}
const code=require('esbuild').buildSync({entryPoints:[path.join(__dirname,'delivery.ts')],bundle:true,write:false,platform:'node'}).outputFiles[0].text
const engine={exports:policy}
new Function('module',code)(engine)
Object.assign(policy,engine.exports)
const {blank,qualityIssue,startReadings,manual,compare}=policy
const {gauge}=(()=>{
  const source=fs.readFileSync(path.join(__dirname,'../../../server/access/deliveries.cjs'),'utf8')
  const mod={exports:{}}
  new Function('module','require',source)(mod,k=>k==='./delivery-engine.cjs'?policy:{})
  return mod.exports
})()
const tank={version:1,interpolate:true,id:'a',number:1,grade:'Diesel',capacity:2000,curve:[[0,0],[10,100],[20,300]],gauge:{mm:9,litres:93,at:10}}
const load={grade:'Diesel',tank:'a',density:'840',temperature:'0',expected:'50.25',water:'Clear'}
const form={...blank(),reference:'D1',supplier:'Supply',truck:'T1',driver:'Driver',registration:'ABC',scheduled:'2026-12-28T10:00',
  loads:[load,{...load,expected:'49.75'}],opening:{a:{mm:'10',litres:'987'}}}

test('quality is mandatory in every compartment and a zero temperature is valid',()=>{
  assert.equal(qualityIssue(form),'')
  for(const patch of [{temperature:''},{density:'0'},{density:'NaN'},{water:'Detected'},{water:''},{expected:'-1'}]){
    const draft={...form,loads:[load,{...load,...patch}]}
    assert.throws(()=>startReadings(draft,[tank],0),/Compartment 2/)
  }
})
test('matched products, dip charts, compartment totals and both available volumes are checked',()=>{
  assert.throws(()=>startReadings(form,[{...tank,grade:'Petrol'}],0),/Select a tank/)
  assert.throws(()=>startReadings(form,[{...tank,gauge:undefined}],0),/fresh ATG/)
  assert.throws(()=>startReadings({...form,capacity:'99'},[tank],0),/capacity/)
  assert.throws(()=>startReadings(form,[{...tank,gauge:{...tank.gauge,litres:1901}}],0),/ATG space/)
  assert.throws(()=>startReadings({...form,loads:[{...load,expected:'1901'}]},[tank],0),/capacity/)
  assert.throws(()=>startReadings({...form,loads:[{...load,tank:'b'}]},[tank],0),/Allocate/)
  assert.equal(manual(tank,{mm:'21'},0),undefined)
  assert.equal(manual({...tank,curve:null},{mm:'21',litres:'354'},0),undefined)
  assert.equal(manual({...tank,curve:null},{mm:'21',litres:''},0),undefined)
})
test('two compartments for the same tank use one opening, one closing and signed differences',()=>{
  const receipts=startReadings(form,[tank],0)
  assert.equal(receipts.length,1)
  const r=receipts[0]
  assert.equal(r.expected,100)
  assert.equal(r.manualBefore.litres,100)
  assert.equal(compare(r),undefined)
  const after={mm:15.5,litres:195,at:20}
  assert.deepEqual(compare({...r,after},manual(tank,{mm:'15'},20)),
    {dip:100,atg:102,variance:0,percent:0,difference:-2,vsNote:2,closingMm:-0.5,closingLitres:5})
})
test('ATG capture rejects missing, offline, old, mismatched or still filling probes',()=>{
  const now=Date.now(),valid={Status:'OK',Probe:1,ProductHeight:0,ProductVolume:0,FuelGradeName:'Diesel'}
  const read=(patch,at=now)=>gauge({status:{...valid,...patch},at},tank,now)
  assert.equal(read({}).litres,0)
  assert.equal(read({ProductVolume:null,ProductVolumeFloat:1.25}).litres,125)
  assert.equal(read({},now-31000),undefined)
  for(const patch of [{Probe:2},{Status:'Offline'},{ProductHeight:null},{ProductVolume:-1},{ProductVolume:3000},
    {FuelGradeName:'Unleaded'},{DateTime:new Date(now-40000).toISOString()},{InTankDeliveryDetected:true}]){
    assert.equal(read(patch),undefined)
  }
})
test('settled deliveries account for sales, transfers and variance without changing chart version',()=>{
 const r={tank,before:{litres:10000},manualBefore:{litres:10000},expected:18000,after:{mm:30,litres:27750},sold:200}
 const end={mm:30,litres:27750}
 const result=compare(r,end)
 assert.equal(result.dip,17950)
 assert.equal(result.variance,-50)
 assert.equal(result.percent,-0.28)
 assert.equal(compare({...r,movement:100},end).dip,17850)
 assert.equal(manual(tank,{mm:'10',version:2},0),undefined)
 assert.throws(()=>policy.finishReceipt({...r,readyAt:100},{mm:'15'},50,'Checked'),/settling/)
})
