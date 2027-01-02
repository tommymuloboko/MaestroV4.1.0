const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const code=fs.readFileSync(path.join(__dirname,'handover.cjs'),'utf8')
const target={}
let live
const nozzles={exports:{}}
new Function('require','module',fs.readFileSync(path.join(__dirname,'nozzles.cjs'),'utf8'))(()=>({}),nozzles)
const dependencies={
  './nozzles.cjs':{stationPumps:nozzles.exports.stationPumps,checkStation(){if(live)return {pumps:live};throw Object.assign(Error(),{status:503})}},
  './calibration-engine.cjs':{closing:()=>({manualDip:10})},
  './calibration.cjs':{tanks:async()=>[{id:'t',number:1,grade:'Fuel',capacity:100,initial:10}],calibrated:x=>x}
}
new Function('require','module',code)(name=>dependencies[name]??require(name),target)
const shift={id:'old',start_datetime:new Date(0),opening_tanks:{t:{litres:50}}}
function fixture(id,grants=['shifts.close'],table=[]){
 let saved, fingerprint='first'
 const db={transaction:fn=>fn({async query(sql,args){
   if(sql.includes('FROM shifts s LEFT'))return {rows:[shift]}
   if(sql.includes('FROM pumps'))return {rows:table}
   if(sql.includes('fingerprint'))return {rows:[{unpaid:1,transactions:2,total:90,outstanding:60,numbers:[3],fingerprint}]}
   if(sql.includes('LEFT JOIN LATERAL'))return {rows:[{amount:60},{amount:30}]}
   if(sql.includes('FROM pts_sales'))return {rows:[{total:90,transactions:2,currencies:1,pending:0}]}
   if(sql.includes('maestro_pos_carts'))return {rows:[{held:0,carts:0}]}
   if(sql.includes('SELECT now()'))return {rows:[{at:new Date()}]}
   if(sql.includes('INSERT INTO shifts'))return {rows:[{id:'new'}]}
   if(sql.includes('INSERT INTO maestro_handovers'))saved=args[2]
   else if(!/^(SET TRANSACTION|UPDATE shifts|SELECT fuel_grade_name)/.test(sql))throw Error(sql)
   return {rows:[]}
 }})}
 const actor={role:{id,grants},id:'user'}
 return {read:()=>target.exports.handle(db,actor,'/handover',{}),
   close:b=>target.exports.handle(db,actor,'/handover/close',b),
   saved:()=>saved,change:()=>{fingerprint='changed'}}
}
test('authorised shift closer confirms unpaid sales once and carries pump totals into handover',async()=>{
 const f=fixture('supervisor')
 const s=await f.read()
 assert.equal(s.pumps[0].number,3)
 const input={id:'old',version:s.version,totals:{'pts-3':100},sources:{'pts-3':'Electronic'},
   readings:{t:{dip:10,water:0,time:new Date(),source:'Manual',remarks:''}}}
 await assert.rejects(f.close(input),/Review the unpaid/)
 input.attendantCashup=true
 f.change()
 await assert.rejects(f.close(input),/Refresh/)
 input.version=(await f.read()).version
 await f.close(input)
 assert.equal(f.saved().total,90)
 assert.equal(f.saved().ticketSales.outstanding,60)
 assert.equal(f.saved().unpaid,1)
 assert.equal(f.saved().attendantCashup,true)
 assert.equal(f.saved().pumps[0].total,100)
 assert.equal(f.saved().pumps[0].source,'Electronic')
})
test('manual pump totals retain source and require valid litres and precision',async()=>{
 const f=fixture('supervisor')
 const s=await f.read()
 assert.equal(s.manualPumpTotals,true)
 const input={id:'old',version:s.version,attendantCashup:true,sources:{'pts-3':'Manual'},
   readings:{t:{dip:10,water:0,time:new Date(),source:'Manual',remarks:''}}}
 for(const total of [undefined,null,'100',-1,NaN,Infinity,100.1234,1e12]){
   await assert.rejects(f.close({...input,totals:{'pts-3':total}}),/Check/)
 }
 input.totals={'pts-3':1234.567}
 await assert.rejects(f.close({...input,sources:{'pts-3':'Other'}}),/source/)
 assert.equal(f.saved(),undefined)
 await f.close(input)
 assert.equal(f.saved().pumps[0].source,'Manual')
 assert.equal(f.saved().pumps[0].total,1234.567)
})
test('users without close permission cannot override',async()=>{
 for(const f of [fixture('cashier',[]),fixture('manager',['shifts.reconcile'])]){
   assert.equal((await f.read()).ticketSales,undefined)
   await assert.rejects(f.close({attendantCashup:true}),/Review the unpaid/)
 }
})
test('pumps come from the database and the PTS-2 without registration',async t=>{
 t.after(()=>{live=undefined})
 const list=async f=>{const s=await f.read();return [s.pumps.map(p=>p.id),s.inferredPumps]}
 assert.deepEqual(await list(fixture('supervisor')),[['pts-3'],true])
 live=[2,1]
 // Pump 3 sold in this shift, so it stays even if the controller has not shown it since a restart.
 assert.deepEqual(await list(fixture('supervisor')),[['pts-1','pts-2','pts-3'],false])
 const table=[{id:'a',number:1,is_active:true},{id:'b',number:2,is_active:false}]
 live=[1,2,3]
 assert.deepEqual(await list(fixture('supervisor',undefined,table)),[['a','pts-3'],false])
})
