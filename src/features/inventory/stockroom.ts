export type Fields=Record<string,string>
export const supplierCategories=['Fuel Supplier','Shop Products','Lubricants','Equipment','Maintenance','Services','Other']
export type Supplier={
 name:string,contact:string,phone:string,code?:string,category?:string,active?:boolean,
 email?:string,address?:string,tpin?:string,terms?:string,bank?:string,accountNumber?:string,accountName?:string
}
export type Product={
 sku:string,name:string,category:string,brand:string,unit:string,barcode:string,price:number,min:number
 supplier?:string,cost?:number,price2?:number,image?:string,service?:boolean,trackStock?:boolean
 // Missing means the station rate. Zero explicitly exempts this product.
 taxPercent?:number,stationExempt?:boolean,condition?:string,conditionNote?:string,warrantyMonths?:number,mfrWarrantyMonths?:number,
 supplierWarrantyMonths?:number,accessoryKind?:string,compatIs?:string,compatFits?:string
}
type Lot={sku:string,location:string,batch:string,expiry:string,source:string,cost:number|null,qty:number}
export type RequestLine={sku:string,location:string,qty:number,remarks:string,unit:string,name:string}
type Event={destinationBefore?:number,before?:number,after?:number,expiry?:string,to?:string,kind:string,id:string,date:string,actor:string,ref:string,sku:string,supplier:string,qty:number,amount:number,cost:number|null,location:string,detail:string,parent:string,due:string,
 lines?:RequestLine[],requestedBy?:string,department?:string,requestDate?:string,attachment?:string,fileName?:string,
 rfqNumber?:string,deadline?:string,delivery?:string,openToAll?:boolean,
 poNumber?:string,sourceLine?:string,productName?:string,spec?:string,notes?:string,vat?:number,rate?:number,
 quoteId?:string,terms?:string,lead?:string,grn?:string,receivedBy?:string,receivedDate?:string,
 receiptIds?:string[],invoiceDate?:string,returnNumber?:string,returnDate?:string,
 paymentDate?:string,method?:string,balanceAfter?:number}
