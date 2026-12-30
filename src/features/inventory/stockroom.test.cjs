const {test}=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
function load(name,imports={},globals={}){
 const code=require('node:fs').readFileSync(require('node:path').join(__dirname,name+'.ts'),'utf8')
 const result={}
 new Function('exports','require',...Object.keys(globals),ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(result,id=>imports[id],...Object.values(globals))
 return result
}
const engine=load('stockroom')
const {supplierStatement}=load('supplierStatement',{
 '../accounts/ledger':load('../accounts/ledger',{'@/lib/utils/dayKey':load('../../lib/utils/dayKey')})
})
test('supplier statement separates accounts, carries opening balances and respects the period',()=>{
 const supplier='Shop'
 const entry=(kind,id,day,amount,extra={})=>({supplier,kind,id,date:day+'T12:00:00Z',amount,...extra})
 const events=[
  entry('invoice','INV1','2026-01-01',20000,{parent:'GRN1'}),
  entry('invoice','INV2','2026-01-01',30000,{supplier:'Other',parent:'GRN2'}),
  entry('payment','P1','2026-01-02',1000,{parent:'INV1'}),
  entry('paymentCancelled','C1','2026-01-03',0,{parent:'P1'}),
  entry('return','R1','2026-01-03',2500,{parent:'GRN1'}),
  entry('invoiceCancelled','C2','2026-01-04',0,{parent:'INV1'}),
 ].reverse()
 const rows=supplierStatement({events},supplier,'2026-01-02','2026-01-03')
 assert.deepEqual(rows.map(r=>r.slice(3)),[['','',200],[10,'',190],['',10,200],[25,'',175],['','',175]])
 assert.equal(supplierStatement({events},supplier,'2026-01-01','2026-01-04').at(-1)[5],0)
})
test('requisition Excel template round trip and row validation',async()=>{
 const Excel=require('exceljs')
 const {requestTemplate,readRequest}=load('requestUpload',{exceljs:{default:Excel}})
 const book={products:[{sku:'001',name:'Water',unit:'Each'},{sku:'002',trackStock:false}],locations:['Shop']}
 const sheetFile=new Excel.Workbook()
 await sheetFile.xlsx.load(await (await requestTemplate(book)).arrayBuffer())
 assert.equal(sheetFile.getWorksheet('Products').rowCount,2)
 const sheet=sheetFile.getWorksheet('Items')
 const read=async()=>readRequest(new File([await sheetFile.xlsx.writeBuffer()],'items.xlsx'),book)
 await assert.rejects(read(),/Add items/)
 sheet.getRow(2).values=['001','Shop',12,'Test']
 sheet.getRow(3).values=['001','Shop',3]
 const rows=await read()
 assert.equal(rows.length,2)
 assert.deepEqual(rows[0],{sku:'001',location:'Shop',qty:'12',remarks:'Test'})
 sheet.getRow(3).values=['002','Shop',3]
 sheet.getRow(4).values=['001','Unknown',3]
 sheet.getRow(5).values=['001','Shop',0.5]
 await assert.rejects(read(),/Row 3.*SKU.*Row 4.*location.*Row 5.*quantity/)
})
const {priceSummary,initialPricing}=load('productPricing')
const {cartVat,vatLabel}=load('vat')
const {asInventory}=load('stockReport',{'./stockroom':engine})
const {emptyBook,post,sell,quantity,remaining}=engine
const date='2026-01-02T10:00:00Z',due='2026-01-12',supplier='Water Ltd',sku='W1',location='Shop'
const errors=load('../../lib/api/errors')
test('grouped purchase orders calculate VAT, receive independently and prevent unsafe cancellation',()=>{
 const book=emptyBook()
 const add=(kind,fields)=>post(book,kind,fields,'Buyer',date)
 add('categories',{name:'Shop'})
 for(const sku of ['A','B','C'])add('product',{name:sku,sku,unit:'Each',min:'0',price:'10',category:'Shop'})
 add('supplier',{name:supplier,contact:'Sales',phone:'123'})
 const rows=[['A',100,'3.50'],['B',1,'6200'],['C',50,'75']].map(([sku,qty,cost])=>({sku,qty,cost,spec:'',location}))
 const create=(lines=rows,total='1194800')=>add('order',{supplier,lines:JSON.stringify(lines),number:engine.nextOrder(book),
  issued:'2026-01-02',due,delivery:'Shop',rate:'16',total})
 const doc=()=>engine.orderDocuments(book)[0]
 assert.throws(()=>create(rows,'1'),/total changed/)
 assert.equal(engine.orderDocuments(book).length,0)
 const cancelled=create()
 add('order',{parent:cancelled.id,decision:'Cancelled'})
 assert.equal(doc().status,'Cancelled')
 const receive=(parent,qty)=>add('receive',{parent,qty,batch:'Batch',ref:'DN'})
 assert.throws(()=>receive(cancelled.id,'1'),/outstanding/)
 const po=create()
 const delivery=structuredClone(book)
 const receiveRows=(ref,items,extra={})=>post(delivery,'receive',{parent:po.id,ref,receivedDate:'2026-01-02',receivedBy:'Receiver',
  batch:'B1',notes:'Sample',lines:JSON.stringify(items.map(([suffix,qty])=>({id:po.id+suffix,qty}))),...extra},'Buyer',date)
 assert.throws(()=>receiveRows('DN1',[['',20],['/2',2]]),/outstanding/)
 assert.throws(()=>receiveRows('DN1',[['',20],['',5]]),/repeated/)
 assert.throws(()=>receiveRows('DN1',[['',20]],{expiry:'2026-01-01'}),/expired/)
 assert.equal(delivery.lots.length,0)
 const grn=receiveRows('DN1',[['',40],['/2',1]],{location:'Warehouse'})
 assert.equal(engine.receiptDocuments(delivery)[0].lines.length,2)
 assert.equal(engine.receiptDocuments(delivery)[0].total,735440)
 assert.equal(quantity(delivery,'A','Warehouse'),40)
 assert.equal(quantity(delivery,'B','Warehouse'),1)
 assert.equal(quantity(delivery,'C'),0)
 assert.equal(engine.orderDocuments(delivery)[0].status,'Partially Received')
 const accounts=structuredClone(delivery)
 const account=(kind,fields)=>post(accounts,kind,fields,'Finance',date)
 const details={grn:grn.id,receiptIds:JSON.stringify([grn.id,grn.id+'/2']),invoiceDate:'2026-01-02',due,ref:'INV-158',terms:'30 Days'}
 assert.throws(()=>account('invoice',{...details,receiptIds:JSON.stringify([grn.id])}),/changed/)
 const cancelledBill=account('invoice',details)
 assert.equal(cancelledBill.amount,735440)
 assert.equal(engine.billableReceipts(accounts).length,0)
 assert.throws(()=>account('invoice',details),/already billed/)
 assert.throws(()=>account('invoice',{parent:grn.id+'/2',due,ref:'Other'}),/already posted/)
 account('invoice',{cancel:cancelledBill.id})
 assert.equal(remaining(accounts,cancelledBill),0)
 const posted=account('invoice',details)
 const payments=structuredClone(accounts)
 const pay=fields=>post(payments,'payment',{parent:posted.id,method:'Bank Transfer',paymentDate:'2026-01-02',amount:'50',...fields},'Finance',date)
 assert.throws(()=>pay({method:'Invalid'}),/method/)
 assert.throws(()=>pay({paymentDate:'2026-01-03'}),/date/)
 assert.throws(()=>pay({amount:'7354.41'}),/balance/)
 for(const method of engine.supplierPaymentMethods){
  const entry=pay({method,notes:'Part payment'})
  assert.equal(entry.method,method)
  assert.equal(entry.balanceAfter,730440)
  assert.equal(engine.paymentDocuments(payments)[0].status,'Partially Paid')
  assert.throws(()=>pay({ref:entry.ref}),/already recorded/)
  pay({cancel:entry.id,reason:'Input error'})
  assert.equal(engine.paymentDocuments(payments)[0].status,'Cancelled')
  assert.equal(remaining(payments,posted),735440)
  assert.throws(()=>pay({cancel:entry.id,reason:'Repeated'}),/cancellation/)
 }
 pay({amount:'7354.40',ref:'BANK-1'})
 assert.equal(engine.paymentDocuments(payments)[0].status,'Paid')
 assert.equal(engine.invoiceDocuments(payments,'2026-01-02')[0].paid,735440)
 assert.equal(supplierStatement(payments,supplier,'2026-01-02',due).at(-1)[5],0)
 const returns=structuredClone(accounts)
 const processReturn=fields=>post(returns,'return',fields,'Receiver',date)
 const createReturn=(draft,items)=>processReturn({grn:grn.id,number:engine.nextReturn(returns),returnDate:'2026-01-02',draft,
  ref:'Damaged Goods',lines:JSON.stringify(items.map(([suffix,qty])=>({id:grn.id+suffix,qty})))})
 assert.throws(()=>createReturn('0',[['',1],['/2',2]]),/available stock/)
 assert.throws(()=>createReturn('0',[['',1],['',1]]),/repeated/)
 const cancelledReturn=createReturn('1',[['',1]])
 processReturn({parent:cancelledReturn.id,decision:'Cancelled'})
 assert.equal(engine.returnDocuments(returns)[0].status,'Cancelled')
 const pendingReturn=createReturn('1',[['',10],['/2',1]])
 const decide=decision=>processReturn({parent:pendingReturn.id,decision})
 decide('Approved')
 assert.equal(quantity(returns,'A','Warehouse'),40)
 assert.equal(remaining(returns,posted),735440)
 const restricted=structuredClone(returns)
 post(restricted,'payment',{parent:posted.id,amount:'130',ref:'Initial'},'Finance',date)
 assert.throws(()=>post(restricted,'return',{parent:pendingReturn.id,decision:'Posted'},'Receiver',date),/unpaid/)
 assert.equal(quantity(restricted,'A','Warehouse'),40)
 assert.equal(quantity(restricted,'B','Warehouse'),1)
 decide('Posted')
 assert.equal(quantity(returns,'A','Warehouse'),30)
 assert.equal(quantity(returns,'B','Warehouse'),0)
 assert.equal(remaining(returns,posted),12180)
 const statement=supplierStatement(returns,supplier,'2026-01-02',due)
 assert.equal(statement.at(-1)[5],121.80)
 assert.equal(statement.at(-2)[3],7232.60)
 assert.equal(engine.returnDocuments(returns)[0].total,723260)
 assert.throws(()=>decide('Posted'),/no longer/)
 decide('Completed')
 assert.equal(engine.returnDocuments(returns)[0].status,'Completed')
 assert.equal(engine.returnDocuments(returns).length,2)
 const status=()=>engine.invoiceDocuments(accounts,'2026-01-13')[0]
 assert.equal(status().status,'Overdue')
 account('payment',{parent:posted.id,amount:'100',ref:'Part'})
 assert.equal(status().status,'Partially Paid')
 assert.throws(()=>account('invoice',{cancel:posted.id}),/unpaid/)
 account('return',{parent:grn.id+'/2',qty:'1',ref:'Faulty'})
 assert.equal(status().balance,6240)
 account('payment',{parent:posted.id,amount:'62.40',ref:'Settle'})
 assert.equal(status().status,'Paid')
 assert.equal(status().balance,0)
 assert.throws(()=>account('return',{parent:grn.id,qty:'1',ref:'Late'}),/unpaid/)
 assert.throws(()=>receiveRows('DN1',[['',10]]),/already been received/)
 const bill=post(delivery,'invoice',{parent:grn.id+'/2',ref:'INV-B',due},'Buyer',date)
 assert.deepEqual(engine.billableReceipts(delivery)[0].lines.map(l=>l.id),[grn.id])
 assert.equal(bill.amount,719200)
 receiveRows('DN2',[['',60],['/3',50]])
 assert.equal(engine.orderDocuments(delivery)[0].status,'Received')
 assert.equal(engine.receiptDocuments(delivery).reduce((n,d)=>n+d.total,0),1194800)
 assert.equal(doc().total,1194800)
 assert.equal(doc().vat,164800)
 const receipt=receive(po.id,'40')
 assert.equal(receipt.amount,16240)
 assert.equal(doc().status,'Partially Received')
 assert.throws(()=>add('order',{parent:po.id,decision:'Cancelled'}),/cannot be changed/)
 const invoice=add('invoice',{parent:receipt.id,ref:'I1',due})
 assert.equal(invoice.amount,receipt.amount)
 add('return',{parent:receipt.id,qty:'1',ref:'Damaged'})
 assert.equal(remaining(book,invoice),15834)
 receive(po.id,'60');receive(po.id+'/2','1');receive(po.id+'/3','50')
 assert.equal(doc().status,'Received')
 add('order',{parent:po.id,decision:'Closed'})
 assert.equal(doc().status,'Closed')
 const tiny=create([{...rows[0],qty:3,cost:'0.02'}],'7')
 assert.equal(receive(tiny.id,'1').amount+receive(tiny.id,'2').amount,7)
})
test('a multi-item requisition tracks approval, separate awards, partial delivery and cancellation',()=>{
 const book=emptyBook()
 const add=(kind,fields)=>post(book,kind,fields,'Requester',date)
 add('categories',{name:'Drinks'})
 for(const code of ['A','B'])add('product',{name:'Water '+code,sku:code,unit:'Each',min:'0',price:'10',category:'Drinks'})
 add('supplier',{name:supplier,contact:'Sales',phone:'123'})
 const request=()=>add('request',{number:engine.nextRequest(book),requestDate:'2026-01-02',requestedBy:'Buyer',department:'Shop',ref:'Replenish',
  lines:JSON.stringify([{sku:'A',qty:4,location,remarks:'New batch'},{sku:'B',qty:2,location:'Warehouse',remarks:''}])})
 const current=()=>engine.requisitions(book)[0]
 const req=request()
 assert.equal(current().status,'Pending')
 assert.equal(req.lines[0].unit,'Each')
 assert.equal(engine.eligibleRequests(book).length,0)
 add('requestDecision',{parent:req.id,decision:'Approved'})
 assert.equal(current().status,'Approved')
 const lines=engine.eligibleRequests(book)
 assert.equal(lines.length,2)
 const grouped=structuredClone(book)
 const commit=(kind,input)=>post(grouped,kind,input,'Buyer',date)
 commit('supplier',{name:'Other',contact:'Sales',phone:'123'})
 const invite=(fields={})=>commit('rfq',{parent:req.id,number:engine.nextRfq(grouped),issued:'2026-01-02',due,
  deadline:'17:00',delivery:'Station',ref:'Water',all:'1',...fields})
 assert.throws(()=>invite({due:'2025-12-12'}),/deadline/)
 assert.throws(()=>invite({all:'0',suppliers:'["Missing"]'}),/active suppliers/)
 const first=invite()
 const doc=()=>engine.rfqDocuments(grouped)[0]
 assert.equal(doc().id,first.id)
 assert.equal(doc().entries.length,4)
 const tender=structuredClone(grouped)
 const record=(kind,fields)=>post(tender,kind,fields,'Buyer',date)
 const offer={parent:first.id,supplier,ref:'SQ-123',rate:'16',issued:'2026-01-02',due,terms:'30 Days',lead:'5 Days',
  total:'1392',lines:JSON.stringify(doc().entries.filter(e=>e.supplier===supplier).map(e=>({id:e.id,cost:'2'})))}
 assert.throws(()=>record('quote',{...offer,total:'1'}),/total/)
 const saved=record('quote',offer)
 const result=()=>engine.quoteDocuments(tender,'2026-01-02')[0]
 assert.equal(result().total,1392)
 assert.equal(result().lines.length,2)
 assert.equal(result().complete,true)
 assert.equal(result().first.terms,'30 Days')
 assert.equal(engine.pendingInvites(tender)[0].entries.length,2)
 assert.equal(engine.quoteDocuments(tender,'2026-01-13')[0].status,'Expired')
 assert.throws(()=>record('quote',offer),/outstanding/)
 record('quote',{parent:saved.id,decision:'Rejected'})
 assert.throws(()=>record('order',{parent:saved.id,due}),/no longer available/)
 record('quote',{parent:saved.id,decision:'Evaluated'})
 assert.equal(result().status,'Evaluated')
 const purchase=record('order',{number:engine.nextOrder(tender),issued:'2026-01-02',due,delivery:'Shop',supplier,
  rate:'16',total:offer.total,lines:JSON.stringify(result().lines.map(l=>({quote:l.id,rfq:l.parent,source:tender.events.find(t=>t.id===l.parent).parent,
   sku:l.sku,location:l.location,cost:'2',qty:l.qty,spec:''})))})
 assert.equal(result().status,'Selected')
 record('order',{parent:purchase.id,decision:'Cancelled'})
 assert.equal(result().status,'Evaluated')
 assert.equal(doc().status,'Open')
 assert.throws(()=>invite(),/already has an RFQ/)
 const quotes=doc().entries.map((entry,i)=>{
  const bid=commit('quote',{parent:entry.id,ref:'SQ'+i,cost:'2'})
  assert.equal(doc().status,i===3?'Quoted':'In Progress')
  return bid
 })
 commit('order',{parent:quotes[3].id,due})
 assert.throws(()=>commit('order',{parent:quotes[2].id,due}),/purchase order/)
 commit('order',{parent:quotes[0].id,due})
 assert.equal(doc().status,'Closed')
 for(const line of lines){
  const rfq=add('rfq',{parent:line.id,supplier,due})
  const quote=add('quote',{parent:rfq.id,cost:'5',ref:'Q'+line.sku})
  const order=add('order',{parent:quote.id,due})
  assert.equal(order.sku,line.sku)
  assert.equal(current().status,'Issued')
  add('receive',{parent:order.id,qty:'1',batch:'Lot',ref:'D1'})
  assert.equal(current().status,'Issued')
  add('receive',{parent:order.id,qty:String(line.qty-1),batch:'Lot',ref:'D2'})
 }
 assert.equal(current().status,'Received')
 assert.equal(quantity(book,'B','Warehouse'),2)
 const cancelled=request()
 add('requestDecision',{parent:cancelled.id,decision:'Cancelled'})
 assert.equal(current().status,'Cancelled')
 assert.equal(engine.eligibleRequests(book).length,0)
 assert.throws(()=>add('requestDecision',{parent:cancelled.id,decision:'Approved'}),/no longer/)
})
test('legacy suppliers can be updated without changing order history or blocking outstanding receipts',()=>{
 const book=emptyBook()
 const add=(kind,fields)=>post(book,kind,fields,'Buyer',date)
 book.suppliers.push({name:supplier,contact:'Sales',phone:'123'})
 add('categories',{name:'Drinks'})
 add('product',{name:'Water',sku,category:'Drinks',price:'10',min:'0',unit:'Each'})
 const direct={supplier,sku,location,qty:'4',cost:'5',due}
 const order=add('order',direct)
 const profile={name:supplier,original:supplier,category:'Shop Products',contact:'New buyer',phone:'234',active:'0',code:'SUP-001'}
 add('supplier',profile)
 assert.equal(book.suppliers.length,1)
 assert.equal(book.suppliers[0].active,false)
 assert.throws(()=>add('order',direct),/active supplier/)
 assert.throws(()=>add('supplier',{...profile,name:'Second',original:'',code:'sup-001'}),/already exists/)
 const receipt=add('receive',{parent:order.id,qty:'4',batch:'A',ref:'D01'})
 assert.equal(receipt.supplier,supplier)
 assert.equal(remaining(book,order),0)
 add('supplier',{...profile,active:'1'})
 assert.equal(add('order',direct).supplier,supplier)
})
test('product pricing derives gross, net and markup without charging inclusive VAT twice',()=>{
 const region={registered:true,vatRate:16}
 const base={...initialPricing(undefined,region),cost:'80',markup:'25',fromMarkup:true}
 const marked=priceSummary(base,region)
 assert.deepEqual(marked,{net:10000,gross:11600,vat:1600,markup:'25',display:'100.00',taxPercent:''})
 const typed={...base,fromMarkup:false,inclusive:true,price:'116'}
 assert.equal(priceSummary(typed,region).markup,'25.00')
 assert.equal(priceSummary({...typed,vat:false},region).net,11600)
 assert.equal(priceSummary({...typed,vat:false},region).taxPercent,'0')
 assert.equal(priceSummary(typed,{...region,registered:false}).vat,0)
 assert.equal(priceSummary({...typed,rate:'10',price:'110'},region).net,10000)
 for(const price of [1,2,111,234,4501,65500]){
  const result=priceSummary(initialPricing({price},region),region)
  assert.equal(result.gross,price)
  assert.equal(result.vat,cartVat([{price,shop:true,qty:1}],0,region).amount)
 }
})

test('mixed VAT rates use one discount and the station exclusions still apply',()=>{
 const region={registered:true,vatRate:16,taxFuel:true}
 const lines=[{id:'A',price:11000,qty:1,shop:true,taxPercent:10},{id:'B',price:11000,qty:1,shop:true,taxPercent:0},{name:'Diesel',qty:1,price:11600}]
 const vat=cartVat(lines,2200,region)
 assert.deepEqual(vat,{rate:16,rates:[10,16],taxable:21500,amount:2500})
 assert.equal(vatLabel(vat,31400),'VAT included (10%, 16%)')
 assert.equal(cartVat(lines,2200,region,['shop:A']).amount,1600)
 assert.equal(cartVat(lines,0,{...region,registered:false}).amount,0)
})

function fixture(){
 const records=new Map()
 const missing=new errors.ApiError('NOT_FOUND','No route',404)
 const api={get:async()=>{throw missing},post:async()=>assert.fail('Unexpected station write')}
 const storage={getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)}
 const source=load('stockroomData',{'./stockroom':engine,'@/lib/api/errors':errors,'@/lib/api/client':{api}},
  {localStorage:storage,navigator:{locks:{request:(_key,fn)=>fn()}}})
 return {...source,api,records,missing,key:source.deviceKey('host','company','station')}
}

