const {test}=require('node:test')
const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const path=require('node:path')
function load(name){
 const mod={exports:{}}
 const result=buildSync({entryPoints:[path.join(__dirname,name)],alias:{'@':path.resolve(__dirname,'../..')},platform:'node',bundle:true,write:false})
 new Function('module',result.outputFiles[0].text)(mod)
 return mod.exports
}
const m=load('model.ts'),r=load('reports.ts'),ledger=load('../accounts/ledger.ts'),vat=load('../inventory/vat.ts')
const day='2026-12-29'
function scenario(){
 const b=m.example('ZMW','A',day),[c,p]=b.people
 const ctx={station:'A',day,time:day+'T09:00:00Z',actor:'test',user:'Cashier',shift:'Shift A',grants:Object.values(m.commands).map(s=>'customers.'+s)}
 ctx.grants.push('customers.balance','customers.reports')
 const post=(kind,customer,fields,id=crypto.randomUUID())=>m.apply(b,ctx,{kind,fields,customer:customer.id,id,reason:'test '+id,version:customer.version},x=>x)
 const fuel={id:'D',name:'Diesel',price:10000,qty:1,litres:10}
 const shop={id:'S',name:'Water',price:1000,qty:2,shop:true,taxPercent:0}
 const fleet={id:c.id,vehicle:c.vehicles[0].id,driver:c.drivers[0].id,odo:'12600'}
 const buy=(customer,lines=[fuel],value=m.quote(b,customer,lines,ctx.day).total,id=crypto.randomUUID())=>m.settle(b,ctx,{customer,lines,parts:[{method:'Account',value}],id},(s,h)=>s===h)
 return {b,c,p,ctx,post,buy,fleet,fuel,shop}
}
test('credit cannot be approved or repriced by the cashier',()=>{
 const {b,c,ctx,post}=scenario()
 ctx.grants=['customers.view','customers.create','customers.payment']
 for(const kind of ['Terms','Limit','Pricing','Refund','Reversal','Status'])assert.throws(()=>post(kind,c,{}),/permission/)
 assert.equal(m.view(b,ctx).people[0].terms.limit,'')
 assert.deepEqual(m.view(b,ctx).audit,[])
 assert.equal(m.view(b,ctx).events[0].balance,0)
})
test('prepaid is shared between stations, debited only once and cannot be overdrawn',()=>{
 const {b,p,ctx,buy,post,fuel}=scenario()
 ctx.station='B'
 const customer={id:p.id}
 buy(customer,[fuel],10000,'SALE-01')
 assert.throws(()=>buy(customer,[fuel],10000,'SALE-01'),/Reference/)
 assert.throws(()=>buy(customer,[{...fuel,price:250000}]),/Insufficient/)
 assert.equal(m.account(b,p).available,240000)
 const cmd={id:'payment-1',customer:p.id,version:p.version,kind:'Top-up',fields:{amount:'100',method:'Cash'},reason:'deposit'}
 m.apply(b,ctx,cmd);m.apply(b,ctx,cmd)
 assert.equal(m.account(b,p).available,250000)
 post('Refund',p,{amount:'50',method:'Cash'})
 assert.equal(m.account(b,p).available,245000)
 assert.throws(()=>post('Refund',p,{amount:'5000',method:'Cash'}),/balance/)
})
test('partial invoice allocations, overdue block, credit notes and reversal history',()=>{
 const {b,c,ctx,post,buy,fleet}=scenario()
 const first=buy(fleet).e
 const second=buy(fleet).e
 post('Payment',c,{invoice:second.id,method:'Cash',amount:'25'},'receipt-01')
 assert.deepEqual(m.account(b,c).open.map(i=>i.open),[10000,7500])
 post('Credit note',c,{amount:'10',invoice:first.id})
 post('Reversal',c,{reverse:'receipt-01'})
 assert.throws(()=>post('Reversal',c,{reverse:'receipt-01'}),/unreversed/)
 assert.equal(m.account(b,c).balance,19000)
 ctx.day='2027-03-01'
 assert.throws(()=>buy(fleet),/Overdue/)
 post('Payment',c,{method:'Cash',amount:'190'})
 assert.equal(m.account(b,c).balance,0)
 assert.equal(b.audit.at(-1).before,'19000')
 assert.equal(b.audit.at(-1).after,'0')
})
test('temporary credit expires and vehicle controls validate fuel purchases',()=>{
 const {b,c,ctx,post,buy,fleet,fuel}=scenario()
 post('Limit',c,{limit:'50',extra:'100',until:day})
 assert.throws(()=>buy({...fleet,odo:'5'}),/odometer/)
 assert.throws(()=>buy(fleet,[{...fuel,litres:200}]),/capacity/)
 assert.throws(()=>buy(fleet,[{...fuel,name:'Unleaded'}]),/grade/)
 buy(fleet)
 ctx.day='2026-12-30'
 assert.equal(m.account(b,c,ctx.day).available,-5000)
 assert.throws(()=>buy(fleet),/Insufficient/)
 post('Status',c,{status:'Blocked'})
 assert.throws(()=>buy(fleet),/Blocked/)
})
test('driver and one-time customer verification without leaking secrets',()=>{
 const {b,c,ctx,post,buy,fleet}=scenario()
 post('Driver',c,{...c.drivers[0],pin:'9535'})
 post('Credential',c,{method:'OTP',minutes:'10',code:'6699'})
 post('Terms',c,{...c.terms,auth:'OTP'})
 assert.throws(()=>buy(fleet),/approved/)
 assert.throws(()=>buy({...fleet,auth:'OTP',proof:'6699'}),/authorisation/)
 const pick={...fleet,auth:'OTP',pin:'9535',proof:'6699'}
 buy(pick)
 assert.throws(()=>buy(pick),/expired/)
 assert.doesNotMatch(JSON.stringify(m.view(b,ctx)),/9535|6699/)
})
test('shop-specific discounts allocate VAT correctly, points expire and redemption is tracked',()=>{
 const {b,p,ctx,post,buy,fuel,shop}=scenario()
 post('Pricing',p,{method:'Shop discount',rate:'10',products:'Water',start:day})
 post('Loyalty',p,{tier:'Test',litre:'2',value:'1',expiry:'1'})
 const {q}=buy({id:p.id},[fuel,shop])
 assert.equal(q.total,11800)
 assert.equal(q.earned,20)
 assert.equal(vat.cartVat(q.items,q.saving,{registered:true,vatRate:16}).taxable,10000)
 assert.equal(buy({id:p.id,redeem:'10'}).q.total,9000)
 assert.equal(m.account(b,p,day).points,30)
 ctx.day='2027-01-02'
 assert.equal(m.account(b,p,ctx.day).points,0)
})
test('registered tenders post once, deposits and payments do not inflate revenue',()=>{
 const {b,p,c,buy,post,fleet}=scenario()
 const {e}=buy({id:p.id});buy(fleet)
 post('Payment',c,{amount:'30',method:'Cash'})
 const records=ledger.postings({journal:{payments:[{ref:e.id,status:'Completed',date:day,parts:[{method:'Account',amount:100}]}],refunds:[]},entries:[],events:[],expenses:[],customerEvents:b.events})
 const summary=ledger.overview(records,{from:day,to:day},'2026-12-28')
 assert.equal(summary.sales,20000)
 assert.equal(summary.closing.customers,7000)
 assert.equal(summary.closing.prepaid,-240000)
 assert.equal(m.settlements(b.events)['Account payments'],3000)
 for(let i=0;i<16;i++)assert.ok(r.report(b,i,day,day,'').headers.length)
})
test('pending preset locks spending until the reserved station, pump, grade and volume match',()=>{
 const {b,p,ctx,buy,fuel,post}=scenario()
 const customer={id:p.id}
 p.hold={id:'preset123',station:'A',pump:1,nozzle:2,product:'Diesel',litres:10,total:10000,time:ctx.time}
 const line={...fuel,pump:1,nozzle:'2',time:day+'T09:05:00Z'}
 for(const change of [{pump:3},{name:'Unleaded'},{nozzle:'1'},{litres:15},{time:day+'T08:15:00Z'}]){
  assert.throws(()=>buy(customer,[{...line,...change}]),/reserved/)
 }
 ctx.station='B'
 assert.throws(()=>buy(customer,[line]),/reserved/)
 assert.throws(()=>post('Release',p,{}),/No open preset/)
 ctx.station='A'
 const spent=buy(customer,[line])
 assert.equal(p.hold,undefined)
 assert.equal(b.audit.at(-1).reason,spent.e.id)
})
test('fleet limits accumulate across shifts and customer rules restrict products and stations',()=>{
 const {c,ctx,buy,fleet,post,fuel}=scenario()
 post('Vehicle',c,{...c.vehicles[0],daily:'15',monthly:'20'})
 post('Terms',c,{...c.terms,products:'Diesel',stations:'A,B',interval:'20'})
 buy(fleet)
 ctx.shift='two'
 assert.throws(()=>buy(fleet,[{...fuel,litres:1}]),/Duplicate/)
 ctx.time=day+'T10:00:00Z'
 assert.throws(()=>buy(fleet),/Daily/)
 ctx.day='2026-12-30'
 assert.throws(()=>buy(fleet,[{...fuel,litres:12}]),/Monthly/)
 assert.throws(()=>buy(fleet,[{...fuel,name:'Other'}]),/Product/)
 ctx.station='C'
 assert.throws(()=>buy(fleet),/Station/)
})
