const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {supportStore}=require('../electron/support.cjs')
test('site profiles preserve the old address, isolate changes, enforce support tickets and persist defaults',async t=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'site-test-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const store=supportStore(dir)
 store.address('first.test')
 const pass='example-support-key'
 await store.setup('',pass)
 const config=store.sites()
 config.list[0].name='First'
 config.list.push({id:'new',address:'second.test/api/',name:'Second'})
 config.defaultId='new'
 assert.equal(store.manage(config,'bad','primary'),false)
 const {key}=await store.unlock(pass)
 for(const address of ['https://first.test/api','https://user:password@other.test','ftp://other.test','https://host.test?a=1']){
  assert.equal(store.manage({...config,list:[config.list[0],{...config.list[1],address}]},key,'primary'),false)
 }
 assert.equal(store.manage(config,key,'primary'),true)
 assert.equal(store.manage(config,key,'primary'),false)
 const saved=supportStore(dir).sites()
 assert.equal(saved.list[0].address,'first.test')
 assert.equal(saved.list[1].address,'https://second.test')
 assert.equal(saved.defaultId,saved.list[1].id)
 const second=(await store.unlock(pass)).key
 saved.list[1].address='third.test'
 assert.equal(store.manage(saved,second,saved.defaultId),false)
 assert.equal(store.manage(saved,second,'primary'),true)
 assert.notEqual(store.sites().defaultId,saved.defaultId)
 assert.equal(store.address(),'first.test')
})
function dashboard(fetch){
 const code=require('esbuild').buildSync({entryPoints:['src/features/sites/overview.ts'],alias:{'@':path.resolve('src')},
   bundle:true,write:false,platform:'node',format:'cjs',define:{'import.meta.env':'{}'}})
 const mod={exports:{}}
 new Function('module','require','fetch',code.outputFiles[0].text)(mod,require,fetch)
 return mod.exports
}
test('office verifies each site and keeps credentials separate from other sites',async()=>{
 const site={name:'A',id:'a',address:'https://a.test'}
 let station='a',grants=['reports.view','shifts.close','shifts.view','tanks.levels']
 const calls=[]
 const {connect,overview,combined}=dashboard(async (url,options)=>{
   calls.push([url,options])
   const route=url.slice(18)
   const data={
    '/auth/login':{token:'A-only',user:{station_id:'a',company_id:'org'}},
    '/auth/me':{user:{station_id:station,company_id:'org'}},
    '/access/me':{stations:[{id:'a',name:'Site A'}],grants},
    '/handover':{shift:{id:'one'},unpaid:1,total:0,ticketSales:{total:20,transactions:1,outstanding:20}},
    '/handover/region':{station:'a',currency:{code:'ZMW'}},
    '/shifts/one/pts-sales':{transactions:[{amount:20,volume:2}]}
   }[route]
   return data?Response.json(data):new Response(null,{status:503})
 })
 const c=await connect(site,'staff','dummy')
 const row=await overview(c)
 assert.equal(row.sales,20)
 assert.equal(row.litres,2)
 assert.equal(row.tanks,undefined)
 assert.equal(row.pumps,undefined)
 assert.equal(calls[0][1].headers.Authorization,undefined)
 for(const [url,options] of calls.slice(1)){
   assert.ok(url.startsWith('https://a.test/api/'))
   assert.equal(options.headers.Authorization,'Bearer A-only')
   assert.equal(options.redirect,'error')
   assert.equal(options.method,'GET')
   assert.equal(options.body,undefined)
 }
 assert.equal(calls.some(([url])=>url.endsWith('/pts/pumps')),false)
 const totals=combined([row,row,{...row,identity:'b',currency:'USD',sales:5}])
 assert.equal(totals.duplicates,1)
 assert.equal(totals.amounts.get('ZMW'),20)
 assert.equal(totals.amounts.get('USD'),5)
 station='b'
 await assert.rejects(overview(c),/access required/)
 station='a';grants=[]
 await assert.rejects(overview(c),/access required/)
})
