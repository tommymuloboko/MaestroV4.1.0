const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')

const source=fs.readFileSync(path.join(__dirname,'register.ts'),'utf8')
const vat={}
new Function('exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../inventory/vat.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(vat)
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
function fixture(){
 const storage=new Map(),out={}
 const shift={id:'A',station_id:'S',status:'open',start_datetime:'2025-01-01T00:00:00Z'}
 const missing=Object.assign(Error('Missing'),{statusCode:404})
 const api={get:async()=>{throw missing},post:async()=>assert.fail('Unexpected station write')}
 const imports={
  '../../inventory/vat':vat,
  '@/lib/api/client':{api},
  '@/lib/api/errors':{ApiError:{isNotFound:e=>e.statusCode===404}},
  '@/features/shifts/api/stationShifts.api':{getStationShifts:async()=>[shift]},
  '@/features/reports/api/ptsLiveReports.api':{getPtsLiveTransactions:async()=>({
   success:true,count:2,transactions:[false,true].map((is_paid,i)=>({
    is_paid,date_time:'2025-01-01T01:00:00Z',amount:50,pump:1,volume:2,transaction_no:i+1
   }))
  })},
  '@/features/reports/liveRows':{catStamp:t=>String(t),catTime:Date.parse},
  '@/features/dayEnd/lock':{assertOpenDay:()=>{}},
  '@/lib/utils/dayKey':{getLocalDayKey:()=>''}
 }
 const localStorage={getItem:key=>storage.get(key)??null,setItem:(k,v)=>storage.set(k,v)}
 new Function('exports','require','localStorage','navigator',outputText)(out,name=>imports[name],localStorage,{locks:{request:(_k,fn)=>fn()}})
 const read=()=>out.register('S','host/company/S',true)
 return {...out,read,shift,storage,api,missing}
}
function entry(id,action,extra={}){
 return {id,action,shift:'A',cashier:'Test',time:'2025-01-01T01:00:00Z',lines:[],parts:[],discount:0,value:0,reason:'Test',...extra}
}

test('checkout retry reads the updated station register and only settles server tickets',async()=>{
 const {read,commit,api,shift}=fixture()
 const draft=await read()
 assert.equal(draft.checkoutMissing,true)
 assert.equal(draft.readonlyMode,true)
 await assert.rejects(commit(entry('draft','Sale',{lines:draft.unpaid}),'S',draft.device),/station cashier/)
 api.get=async()=>({error:'no register'})
 await assert.rejects(read(),/Invalid station checkout/)
 const fuel={...draft.unpaid[0],id:'station-ticket'}
 api.get=async(path,options)=>{
   assert.equal(path,'/handover/pos')
   assert.equal(options.cache,'no-store')
   return {shift,stock:[],unpaid:[fuel],paid:[],events:[]}
 }
 const live=await read()
 assert.equal(live.checkoutMissing,undefined)
 assert.equal(live.readonlyMode,undefined)
 assert.equal(live.device,undefined)
 api.post=async(path,body)=>{
   assert.equal(path,'/handover/pos/sell')
   assert.equal(body.lines[0].id,fuel.id)
   return body
 }
 const sale=entry('sale','Sale',{lines:live.unpaid,parts:[{method:'Cash',value:fuel.price,ref:''}]})
 assert.equal((await commit(sale,'S',live.device)).e.id,'sale')
})

test('device drafts can be held, recalled and voided without settling report tickets',async()=>{
 const {read,commit,heldSales,register}=fixture()
 const {device,unpaid,paid}=await read()
 assert.ok(device)
 assert.equal(unpaid.length,1)
 assert.equal(paid.length,1)
 const post=e=>commit(e,'S',device)
 await post(entry('1','Hold',{lines:unpaid}))
 assert.equal(heldSales((await read()).events).length,1)
 assert.equal((await register('S','other/company/S',true)).events.length,0)
 await assert.rejects(post(entry('2','Hold',{lines:unpaid})),/already on hold/)
 await post(entry('3','Recall',{held:'1'}))
 await assert.rejects(post(entry('4','Recall',{held:'1'})),/Already recalled/)
 await post(entry('5','Void'))
 await post(entry('6','No Sale'))
 await assert.rejects(post(entry('7','Sale',{lines:unpaid})),/station cashier/)
 const result=await read()
 assert.equal(heldSales(result.events).length,0)
 assert.deepEqual(result.unpaid,unpaid)
})

test('a device can hold mixed drafts without charging fuel or deducting stock',async()=>{
 const {register,commit,heldSales,api,shift}=fixture()
 const item={id:'water',name:'Water',price:500,shop:true,stock:4,qty:1}
 const load=()=>register('S','host/company/S',true,()=>[item])
 const {device,unpaid,stock}=await load()
 assert.deepEqual(stock,[item])
 const lines=[...unpaid,...stock]
 await commit(entry('mixed','Hold',{lines}),'S',device)
 const state=await load()
 assert.deepEqual(heldSales(state.events)[0].lines,JSON.parse(JSON.stringify(lines)))
 assert.deepEqual(state.unpaid,unpaid)
 assert.equal(state.stock[0].stock,4)
 await assert.rejects(commit(entry('charge','Sale',{lines}),'S',device),/station cashier/)
 await assert.rejects(commit(entry('over','Hold',{lines:[{...item,qty:5}]}),'S',device),/draft items/)
 await commit(entry('resume','Recall',{held:'mixed'}),'S',device)
 assert.equal(heldSales((await load()).events).length,0)
 const broken=await register('S','host/company/S',true,()=>{throw Error('Cannot read inventory')})
 assert.deepEqual(broken.unpaid,unpaid)
 assert.equal(broken.shopError,'Cannot read inventory')
 api.get=async()=>({shift,stock:[],unpaid:[],paid:[],events:[]})
 assert.deepEqual((await load()).stock,[])
})

test('device cash movements are shift-bound, validated and recorded once in cash reports',async()=>{
 const {read,commit,storage,shift}=fixture()
 const {device}=await read()
 const post=e=>commit(e,'S',device)
 for(const action of ['Pay In','Pay Out','Safe Drop']){
  const e=entry(action,action,{value:1234})
  await post(e)
  await post(e)
 }
 const {movements}=JSON.parse(storage.get('maestro_report_cash_S_A'))
 assert.deepEqual(movements.map(m=>m.kind),['Received','Withdrawn','Safe drop'])
 assert.ok(movements.every(m=>m.amount===12.34))
 await assert.rejects(post(entry('4','Pay In')),/amount/)
 await assert.rejects(post(entry('5','No Sale',{reason:''})),/reason/)
 shift.status='closed'
 await assert.rejects(post(entry('6','Pay Out',{value:100})),/Shift changed/)
 assert.equal((await read()).device,undefined)
})

test('live routes retain priority and outages and denied requests cannot activate local writes',async()=>{
 const {register,read,api,missing,shift,commit}=fixture()
 assert.equal((await register('S','host/company/S',false)).device,undefined)
 const {device}=await read()
 for(const statusCode of [401,403,500,undefined]){
  api.get=async()=>{throw Object.assign(Error('Offline'),{statusCode})}
  await assert.rejects(read(),/Offline/)
 }
 api.get=async()=>({shift,events:[],stock:[],unpaid:[],paid:[]})
 assert.equal((await read()).device,undefined)
 api.post=async(path,body)=>{assert.equal(path,'/handover/pos/cash');return body}
 await commit(entry('1','Pay In',{value:100}),'S')
 api.get=async()=>{throw missing}
 assert.equal((await read()).device,undefined)
 await assert.rejects(commit(entry('2','No Sale'),'S',device),/Station checkout/)
})

test('cart prices already include VAT for both fuel tickets and shop items',()=>{
 const {cartVat,gross}=fixture()
 const region={registered:true,taxFuel:true,vatRate:16}
 for(const line of [{name:'Diesel',qty:1,price:11600},{id:'A',shop:true,qty:2,price:5800}]){
  const total=gross([line])
  const vat=cartVat([line],0,region)
  assert.equal(total,11600)
  assert.equal(vat.amount,1600)
  assert.equal(total-vat.amount,10000)
 }
})

test('station VAT respects registration, fuel treatment and item exclusions after discounts',()=>{
 const {cartVat}=fixture()
 const region={registered:true,taxFuel:true,vatRate:17.5}
 const lines=[{name:'Diesel',qty:1,price:11750},{id:'A',shop:true,qty:1,price:11750},{id:'B',shop:true,qty:1,price:11750}]
 assert.deepEqual(cartVat(lines,2350,region,['shop:B']),{rate:17.5,taxable:22325,amount:3325})
 assert.deepEqual(cartVat(lines,2350,{...region,taxFuel:false},['shop:B']),{rate:17.5,taxable:10575,amount:1575})
 assert.deepEqual(cartVat(lines,2350,region,['shop:B','fuel:Diesel']),{rate:17.5,taxable:10575,amount:1575})
 assert.deepEqual(cartVat(lines,0,{...region,registered:false}),{rate:0,taxable:0,amount:0})
})
