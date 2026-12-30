const {test} = require('node:test')
const assert = require('node:assert/strict')
const {buildSync} = require('esbuild')
const path = require('node:path')

const compiled=buildSync({
  entryPoints:[path.join(__dirname,'ledger.ts')], alias:{'@':path.resolve(__dirname,'../..')},
  bundle:true, platform:'node',write:false
})
const mod={exports:{}}
new Function('module',compiled.outputFiles[0].text)(mod)
const {postings,overview,balance,cashMovements}=mod.exports
const day='2026-12-28'
const earlier='2026-12-27'
const later='2026-12-29'
const source=()=>({events:[],entries:[],expenses:[],journal:{payments:[],refunds:[]}})
const summary=data=>overview(postings(data),{from:day,to:day},earlier)
const sale=(ref,date,method,amount)=>({ref,date,status:'Completed',parts:[{method,amount}]})

test('completed payments, invoice references, dates and costs reconcile to cents',()=>{
  const data=source()
  data.journal.payments=[sale('P',earlier,'Card',10),sale('A',day,'Account',12.05),sale('B',day,'Mobile Money',17.16),
    {...sale('F',day,'Cash',90),status:'Failed'},sale('C',later,'Cash',90)]
  data.entries=[{ref:'A',type:'Invoice',amount:12.05,date:day},{ref:'R',type:'Receipt',amount:7,date:day},
    {ref:'CN',type:'Credit note',amount:1,date:day}]
  data.expenses=[{date:day,amount:2.01,description:'Supplies',reference:'EXP'}]
  const r=summary(data)
  assert.equal(r.sales,2821)
  assert.equal(r.profit,2620)
  assert.equal(r.methodSales.customers,1205)
  assert.equal(r.closing.customers,405)
  assert.equal(r.prior.sales,-1000)
  assert.equal(r.opening.card,1000)
  assert.equal(r.bank,3215)
  assert.equal(Object.values(r.closing).reduce((n,v)=>n+v),0)
})
test('multi-part refunds never create new sales and reverse every cent',()=>{
  const data=source()
  data.journal.payments=[{...sale('A',day),parts:[{method:'Card',amount:0.03},{method:'Cash',amount:0.01},{method:'Account',amount:0.03}]}]
  data.journal.refunds=Array.from({length:7},(_,i)=>({date:day,reference:'R'+i,original:'A',amount:0.01}))
  const r=summary(data)
  assert.equal(r.methodSales.card,3)
  assert.equal(r.sales,0)
  assert.equal(r.closing.customers,0)
  assert.equal(r.bank,0)
  data.journal.refunds.push(data.journal.refunds[0])
  assert.throws(()=>summary(data),/Invalid refund/)
})
test('supplier returns, cancellations and earlier opening balances retain posting dates',()=>{
  const data=source()
  data.events=[
    {kind:'invoice',date:earlier,invoiceDate:earlier,id:'B',parent:'G1',receiptIds:['G1','G2'],amount:12345},
    {kind:'returnDraft',date:day,amount:1000,parent:'G2'},
    {kind:'return',date:day,returnDate:day,parent:'G2',amount:345},
    {kind:'payment',date:day,paymentDate:day,id:'P',method:'Bank Transfer',parent:'B',amount:5000},
    {kind:'paymentCancelled',date:later,id:'C',parent:'P'},
    {kind:'invoiceCancelled',date:later,id:'D',parent:'B'},
  ].reverse()
  const r=summary(data)
  assert.equal(r.opening.suppliers,-12345)
  assert.equal(r.closing.suppliers,-7000)
  assert.equal(r.bank,-5000)
  assert.equal(r.expenses,0)
  assert.equal(balance(postings(data)).suppliers,0)
  assert.equal(balance(postings(data)).bank,0)
})
test('shift cash is scoped by station and safe drops do not count as expenses',()=>{
  const records=['maestro_report_cash_A_1','maestro_report_cash_B_1']
  global.localStorage={length:2,key:i=>records[i],getItem:()=>JSON.stringify({movements:[
    {kind:'Received',amount:90,time:day},{kind:'Withdrawn',amount:20,time:day},{kind:'Safe drop',amount:30,time:day}
  ]})}
  const data=source()
  data.movements=cashMovements('A')
  const r=summary(data)
  assert.equal(r.closing.till,4000)
  assert.equal(r.closing.safe,3000)
  assert.equal(r.bank,7000)
  assert.equal(r.profit,0)
})