test('legacy inventory persists locally by server, company and station and feeds shop reports',async()=>{
 const {loadStockroom,saveStockroom,deviceKey,key,records}=fixture()
 const first=await loadStockroom('station',key,true)
 assert.equal(records.size,0)
 const add=(data,kind,input)=>saveStockroom(data,kind,input,'Operator',date)
 const next=await add(first,'categories',{name:'Drinks'})
 await assert.rejects(add(first,'categories',{name:'Old'}),/Stock changed/)
 const product=await add(next,'product',{sku,name:'Water',category:'Drinks',price:'5',unit:'Each',min:'1'})
 await add(product,'adjust',{sku,location,qty:'3',direction:'Add',cost:'1',ref:'Opening'})
 const saved=await loadStockroom('station',key,true)
 assert.equal(saved.book.events[0].actor,'Operator')
 assert.equal(asInventory(saved.book).products[0].stock,3)
 await assert.rejects(add(saved,'payment',{}),/station stockroom/)
 await assert.rejects(add(saved,'transfer',{destination:'other'}),/station stockroom/)
 await assert.rejects(add(saved,'categories',{name:'Drinks'}),/exists/)
 assert.deepEqual(await loadStockroom('station',key,true),saved)
 for(const k of [deviceKey('other','company','station'),deviceKey('host','other','station'),deviceKey('host','company','other')])
  assert.equal(records.has(k),false)
 records.set(key,'{}')
 await assert.rejects(loadStockroom('station',key,true),/Cannot read/)
 assert.equal(records.get(key),'{}')
})

