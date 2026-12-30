const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {buildSync}=require('esbuild')
const project=buildSync({
  stdin:{contents:"export * from './chartBook';export * from './chartFiles';export * from './ledger'",resolveDir:__dirname},
  bundle:true,write:false,platform:'node',external:['@e965/xlsx'],alias:{'@':path.resolve(__dirname,'../..')}
})
const mod={exports:{}}
new Function('module','require',project.outputFiles[0].text)(mod,require)
const {initialBook,recordEntry,cashKeys,directory,overview,position,displayBalance,importLines,storageKey,loadBook,saveBook,validate}=mod.exports
const headings=['Code','Account Name','Type','Account Group','Status']
const cash=['1080','Petty Cash','Asset','Cash & Bank','Active']
const day='2026-12-25',prior='2026-12-24'
const entry={date:day,memo:'Test',author:'Test operator'}
const summary=book=>overview(book.entries,{from:day,to:day},prior,directory(book),cashKeys(book))

test('opening entries, custom cash accounts, earnings and expenses balance exactly',()=>{
  let book=importLines(initialBook(),[headings,cash,['4300','Equipment hire','Income','Other Income','Active'],['5100','Stationery','Expense','Operating Expenses','Active']])
  const [till,income,cost]=book.lines.slice(-3).map(a=>a.id)
  book=recordEntry(book,{...entry,date:prior,initial:till,debit:till,credit:'opening'},'100.00',day)
  book=recordEntry(book,{...entry,debit:till,credit:income},'19.50',day)
  book=recordEntry(book,{...entry,debit:cost,credit:till},'12.30',day)
  book=recordEntry(book,{...entry,debit:'stock',credit:'suppliers'},'38',day)
  const data=summary(book)
  assert.equal(data.opening[till],10000)
  assert.equal(data.bank,10720)
  assert.equal(data.sales,0)
  assert.equal(data.income,1950)
  assert.equal(data.profit,720)
  assert.equal(displayBalance('Liability',data.closing.suppliers),-3800)
  assert.equal(displayBalance('Expense',data.closing[cost]),-1230)
  assert.deepEqual(position(data),{assets:14520,liabilities:3800,equity:10720,net:10720})
  assert.equal(Object.values(data.closing).reduce((n,v)=>n+v,0),0)
})
test('no duplicate opening entries, inactive postings, same-sided journals or fractional cents',()=>{
  const debit={...entry,debit:'till',credit:'opening',initial:'till'}
  const book=recordEntry(initialBook(),debit,'0.01',day)
  assert.throws(()=>recordEntry(book,debit,'1',day),/already exists/)
  assert.throws(()=>recordEntry(book,{...entry,debit:'bank',credit:'bank'},'5',day),/different/)
  assert.throws(()=>recordEntry(book,{...entry,debit:'bank',credit:'till'},'1.001',day),/decimals/)
  assert.throws(()=>recordEntry(book,{...entry,debit:'bank',credit:'till',date:'2026-12-31'},'5',day),/date/)
  const disabled=importLines(book,[headings,[...cash.slice(0,4),'Inactive']])
  assert.throws(()=>recordEntry(disabled,{...entry,debit:disabled.lines.at(-1).id,credit:'till'},'5',day),/active/)
})
test('imports are atomic, require a matching group and protect linked account identities',()=>{
  const book=initialBook()
  const length=book.lines.length
  assert.throws(()=>importLines(book,[headings,cash,cash]),/Duplicate/)
  assert.throws(()=>importLines(book,[headings,['012','Fuel','Income','Current Assets','Active']]),/matching/)
  assert.throws(()=>importLines(book,[headings,['1010','Cash','Asset','Current Assets','Active']]),/Duplicate/)
  assert.equal(book.lines.length,length)
  book.lines[0].active=false
  assert.throws(()=>validate(book),/Linked/)
})
test('device storage separates stations and rejects stale edits',()=>{
  const raw=new Map()
  global.localStorage={getItem:k=>raw.get(k)??null,setItem:(k,v)=>raw.set(k,v)}
  const key=storageKey('server','company','north')
  const book=importLines(loadBook(key),[headings,cash])
  saveBook(key,book)
  assert.equal(loadBook(key).lines.at(-1).name,cash[1])
  assert.throws(()=>saveBook(key,book),/changed/)
  assert.equal(loadBook(storageKey('server','company','south')).lines.length,initialBook().lines.length)
})
