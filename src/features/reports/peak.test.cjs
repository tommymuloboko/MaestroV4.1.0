const {test}=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
const path=require('node:path')
function load(file,imports={}){
 const source=fs.readFileSync(path.join(__dirname,file+'.ts'),'utf8')
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
 const out={}
 new Function('exports','require',outputText)(out,id=>imports[id])
 return out
}
test('peak controls use the same completed tickets for both breakdowns in Zambia time',async()=>{
 const records=[
  {date_time:'2025-12-31T22:30:00Z'},
  {date_time:'2026-01-01T00:15:00'},
  {date_time:'2026-01-02T18:00:00'},
  {date_time:'2026-01-02T18:10:00',is_voided:true},
  {date_time:'2026-01-02T10:10:00',status:'Dispensing'},
  {date_time:'2026-01-03T00:00:00'}
 ]
 const {askStation}=load('askStation',{
  '@/config/stationDefaults':{defaultCurrency:{symbol:'K',code:'ZMW'}},
  './questions':load('questions'),'./liveRows':load('liveRows'),
  './api/ptsLiveReports.api':{getPtsLiveTransactions:async range=>{
   assert.deepEqual(range,{from:'2026-01-01T00:00:00',to:'2026-01-02T23:59:59'})
   return {success:true,count:records.length,transactions:records}
  }}
 })
 const q='What is the peak hour for this station?'
 const result=await askStation(q,'sample',{from:'2026-01-01',to:'2026-01-02'})
 assert.equal(result.total,'3')
 assert.equal(result.rows[0].label,'00:00–01:00')
 assert.equal(result.rows[0].value,2)
 assert.deepEqual(result.daily,[{label:'2026-01-01',value:2},{label:'2026-01-02',value:1}])
 await assert.rejects(askStation(q,'sample',{from:'2026-01-02',to:'2026-01-01'}),/Invalid report dates/)
})
