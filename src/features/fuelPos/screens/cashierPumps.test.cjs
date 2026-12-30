const assert=require('node:assert/strict')
const test=require('node:test')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
function load(file,imports={}){
 const source=fs.readFileSync(path.join(__dirname,file),'utf8')
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
 const exports={}
 new Function('exports','require',outputText)(exports,name=>imports[name])
 return exports
}
const display=load('../../pumps/api/pumpDisplay.ts')
const {cashierPumps,matchesPump,controllerStatus}=load('cashierPumps.ts',{'@/features/pumps/api/pumpDisplay':display})
const {normalizePump}=load('../../pumps/api/pumps.normalizers.ts')
const pump=(Type,fields)=>normalizePump({Type,Data:{Pump:2,Nozzle:1,...fields}})
const unpaid=[{pump:2,price:11000,time:'2026-12-28T08:44:00'},{pump:1,price:7000,time:'2026-12-28T09:10:00'}]
const paid=[{pump:2,price:4000,time:'2026-12-28T08:55:00'}]
const same=phase=>phase

test('the footer distinguishes startup, a single offline pump and controller loss',()=>{
 const active=pump('PumpFillingStatus',{Transaction:1,Volume:2,Amount:70})
 const [lost]=cashierPumps([active],unpaid,paid,false,()=>'Offline')
 assert.equal(lost.reading,undefined)
 assert.equal(lost.sale,undefined)
 assert.equal(lost.pending,1)
 assert.equal(controllerStatus([],false),'Checking')
 assert.equal(controllerStatus([],true),'Disconnected')
 assert.equal(controllerStatus([lost],false),'Disconnected')
 assert.equal(controllerStatus([lost,{phase:'Closed'}],false),'1 pump offline')
 assert.equal(controllerStatus([{phase:'Ready'},{phase:'Fueling'}],false),'Connected')
})

test('a previous unpaid ticket leaves the live delivery and its meter unchanged',()=>{
 const active=pump('PumpFillingStatus',{Transaction:4,Volume:17.03,Amount:650.21,FlowRate:10,
  FuelGradeName:'Diesel',AttendantName:'Test attendant',DateTimeStart:'2026-12-28T09:00:00'})
 const [card]=cashierPumps([active],unpaid,paid,false,same)
 assert.equal(card.pending,1)
 assert.equal(card.lastUsed,paid[0].time)
 assert.equal(card.started,'2026-12-28T09:00:00')
 assert.equal(card.attendant,'Test attendant')
 assert.equal(card.reading.amount,650.21)
 assert.equal(card.reading.volume,17.03)
 assert.ok(matchesPump(card,'Fueling')&&matchesPump(card,'Unpaid'))
 const [paused]=cashierPumps([active],unpaid,paid,false,()=> 'Paused')
 assert.ok(matchesPump(paused,'Paused')&&!matchesPump(paused,'Fueling'))
 assert.equal(paused.current,true)
 assert.equal(paused.sale,card.sale)
})

test('an active delivery uses only its own attendant or the matching station authorisation',()=>{
 const active=pump('PumpFillingStatus',{Transaction:42,Volume:1,Amount:35,FlowRate:10})
 const tickets=[{...unpaid[0],attendant:'Previous attendant'}]
 const row={pump:2,nozzle:1,transaction:'42',attendant:'Alex Banda'}
 const card=reading=>cashierPumps([active],tickets,[],false,same,[reading])[0]
 assert.equal(card(row).attendant,'Alex Banda')
 for(const mismatch of [{transaction:'41'},{pump:3},{nozzle:2},{offline:true},{ended:123}]){
  assert.equal(card({...row,...mismatch}).attendant,undefined)
 }
 active.currentTransaction.attendantId='A1'
 assert.equal(card({...row,attendant:'A1'}).attendant,undefined)
 active.currentTransaction.attendant='Grace Mwansa'
 assert.equal(card(row).attendant,'Grace Mwansa')
})

test('lift starts at zero, a closed nozzle counts as idle and disconnection hides the meter',()=>{
 const closed=pump('PumpIdleStatus',{NozzleUp:0,LastVolume:11.79,LastAmount:450,LastDateTime:'2026-12-28T09:00:00'})
 const lifted=pump('PumpIdleStatus',{NozzleUp:1,LastVolume:11.79,LastAmount:450})
 const [idle]=cashierPumps([closed],unpaid,paid,false,same)
 assert.ok(matchesPump(idle,'Ready')&&matchesPump(idle,'Unpaid'))
 assert.equal(idle.current,false)
 assert.equal(idle.reading.volume,11.79)
 assert.equal(idle.lastUsed,'2026-12-28T09:00:00')
 const [up]=cashierPumps([lifted],unpaid,paid,false,same)
 assert.ok(matchesPump(up,'Lifted'))
 assert.deepEqual(up.reading,{volume:0,amount:0})
 const [lost]=cashierPumps([closed],unpaid,paid,true,same)
 assert.equal(lost.reading,undefined)
 assert.ok(matchesPump(lost,'Unknown')&&matchesPump(lost,'Unpaid'))
})
