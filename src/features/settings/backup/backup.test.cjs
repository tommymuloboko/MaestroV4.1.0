const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {buildSync}=require('esbuild')
const result=buildSync({stdin:{contents:"export * from './archive';export * from './migration';export * from './records';export {emptyBook} from '../../inventory/stockroom'",resolveDir:__dirname},
  alias:{'@':path.resolve(__dirname,'../../..')},bundle:true,platform:'node',write:false})
const mod={exports:{}}
new Function('module',result.outputFiles[0].text)(mod)
const {seal,unseal,collect,scan,olderExport,preview,commit,deposits,inventory,lockKey,emptyBook}=mod.exports
const scope={company:'company',server:'http://localhost/api',station:'s1',demo:false}
const expense='maestro_station_expenses_s1'
const row={reference:'EXP-1672555555111',description:'Pump repair',date:'2026-04-02',category:'Maintenance',amount:50}
const snapshot=data=>({scope,data})
const json=JSON.stringify
function storage(data={}) {
  const values=new Map(Object.entries(data))
  return {
    get length(){return values.size},key:i=>[...values.keys()][i],
    getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)
  }
}
test('encrypted archive round trip rejects incorrect passwords, truncated and changed files',async()=>{
  const input=snapshot({[expense]:json([row])})
  const password='maestro test backup'
  const blob=await seal(input,password)
  assert.ok(!(await blob.text()).includes(row.description))
  assert.deepEqual(await unseal(blob,password),input)
  await assert.rejects(unseal(blob,'wrong password'))
  await assert.rejects(unseal(blob.slice(0,5),password))
  const damaged=new Uint8Array(await blob.arrayBuffer())
  damaged[damaged.length-1]^=1
  await assert.rejects(unseal(new Blob([damaged]),password))
})
test('isolates station, Demo and credentials, even in a tampered backup',()=>{
  const store=storage({maestro_user:'x',maestro_access_token:'x',maestro_station_expenses_s12:'[]',
    [inventory(scope)+':connected']:'1','practice-station':'{}',[expense]:json([row])})
  assert.deepEqual(collect(scope,store),{[expense]:json([row])})
  for(const change of [{station:'s12'},{company:'b'},{demo:true}]){
    assert.throws(()=>preview({...scope,...change},scan(scope,store),store,'restore'))
  }
  assert.throws(()=>preview(scope,snapshot({maestro_access_token:'t'}),store,'restore'))
  assert.throws(()=>olderExport(scope,'{"__proto__":1}'))
  assert.throws(()=>olderExport(scope,json({station:'s2',book:emptyBook()})))
  assert.throws(()=>olderExport(scope,json({[expense]:[{...row,amount:-1}]})))
  assert.throws(()=>olderExport(scope,json({[expense]:[row,row]})))
})
test('same-profile V4.1 inventory gains missing batches once and remains readable',()=>{
  const k='maestro_shop_inventory_s1'
  const record={products:[{sku:'AAA',name:'Oil',stock:4}],movements:[]}
  const store=storage({[k]:json(record)})
  const plan=preview(scope,scan(scope,store),store,'migrate')
  assert.equal(store.getItem(k),json(record))
  assert.equal(plan.changes.length,1)
  commit(plan,store)
  assert.deepEqual(JSON.parse(store.getItem(k)),{...record,batches:[]})
  assert.equal(preview(scope,scan(scope,store),store,'migrate').changes.length,0)
})
test('migration appends new expenses once, preserving conflicts, duplicates and closed days',()=>{
  const store=storage({[expense]:json([row,{...row,reference:'b'}]),[lockKey(scope)]:'2026-04-01'})
  const data={[expense]:[row,{...row,reference:'b',amount:9},{...row,reference:'c'},{...row,reference:'d',date:'2025-01-01'}]}
  const source=olderExport(scope,json({station:'s1',data}))
  const plan=preview(scope,source,store,'migrate')
  assert.deepEqual(plan.groups.Expenses,{add:1,same:1,replace:0,skip:2})
  commit(plan,store)
  assert.equal(JSON.parse(store.getItem(expense)).length,3)
  assert.equal(preview(scope,source,store,'migrate').changes.length,0)
  assert.throws(()=>commit(plan,store),/changed/)
})
test('bank deposits preserve unscoped and other stations on capture and restore, locks never go backwards',()=>{
  const a={station:'s1',id:'id',bank:'A',reference:'123',amount:500}
  const others=[{station:'s2',id:'id'},{}]
  const store=storage({[deposits]:json([...others,a]),[lockKey(scope)]:'2026-04-05'})
  assert.equal(collect(scope,store)[deposits],json([a]))
  const file=snapshot({[deposits]:json([{...a,amount:44}]),[lockKey(scope)]:'2026-03-21'})
  commit(preview(scope,file,store,'restore'),store)
  assert.deepEqual(JSON.parse(store.getItem(deposits)),[{...a,amount:44},...others])
  assert.equal(store.getItem(lockKey(scope)),'2026-04-05')
  assert.throws(()=>preview(scope,snapshot({[deposits]:json([{...a,station:'s2'}])}),store,'restore'))
})
test('original V4.1.0 inventory export works once, protects connected books and handles previous server address',()=>{
  const book=emptyBook()
  book.products.push({sku:'OIL',name:'Oil',category:'Shop',price:500,unit:'Each',brand:'',min:1,barcode:''})
  const file=olderExport(scope,json({station:'s1',book}))
  const invalid={...book,products:[...book.products,{...book.products[0],sku:'OTHER',barcode:'oil'}]}
  assert.throws(()=>olderExport(scope,json({station:'s1',book:invalid})))
  assert.throws(()=>olderExport(scope,json({station:'s1',book:{...book,products:[{sku:'Broken'}]}})))
  const key=inventory(scope)
  const store=storage()
  commit(preview(scope,file,store,'migrate'),store)
  assert.deepEqual(JSON.parse(store.getItem(key)),book)
  assert.equal(preview(scope,file,store,'migrate').changes.length,0)
  assert.equal(preview(scope,file,storage({[key+':connected']:'1'}),'migrate').changes.length,0)
  const previous=storage({[inventory({...scope,server:'http://old/api'})]:json(book)})
  commit(preview(scope,scan(scope,previous),previous,'migrate'),previous)
  assert.equal(previous.getItem(key),json(book))
})
test('interrupted writes roll back and preview detects stale changes',()=>{
  const store=storage({[expense]:'[]'})
  const key='maestro_settings_s1_printer_default'
  const plan=preview(scope,snapshot({[key]:json('printer'),[expense]:json([row])}),store,'restore')
  const save=store.setItem
  store.setItem=(k,v)=>{if(k===expense)throw Error('Quota exceeded');save(k,v)}
  assert.throws(()=>commit(plan,store),/rolled back/)
  assert.equal(store.getItem(key),null)
  assert.equal(store.getItem(expense),'[]')
  save(key,'"other"')
  assert.throws(()=>commit(plan,store),/changed/)
})
test('a recovery copy undoes a new register without deleting other station deposits or the business lock',()=>{
  const others=[{id:'other',station:'s2'}]
  const store=storage({[deposits]:json(others)})
  const data={[expense]:json([row]),[deposits]:json([{station:'s1',id:'d',bank:'A',reference:'123',amount:1}])}
  const plan=preview(scope,snapshot(data),store,'migrate')
  const backup=snapshot(collect(scope,store))
  mod.exports.markAbsent(backup,plan)
  commit(plan,store)
  assert.ok(store.getItem(expense))
  commit(preview(scope,backup,store,'restore'),store)
  assert.equal(store.getItem(expense),null)
  assert.equal(store.getItem(deposits),json(others))
  for (const key of [lockKey(scope),'maestro_access_token','maestro_station_expenses_s2',deposits]) {
    assert.throws(()=>preview(scope,{...snapshot({}),absent:[key]},store,'restore'))
  }
})
test('restoring attachments on a new computer checks shared links at the current station',async()=>{
  const bundle=await require('esbuild').build({entryPoints:[path.join(__dirname,'device.ts')],platform:'node',bundle:true,write:false,
    alias:{'@':path.resolve(__dirname,'../../..')},
    plugins:[{name:'test-storage',setup(build){
      build.onResolve({filter:/\/api\/client$|\/inventory\/requestFiles$/},args=>({path:args.path,external:true}))
    }}]})
  const id='ad58461f-3902-489e-a560-fc45a2340fc2'
  const store=storage()
  const service={exports:{}}
  let station='s1'
  const api={get:async url=>{
    assert.equal(url,'/handover/stock')
    return {station,book:{events:[{attachment:id}]}}
  }}
  new Function('module','localStorage','require',bundle.outputFiles[0].text)(service,store,
    name=>name==='@/lib/api/client'?{api}:{requestFile:async()=>undefined})
  const password='example password'
  const archive=await seal({version:1,created:new Date().toISOString(),scope:{...scope,server:'http://old/api'},
    data:{},source:'MaestroV4.1.0',missing:0,files:[{id,name:'test.pdf',type:'application/pdf',body:btoa('sample')}]},password)
  const review=await service.exports.readBackup(scope,archive,password)
  assert.equal(await review.files.get(id).text(),'sample')
  station='s2'
  await assert.rejects(service.exports.readBackup(scope,archive,password),/shared stock register/)
})
