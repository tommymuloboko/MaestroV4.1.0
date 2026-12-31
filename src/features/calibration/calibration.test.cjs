const test=require('node:test')
const assert=require('node:assert/strict')
const x=require('@e965/xlsx')
const {File}=require('node:buffer')
const code=require('esbuild').buildSync({stdin:{resolveDir:__dirname,contents:"export * from './files';export * from './engine';export * from './reports'"},
  platform:'node',bundle:true,format:'cjs',write:false,external:['@e965/xlsx']}).outputFiles[0].text
const lib={exports:{}}
new Function('module','require',code)(lib,require)
const {parse,validate,lookup,revise,report,headings}=lib.exports
test('only a valid increasing chart supplies a suggested dip and volume',()=>{
  const {chartEndpoint}=lib.exports
  assert.deepEqual(chartEndpoint([['0','0'],['2150.5','24840.25']]),{mm:2150.5,litres:24840.25})
  for(const rows of [[],[['1','10']],[['1','9'],['2','8']],[['1','1'],['1','2']],[['0','0'],['','']]]){
    assert.equal(chartEndpoint(rows),undefined)
  }
})
const tank={id:'tank1',capacity:20000,grade:'Diesel',height:2500,versions:[]}
const chart={tankId:tank.id,capacity:tank.capacity,grade:tank.grade,curve:[[500,4650],[600,6100]],method:'Manual',units:'mm/L',company:'',reference:'',
  date:'2026-01-01',effective:'2026-01-01',tolerance:5,interpolate:true,settling:1}
test('Excel and CSV files require correct units, tank and numeric columns',async()=>{
 for(const type of ['xls','xlsx','csv']){
   const book=x.utils.book_new()
   x.utils.book_append_sheet(book,x.utils.aoa_to_sheet([headings,[500,4650,'tank1'],[600,6100]]),'Data')
   const file=new File([x.write(book,{type:'buffer',bookType:type})],'test.'+type)
   assert.deepEqual(await parse(file,tank),[['500','4650'],['600','6100']])
   await assert.rejects(parse(file,{...tank,id:'other'}),/different tank/)
 }
 await assert.rejects(parse(new File(['Dip (cm),Volume (L)\n5,6\n7,8'],'bad.csv'),tank),/headers/)
})
test('only approved range, strict units, no implicit interpolation, immutable versions',()=>{
 for(const curve of [[[500,0],[400,1]],[[1,1],[1,2]],[[1,1],[2,1]],[[-1,0],[1,1]],[[1,0],[2501,1]],[[0,0],[1,20001]],[[0,NaN],[1,1]]])
   assert.throws(()=>validate(tank,{...chart,curve}))
 assert.equal(lookup(chart,550).litres,5375)
 assert.equal(lookup(chart,600).litres,6100)
 for(const mm of [undefined,0,499,601,Infinity])assert.equal(lookup(chart,mm),undefined)
 assert.equal(lookup({...chart,interpolate:false},550),undefined)
 const save={id:tank.id,revision:0,chart}
 assert.throws(()=>revise(tank,'save',save,'Test','now','2026-01-02',()=>false),/Permission/)
 revise(tank,'save',save,'Test','now','2026-01-02',()=>true)
 revise(tank,'save',{...save,version:1,revision:1,activate:true},'Test','now','2026-01-02',()=>true)
 assert.deepEqual(tank.versions.map(v=>v.status),['Active','Superseded'])
})
test('manual capacity validates litres, preserves drafts and takes effect on authorized activation',()=>{
 const {capacityLitres,active}=lib.exports
 assert.equal(capacityLitres('25,000.5'),25000.5)
 assert.equal(capacityLitres('25000'),25000)
 const t={...tank,versions:[]}
 for(const capacity of [capacityLitres(''),capacityLitres('20,00'),0,-10,Infinity,NaN,6099]){
   assert.throws(()=>validate(t,{...chart,capacity}),/capacity/)
 }
 const proposed={...chart,capacity:25000,curve:[[0,0],[2500,24000]]}
 const change={id:t.id,chart:proposed,revision:0,registeredCapacity:20000}
 const apply=(action,body,can=()=>true)=>revise(t,action,body,'Test','now','2026-01-02',can)
 assert.throws(()=>apply('save',{...change,registeredCapacity:18000}),/capacity changed/)
 const draft=apply('save',change)
 assert.equal(draft.capacity,25000)
 const transition={id:t.id,version:draft.version,revision:1}
 apply('approve',transition)
 assert.equal(t.capacity,20000)
 assert.throws(()=>apply('activate',transition,key=>key!=='tanks.changeCapacity'),/Permission/)
 assert.equal(t.capacity,20000)
 assert.equal(active(t),undefined)
 apply('activate',transition)
 assert.equal(t.capacity,25000)
 assert.equal(active(t).capacity,25000)
 assert.equal(lookup(lib.exports.calibrated(t),2500).litres,24000)
})
test('stock report retains opening, receipt, sales, movement and signed variance',()=>{
 const data={shifts:[{id:'S-1',start_datetime:'2026-01-01',end_datetime:'2026-01-02',tanks:[{...tank,stock:10000,litres:27750,sold:200,version:1}]}],
  deliveries:[{reference:'D-1',receipts:[{tank,expected:18000,manualBefore:{litres:10000},manualAfter:{at:Date.parse('2026-01-01T12:00Z'),litres:27750},
    before:{litres:10000},after:{litres:27750},sold:200,movement:5}]}],dips:[],tanks:[tank]}
 assert.deepEqual(report(data,6,'').rows[0].slice(4,11),[10000,17945,5,200,27750,27750,0])
})
