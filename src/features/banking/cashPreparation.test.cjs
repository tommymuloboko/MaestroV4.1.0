const {test}=require('node:test')
const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const path=require('node:path')
const output=buildSync({entryPoints:[path.join(__dirname,'cashPreparation.ts')],alias:{'@':path.resolve(__dirname,'../..')},platform:'node',bundle:true,write:false})
const mod={exports:{}}
new Function('module',output.outputFiles[0].text)(mod)
const {examples,fromStation,filterShifts,totals,count,variance,stage,recordDeposit,deposits,saveCount,readCount}=mod.exports

test('dates are inclusive, status covers closed and reconciled, and selected variances have the right sign',()=>{
 const all=examples()
 const search={station:'',from:'2026-05-01',to:'2026-05-02',status:'completed'}
 assert.equal(filterShifts(all,search,'HQ').length,4)
 assert.deepEqual(filterShifts(all,{...search,from:search.to},'HQ'),all.slice(0,2))
 assert.equal(filterShifts(all,{...search,station:'West'},'HQ').length,0)
 const rows=filterShifts(all,{...search,status:'variance'},'HQ')
 assert.deepEqual(rows.map(variance),[-50,100])
 assert.deepEqual(totals(rows),{sales:53300,counted:31050,expected:31000,variance:50})
})
test('use the actual shift reconciliation and keep unavailable cash distinct from zero',()=>{
 const input={status:'reconciled',id:'S',start_datetime:'2026-12-14T12:00:00',end_datetime:'2026-12-14T20:00:00'}
 const handover={snapshot:{total:900,shift:{cashier:'Manager'}},reconciliation:{cash:490,card:100,mobile:200,account:100}}
 const row=fromStation(input,'001','',handover)
 assert.equal(fromStation({...input,status:'closed'},'001','',handover).status,'reconciled')
 assert.equal(row.expected,500)
 assert.equal(row.cash,490)
 assert.equal(variance(row),-10)
 assert.equal(stage(row),'variance')
 assert.throws(()=>fromStation({...input,status:'open'},'001','',handover))
 const closed=fromStation(input,'002','',{...handover,reconciliation:null})
 assert.equal(stage(closed),'unreconciled')
 assert.equal(totals([closed]).counted,null)
})
test('older stations use declared cash-up totals only when there are cash-up records',()=>{
 const s={status:'closed',id:'A',start_datetime:'2026-12-15T06:00:00',end_datetime:'2026-12-15T14:00:00'}
 const summary={cashup_per_pump:[{pump_id:1}],grand_totals:{total_pts:110.67,total_card:10,total_mobile:20,total_debtor:30,total_cash:50.65}}
 const row=fromStation(s,'001','Manager',undefined,summary)
 assert.equal(row.expected,50.67)
 assert.equal(variance(row),-0.02)
 const missing=fromStation(s,'001','Manager',undefined,{...summary,cashup_per_pump:[]})
 assert.equal(missing.sales,110.67)
 assert.equal(missing.expected,null)
 assert.equal(missing.counted,null)
})
test('denominations restore per shift and prepared shifts cannot be counted toward another deposit',()=>{
 const data=new Map()
 global.localStorage={getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v)}
 const faces=[{type:'coin',value:.1,label:'coin'},{type:'note',value:10,label:'note'}]
 const qty={coin:3,note:4}
 assert.deepEqual(count(faces,qty),{coins:.3,notes:40,total:40.3})
 assert.throws(()=>count(faces,{coin:-1}))
 assert.throws(()=>count(faces,{note:1.1}))
 const rows=examples().slice(0,2)
 saveCount(rows[0].id,qty,faces)
 assert.deepEqual(readCount(rows[0].id),qty)
 assert.equal(readCount(rows[1].id),undefined)
 const record={station:'A',reference:'B01',shiftIds:rows.map(s=>s.id),amount:totals(rows).counted}
 assert.throws(()=>recordDeposit({...record,amount:2},rows))
 recordDeposit(record,rows)
 assert.throws(()=>recordDeposit({...record,reference:'B02'},rows))
 assert.deepEqual(deposits(),[record])
})