test('product entry stores a picture, supplier and opening lot once on the device',async()=>{
 const {key,loadStockroom,saveStockroom,deviceShopItems}=fixture()
 const save=async input=>saveStockroom(await loadStockroom('station',key,true),'productEntry',input,'Operator',date)
 const image='data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
 const fields={name:'Oil',barcode:'123',category:'Auto',unit:'Each',price:'116',price2:'110',min:'4',cost:'80',supplier,image,warrantyMonths:'6'}
 const created=await save({...fields,newCategory:'1',newSupplier:'1',phone:'12',contact:'Seller',stock:'12'})
 const item=created.book.products[0]
 assert.ok(item.sku)
 assert.equal(item.price2,11000)
 assert.equal(item.supplier,supplier)
 assert.equal(item.warrantyMonths,6)
 assert.equal(created.book.lots[0].cost,8000)
 assert.equal(deviceShopItems(key,date)[0].image,image)
 const edit={...fields,sku:item.sku,editSku:item.sku,taxPercent:'0',image:''}
 await assert.rejects(save(edit),/permission/)
 await assert.rejects(save({...edit,updatePrice:'1',stock:'12'}),/adjustment/)
 await assert.rejects(save({...fields,image:'https://example.com/example.png',barcode:'456'}),/picture/)
 await assert.rejects(save(fields),/already exists/)
 await assert.rejects(save({...fields,trackStock:'0',editSku:item.sku,sku:item.sku}),/Clear stock/)
 await save({...edit,updatePrice:'1'})
 const [line]=deviceShopItems(key,date)
 assert.equal(line.image,undefined)
 assert.equal(line.stock,12)
 assert.equal(line.taxPercent,0)
})