export function emptyBook(){
 return {revision:0,products:[] as Product[],lots:[] as Lot[],events:[] as Event[],
  suppliers:[] as Supplier[],categories:[] as string[],brands:[] as string[],units:['Each','Pack','Carton','Litre'],locations:['Shop','Warehouse']}
}
export type Book=ReturnType<typeof emptyBook>
function check(ok:unknown,message:string):asserts ok{
 if(!ok)throw Object.assign(new Error(message),{status:409})
}
export const today=(date:string)=>new Date(Date.parse(date)+7200000).toISOString().slice(0,10)
export function quantity(b:Book,sku:string,location='',day=''){
 return b.lots.reduce((n,l)=>n+(l.sku===sku&&(!location||location===l.location)&&(!day||!l.expiry||l.expiry>=day)?l.qty:0),0)
}
export function shopItems(book:Book,date:string){
 const day=today(date)
 return book.products.map(p=>({
  id:p.sku,name:p.name,category:p.category,barcode:p.barcode,price:p.price,shop:true,qty:1,
  stock:quantity(book,p.sku,'Shop',day),
  ...(p.image?{image:p.image}:{}),
  ...(p.taxPercent!==undefined?{taxPercent:p.taxPercent}:{}),
  ...(p.trackStock===false?{trackStock:false,service:p.service}:{}),
  ...(p.condition&&p.condition!=='NEW'?{condition:p.condition}:{}),
 }))
}
export function remaining(b:Book,e:Event){
 if(e.kind==='invoice'&&isCancelled(b,e))return 0
 if(e.kind==='order'&&b.events.some(t=>t.kind==='orderCancelled'&&t.parent===(e.poNumber||e.id)))return 0
 const invoice=e.kind==='invoice'
 const voids=invoice?cancelledPayments(b):undefined
 return b.events.reduce((n,t)=>{
  if(t.parent===e.id&&t.kind===(invoice?'payment':'receive')&&!voids?.has(t.id))return n-(invoice?t.amount:t.qty)
  if(invoice&&t.kind==='return'&&covers(e,t.parent))return n-t.amount
  return n
 },invoice?e.amount:e.qty)
}
function take(b:Book,sku:string,location:string,qty:number,day='',source='',batch=''){
 const used:Lot[]=[]
 for(const l of b.lots.filter(l=>l.sku===sku&&l.location===location&&(!source||source===l.source)&&(!batch||batch===l.batch)&&(!day||!l.expiry||l.expiry>=day))
 .sort((a,c)=>(a.expiry||'9999').localeCompare(c.expiry||'9999'))){
  if(!qty)break
  const n=Math.min(qty,l.qty)
  used.push({...l,qty:n})
  l.qty-=n
  qty-=n
 }
 check(!qty,'Insufficient eligible stock at this location.')
 b.lots=b.lots.filter(l=>l.qty>0)
 return used
}
function totalCost(lots:Lot[]){
 return lots.some(l=>l.cost===null)?null:lots.reduce((n,l)=>n+l.qty*(l.cost??0),0)
}
export function sell(b:Book,lines:{rebate?:number,id:string,qty:number,price:number,shop?:boolean}[],discount:number,ref:string,actor:string,date:string){
 const shop=lines.filter(l=>l.shop)
 if(!shop.length)return
 let gross=shop.reduce((n,l)=>n+l.price*l.qty,0)
 check(Number.isSafeInteger(discount)&&discount>=0&&discount<=gross,'Invalid discount.')
 for(const line of shop){
  const sku=line.id,qty=line.qty,value=line.price*qty
  const product=b.products.find(p=>p.sku===sku&&p.price===line.price)
  check(product&&Number.isSafeInteger(qty)&&qty>0,'Refresh the product price or quantity.')
  const share=line.rebate??Math.round(discount*(value/gross))
  const tracked=product.trackStock!==false
  const before=quantity(b,sku,'Shop')
  const cost=tracked?totalCost(take(b,sku,'Shop',qty,today(date))):product.cost===undefined?null:product.cost*qty
  b.events.unshift({...(tracked?{before,after:before-qty}:{}),id:'S-'+ (++b.revision),kind:'sale',actor,date,ref,sku,qty:-qty,cost,amount:value-share,location:'Shop',supplier:'',parent:'',due:'',detail:'Cashier POS'})
  gross-=value
  discount-=share
 }
}
const prefixes:Fields={request:'PR',rfq:'RFQ',quote:'SQ',order:'PO',receive:'GRN',invoice:'INV',payment:'PAY',return:'RT',transfer:'TR',count:'ST',adjust:'ADJ'}
export const nextRequest=(b:Book)=>'PR-'+String(b.revision+1).padStart(4,'0')
export const nextOrder=(b:Book)=>'PO-'+String(b.revision+1).padStart(4,'0')
export function orderDocuments(b:Book){
 const groups=new Map<string,Event[]>()
 for(const e of b.events)if(e.kind==='order'){
  const key=e.poNumber||e.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key)!.push(e)
 }
 return Array.from(groups,([id,lines])=>{
  const first=lines[0]
  const pending=lines.reduce((n,l)=>n+remaining(b,l),0)
  const decision=b.events.find(e=>e.parent===id&&['orderClosed','orderCancelled'].includes(e.kind))
  const status=decision?.kind==='orderCancelled'?'Cancelled':decision?'Closed':!pending?'Received':
   pending===lines.reduce((n,l)=>n+l.qty,0)?'Open':'Partially Received'
  const total=lines.reduce((n,l)=>n+l.amount,0)
  const vat=lines.reduce((n,l)=>n+(l.vat||0),0)
  return {id,first,lines,status,total,vat,decision}
 })
}
export function orderTax(net:number,product:Product|undefined,standard:number){
 const rate=standard&&!product?.stationExempt?product?.taxPercent??standard:0
 return {rate,vat:Math.round(net*rate/100)}
}
export function receiptDocuments(b:Book){
 const groups=new Map<string,Event[]>()
 for(const e of b.events)if(e.kind==='receive'){
  const key=e.grn||e.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key)!.push(e)
 }
 return Array.from(groups,([id,lines])=>({id,lines,first:lines[0],po:lines[0].poNumber||lines[0].parent.split('/')[0],
  qty:lines.reduce((n,l)=>n+l.qty,0),total:lines.reduce((n,l)=>n+l.amount,0),vat:lines.reduce((n,l)=>n+(l.vat||0),0)}))
}
const covers=(invoice:Event,id:string)=>invoice.receiptIds?.includes(id)??invoice.parent===id
const isCancelled=(b:Book,invoice:Event)=>b.events.some(t=>t.kind==='invoiceCancelled'&&t.parent===invoice.id)
export function billableReceipts(b:Book){
 const billed=new Set(b.events.filter(t=>t.kind==='invoice'&&!isCancelled(b,t)).flatMap(t=>t.receiptIds||[t.parent]))
 return receiptDocuments(b).map(doc=>{
  const lines=doc.lines.filter(l=>!billed.has(l.id))
  const credits=b.events.filter(t=>t.kind==='return'&&lines.some(l=>l.id===t.parent)).reduce((n,t)=>n+t.amount,0)
  return {...doc,lines,credits,qty:lines.reduce((s,l)=>s+l.qty,0),total:lines.reduce((s,l)=>s+l.amount,0),vat:lines.reduce((s,l)=>s+(l.vat||0),0)}
 }).filter(doc=>doc.lines.length)
}
export const supplierPaymentMethods=['Bank Transfer','Cash','Mobile Money','Cheque','Other']
function cancelledPayments(b:Book){
 return new Map(b.events.filter(t=>t.kind==='paymentCancelled').map(t=>[t.parent,t]))
}
export function paymentDocuments(b:Book){
 const voids=cancelledPayments(b)
 const invoices=new Map(b.events.filter(e=>e.kind==='invoice').map(e=>[e.id,e]))
 return b.events.filter(e=>e.kind==='payment').map(payment=>{
  const invoice=invoices.get(payment.parent)
  const cancellation=voids.get(payment.id)
  const balance=invoice?remaining(b,invoice):0
  const status=cancellation?'Cancelled':(payment.balanceAfter??balance)>0?'Partially Paid':'Paid'
  return {payment,invoice,cancellation,balance,status}
 })
}
export function invoiceDocuments(b:Book,day:string){
 const voids=cancelledPayments(b)
 const receipts=receiptDocuments(b)
 return b.events.filter(e=>e.kind==='invoice').map(invoice=>{
  const receipt=receipts.find(r=>r.lines.some(l=>l.id===invoice.parent))
  const lines=receipt?.lines.filter(l=>covers(invoice,l.id))||[]
  const payments=b.events.filter(t=>t.kind==='payment'&&t.parent===invoice.id&&!voids.has(t.id))
  const paid=payments.reduce((n,t)=>n+t.amount,0)
  const cancelled=isCancelled(b,invoice)
  const credits=cancelled?0:b.events.filter(t=>t.kind==='return'&&covers(invoice,t.parent)).reduce((n,t)=>n+t.amount,0)
  const balance=remaining(b,invoice)
  const status=cancelled?'Cancelled':!balance?paid?'Paid':'Credited':paid?'Partially Paid':invoice.due<day?'Overdue':'Posted'
  return {invoice,receipt,lines,payments,paid,credits,balance,status}
 })
}
export function taxShare(source:Event,prior:number,qty:number){
 const share=(units:number)=>Math.round((source.vat||0)*(units/source.qty))
 return share(prior+qty)-share(prior)
}
export const nextReturn=(b:Book)=>'PRN-'+String(b.revision+1).padStart(4,'0')
export function returnableItems(b:Book,grn:string){
 const receipt=receiptDocuments(b).find(d=>d.id===grn)
 return (receipt?.lines||[]).map(line=>{
  const prior=b.events.filter(t=>t.kind==='return'&&t.parent===line.id).reduce((n,t)=>n+t.qty,0)
  const stock=b.lots.filter(l=>l.source===line.id&&l.sku===line.sku&&l.location===line.location).reduce((n,l)=>n+l.qty,0)
  return {line,prior,available:Math.max(0,Math.min(stock,line.qty-prior))}
 })
}
export function returnDocuments(b:Book){
 const groups=new Map<string,Event[]>()
 const states=new Map<string,string>()
 for(const e of b.events){
  if(e.kind==='returnDecision'&&!states.has(e.parent))states.set(e.parent,e.detail)
  if(e.kind!=='return'&&e.kind!=='returnDraft')continue
  const key=e.returnNumber||e.id
  if(!groups.has(key))groups.set(key,[])
  const lines=groups.get(key)!
  if(!lines.length||lines[0].kind===e.kind)lines.push(e)
 }
 return Array.from(groups,([id,lines])=>{
  const first=lines[0],posted=first.kind==='return'
  const state=states.get(id)
  const status=posted?state==='Completed'?'Completed':'Posted':state||'Pending'
  return {id,lines,first,posted,status,grn:first.grn||first.parent.split('/')[0],
   qty:lines.reduce((n,l)=>n+l.qty,0),total:lines.reduce((n,l)=>n+l.amount,0),vat:lines.reduce((n,l)=>n+(l.vat||0),0)}
 })
}
export function requestLines(r:Event):Array<Event & Partial<RequestLine>>{
 return r.lines?r.lines.map((line,i)=>({...r,...line,id:i?r.id+'/'+(i+1):r.id})):[r]
}
export function requisitions(b:Book){
 const byId=new Map(b.events.map(e=>[e.id,e]))
 const orders=new Map<string,Event>()
 const cancelled=new Set(b.events.filter(e=>e.kind==='orderCancelled').map(e=>e.parent))
 const decisions=new Map<string,string>()
 for(const event of b.events){
  if(event.kind==='requestDecision'&&!decisions.has(event.parent))decisions.set(event.parent,event.detail)
  if(event.kind==='order'&&!cancelled.has(event.poNumber||event.id)){
   if(event.sourceLine){orders.set(event.sourceLine,event);continue}
   const quote=byId.get(event.parent)
   const rfq=quote&&byId.get(quote.parent)
   if(rfq)orders.set(rfq.parent,event)
  }
 }
 return b.events.filter(e=>e.kind==='request').map(request=>{
  const lines=requestLines(request)
  const linked=lines.map(line=>orders.get(line.id))
  const status=linked.every(order=>order&&remaining(b,order)===0)?'Received':linked.some(Boolean)?'Issued':
   decisions.get(request.id)??(request.lines?'Pending':'Approved')
  return {request,lines,status,available:lines.filter(line=>!orders.has(line.id))}
 })
}
export function eligibleRequests(b:Book){
 return requisitions(b).filter(r=>r.status==='Approved'||r.status==='Issued').flatMap(r=>r.available)
}
export const nextRfq=(b:Book)=>'RFQ-'+String(b.revision+1).padStart(4,'0')
export const nextQuote=(b:Book)=>'SQ-'+String(b.revision+1).padStart(4,'0')
export function quoteDocuments(b:Book,asOf:string){
 const groups=new Map<string,Event[]>()
 const events=new Map(b.events.map(e=>[e.id,e]))
 const cancelled=new Set(b.events.filter(e=>e.kind==='orderCancelled').map(e=>e.parent))
 const awarded=new Set(b.events.filter(e=>e.kind==='order'&&!cancelled.has(e.poNumber||e.id)).map(e=>e.parent))
 const requests=requisitions(b)
 for(const e of b.events)if(e.kind==='quote'){
  const key=e.quoteId||e.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key)!.push(e)
 }
 return Array.from(groups,([id,lines])=>{
  const first=lines[0],invite=events.get(first.parent)
  const rfq=invite?.rfqNumber||first.parent,pr=invite?.parent.split('/')[0]||''
  const request=requests.find(r=>r.request.id===pr)
  const sources=lines.map(l=>events.get(l.parent)?.parent)
  const decision=b.events.find(e=>e.kind==='quoteDecision'&&e.parent===id)
  const expired=!!first.due&&first.due<asOf
  const status=lines.some(l=>awarded.has(l.id))?'Selected':decision?.detail==='Rejected'?'Rejected':
   expired?'Expired':decision?.detail||'Under Review'
  const usable=!expired&&status!=='Rejected'&&request?.status!=='Cancelled'&&b.suppliers.some(s=>s.name===first.supplier&&s.active!==false)
  const complete=!!request&&request.lines.length===sources.length&&request.lines.every(l=>sources.includes(l.id))
  const total=lines.reduce((n,l)=>n+l.amount,0)
  const vat=lines.reduce((n,l)=>n+(l.vat||0),0)
  return {id,first,pr,rfq,lines,total,vat,status,usable,complete,decision}
 })
}
export function pendingInvites(b:Book){
 const available=eligibleRequests(b)
 const quoted=new Set(b.events.filter(e=>e.kind==='quote').map(e=>e.parent))
 return rfqDocuments(b).map(doc=>({...doc,entries:doc.entries.filter(e=>!quoted.has(e.id)&&
  available.some(l=>l.id===e.parent)&&b.suppliers.some(s=>s.name===e.supplier&&s.active!==false))})).filter(d=>d.entries.length)
}
export function rfqDocuments(b:Book){
 const groups=new Map<string,Event[]>()
 const quoted=new Set(b.events.filter(e=>e.kind==='quote').map(e=>e.parent))
 const available=new Set(eligibleRequests(b).map(l=>l.id))
 const cancelled=new Set(requisitions(b).filter(r=>r.status==='Cancelled').map(r=>r.request.id))
 for(const e of b.events)if(e.kind==='rfq'){
  const key=e.rfqNumber||e.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key)!.push(e)
 }
 return Array.from(groups,([id,entries])=>{
  const first=entries[0],pr=first.parent.split('/')[0]
  const lines=Array.from(new Map(entries.map(e=>[e.parent,e])).values())
  const suppliers=[...new Set(entries.map(e=>e.supplier))]
  const received=entries.filter(e=>quoted.has(e.id)).length
  const pending=entries.filter(e=>available.has(e.parent)&&!quoted.has(e.id)).length
  const status=cancelled.has(pr)?'Cancelled':!lines.some(l=>available.has(l.parent))?'Closed':
   !pending?'Quoted':received?'In Progress':'Open'
  return {id,first,pr,lines,suppliers,received,pending,status,entries}
 })
}
export function post(b:Book,kind:string,input:Fields,actor:string,date:string,target?:Book,exempt?:Set<string>){
 const text=(k:string,required=true)=>{
  const v=input[k]??''
  check(typeof v==='string'&&v.length<=120&&(!required||v.trim()),'Check '+k+'.')
  return v.trim()
 }
 const units=(k:string,min=1)=>{
  const v=text(k)
  check(/^\d{1,7}$/.test(v)&&Number(v)>=min,'Check '+k+' in whole units.')
  return Number(v)
 }
 const money=(k:string)=>{
  const v=text(k)
  check(/^\d{1,7}(\.\d{1,2})?$/.test(v)&&Number(v)>0,'Enter a positive '+k+' with up to two decimal places.')
  return Math.round(Number(v)*100)
 }
 const day=(k:string,required=true)=>{
  const v=text(k,required)
  if(!v)return ''
  check(/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v),'Check '+k+'.')
  return v
 }
 const unique=(names:string[],v:string)=>check(!names.some(n=>n.toLowerCase()===v.toLowerCase()),'This record already exists.')
 const id=(kind==='return'&&input.lines!==undefined?'PRN':prefixes[kind]||'LOG')+'-'+String(++b.revision).padStart(4,'0')
 const e:Event={id,kind,date,actor,sku:'',location:'',qty:0,amount:0,cost:null,ref:text('ref',false),supplier:'',parent:'',detail:'',due:''}
 const parent=kind==='rfq'?eligibleRequests(b).find(t=>t.id===input.parent):b.events.find(t=>t.id===input.parent)
 const linked=(k:string)=>{
  check(parent?.kind===k,'Select a valid '+k+'.')
  Object.assign(e,{parent:parent.id,sku:parent.sku,supplier:parent.supplier,qty:parent.qty,location:parent.location})
  return parent
 }
 const supplier=(existing='')=>{
  check(b.suppliers.some(s=>s.name===input.supplier&&(s.active!==false||s.name===existing)),'Select an active supplier.')
  e.supplier=input.supplier
 }
 const location=()=>{
  check(b.locations.includes(input.location),'Select a stock location.')
  e.location=input.location
 }
 const product=()=>{
  const p=b.products.find(p=>p.sku===input.sku)
  check(p,'Select a product.')
  check(kind==='price'||p.trackStock!==false,'Choose a stock-tracked product.')
  e.sku=p.sku
  return p
 }
 switch(kind){
 case 'categories':case 'brands':case 'units':case 'locations':{
  const group=text('group',false)
  if(group)check(kind==='categories'&&b.categories.includes(group)&&!group.includes(' / '),'Select a parent category.')
  const name=text('name')
  check(!name.includes(' / '),'Remove the category separator from the name.')
  e.detail=(group?group+' / ':'')+name
  unique(b[kind],e.detail)
  b[kind].push(e.detail)
  break
 }
 case 'supplier':{
  e.supplier=text('name')
  const original=text('original',false)
  const previous=original?b.suppliers.find(s=>s.name===original):undefined
  check(!original||previous&&original===e.supplier,'Reopen the supplier to edit its details.')
  const others=b.suppliers.filter(s=>s!==previous)
  unique(others.map(s=>s.name),e.supplier)
  const code=text('code',false)
  if(code)unique(others.map(s=>s.code??''),code)
  const category=input.category===undefined?'Other':text('category')
  check(supplierCategories.includes(category),'Select a supplier category.')
  const email=text('email',false)
  check(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid email address.')
  const entry:Supplier={name:e.supplier,contact:text('contact'),phone:text('phone'),category,code,email,
   active:input.active!=='0',address:text('address',false),tpin:text('tpin',false),terms:text('terms',false),
   bank:text('bank',false),accountNumber:text('accountNumber',false),accountName:text('accountName',false)}
  if(previous)b.suppliers[b.suppliers.indexOf(previous)]=entry
  else b.suppliers.push(entry)
  e.detail=previous?'Updated supplier':'Registered supplier'
  break
 }
 case 'productEntry':case 'product':{
  const entry=kind==='productEntry'
  const editSku=entry?text('editSku',false):''
  const previous=editSku?b.products.find(p=>p.sku===editSku):undefined
  check(!editSku||previous,'Product no longer exists.')
  let sku=text('sku',!entry)
  if(!previous)sku=sku.toUpperCase()
  const barcode=text('barcode',false)
  if(!sku){
   let next=b.products.length
   do{sku='SKU-'+String(++next).padStart(5,'0')}while(b.products.some(p=>p.sku.toUpperCase()===sku||p.barcode.toUpperCase()===sku))
  }
  check(!previous||sku===previous.sku,'An existing SKU cannot be changed.')
  const others=b.products.filter(p=>p!==previous)
  unique(others.flatMap(p=>[p.sku,p.barcode]),sku)
  if(barcode)unique(others.flatMap(p=>[p.sku,p.barcode]),barcode)
  const category=text('category'),brand=text('brand',false),unit=text('unit')
  if(entry&&input.newCategory==='1')post(b,'categories',{name:category},actor,date)
  check(b.categories.includes(category)&&(!brand||b.brands.includes(brand))&&b.units.includes(unit),'Check category, brand and unit.')
  e.sku=sku;e.amount=money('price');e.detail=text('name')
  e.kind=previous?'editProduct':'product'
  const item:Product={sku,name:e.detail,category,brand,unit,barcode,price:e.amount,min:units('min',0)}
  if(entry){
   item.service=input.service==='1'
   item.trackStock=!item.service&&input.trackStock!=='0'
   if(!item.trackStock){
    check(!quantity(b,sku)&&!b.events.some(t=>t.sku===sku&&t.kind==='order'&&remaining(b,t)>0),'Clear stock and outstanding purchase orders before disabling tracking.')
    item.min=0
   }
   if(previous&&previous.unit!==unit)check(!quantity(b,sku),'Cannot change units while stock remains.')
   const tax=text('taxPercent',false)
   if(tax){
    check(/^\d{1,3}(\.\d{1,2})?$/.test(tax)&&Number(tax)<=100,'Enter VAT from 0 to 100%.')
    item.taxPercent=Number(tax)
   }
   if(text('cost',false))item.cost=money('cost')
   if(text('price2',false))item.price2=money('price2')
   if(input.image){
    check(typeof input.image==='string'&&input.image.length<=32768&&/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(input.image),'Choose a valid, compressed product picture.')
    item.image=input.image
   }
   if(text('supplier',false)){
    if(input.newSupplier==='1')post(b,'supplier',{name:input.supplier,contact:input.contact,phone:input.phone},actor,date)
    supplier(previous?.supplier)
    item.supplier=e.supplier
   }
   if(!item.service){
    item.condition=text('condition',false)||'NEW'
    check(['NEW','OPEN_BOX','USED','DEMO','REFURBISHED'].includes(item.condition),'Select a valid condition.')
    for(const key of ['conditionNote','accessoryKind','compatIs','compatFits'] as const)if(text(key,false))item[key]=text(key)
    for(const key of ['warrantyMonths','supplierWarrantyMonths','mfrWarrantyMonths'] as const)if(text(key,false))item[key]=units(key,0)
   }
   if(previous&&(item.price!==previous.price||item.price2!==previous.price2||item.taxPercent!==previous.taxPercent)){
    check(input.updatePrice==='1','Price permission required. Reopen this product.')
    if(item.price!==previous.price)post(b,'price',{sku,price:input.price,ref:'Product entry'},actor,date)
   }
  }
  if(previous)b.products[b.products.indexOf(previous)]=item
  else b.products.push(item)
  if(entry&&text('stock',false)&&units('stock',0)>0){
   check(!previous&&item.trackStock,'Use a stock adjustment to change existing stock.')
   check(item.cost,'Enter a positive unit cost for opening stock.')
   post(b,'adjust',{sku,location:'Shop',direction:'Add',qty:input.stock,cost:input.cost,ref:'Opening stock',batch:input.batch,expiry:input.expiry},actor,date)
  }
  break
 }
 case 'price':{
  const p=product()
  e.detail=text('ref')
  p.price=e.amount=money('price')
  break
 }
 case 'request':{
  e.detail=text('ref')
  if(input.lines===undefined){product();location();e.qty=units('qty');break}
  check(input.number===id,'The requisition number changed. Reopen the form.')
  e.requestDate=day('requestDate')
  e.requestedBy=text('requestedBy')
  e.department=text('department',false)
  e.attachment=text('attachment',false)
  e.fileName=text('fileName',false)
  const rows:unknown=JSON.parse(input.lines)
  check(Array.isArray(rows)&&rows.length,'Add at least one item.')
  e.lines=rows.map(row=>{
   const p=b.products.find(item=>item.sku===row?.sku&&item.trackStock!==false)
   check(p,'Select a stock-tracked product for every row.')
   check(b.locations.includes(row.location),'Select a stock location for every row.')
   check(Number.isSafeInteger(row.qty)&&row.qty>0&&row.qty<=9999999,'Enter a positive whole quantity for every item.')
   check(typeof row.remarks==='string'&&row.remarks.length<=120,'Check the item remarks.')
   return {sku:p.sku,name:p.name,unit:p.unit,location:row.location,qty:row.qty,remarks:row.remarks.trim()}
  })
  const first=e.lines[0]
  e.sku=first.sku;e.location=first.location;e.qty=first.qty
  break
 }
 case 'requestDecision':{
  const request=linked('request')
  const state=requisitions(b).find(r=>r.request.id===request.id)?.status
  check(state==='Pending'&&input.decision==='Approved'||(state==='Pending'||state==='Approved')&&input.decision==='Cancelled',
   'This requisition can no longer be changed.')
  e.detail=input.decision
  break
 }
 case 'rfq':{
  if(input.number!==undefined){
   check(id===input.number,'The RFQ number changed. Reopen the form.')
   const lines=eligibleRequests(b).filter(l=>l.id.split('/')[0]===input.parent)
   check(lines.length,'Select an approved requisition with outstanding items.')
   const active=b.suppliers.filter(s=>s.active!==false).map(s=>s.name)
   const all=input.all==='1'
   const names:unknown=all?active:JSON.parse(input.suppliers||'[]')
   check(Array.isArray(names)&&names.length&&new Set(names).size===names.length&&names.every(n=>active.includes(n)),'Choose active suppliers.')
   const issued=day('issued'),due=day('due'),deadline=text('deadline')
   check(/^([01]\d|2[0-3]):[0-5]\d$/.test(deadline)&&due>=issued,'Check the quote deadline and RFQ date.')
   const invited=new Set(b.events.filter(t=>t.kind==='rfq').map(t=>JSON.stringify([t.parent,t.supplier])))
   const entries:Event[]=[]
   for(const line of lines)for(const name of names){
    check(!invited.has(JSON.stringify([line.id,name])),name+' already has an RFQ for '+line.id+'. Select another supplier.')
    entries.push({...e,rfqNumber:id,id:entries.length?id+'/'+(entries.length+1):id,
     parent:line.id,supplier:name,sku:line.sku,qty:line.qty,location:line.location,due})
   }
   const first=entries[0]
   Object.assign(first,{requestDate:issued,deadline,openToAll:all,ref:text('ref'),detail:text('notes',false),
    delivery:text('delivery'),attachment:text('attachment',false),fileName:text('fileName',false)})
   b.events=entries.concat(b.events)
   return first
  }
  const r=linked('request');supplier();e.due=day('due')
  check(!b.events.some(t=>t.parent===r.id&&t.supplier===e.supplier),'This supplier already has this request.')
  break
 }
 case 'quote':{
  if(input.decision){
   const doc=quoteDocuments(b,today(date)).find(d=>d.id===input.parent)
   check(doc&&['Under Review','Evaluated','Rejected'].includes(doc.status)&&['Evaluated','Rejected','Under Review'].includes(input.decision),'This quotation cannot be changed.')
   e.kind='quoteDecision';e.parent=doc.id;e.detail=input.decision;e.supplier=doc.first.supplier
   break
  }
  if(input.lines!==undefined){
   supplier()
   const rfq=pendingInvites(b).find(r=>r.id===input.parent)
   const invitations=rfq?.entries.filter(l=>l.supplier===e.supplier)
   check(invitations?.length,'Choose an RFQ and an invited supplier with outstanding items.')
   const rows:unknown=JSON.parse(input.lines)
   check(Array.isArray(rows)&&rows.length===invitations.length,'Reload the outstanding RFQ items.')
   e.ref=text('ref');e.requestDate=day('issued');e.due=day('due')
   check(e.due>=e.requestDate,'Validity must include the quote date.')
   check(!b.events.some(t=>t.kind==='quote'&&t.supplier===e.supplier&&t.ref.toLowerCase()===e.ref.toLowerCase()),'This supplier quote number is already recorded.')
   e.terms=text('terms',false);e.lead=text('lead',false);e.notes=text('notes',false)
   const rate=Number(text('rate'))
   check(Number.isFinite(rate)&&rate>=0&&rate<=100,'Invalid tax rate.')
   const available=eligibleRequests(b)
   const entries:Event[]=invitations.map((invite,i)=>{
    const row=rows[i],line=available.find(l=>l.id===invite.parent)
    check(line&&row?.id===invite.id,'The requested items changed. Reload this RFQ.')
    check(typeof row.cost==='string'&&/^\d{1,7}(\.\d{1,2})?$/.test(row.cost)&&Number(row.cost)>0,'Enter each unit cost with up to two decimal places.')
    const cost=Math.round(Number(row.cost)*100),net=cost*line.qty
    const p=b.products.find(t=>t.sku===line.sku)
    const tax=orderTax(net,p,exempt?.has(line.sku)?0:rate)
    return {...e,...tax,id:i?id+'/'+(i+1):id,quoteId:id,parent:invite.id,sku:line.sku,qty:line.qty,location:line.location,
     productName:line.name||p?.name,spec:line.remarks,cost,amount:net+tax.vat}
   })
   const total=entries.reduce((n,l)=>n+l.amount,0)
   check(Number.isSafeInteger(total)&&total===Number(input.total),'Check the quote total and station VAT settings.')
   b.events=entries.concat(b.events)
   return entries[0]
  }
  const q=linked('rfq')
  check(eligibleRequests(b).some(l=>l.id===q.parent),'This requisition item has been ordered or cancelled.')
  check(b.suppliers.some(s=>s.name===q.supplier&&s.active!==false),'Select an active supplier.')
  check(!b.events.some(t=>t.parent===q.id),'Quotation already captured.')
  e.cost=money('cost');e.ref=text('ref')
  break
 }
 case 'order':
  if(input.decision){
   const doc=orderDocuments(b).find(d=>d.id===input.parent)
   check(doc&&((doc.status==='Open'&&input.decision==='Cancelled')||(doc.status==='Received'&&input.decision==='Closed')),'This order cannot be changed.')
   e.kind='order'+input.decision;e.parent=doc.id;e.supplier=doc.first.supplier
   break
  }
  if(input.lines!==undefined){
   check(input.number===id,'The PO number changed. Reopen the form.')
   supplier()
   e.requestDate=day('issued');e.due=day('due')
   check(e.due>=e.requestDate,'Delivery cannot precede the order date.')
   e.delivery=text('delivery');e.notes=text('notes',false)
   const rate=Number(text('rate'))
   check(Number.isFinite(rate)&&rate>=0&&rate<=100,'Invalid tax rate.')
   const rows:unknown=JSON.parse(input.lines)
   check(Array.isArray(rows)&&rows.length,'Add at least one item.')
   const available=new Map(eligibleRequests(b).map(l=>[l.id,l]))
   const usable=new Set(quoteDocuments(b,today(date)).filter(d=>d.usable).flatMap(d=>d.lines.map(l=>l.id)))
   const entries:Event[]=rows.map((row,i)=>{
    const p=b.products.find(t=>t.sku===row?.sku&&t.trackStock!==false)
    check(p&&b.locations.includes(row.location),'Select a stock product and location for each item.')
    check(Number.isInteger(row.qty)&&row.qty>0&&row.qty<=9999999,'Enter a positive whole quantity.')
    check(typeof row.cost==='string'&&/^\d{1,7}(\.\d{1,2})?$/.test(row.cost)&&Number(row.cost)>0,'Check each unit cost.')
    check(typeof row.spec==='string'&&row.spec.length<=120,'Check the specification.')
    const cost=Math.round(Number(row.cost)*100)
    const quote=row.quote?b.events.find(t=>t.kind==='quote'&&t.id===row.quote):undefined
    const rfq=row.rfq?b.events.find(t=>t.kind==='rfq'&&t.id===row.rfq):undefined
    if(row.quote)check(quote&&usable.has(quote.id)&&quote.parent===rfq?.id&&quote.cost===cost&&quote.supplier===e.supplier,'Invalid, rejected or expired supplier quotation.')
    if(row.rfq)check(rfq&&rfq.supplier===e.supplier&&rfq.parent===row.source,'Invalid RFQ for this supplier.')
    if(row.source){
     const line=available.get(row.source)
     check(line&&line.sku===p.sku&&line.qty===row.qty&&line.location===row.location,'This PR item is unavailable or has changed.')
     available.delete(row.source)
    }
    const net=cost*row.qty
    const tax=orderTax(net,p,exempt?.has(p.sku)?0:rate)
    return {...e,...tax,id:i?id+'/'+(i+1):id,poNumber:id,sku:p.sku,productName:p.name,qty:row.qty,location:row.location,
     spec:row.spec.trim(),cost,amount:net+tax.vat,parent:quote?.id||rfq?.id||'',sourceLine:row.source||''}
   })
   check(Number.isSafeInteger(entries.reduce((n,t)=>n+t.amount,0)),'Order total is too large.')
   check(entries.reduce((n,t)=>n+t.amount,0)===Number(input.total),'Order total changed. Refresh products and tax settings.')
   b.events=entries.concat(b.events)
   return entries[0]
  }
  if(input.parent){
   const q=linked('quote')
   check(quoteDocuments(b,today(date)).some(d=>d.usable&&d.lines.some(l=>l.id===q.id)),'Quotation is no longer available.')
   const source=b.events.find(r=>r.id===q.parent)
   check(source&&eligibleRequests(b).some(line=>line.id===source.parent),'This request already has a purchase order or was cancelled.')
   check(b.suppliers.some(s=>s.name===q.supplier&&s.active!==false),'Choose a quote from an active supplier.')
   const requestOf=(quote:Event)=>b.events.find(t=>t.id===quote.parent)?.parent
   const bids=b.events.filter(t=>t.kind==='quote'&&requestOf(t)===requestOf(q))
   check(!b.events.some(t=>t.kind==='order'&&bids.some(bid=>bid.id===t.parent)),'This request already has a purchase order.')
   e.cost=q.cost
  }else{
   product();supplier();location();e.qty=units('qty');e.cost=money('cost')
  }
  e.due=day('due')
  break
 case 'receive':{
  if(input.lines!==undefined){
   const doc=orderDocuments(b).find(o=>o.id===input.parent)
   check(doc&&['Open','Partially Received'].includes(doc.status),'Select an outstanding purchase order.')
   e.poNumber=doc.id;e.grn=id;e.supplier=doc.first.supplier;e.ref=text('ref')
   e.receivedDate=day('receivedDate');e.receivedBy=text('receivedBy')
   check(e.receivedDate<=today(date)&&e.receivedDate>=(doc.first.requestDate||today(doc.first.date)),'Check the receipt date against the PO date and today.')
   e.notes=text('notes',false);e.expiry=day('expiry',false);e.detail=text('batch',false)||id
   e.attachment=text('attachment',false);e.fileName=text('fileName',false)
   check(!e.expiry||e.expiry>=today(date),'Cannot receive expired goods.')
   check(!b.events.some(t=>t.kind==='receive'&&t.supplier===e.supplier&&t.ref.toLowerCase()===e.ref.toLowerCase()),'This supplier delivery note has already been received.')
   const location=text('location',false)
   const rows:unknown=JSON.parse(input.lines)
   check(Array.isArray(rows)&&rows.length,'Enter at least one received quantity.')
   const outstanding=new Map(doc.lines.map(o=>[o.id,o]))
   const entries:Event[]=rows.map((row,i)=>{
    const order=outstanding.get(row?.id)
    check(order,'Invalid or repeated purchase order item.')
    outstanding.delete(order.id)
    const p=b.products.find(p=>p.sku===order.sku)
    check(p&&p.trackStock!==false,'Choose a stock-tracked product.')
    const pending=remaining(b,order)
    check(Number.isSafeInteger(row.qty)&&row.qty>0&&row.qty<=pending,'Quantity exceeds outstanding order or is invalid.')
    const destination=location||order.location
    check(b.locations.includes(destination),'Choose a stock location.')
    const vat=taxShare(order,order.qty-pending,row.qty)
    return {...e,id:i?id+'/'+(i+1):id,parent:order.id,sku:p.sku,productName:order.productName||p.name,
     location:destination,qty:row.qty,cost:order.cost,rate:order.rate,vat,amount:row.qty*(order.cost||0)+vat}
   })
   for(const line of entries){
    line.before=quantity(b,line.sku,line.location);line.after=line.before+line.qty
    b.lots.push({sku:line.sku,location:line.location,source:line.id,cost:line.cost,qty:line.qty,batch:line.detail,expiry:line.expiry||''})
   }
   b.events=entries.concat(b.events)
   return entries[0]
  }
  const order=linked('order')
  check(b.products.find(p=>p.sku===e.sku)?.trackStock!==false,'This item does not track stock.')
  e.qty=units('qty');e.cost=order.cost;e.detail=text('batch');e.ref=text('ref')
  check(e.qty<=remaining(b,order),'Quantity exceeds outstanding order.')
  e.vat=taxShare(order,order.qty-remaining(b,order),e.qty)
  const expiry=day('expiry',false)
  check(!expiry||expiry>=today(date),'Cannot receive expired goods.')
  e.expiry=expiry
  e.before=quantity(b,e.sku,e.location);e.after=e.before+e.qty
  b.lots.push({sku:e.sku,location:e.location,source:id,cost:e.cost,qty:e.qty,batch:e.detail,expiry})
  break
 }
 case 'invoice':{
  if(input.cancel){
   const invoice=b.events.find(t=>t.kind==='invoice'&&t.id===input.cancel)
   const voids=cancelledPayments(b)
   check(invoice&&!isCancelled(b,invoice)&&!b.events.some(t=>t.kind==='payment'&&t.parent===invoice.id&&!voids.has(t.id)),'Only unpaid invoices can be cancelled.')
   e.kind='invoiceCancelled';e.parent=invoice.id;e.supplier=invoice.supplier;e.ref=invoice.ref
   break
  }
  if(input.grn!==undefined){
   const receipt=billableReceipts(b).find(r=>r.id===input.grn)
   check(receipt&&JSON.stringify(receipt.lines.map(l=>l.id))===input.receiptIds,'Receipt already billed or changed. Refresh and select the GRN again.')
   e.ref=text('ref');e.supplier=receipt.first.supplier
   check(!b.events.some(t=>t.kind==='invoice'&&t.supplier===e.supplier&&t.ref.toLowerCase()===e.ref.toLowerCase()&&!isCancelled(b,t)),'This supplier invoice number is already posted.')
   e.invoiceDate=day('invoiceDate');e.due=day('due')
   check(e.due>=e.invoiceDate,'Payment due date cannot precede the invoice date.')
   e.grn=receipt.id;e.parent=receipt.lines[0].id;e.receiptIds=receipt.lines.map(l=>l.id)
   e.amount=receipt.total;e.vat=receipt.vat;e.qty=receipt.qty
   e.terms=text('terms',false);e.detail=text('reason',false);e.notes=text('notes',false)
   e.attachment=text('attachment',false);e.fileName=text('fileName',false)
   break
  }
  const receipt=linked('receive')
  e.ref=text('ref');e.due=day('due');e.cost=receipt.cost
  e.vat=receipt.vat||0
  check(!b.events.some(t=>t.kind==='invoice'&&!isCancelled(b,t)&&(covers(t,receipt.id)||(t.supplier===e.supplier&&t.ref.toLowerCase()===e.ref.toLowerCase()))),'Invoice or receipt already posted.')
  break
 }
 case 'payment':{
  if(input.cancel){
   const payment=b.events.find(t=>t.kind==='payment'&&t.id===input.cancel)
   check(payment&&!cancelledPayments(b).has(payment.id),'This payment is not available for cancellation.')
   e.kind='paymentCancelled';e.parent=payment.id;e.supplier=payment.supplier;e.detail=text('reason')
   break
  }
  const invoice=linked('invoice')
  e.qty=0;e.amount=money('amount')
  if(input.method!==undefined){
   e.method=text('method')
   check(supplierPaymentMethods.includes(e.method),'Choose a valid payment method.')
   e.paymentDate=day('paymentDate')
   check(e.paymentDate<=today(date)&&e.paymentDate>=(invoice.invoiceDate||today(invoice.date)),'Payment date must be between the invoice date and today.')
   e.notes=text('notes',false)
   e.ref=text('ref',false)||e.id
  }else e.ref=text('ref')
  e.balanceAfter=remaining(b,invoice)-e.amount
  check(e.balanceAfter>=0,'Payment exceeds the outstanding balance.')
  check(!b.events.some(t=>t.kind==='payment'&&t.ref.toLowerCase()===e.ref.toLowerCase()),'Payment reference already recorded.')
  break
 }
 case 'return':{
  if(input.lines!==undefined||input.decision){
   const previous=input.decision?returnDocuments(b).find(d=>d.id===input.parent):undefined
   if(input.decision){
    check(previous&&((previous.status==='Pending'&&['Approved','Cancelled'].includes(input.decision))||
     (previous.status==='Approved'&&['Posted','Cancelled'].includes(input.decision))||
     (previous.status==='Posted'&&input.decision==='Completed')),'This return can no longer be changed.')
    if(input.decision!=='Posted'){
     e.kind='returnDecision';e.parent=previous.id;e.detail=input.decision;e.supplier=previous.first.supplier
     break
    }
   }else check(input.number===id,'Return number changed. Reopen the form.')
   const grn=previous?.grn||text('grn')
   const items=returnableItems(b,grn)
   const rows:unknown=previous?previous.lines.map(l=>({id:l.parent,qty:l.qty})):JSON.parse(input.lines)
   check(Array.isArray(rows)&&rows.length,'Enter at least one return quantity.')
   const draft=!previous&&input.draft==='1'
   e.kind=draft?'returnDraft':'return';e.grn=grn;e.returnNumber=previous?.id||id
   const returnDate=previous?.first.returnDate||day('returnDate');e.returnDate=returnDate
   e.ref=previous?.first.ref||text('ref');e.notes=previous?.first.notes??text('notes',false)
   const used=new Set<string>(),credits=new Map<string,number>()
   const entries:Event[]=rows.map((row,i)=>{
    const item=items.find(r=>r.line.id===row?.id)
    check(item&&!used.has(item.line.id),'Invalid or repeated GRN item.')
    const {line,prior,available}=item
    used.add(line.id)
    check(returnDate>=(line.receivedDate||today(line.date))&&returnDate<=today(date),'Return date must be between receipt and today.')
    check(Number.isSafeInteger(row.qty)&&row.qty>0&&row.qty<=available,'Return quantity exceeds available stock from this receipt.')
    const vat=taxShare(line,prior,row.qty),amount=row.qty*(line.cost||0)+vat
    const bill=b.events.find(t=>t.kind==='invoice'&&covers(t,line.id)&&!isCancelled(b,t))
    if(bill){
     const credit=(credits.get(bill.id)||0)+amount
     check(credit<=remaining(b,bill),'The return exceeds the unpaid invoice balance.')
     credits.set(bill.id,credit)
    }
    return {...e,id:i?id+'/'+(i+1):id,parent:line.id,sku:line.sku,productName:line.productName,
     supplier:line.supplier,location:line.location,cost:line.cost,qty:row.qty,amount,vat,rate:line.rate}
   })
   if(!draft)for(const line of entries){
    line.before=quantity(b,line.sku,line.location)
    take(b,line.sku,line.location,line.qty,'',line.parent)
    line.after=line.before-line.qty
   }
   b.events=entries.concat(b.events)
   return entries[0]
  }
  const r=linked('receive')
  e.qty=units('qty');e.cost=r.cost;e.ref=text('ref')
  const invoice=b.events.find(t=>t.kind==='invoice'&&covers(t,r.id)&&!isCancelled(b,t))
  e.vat=taxShare(r,b.events.filter(t=>t.kind==='return'&&t.parent===r.id).reduce((n,t)=>n+t.qty,0),e.qty)
  check(!invoice||remaining(b,invoice)>=e.qty*(r.cost??0)+e.vat,'The return exceeds the unpaid invoice balance.')
  e.before=quantity(b,e.sku,e.location);e.after=e.before-e.qty
  take(b,e.sku,e.location,e.qty,'',r.id)
  break
 }
 case 'count':case 'adjust':{
  product();location();e.ref=text('ref')
  const count=kind==='count',before=quantity(b,e.sku,e.location)
  check(count||['Add','Remove'].includes(input.direction),'Select adjustment direction.')
  e.qty=count?units('qty',0)-before:units('qty')*(input.direction==='Add'?1:-1)
  e.before=before;e.after=before+e.qty
  e.detail=before+' → '+(before+e.qty)
  if(e.qty>0){
   e.cost=money('cost');e.expiry=day('expiry',false)
   b.lots.push({sku:e.sku,location:e.location,source:id,cost:e.cost,qty:e.qty,batch:text('batch',false)||id,expiry:e.expiry})
  }else if(e.qty<0)take(b,e.sku,e.location,-e.qty,'','',text('batch',false))
  break
 }
 case 'transfer':{
  const p=product();location();e.qty=units('qty');e.ref=text('ref')
  const dest=target??b,to=text('to')
  check(dest.locations.includes(to)&&(target||to!==e.location),'Choose a different valid destination.')
  const item=dest.products.find(t=>t.sku===p.sku)
  check(item&&item.trackStock!==false&&item.unit===p.unit&&item.name===p.name,'Create the matching stock-tracked SKU, name and unit at the destination first.')
  e.before=quantity(b,e.sku,e.location);e.after=e.before-e.qty
  if(!target)e.to=to
  const before=quantity(dest,e.sku,to)
  if(!target)e.destinationBefore=before
  const lots=take(b,e.sku,e.location,e.qty,today(date),'',text('batch',false))
  for(const l of lots)dest.lots.push({...l,location:to,source:target?'Transfer '+id:l.source})
  e.detail='To '+to+(target?' · '+text('destination'):'')
  if(target)target.events.unshift({...e,before,after:before+e.qty,kind:'incoming',location:to,id:'IN-'+(++target.revision),detail:'From '+text('origin')+' · '+e.location})
  break
 }
 default:check(false,'Unknown stock operation.')
 }
 if(e.cost!==null)e.amount=e.cost*e.qty+(e.vat||0)
 check(Number.isSafeInteger(e.amount),'Document total is too large.')
 b.events.unshift(e)
 return e
}
