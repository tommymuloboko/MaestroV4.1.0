const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {buildSync}=require('esbuild')
const compiled=buildSync({entryPoints:[path.join(__dirname,'expenses.ts')],bundle:true,platform:'node',write:false})
const now=new Date(2026,11,30,12)
const input={date:'2026-12-30',amount:12.75,description:'Water supply',category:'Utilities'}
function setup(){
 const mod={exports:{}},store=new Map()
 new Function('module','localStorage',compiled.outputFiles[0].text)(mod,{getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)})
 return {...mod.exports,store}
}
test('expense periods use Monday and calendar boundaries across year end',()=>{
 const {expensePeriods,expenseTotal}=setup()
 assert.deepEqual(expensePeriods('2027-01-03'),{week:'2026-12-28',month:'2027-01-01',lastMonth:'2026-12-01',year:'2027-01-01'})
 assert.equal(expensePeriods('2027-01-04').week,'2027-01-04')
 assert.equal(expenseTotal([{amount:.10},{amount:.20}]),.30)
})
test('new references and edits keep legacy entries, station, recorder and original reference',()=>{
 const {store,expenseKey,saveExpense,readExpenses}=setup()
 const old={...input,reference:'EXP-1770600000011'}
 store.set(expenseKey('A'),JSON.stringify([old,{...input,reference:'EXP-000045'}]))
 const [saved]=saveExpense('A',input,'Alex',undefined,now)
 assert.equal(saved.reference,'EXP-000046')
 const rows=saveExpense('A',{...input,amount:17},'Sam',saved,now)
 assert.equal(rows.length,3)
 assert.equal(rows[0].recordedBy,'Alex')
 assert.equal(rows[0].editedBy,'Sam')
 assert.equal(rows[0].amount,17)
 assert.equal(rows[0].reference,saved.reference)
 assert.deepEqual(rows[1],old)
 assert.deepEqual(readExpenses('B'),[])
 assert.throws(()=>saveExpense('A',input,'Alex',saved,now),/changed/)
})
test('locked original and target days, invalid dates and invalid amounts cannot change the register',()=>{
 const {store,expenseKey,saveExpense}=setup()
 const old={...input,reference:'EXP-000001',date:'2026-12-29'}
 const raw=JSON.stringify([old])
 store.set(expenseKey('A'),raw)
 store.set('maestro-locked-before-A','2026-12-30')
 assert.throws(()=>saveExpense('A',input,'Sam',old,now),/locked/)
 assert.throws(()=>saveExpense('A',old,'Sam',undefined,now),/locked/)
 for(const invalid of [{date:'2026-12-31'},{date:'2026-02-31'},{amount:0},{amount:12.333},{amount:-5},{amount:Infinity},{description:' '}]){
  assert.throws(()=>saveExpense('A',{...input,...invalid},'Sam',undefined,now))
 }
 assert.equal(store.get(expenseKey('A')),raw)
})