test('services do not use stock lots or participate in adjustments',()=>{
 const book=emptyBook()
 post(book,'productEntry',{sku:'SRV',name:'Wash',newCategory:'1',category:'Services',service:'1',price:'100',unit:'Each',min:'0'},'Test',date)
 const [line]=engine.shopItems(book,date)
 assert.equal(line.trackStock,false)
 sell(book,[line],0,'A','Test',date)
 assert.equal(book.events[0].amount,10000)
 assert.equal(asInventory(book).movements[0].netCents,10000)
 assert.equal(book.lots.length,0)
 assert.throws(()=>post(book,'adjust',{sku:'SRV',location,qty:'1',direction:'Add',cost:'1',ref:'Opening'},'Test',date),/stock-tracked/)
})

test('device POS only lists eligible shop stock from this station',()=>{
 const {records,key,deviceShopItems,deviceKey}=fixture()
 const book=emptyBook()
 book.products.push({sku,name:'Water',category:'Drinks',barcode:'123',price:500})
 book.lots.push({sku,location,qty:3},{sku,location:'Warehouse',qty:11},{sku,location,qty:4,expiry:'2025-12-31'})
 records.set(key,JSON.stringify(book))
 assert.deepEqual(deviceShopItems(key,date),[{id:sku,name:'Water',category:'Drinks',barcode:'123',price:500,qty:1,stock:3,shop:true}])
 assert.deepEqual(deviceShopItems(deviceKey('host','company','different'),date),[])
 records.set(key+':connected','1')
 assert.throws(()=>deviceShopItems(key,date),/station checkout/)
})

