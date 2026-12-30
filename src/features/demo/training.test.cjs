const assert=require('node:assert/strict')
const {test}=require('node:test')
const path=require('node:path')
const fs=require('node:fs')
const ts=require('typescript')
function load(file,imports={}){
 const source=fs.readFileSync(path.join(__dirname,file+'.ts'),'utf8')
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
 const out={}
 new Function('exports','require',outputText)(out,key=>{
  assert.ok(Object.hasOwn(imports,key),'Unexpected training dependency '+key)
  return imports[key]
 })
 return out
}
const settings=load('../../config/stationDefaults',{'../../server/access/countryProfiles.json':{default:require('../../../server/access/countryProfiles.json')}})
const demo=load('training',{'@/config/stationDefaults':settings,'../inventory/vat':load('../inventory/vat')})
const start=Date.parse('2026-10-12T09:00:00Z')
const now=new Date(start).toISOString()
function payment(d,lines,id='test'){
 return {id,action:'Sale',time:now,shift:d.shifts[0].id,cashier:'Training',lines:structuredClone(lines),
  value:0,discount:0,reason:'',parts:[{method:'Cash',value:demo.total(lines),ref:''}]}
}
test('fresh training stations have independent staff, tanks, shop and settled and unpaid tickets',()=>{
 const d=demo.createStation(start),second=demo.createStation(start)
 assert.deepEqual(d,second)
 assert.equal(demo.pumpsFor(d).length,6)
 assert.equal(d.staff.length,8)
 assert.equal(d.stock.length,12)
 assert.equal(demo.pending(d).length,6)
 assert.equal(demo.totals(d).sales.length,12)
 assert.equal(demo.totals(d).income,445640)
 d.stock[0].stock=0
 assert.notDeepEqual(d.stock,second.stock)
})
test('RFID to fuel to mixed sale changes stock once, retains VAT and rejects double collection',()=>{
 const d=demo.createStation(start)
 const employee={name:'Trainee',username:'trainee',role:'attendant',active:true,stations:[demo.station]}
 const card={source:'scan',number:demo.nextScan(d)}
 demo.addStaff(d,employee,card)
 const person=d.staff.at(-1).attendantId
 assert.equal(d.people.find(p=>p.id===person).tag_number,card.number)
 assert.throws(()=>demo.addStaff(d,{...employee,username:'other'},card))
 const before=d.tanks.Diesel
 const fuel=demo.dispense(d,1,person,10,now)
 assert.equal(fuel.price,38180)
 assert.equal(fuel.attendant,'Trainee')
 assert.equal(d.tanks.Diesel,before-10)
 const stock=d.stock[0].stock
 const sale=payment(d,[fuel,{...d.stock[0],qty:2}])
 sale.parts=[{method:'Card',ref:'placeholder',value:38180},{method:'Cash',ref:'',value:2000}]
 const cash=demo.totals(d).cash
 const receipt=demo.checkout(d,sale)
 assert.equal(receipt.parts[0].ref,'TRAINING')
 assert.equal(receipt.vat.amount,Math.round(40180*16/116))
 assert.equal(demo.totals(d).cash,cash+2000)
 assert.equal(demo.checkout(d,sale).id,receipt.id)
 assert.throws(()=>demo.checkout(d,{...sale,id:'duplicate'}))
 assert.equal(d.stock[0].stock,stock-2)
 assert.equal(demo.pending(d).length,6)
})
test('held sales and open fuel block closing, historical reports survive shift change',()=>{
 const d=demo.createStation(start)
 assert.throws(()=>demo.closeShift(d,0,now))
 const fuel=demo.pending(d)
 demo.checkout(d,{...payment(d,fuel,'hold'),action:'Hold',parts:[]})
 assert.throws(()=>demo.checkout(d,payment(d,fuel)))
 demo.checkout(d,{...payment(d,[],'recall'),action:'Recall',held:'hold',parts:[]})
 demo.checkout(d,payment(d,fuel))
 const shift=d.shifts[0],expected=demo.totals(d)
 demo.closeShift(d,expected.cash,now)
 assert.throws(()=>demo.checkout(d,payment(d,[d.stock[0]])))
 assert.throws(()=>demo.dispense(d,2,d.people[0].id,2,now))
 demo.openShift(d,now)
 assert.equal(demo.totals(d).income,0)
 assert.equal(demo.totals(d,shift).income,expected.income)
})
test('unavailable stock, short tenders and excessive withdrawals leave training records unchanged',()=>{
 const d=demo.createStation(start),before=structuredClone(d)
 assert.throws(()=>demo.checkout(d,payment(d,[{...d.stock[0],qty:999}])))
 assert.throws(()=>demo.checkout(d,{...payment(d,[d.stock[1]]),parts:[]}))
 assert.throws(()=>demo.checkout(d,{...payment(d,[]),action:'Pay Out',value:1e8,parts:[]}))
 assert.deepEqual(d,before)
})
