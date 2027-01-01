const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const esbuild=require('esbuild')
function demo(){
 const result=esbuild.buildSync({stdin:{contents:"export * from './station.js';export * from './training.ts'",resolveDir:__dirname},
  alias:{'@':path.resolve(__dirname,'../..')},bundle:true,platform:'node',format:'cjs',write:false})
 const module={exports:{}},store=new Map()
 new Function('module','localStorage',result.outputFiles[0].text)(module,{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)})
 return module.exports
}
test('demo hands six unpaid tickets to the closing attendants without taking payment',()=>{
 const {simulate:api,loadDemo,saveDemo}=demo()
 const pos=api('/handover/pos')
 const h=api('/handover')
 assert.equal(h.unpaid,6)
 assert.equal(h.attendantCashup,true)
 assert.equal(h.manualPumpTotals,true)
 assert.deepEqual(h.ticketSales,{transactions:18,total:6370.99,outstanding:pos.unpaid.reduce((n,l)=>n+l.price,0)/100})
 const input={id:h.shift.id,version:h.version,
  totals:Object.fromEntries(h.pumps.map(p=>[p.id,p.total])),
  sources:Object.fromEntries(h.pumps.map(p=>[p.id,'Electronic'])),
  readings:Object.fromEntries(h.tanks.map(t=>[t.id,{dip:550,water:0,source:'Manual',remarks:'Verified',time:new Date().toISOString()}]))}
 const close=()=>api('/handover/close','POST',input)
 assert.throws(close,/Review unpaid/)
 input.attendantCashup=true
 const d=loadDemo()
 d.operator=d.staff.find(u=>u.role==='cashier').id
 saveDemo(d)
 assert.equal(api('/handover').attendantCashup,undefined)
 assert.throws(close,/permission/)
 delete d.operator
 saveDemo(d)
 input.sources['1']='Manual'
 input.totals['1']=0
 assert.throws(close,/Check pump/)
 input.totals['1']=10500.123
 const opened=close()
 assert.equal(api('/handover').shift.id,opened.next)
 assert.equal(api('/handover').pumps[0].opening,10500.123)
 assert.equal(api('/handover').transactions,0)
 assert.equal(api('/handover/pos').unpaid.length,0)
 assert.equal(loadDemo().fuel.filter(l=>!l.paid).length,6)
 assert.equal(loadDemo().events.length,pos.events.length)
 const sales=api('/shifts/'+h.shift.id+'/pts-sales').transactions
 assert.equal(sales.length,18)
 assert.equal(sales.filter(r=>!r.is_paid&&r.attendant_name).length,6)
 assert.throws(close,/Refresh/)
})
test('delivery report reads old drops per tank and period without changing stored history',()=>{
 const {simulate:api,loadDemo,saveDemo}=demo()
 const d=loadDemo()
 const DateTime='2026-12-30T11:30:00.020Z'
 const finished=Date.parse(DateTime)+5
 d.drops=[{Tank:1,DateTime,Volume:2500},{Tank:2,DateTime,Volume:1400},
   {Tank:1,DateTime:'2026-12-14T23:59:59Z',Volume:1000},{Tank:1,Volume:42}]
 d.deliveries=[{started:finished-420000,finished,form:{note:'DN-0001'},
   receipts:[{tank:{number:1,grade:'Diesel'},before:{litres:8600},after:{litres:11100},expected:2500}]}]
 saveDemo(d)
 const load=tank=>api('/pts/reports/tank-deliveries','GET',{},new URLSearchParams({
   tank,start:'2026-12-15T00:00:00Z',end:'2026-12-30T23:59:59Z'})).data
 const first=load(1)
 assert.equal(first.length,1)
 assert.equal(first[0].StartDateTime,new Date(d.deliveries[0].started).toISOString())
 assert.equal(first[0].DeliveryNote,'DN-0001')
 assert.equal(first[0].VolumeStart,8600)
 assert.equal(first[0].VolumeEnd,11100)
 const second=load(2)
 assert.equal(second.length,1)
 assert.equal(second[0].StartDateTime,DateTime)
 assert.equal(second[0].VolumeStart,null)
 assert.equal(first[0].VolumeDelivered+second[0].VolumeDelivered,3900)
 assert.deepEqual(loadDemo().drops,d.drops)
})
test('finishing a simulated offload produces a complete PTS delivery record',()=>{
 const {simulate:api}=demo()
 const url='/handover/deliveries'
 const [tank]=api(url).tanks
 const form={reference:'TEST-1',supplier:'Example',truck:'T1',driver:'Demo',registration:'ABC',
  scheduled:new Date().toISOString(),note:'DN-222',remarks:'',capacity:'5000',
  opening:{[tank.id]:{mm:'1500',litres:'12000',version:tank.version}},
  loads:[{tank:tank.id,grade:tank.grade,expected:'600',density:'0.8',temperature:'20',water:'Clear'}]}
 const {id,started}=api(url+'/start','POST',{form,confirmed:true})
 const {finished}=api(url+'/finish','POST',{id})
 const rows=api('/pts/reports/tank-deliveries','GET',{},new URLSearchParams({tank:tank.number})).data
 assert.deepEqual(rows,[{Tank:tank.number,FuelGradeName:tank.grade,StartDateTime:new Date(started).toISOString(),
   EndDateTime:new Date(finished).toISOString(),VolumeStart:tank.gauge.litres,VolumeEnd:tank.gauge.litres+600,
   VolumeDelivered:600,DriverName:form.driver,DeliveryNote:form.note}])
})
test('enrollment keeps the reader, pending scan and registered cards separate',()=>{
 const {simulate:api}=demo()
 const scan=api('/enrollment/pending').pending[0]
 assert.deepEqual(api('/enrollment/pending').pending,[scan])
 assert.equal(api('/enrollment/scanned').count,8)
 api('/enrollment/dismiss','POST',scan)
 assert.equal(api('/enrollment/pending').count,0)
 assert.equal(api('/rfid/tags').count,8)
 api('/enrollment/reader','DELETE')
 assert.equal(api('/enrollment/reader').reader,null)
 assert.throws(()=>api('/enrollment/simulate-scan','POST'))
 api('/enrollment/reader','POST',{reader_name:'Counter',ip_address:'192.168.1.10',port:8080})
 api('/enrollment/reader/test','POST',{ip_address:'192.168.1.11'})
 assert.equal(api('/enrollment/reader').reader.reader_name,'Counter')
 api('/enrollment/simulate-scan','POST')
 const {tag}=api('/rfid/tags','POST',{tag_number:scan.tag_number,label:'Counter',notes:'Fuel'})
 assert.equal(api('/enrollment/pending').count,0)
 assert.equal(api('/enrollment/scanned').count,9)
 assert.equal(tag.notes,'Fuel')
 assert.ok(tag.registered_at)
 api('/enrollment/simulate-scan','POST')
 assert.notEqual(api('/enrollment/pending').pending[0].tag_number,tag.tag_number)
 api('/enrollment/assign','POST',{tag_id:tag.id,attendant_id:'operator-spare'})
 const linked=api('/rfid/tags/'+tag.id).tag
 assert.ok(Date.parse(linked.assigned_at)>=Date.parse(tag.registered_at))
 const paused=api('/rfid/tags/'+tag.id+'/status','PUT',{is_active:false,reason:'Lost'}).tag
 assert.equal(paused.assigned_at,linked.assigned_at)
 assert.equal(paused.is_active,false)
 assert.equal(paused.notes,'Fuel | Deactivated: Lost')
 assert.ok(paused.deactivated_at)
 const restored=api('/rfid/tags/'+tag.id+'/status','PUT',{is_active:true}).tag
 assert.equal(restored.deactivated_at,null)
 assert.equal(restored.attendant_id,'operator-spare')
 assert.throws(()=>api('/enrollment/tag/'+tag.id,'DELETE'))
 api('/enrollment/unassign','POST',{tag_id:tag.id})
 assert.equal(api('/rfid/tags/'+tag.id).tag.assigned_at,null)
 assert.equal(api('/rfid/tags/'+tag.id).tag.label,'Counter')
 api('/enrollment/tag/'+tag.id,'DELETE')
 assert.equal(api('/enrollment/scanned').count,8)
})
test('pump-only profile to simulated dispense, mixed checkout, receipt, tank, stock and reports',()=>{
 const {simulate:api,saveDemo,loadDemo,dispense}=demo()
 const users=api('/access/directory').employees.length
 const scan=api('/enrollment/pending').pending[0]
 const tag=api('/enrollment/register-tag','POST',scan).tag
 const attendant=api('/attendants','POST',{full_name:'Tommy',start_date:'2026-12-29',profile_notes:'Morning'}).attendant
 assert.ok(Number.isFinite(Date.parse(attendant.created_at)))
 assert.equal(attendant.start_date,'2026-12-29')
 const link={tag_id:tag.id,attendant_id:attendant.id}
 api('/enrollment/assign','POST',link)
 assert.throws(()=>api('/enrollment/assign','POST',link))
 assert.equal(api('/access/directory').employees.length,users)
 assert.equal(api('/enrollment/attendants').attendants.at(-1).rfid_tag,tag.tag_number)
 api('/rfid/tags/'+tag.id+'/status','PUT',{is_active:false})
 assert.throws(()=>dispense(loadDemo(),2,attendant.id,10,new Date().toISOString()))
 api('/rfid/tags/'+tag.id+'/status','PUT',{is_active:true})
 const data=loadDemo()
 const before=data.tanks.Unleaded
 const line=dispense(data,2,attendant.id,10,new Date().toISOString())
 saveDemo(data)
 const pos=api('/handover/pos')
 assert.equal(pos.unpaid[0].attendant,'Tommy')
 const shop=pos.stock[0]
 const entry={id:'test',action:'Sale',cashier:'Demo',time:new Date().toISOString(),shift:pos.shift.id,lines:[line,shop],discount:0,parts:[{method:'Cash',value:line.price+shop.price,ref:''}]}
 const receipt=api('/handover/pos/sell','POST',entry)
 assert.equal(receipt.lines[0].attendant,'Tommy')
 assert.deepEqual(api('/handover/pos/sell','POST',entry),receipt)
 assert.equal(api('/handover/pos').stock[0].stock,shop.stock-1)
 assert.equal(api('/handover/stock').book.lots[0].qty,shop.stock-1)
 assert.equal(loadDemo().tanks.Unleaded,before-10)
 assert.equal(api('/reports/summary').by_attendant.find(a=>a.attendant_name==='Tommy').volume,10)
 assert.equal(api('/rfid-shifts/001/transactions').transactions[0].is_paid,true)
 const summary=api('/transactions/verified/summary').summary
 assert.equal(summary.total_count,13)
 assert.equal(summary.total_amount,(445640+line.price+shop.price)/100)
})
test('per-tank drafts, approval, replacement, ATG variance and closing stock remain versioned',()=>{
 const {simulate:api}=demo()
 const url='/handover/calibration'
 const post=(key,input)=>api(url+'/'+key,'POST',input)
 const [tank,other]=api(url).tanks
 const chart={tankId:tank.id,capacity:tank.capacity,grade:tank.grade,units:'mm/L',reference:'test',company:'Lab',date:'2024-01-01',
   effective:'2024-01-02',curve:[[0,0],[500,4650],[600,6100],[2500,20000]],settling:0,tolerance:15,interpolate:true,method:'CSV'}
 const save={revision:1,id:tank.id,chart}
 for(const invalid of [{tankId:other.id},{units:'cm/L'},{curve:[[0,0],[0,1]]},{curve:[[1,1],[2,0]]},{curve:[[0,0],[1,21000]]},{curve:[[0,0],[2600,100]]}]){
   assert.throws(()=>post('save',{...save,chart:{...chart,...invalid}}))
 }
 assert.equal(post('save',save).status,'Draft')
 const op={revision:2,id:tank.id,version:2}
 assert.throws(()=>post('activate',op))
 post('approve',op)
 post('activate',op)
 const dip={id:tank.id,mm:550,version:2,reason:'Routine',remarks:'Verified'}
 assert.throws(()=>post('dip',{...dip,remarks:''}))
 const reading=post('dip',dip)
 assert.equal(reading.litres,5375)
 assert.equal(reading.variance,5375-tank.gauge.litres)
 post('variance',{ref:reading.ref})
 const pos=api('/handover/pos')
 api('/handover/pos/sell','POST',{id:'all',action:'Sale',cashier:'Demo',time:new Date().toISOString(),shift:pos.shift.id,lines:pos.unpaid,discount:0,
  parts:[{method:'Cash',value:pos.unpaid.reduce((n,l)=>n+l.price,0),ref:''}]})
 const h=api('/handover')
 const readings=Object.fromEntries(h.tanks.map(t=>[t.id,{dip:550,water:0,source:'Manual',remarks:'Verified',time:new Date().toISOString()}]))
 api('/handover/close','POST',{id:h.shift.id,version:h.version,readings})
 post('save',{...save,revision:2,chart:{...chart,interpolate:false},activate:true})
 assert.throws(()=>post('dip',{...dip,version:3}))
 assert.throws(()=>post('dip',dip))
 const data=api(url)
 assert.equal(data.dips[0].litres,5375)
 assert.equal(data.shifts[0].tanks[0].version,2)
 assert.equal(api('/handover').tanks[0].stock,5375)
 assert.equal(data.tanks[0].versions.filter(v=>v.status==='Active').length,1)
 assert.equal(data.tanks[1].versions.length,1)
 assert.ok(data.dips[0].approval)
})
test('changing chart capacity updates only the selected tank on activation',()=>{
 const {simulate:api}=demo()
 const url='/handover/calibration'
 const [tank,other]=api(url).tanks
 const chart={...tank.versions[0],date:'2025-01-01',effective:'2025-01-01',capacity:25000,curve:[[0,0],[2500,25000]]}
 const save={id:tank.id,registeredCapacity:tank.capacity,revision:1,chart,activate:true}
 assert.throws(()=>api(url+'/save','POST',{...save,chart:{...chart,capacity:23000}}),/capacity/)
 assert.equal(api(url+'/save','POST',save).status,'Active')
 const [updated,untouched]=api(url).tanks
 assert.equal(updated.capacity,25000)
 assert.deepEqual(updated.versions.map(v=>v.capacity),[25000,20000])
 assert.equal(untouched.capacity,other.capacity)
 assert.equal(api('/handover').tanks[0].capacity,25000)
 const probe=api('/pts/tanks').tanks[0]
 assert.equal(probe.ProductVolume,tank.gauge.litres)
 assert.equal(probe.ProductUllage,25000-tank.gauge.litres)
})
test('cashier settlement, shift closing and day-end checks',()=>{
 const {simulate:api}=demo()
 const pos=api('/handover/pos')
 const day=api('/day-end/status').day
 assert.throws(()=>api('/shifts/001/close','POST'))
 api('/handover/pos/sell','POST',{id:'all',action:'Sale',cashier:'Demo',time:new Date().toISOString(),shift:pos.shift.id,lines:pos.unpaid,discount:0,
  parts:[{method:'Cash',value:pos.unpaid.reduce((n,l)=>n+l.price,0),ref:''}]})
 api('/shifts/001/close','POST')
 const review=api('/day-end/validate','POST',{day})
 assert.deepEqual(review.result.issues.filter(i=>i.blocking),[])
 assert.equal(api('/day-end/close','POST',{day,confirm:true,version:review.version}).report.day,day)
})
test('price changes, pump lock, scheduled price and role switching use the same station',()=>{
 const {simulate:api,saveDemo,loadDemo,dispense}=demo()
 api('/fuel-grades/prices','PUT',{fuel_grades:[{Id:1,Name:'Unleaded',Price:33}]})
 assert.equal(api('/fuel-grades/price-log').log[0].new_price,33)
 api('/pts/pump/2/lock','POST')
 const d=loadDemo()
 assert.throws(()=>dispense(d,2,d.people[0].id,10,new Date().toISOString()))
 api('/pts/pump/2/unlock','POST')
 api('/fuel-grades/schedules','PUT',{schedules:[{Enabled:true,Id:1,FuelGradeId:1,Price:31,DateTime:'2020-12-01T14:00:00'}]})
 const updated=loadDemo()
 assert.equal(dispense(updated,2,updated.people[0].id,10,new Date().toISOString()).price,31000)
 updated.operator=updated.staff.find(e=>e.role==='cashier').id
 saveDemo(updated)
 assert.equal(api('/access/me').administrator,false)
 assert.equal(api('/fuel-grades/price-log').log.length,2)
})