test('station errors and mismatches cannot silently switch the inventory source',async()=>{
 const {api,key,missing,loadStockroom,saveStockroom}=fixture()
 await assert.rejects(loadStockroom('station',key,false),missing)
 for(const error of [new TypeError('Offline'),...[401,403,500].map(s=>new errors.ApiError('ERR','Failed',s))]){
  api.get=async()=>{throw error}
  await assert.rejects(loadStockroom('station',key,true),error)
 }
 const live={station:'station',stations:[],book:emptyBook()}
 api.get=async()=>({...live,station:'other'})
 await assert.rejects(loadStockroom('station',key,true),/Check the station/)
 api.get=async()=>live
 const data=await loadStockroom('station',key,false)
 assert.deepEqual(data,live)
 api.post=async(path,body)=>{
  assert.equal(path,'/handover/stock')
  assert.equal(body.station,'station')
  assert.equal(body.revision,0)
  return live
 }
 await saveStockroom(data,'categories',{name:'Station'},'Operator',date)
 api.get=async()=>{throw missing}
 await assert.rejects(loadStockroom('station',key,true),missing)
})
function create(){
 const b=emptyBook()
 const add=(kind,fields,target)=>post(b,kind,fields,'Manager',date,target)
 add('categories',{name:'Drinks'})
 add('product',{sku,name:'Water',category:'Drinks',unit:'Each',price:'14.50',min:'2'})
 add('supplier',{name:supplier,contact:'S',phone:'123'})
 return {b,add}
}
test('requisition through quotation and partial receipt, credit and final payment',()=>{
 const {b,add}=create()
 const req=add('request',{sku,qty:'10',location,ref:'Restock'})
 const rfq=add('rfq',{parent:req.id,supplier,due})
 const quote=add('quote',{parent:rfq.id,cost:'8.25',ref:'q7'})
 const order=add('order',{parent:quote.id,due})
 const receipt=add('receive',{parent:order.id,ref:'Delivery',batch:'A',qty:'8'})
 assert.equal(remaining(b,order),2)
 assert.equal(quantity(b,sku),8)
 const invoice=add('invoice',{parent:receipt.id,due,ref:'INV123'})
 add('return',{parent:receipt.id,qty:'2',ref:'damaged'})
 assert.equal(remaining(b,invoice),4950)
 add('payment',{parent:invoice.id,amount:'49.50',ref:'bank'})
 assert.equal(remaining(b,invoice),0)
 assert.equal(quantity(b,sku),6)
 assert.throws(()=>add('payment',{parent:invoice.id,amount:'1',ref:'more'}),/balance/)
 assert.throws(()=>add('receive',{parent:order.id,qty:'3',ref:'more',batch:'A'}),/exceeds/)
 assert.throws(()=>add('order',{parent:quote.id,due}),/already/)
})
test('expiry, local and station transfers, count and discounted sale preserve batch costs',()=>{
 const {b,add}=create(),target=create().b
 const stock={sku,location,ref:'Opening',qty:'6',direction:'Add'}
 add('adjust',{...stock,batch:'old',expiry:'2026-01-01',cost:'2'})
 add('adjust',{...stock,batch:'new',expiry:'2027-01-01',cost:'8'})
 add('transfer',{...stock,to:'Warehouse',qty:'2'})
 add('transfer',{...stock,to:'Shop',qty:'1',origin:'Main',destination:'North'},target)
 assert.equal(quantity(target,sku),1)
 assert.equal(target.lots[0].cost,800)
 assert.equal(quantity(b,sku,location,'2026-01-02'),3)
 sell(b,[{shop:true,id:sku,qty:3,price:1450}],101,'sale1','Cashier',date)
 assert.equal(b.events[0].amount,4249)
 assert.equal(b.events[0].cost,2400)
 assert.equal(quantity(b,sku,location),6)
 assert.throws(()=>sell(structuredClone(b),[{shop:true,id:sku,qty:1,price:1450}],0,'sale2','Cashier',date),/Insufficient/)
 add('count',{sku,location,ref:'Physical',qty:'4'})
 const report=asInventory(b)
 assert.equal(report.movements[0].before,6)
 assert.equal(report.movements[0].quantity,4)
 assert.equal(report.movements[1].netCents,4249)
 assert.equal(report.movements[1].cost,24)
 assert.equal(report.products[0].stock,6)
})
