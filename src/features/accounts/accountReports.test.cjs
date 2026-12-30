const {test}=require('node:test')
const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const path=require('node:path')
const bundle=buildSync({
  stdin:{contents:"export * from './accountReports';export * from './ledger';export * from './chartBook';export * from '../demo/accounting'",resolveDir:__dirname},
  bundle:true,write:false,platform:'node',alias:{'@':path.resolve(__dirname,'../..')}
})
const mod={exports:{}}
new Function('module','require',bundle.outputFiles[0].text)(mod,require)
const {salesTrend,statements,taxStatement,trialBalance,overview,postings,position,initialBook,directory,cashKeys,practiceHistory}=mod.exports
const period={from:'2026-12-01',to:'2026-12-30'}
const day=period.to
const journal={payments:[],refunds:[]}
const posting=(debit,credit,value,date=day)=>({debit,credit,value,date,memo:'Test',ref:debit+credit})
const read=(rows,book=initialBook())=>overview(rows,period,'2026-11-01',directory(book),cashKeys(book))
const values=statement=>statement.figures.map(f=>f.value)

test('profit, cumulative sales, refunds and the previous period agree with the ledger',()=>{
  const book=initialBook()
  book.lines.push({id:'custom:cost',code:'5100',name:'Fuel cost',type:'Expense',group:'Cost of Sales',active:true})
  const data=read([posting('till','sales',500,'2026-11-30'),posting('card','sales',10000,period.from),
    posting('sales','card',400),posting('custom:cost','stock',3000),posting('expenses','bank',1700)],book)
  assert.deepEqual(values(statements(data,book).profit),[9600,-3000,6600,-1700,0,4900])
  const trend=salesTrend(data,period)
  assert.equal(trend.length,7)
  assert.equal(trend[0].sales,10000)
  assert.equal(trend.at(-1).sales,data.sales)
  assert.equal(trend.at(-1).profit,data.profit)
  assert.equal(data.priorIncome,500)
  assert.equal(salesTrend(read([]),{from:day,to:day}).length,1)
})
test('cash flow excludes internal transfers and reconciles to closing cash and bank',()=>{
  const book=initialBook()
  book.lines.push({id:'custom:vehicle',code:'1400',name:'Vehicle',type:'Asset',group:'Fixed Assets',active:true},
    {id:'custom:loan',code:'2250',name:'Loan',type:'Liability',group:'Long-term Liabilities',active:true})
  const data=read([posting('bank','opening',1000),posting('bank','custom:loan',5000),posting('custom:vehicle','bank',2400),
    posting('till','sales',600),posting('bank','till',400)],book)
  const {cashFlow,initial,cashStart}=statements(data,book)
  assert.deepEqual(values(cashFlow),[600,-2400,5000,3200])
  assert.equal(cashStart+initial+3200,data.bank)
  const trial=trialBalance(data)
  assert.equal(trial.reduce((n,r)=>n+r.dr-r.cr,0),0)
  assert.equal(trial.reduce((n,r)=>n+r.debit-r.credit,0),0)
  assert.equal(position(data).equity,position(data).net)
})
test('VAT counts matched sales once and cancels only the remaining tax after a return',()=>{
  const events=[
    {id:'I',kind:'invoice',parent:'GRN',date:day+'T09:00:00',amount:11600,vat:1600},
    {id:'R',kind:'return',parent:'GRN',date:day+'T10:00:00',amount:2900,vat:400}
  ]
  const invoices=[{date:day,ref:'S',type:'Invoice',taxable:100,vat:16},
    {date:day,ref:'C',type:'Credit note',taxable:10,vat:1.60}]
  const sales={payments:['S','P'].map(ref=>({ref,date:day,status:'Completed',vat:{taxable:1160,amount:160}})),refunds:[]}
  const compute=()=>taxStatement(read(postings({entries:[],journal,expenses:[],events:[...events].reverse()})),period,invoices,sales,false)
  assert.deepEqual(values(compute().vat),[10000,1600,-1200,400])
  events.push({id:'X',kind:'invoiceCancelled',parent:'I',date:day+'T11:00:00'})
  assert.deepEqual(values(compute().vat),[10000,1600,0,1600])
  assert.equal(taxStatement(read([posting('till','sales',1200)]),period,[],journal,false).vat.figures.at(-1).value,null)
  assert.equal(taxStatement(read([]),period,invoices,journal,true).vat.figures.at(-1).value,null)
})
test('new practice history has both comparison periods and document tax totals',()=>{
  const data=read(practiceHistory('2026-12-30T10:00:00'))
  assert.ok(data.priorIncome>0&&data.sales>0)
  const [taxable,output,input,net]=values(taxStatement(data,period,[],journal,false).vat)
  assert.equal(taxable+output,data.sales)
  assert.ok(output>0&&input<0)
  assert.equal(net,output+input)
})
