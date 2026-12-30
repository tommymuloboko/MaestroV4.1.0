import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {PaymentDialog,PaymentList} from './SupplierPayments'
import {paymentDocuments} from '../stockroom'
import {ReturnDialog,ReturnList} from './PurchaseReturns'
import {returnDocuments} from '../stockroom'
import {InvoiceDialog,InvoiceList} from './SupplierInvoices'
import {invoiceDocuments} from '../stockroom'
import {GoodsReceipt,DeliveryList} from './GoodsReceipt'
import {receiptDocuments} from '../stockroom'
import {QuoteDialog,QuoteList,bestQuote} from './SupplierQuotes'
import {quoteDocuments} from '../stockroom'
import {OrderDialog,OrderList} from './PurchaseOrders'
import {orderDocuments} from '../stockroom'
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {Records} from './Records'
import {Catalogue,InventoryTabs} from './Catalogue'
import {ProductEntry} from './ProductEntry'
import {SupplierDialog} from './SupplierDialog'
import {SupplierStatement} from './SupplierStatement'
import {IconFileText} from '@tabler/icons-react'
import {RequisitionDialog,RequisitionList} from './Requisitions'
import {requisitions,rfqDocuments} from '../stockroom'
import {RfqDialog,RfqList} from './Rfq'
import {useState,type FormEvent,type ReactNode} from 'react'
import {Link,useParams} from 'react-router-dom'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {Modal,Alert} from '@mantine/core'
import {notifications} from '@mantine/notifications'
import {IconPackage,IconTruckDelivery,IconBuildingWarehouse,IconPlus,IconBuildingStore,IconChevronRight,IconRefresh,IconChartBar,IconAlertTriangle} from '@tabler/icons-react'
import {deviceKey,downloadDeviceBook,loadStockroom,saveStockroom,type Station} from '../stockroomData'
import {env} from '@/config/env'
import {useAuth} from '@/hooks/useAuth'
import {useAccess} from '@/features/access/useAccess'
import {stockAction,stockActions,limitDecision,productEntryActions} from '@/features/access/policy'
import {useStationConfig} from '@/hooks/useStationConfig'
import {getStoredStationId} from '@/lib/storage/secureStore'
import {assertOpenDay} from '@/features/dayEnd/lock'
import {post,quantity,today,remaining,emptyBook,sell,type Book,type Fields} from '../stockroom'
import {buyingPages,stockPages,titles,url} from '../pages'
import './stockroom.css'
import './catalogue.css'

const money=(n:number)=>`${stationCurrency.symbol} `+(n/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
const actions:Fields={product:'Add product',categories:'New category',brands:'Add brand',units:'Add unit',locations:'Add warehouse',supplier:'Add supplier',request:'New requisition',rfq:'New RFQ',quote:'Record Quotation',order:'New PO',receive:'Receive Goods',invoice:'Record Invoice',payment:'Record Payment',return:'New Return',adjust:'Adjust stock',count:'Record count',transfer:'Transfer stock',price:'Change price'}
const primary:Fields={shop:'product',overview:'adjust',movements:'transfer',expected:'receive',expiry:'adjust'}
const steps=['request','rfq','quote','order','receive','invoice','payment']
const short=['Request','RFQ','Quote','Order','Receive','Invoice','Pay']
type Row=ReactNode[]
function report(b:Book,page:string,day:string):[string[],Row[]]{
 const events=b.events,orders=events.filter(t=>t.kind==='order'&&remaining(b,t)>0)
 const name=(sku:string)=>b.products.find(p=>p.sku===sku)?.name||sku
 const badge=(label:string,warn=false)=><span className={warn?'sr-tag warn':'sr-tag'}>{label}</span>
 switch(page){
 case 'product':return [['Product','SKU','Barcode','Category','Brand','Unit','Retail price'],b.products.map(p=>[p.name,p.sku,p.barcode,p.category,p.brand,p.unit,money(p.price)])]
 case 'categories':case 'units':case 'brands':case 'locations':
  return [[page==='locations'?'Location':'Name',page==='locations'?'Units on hand':'Products'],b[page].map(n=>[n,page==='locations'?b.lots.reduce((a,l)=>a+(l.location===n?l.qty:0),0):b.products.filter(p=>p[page==='categories'?'category':page==='units'?'unit':'brand']===n).length])]
 case 'supplier':return [['Supplier Name','Code','Category','Status','Contact','Phone','Email','Address','Payment Terms','Open orders','Balance due'],b.suppliers.map(s=>[
  s.name,s.code,s.category||'Other',s.active===false?'Inactive':'Active',s.contact,s.phone,s.email,s.address,s.terms,
  orders.filter(o=>o.supplier===s.name).length,money(events.filter(e=>e.kind==='invoice'&&e.supplier===s.name).reduce((a,e)=>a+remaining(b,e),0))])]
 case 'expiry':return [['Batch','Product','Location','Source','Units','Unit cost','Expiry'],[...b.lots].sort((a,c)=>(a.expiry||'9999').localeCompare(c.expiry||'9999')).map(l=>[l.batch,name(l.sku),l.location,l.source,l.qty,l.cost===null?'Unknown':money(l.cost),l.expiry?badge(l.expiry<day?'Expired · '+l.expiry:l.expiry,l.expiry<day):'No expiry'])]
 case 'shop':case 'overview':return [['Product','SKU','On hand','Shop available','Reorder at','Status','Retail price'],b.products.map(p=>{
  if(p.trackStock===false)return [p.name,p.sku,'—','—','—',p.service?'Service':'Untracked',money(p.price)]
  const n=quantity(b,p.sku,'Shop',day)
  return [p.name,p.sku,quantity(b,p.sku),n,p.min,badge(!n?'Out of stock':n<=p.min?'Reorder':'In stock',n<=p.min),money(p.price)]
 })]
 case 'profit':return [['Product','SKU','Units sold','Net sales incl. VAT','Cost of goods','Margin incl. VAT'],b.products.map(p=>{
  const sales=events.filter(e=>e.kind==='sale'&&e.sku===p.sku)
  const revenue=sales.reduce((a,e)=>a+e.amount,0),cost=sales.reduce((a,e)=>a+(e.cost??0),0),known=sales.every(e=>e.cost!==null)
  return [p.name,p.sku,sales.reduce((a,e)=>a-e.qty,0),money(revenue),known?money(cost):'Incomplete',known?money(revenue-cost):'—']
 })]
 case 'expected':return [['Order','Supplier','Product','Deliver to','Outstanding','Expected'],orders.map(o=>[o.id,o.supplier,name(o.sku),o.location,remaining(b,o),badge(o.due,o.due<day)])]
 case 'movements':return [['Date','Type','Product','Location','Units','Document','Reference','Details','Operator'],events.filter(e=>['adjust','count','receive','return','transfer','incoming','sale'].includes(e.kind)).map(e=>[today(e.date),titles[e.kind],name(e.sku),e.location,e.kind==='return'?-e.qty:e.qty,e.id,e.ref,e.detail,e.actor])]
 case 'price':return [['Product','SKU','Current price','Last change','Reference'],b.products.map(p=>{
  const event=events.find(t=>t.sku===p.sku&&t.kind==='price')
  return [p.name,p.sku,money(p.price),event?today(event.date):'Initial',event?.ref]
 })]
 default:return [['Document','Date','Product','Supplier / location','Units','Value','Status / details','Due','Linked to','Reference','Operator'],events.filter(e=>e.kind===page||(page==='transfer'&&e.kind==='incoming')).map(e=>[
  e.id,today(e.date),name(e.sku),e.supplier||e.location,e.qty||'—',e.amount?money(e.amount):'—',
  page==='order'?badge(remaining(b,e)?remaining(b,e)+' pending':'Received',!!remaining(b,e)):page==='invoice'?badge(remaining(b,e)?money(remaining(b,e))+' due':'Settled',!!remaining(b,e)):e.detail||'Recorded',e.due,e.parent,e.ref,e.actor])]
 }
}
function sample(){
 const b=emptyBook(),now=new Date().toISOString(),due=today(new Date(Date.now()+86400000*7).toISOString())
 function add(kind:string,input:Fields){return post(b,kind,input,'Demo team',now)}
 add('supplier',{name:'Sample Distributors',phone:'000 000 000',contact:'Demo buyer'})
 for(const [sku,name,category,price,cost,qty] of [
  ['OIL-01','Engine Oil 5L','Lubricants','150','88','22'],
  ['CL-02','Coolant 1L','Auto Care','60','42','22'],
  ['WTR-03','Water 500ml','Drinks','10','6','22'],
  ['WB-04','Wiper Blade 18"','Accessories','120','85','14'],
  ['BF-05','Brake Fluid 500ml','Auto Care','75','42','17'],
  ['GR-06','Grease 500g','Lubricants','45','29','12'],
  ['WTR-07','Sparkling Water 1L','Drinks','18','10','5'],
  ['BAR-08','Chocolate Bar','Snacks','15','9','2']]){
  if(!b.categories.includes(category))add('categories',{name:category})
  add('product',{sku,name,category,price,min:'5',unit:'Each'})
  const o=add('order',{sku,location:'Shop',supplier:'Sample Distributors',qty:['OIL-01','CL-02','WTR-03'].includes(sku)?'24':qty,cost,due})
  const r=add('receive',{parent:o.id,qty,batch:'LOT-'+sku,ref:'Delivery '+sku})
  add('invoice',{parent:r.id,ref:'Bill '+sku,due})
  sell(b,[{id:sku,qty:2,shop:true,price:Number(price)*100}],0,'Test '+sku,'Demo cashier',now)
 }
 return b
}
function Entry({kind,b,others,save,busy,error,initialSku}:{initialSku?:string,kind:string,b:Book,others:Station[],save:(input:Fields)=>void,busy:boolean,error:string}){
  useUiLanguage();
 const [fields,set]=useState<Fields>(initialSku?{sku:initialSku}:{})
 const field=(key:string,label:string,type='text',optional=false,initial='')=><label>{uiLabel(label)}
   <input name={key} type={type} defaultValue={initial} required={!optional} maxLength={120} min={key==='min'||kind==='count'&&key==='qty'?0:type==='number'?1:undefined} step={type==='number'?1:undefined} inputMode={['price','amount','cost'].includes(key)?'decimal':undefined}/>
 </label>
 const select=(key:string,label:string,values:(string|string[])[],optional=false)=><label>{uiLabel(label)}
   <select name={key} value={fields[key]||''} onChange={e=>set({...fields,[key]:e.target.value})} required={!optional}>
    <option value="">{optional?uiText('debtors.settingsTab.none'):values.length?uiText('ui.Select'):uiText('ui.No_eligible_records')}</option>
    {values.map(v=>{const [value,title]=typeof v==='string'?[v,v]:v;return <option key={value} value={value}>{title}</option>})}
   </select>
 </label>
 const sku=select('sku','Product',b.products.filter(p=>kind==='price'||p.trackStock!==false).map(p=>[p.sku,p.sku+' · '+p.name]))
 const location=select('location','Stock location',b.locations)
 const qty=field('qty',kind==='count'?'Physical count':'Quantity','number')
 const price=field('price',`Selling price (${stationCurrency.symbol})`)
 const ref=field('ref','Reference or reason')
 const batch=field('batch','Batch number','text',kind!=='receive'),expiry=field('expiry','Expiry (optional)','date',true)
 const before=quantity(b,fields.sku,fields.location)
 const addition=kind==='count'||fields.direction==='Add'
 const groups:Record<string,ReactNode>={
  categories:<>{field('name','Category name')}{select('group','Parent (optional)',b.categories.filter(t=>!t.includes(' / ')),true)}</>,
  units:field('name','Unit name'),brands:field('name','Brand'),locations:field('name','Warehouse name'),
  price:<>{sku}{price}{ref}</>,
  
  transfer:<>{sku}{location}{others.length>0&&select('destination','Other station (optional)',others.map(s=>[s.id,s.name]),true)}{select('to','Destination location',fields.destination?['Shop','Warehouse']:b.locations)}{qty}{batch}{ref}</>
 }
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  save(Object.fromEntries(new FormData(event.currentTarget)) as Fields)
 }
 return <form className="sr-form" onSubmit={submit}>
  {groups[kind]??<>{sku}{location}{kind==='adjust'&&select('direction','Direction',['Add','Remove'])}{qty}{ref}{batch}
   {addition&&<>{field('cost',`Unit cost (${stationCurrency.symbol}) for increases`,'text',kind==='count')}{expiry}</>}</>}
  {fields.sku&&fields.location&&<p className="sr-wide">{before}{' ' + uiText('ui.units_currently_at') + ' '}{fields.location}. {kind==='count'?uiText('ui.The_difference_will_be_posted_to_stock'):''}</p>}
  {error&&<Alert color="red" className="sr-wide">{error}</Alert>}
  <button className="sr-action sr-wide" disabled={busy}>{busy?uiText('ui.Saving'):uiLabel(actions[kind])}</button>
 </form>
}
export function Stockroom(){
  useUiLanguage();
 const {user}=useAuth(),{stationName,regional:{region}}=useStationConfig(),{can,session}=useAccess()
 const station=user?.stationId||getStoredStationId()||''
 const {page='shop'}=useParams(),client=useQueryClient()
 const [demo,setDemo]=useState<Book|null>(null)
 const [initialSku,selectSku]=useState('')
 const [snapshot,capture]=useState('')
 const [modal,open]=useState(''),[error,fail]=useState(''),[busy,wait]=useState(false)
 const storageKey=deviceKey(env.apiUrl,user?.companyId,station)
 const legacy=!!session.data?.legacy&&(can('inventory.manage')||can('inventory.view')||stockActions.some(can))
 const key=['stockroom',env.apiUrl,user?.companyId,station,user?.id,legacy]
 const query=useQuery({queryKey:key,enabled:!!station&&!demo,
  queryFn:()=>loadStockroom(station,storageKey,legacy),
  retry:false,refetchOnWindowFocus:!modal,refetchInterval:modal?false:20000})
 const local=!demo&&!!query.data?.localKey
 const saved=demo??query.data?.book
 const b=saved??emptyBook()
 const day=today(new Date().toISOString())
 const buying=Object.hasOwn(buyingPages,page)
 const action=primary[page]||page
 const permitted=(kind:string)=>!!demo||(kind==='payment'?!local&&can('accounts.post'):can(stockAction[kind]??'inventory.manage'))
 const version=JSON.stringify([key,local,b.revision,region.country,region.registered,region.vatRate])
 function show(kind:string,sku=''){selectSku(sku);fail('');capture(version);open(kind==='product'?'productEntry':kind)}
 async function save(input:Fields){
  if(!saved||busy)return
  wait(true);fail('')
  try{
   const date=new Date().toISOString()
   if(demo){
    const copy=structuredClone(demo)
    post(copy,modal,input,'Demo operator',date)
    setDemo(copy)
   }else{
    if(!query.data||query.isError||snapshot!==version||!permitted(modal))
     throw Error('Inventory or access changed. Refresh and reopen this form.')
    if(modal==='productEntry'&&productEntryActions(input).some(id=>!can(id)))
     throw Error('You need permission for the selected stock, supplier, category or price changes.')
    if((local||session.data?.legacy)&&(modal==='price'||(modal==='productEntry'&&input.updatePrice==='1'))){
     const previous=b.products.find(p=>p.sku===input.sku)?.price??0
     const cut=previous-Math.round(Number(input.price)*100)
     if(limitDecision(session.data?.conditions??{},'maxPriceDropPct',cut,previous))
       throw Error('This price change exceeds your limit. Check with a station supervisor.')
    }
    assertOpenDay(station,today(date))
    const data=await saveStockroom(query.data,modal,input,user?.name||user?.username||'Operator',date)
    client.setQueryData(key,data)
    void client.invalidateQueries({queryKey:['shop-inventory',env.apiUrl,station]})
    void client.invalidateQueries({queryKey:['cashier',env.apiUrl,station]})
   }
   notifications.show({message:demo?uiText('ui.Demo_entry_saved'):local?uiText('ui.Saved_on_this_device'):uiText('ui.Station_record_saved'),color:'teal'})
   show('')
  }catch(e){fail(e instanceof Error?e.message:'Unable to save entry. Refresh and try again.')}
  finally{wait(false)}
 }
 const group=buying?'Procurement':Object.hasOwn(stockPages,page)?'Products & Inventory':'Shop Management'
 const hasLocalRecords=!demo&&can('inventory.manage')&&localStorage.getItem(storageKey)!==null
 const notice=(local||hasLocalRecords)&&<div className="ic-local">
  <span>{local?<><strong>{uiText('ui.Local_inventory')}</strong>{' ' + uiText('ui.Saved_on_this_device_only_Changes_won_t_sync_to_other_tills_or')}{page==='payment'&&' ' + uiText('ui.Supplier_payments_require_the_station_stockroom_service')}</>:
   uiText('ui.This_device_has_separate_inventory_records_Reconcile_them_before')}</span>
  {hasLocalRecords&&<button onClick={()=>{
   try{downloadDeviceBook(storageKey,station)}
   catch{notifications.show({message:uiText('ui.Unable_to_export_inventory_on_this_device'),color:'red'})}
  }}>{uiText('ui.Export_local_records')}</button>}
 </div>
 const requests=page==='request'||modal==='requestDecision'?requisitions(b):[]
 const rfqs=page==='rfq'||modal==='rfq'?rfqDocuments(b):[]
 const deliveries=page==='expected'||page==='receive'
 const pos=deliveries||page==='order'||modal==='order'||modal==='receive'?orderDocuments(b):[]
 const receipts=deliveries||modal==='receive'?receiptDocuments(b):[]
 const pending=pos.filter(o=>['Open','Partially Received'].includes(o.status))
 const [comparison,compare]=useState('')
 const quotes=page==='quote'||modal==='quote'?quoteDocuments(b,day):[]
 const quotePr=quotes.some(q=>q.pr===comparison)?comparison:quotes[0]?.pr||''
 const best=bestQuote(quotes,quotePr)
 const invoices=page==='payment'||modal==='payment'||page==='invoice'||modal==='invoice'?invoiceDocuments(b,day):[]
 const returns=page==='return'||modal==='return'?returnDocuments(b):[]
 const payments=page==='payment'||modal==='payment'?paymentDocuments(b):[]
 const postedPayments=payments.filter(r=>!r.cancellation)
 const canStatement=page==='supplier'&&!!saved&&!!b.suppliers.length&&(!!demo||!query.isError&&
  (can('accounts.view')||can('accounts.post')||can('inventory.invoice')))
 const dialog=modal==='statement'?(canStatement&&<SupplierStatement book={b} station={demo?'Maestro Demo Station':stationName||'Station'}
  day={day} currency={region.currency.code} close={()=>show('')} canPrint={!!demo||can('reports.print')}
  audit={[user?.name||user?.username||'Operator',demo||document.documentElement.dataset.training==='true'?'Demo document':''].filter(Boolean).join(' · ')}/>):
  modal==='payment'?<PaymentDialog invoices={invoices} initial={initialSku} record={payments.find(r=>r.payment.id===initialSku)}
  station={demo?'Maestro Demo Station':stationName||'Station'} demo={!!demo} canEdit={!!saved&&!query.isError&&permitted('payment')}
  money={money} busy={busy} error={error} save={save} close={()=>show('')}/>:modal==='return'?<ReturnDialog book={b} record={returns.find(r=>r.id===initialSku)}
  station={demo?'Maestro Demo Station':stationName||'Station'} demo={!!demo} actor={user?.name||user?.username||'Operator'}
  canEdit={!!saved&&!query.isError&&permitted('return')} money={money} busy={busy} error={error} save={save} close={()=>show('')}/>:modal==='invoice'?<InvoiceDialog book={b} record={invoices.find(r=>r.invoice.id===initialSku)}
  station={demo?'Maestro Demo Station':stationName||'Station'} demo={!!demo} actor={user?.name||user?.username||'Operator'}
  canEdit={!!saved&&!query.isError&&permitted('invoice')} money={money} busy={busy} error={error} save={save} close={()=>show('')}/>:modal==='receive'?<GoodsReceipt book={b} orders={pos} initial={initialSku} receipt={receipts.find(r=>r.id===initialSku)}
  station={demo?'Maestro Demo Station':stationName||'Station'} demo={!!demo} actor={user?.name||user?.username||'Operator'}
  money={money} busy={busy} error={error} save={save} close={()=>show('')}/>:modal==='quote'?<QuoteDialog station={demo?'Maestro Demo Station':stationName||'Station'} demo={!!demo}
  rate={region.registered?region.vatRate:0} money={money} book={b} record={quotes.find(r=>r.id===initialSku)} canEdit={!!saved&&!query.isError&&permitted('quote')}
  busy={busy} error={error} save={save} close={()=>show('')}/>:modal==='order'?<OrderDialog expected={page==='expected'} station={demo?'Maestro Demo Station':stationName||'Station'} demo={!!demo}
  rate={region.registered?region.vatRate:0} money={money} book={b} record={pos.find(r=>r.id===initialSku)} canEdit={!!saved&&!query.isError&&permitted('order')}
  busy={busy} error={error} save={save} close={()=>show('')}/>:modal==='rfq'?<RfqDialog station={demo?'Maestro Demo Station':stationName||'Station'} demo={!!demo}
  book={b} record={rfqs.find(r=>r.id===initialSku)} busy={busy} error={error} save={save} close={()=>show('')}/>:
  modal==='request'||modal==='requestDecision'?<RequisitionDialog demo={!!demo} station={demo?'Maestro Demo Station':stationName||'Station'} book={b} actor={user?.name||user?.username||'Operator'}
  busy={busy} error={error} save={save} close={()=>show('')} record={requests.find(r=>r.request.id===initialSku)}
  canDecide={!!saved&&!query.isError&&permitted('requestDecision')}/>:modal==='supplier'?<SupplierDialog supplier={b.suppliers.find(s=>s.name===initialSku)} busy={busy} error={error}
  close={()=>show('')} save={save}/>:modal==='productEntry'?(
  <Modal opened onClose={()=>!busy&&show('')} title={<><IconPackage/>{initialSku?uiText('ui.Edit_product'):uiText('ui.Add_product')}{local?' ' + uiText('ui.This_device_only'):''}</>}
   closeOnClickOutside={false} size={950} yOffset={8} centered radius="lg" classNames={{content:'pe-modal'}}>
   <ProductEntry book={b} region={region} product={b.products.find(p=>p.sku===initialSku)} permitted={permitted}
    save={save} busy={busy} error={error} close={()=>show('')}/>
  </Modal>
 ):(<Modal opened={!!modal} onClose={()=>!busy&&show('')} title={uiLabel(actions[modal]??modal)+(local?' · This device only':'')} size="lg" centered radius="lg">
   {modal&&b&&<Entry key={modal} kind={modal} initialSku={initialSku} b={b} save={save} busy={busy} error={error}
    others={demo?[]:query.data?.stations.filter(s=>s.id!==station)??[]}/>}
  </Modal>)
 if(['product','shop'].includes(page))return <>
  <Catalogue catalogue={page==='product'} book={b} station={demo?'Demo station':stationName||'Station'} demo={!!demo} notice={notice}
   toggle={()=>{show('');setDemo(demo?null:sample())}} retry={()=>void query.refetch()} reports={can('reports.view')} device={can('deliveries.receive')}
   edit={!!saved&&permitted('product')} region={region} permitted={permitted} loading={!demo&&query.isLoading} offline={!demo&&(!station||query.isError)} open={show}/>
  {dialog}
 </>
 const [headers,rows]=report(b,page,day)
 const orders=b.events.filter(e=>e.kind==='order'&&remaining(b,e)>0)
 const owed=b.events.filter(e=>e.kind==='invoice').reduce((sum,e)=>sum+remaining(b,e),0)
 const low=b.products.filter(p=>p.trackStock!==false&&quantity(b,p.sku,'Shop',day)<=p.min).length
 const sales=b.events.filter(e=>e.kind==='sale')
 const revenue=sales.reduce((n,e)=>n+e.amount,0)
 const cost=sales.every(e=>e.cost!==null)?sales.reduce((n,e)=>n+(e.cost??0),0):null
 const stats=page==='payment'?[
  ['Total Payments',money(postedPayments.reduce((n,r)=>n+r.payment.amount,0)),'Excluding cancelled payments','payment',IconChartBar],
  ['Paid Invoices',invoices.filter(r=>r.status==='Paid').length,'Fully settled','invoice',IconPackage],
  ['Pending Invoices',invoices.filter(r=>r.balance>0).length,'Awaiting settlement','invoice',IconAlertTriangle],
  ['Outstanding Balance',money(owed),'After returns and payments','invoice',IconChartBar]
 ] as const:page==='return'?[
  ['Total Returns',returns.length,'Purchase returns','return',IconPackage],
  ['Pending',returns.filter(r=>r.status==='Pending').length,'Awaiting approval','return',IconAlertTriangle],
  ['Returned Qty',returns.filter(r=>r.posted).reduce((n,r)=>n+r.qty,0),'Stock removed','return',IconTruckDelivery],
  ['Total Return Value',money(returns.filter(r=>r.posted).reduce((n,r)=>n+r.total,0)),'Posted and completed','return',IconChartBar]
 ] as const:page==='invoice'?[
  ['Total Invoices',invoices.length,'Supplier invoices','invoice',IconPackage],
  ['Pending Payment',invoices.filter(r=>r.balance>0).length,'Outstanding balances','payment',IconChartBar],
  ['Overdue',invoices.filter(r=>r.balance>0&&r.invoice.due<day).length,'Past due date','invoice',IconAlertTriangle],
  ['Total Payable',money(owed),'After payments and returns','payment',IconChartBar]
 ] as const:deliveries?[
  ['Total Expected',pending.length,'Outstanding orders','expected',IconTruckDelivery],
  ['Partially Received',pending.filter(o=>o.status==='Partially Received').length,'Awaiting balance','expected',IconPackage],
  ['Goods Received',receipts.length,'Receipt documents','receive',IconBuildingWarehouse],
  ['Balance Due',money(owed),'Supplier invoices','invoice',IconChartBar]
 ] as const:page==='quote'?[
  ['Total Quotations',quotes.length,'Supplier offers','quote',IconPackage],
  ['Under Review',quotes.filter(q=>q.status==='Under Review').length,'Awaiting evaluation','quote',IconAlertTriangle],
  ['Selected',quotes.filter(q=>q.status==='Selected').length,'Linked to orders','order',IconTruckDelivery],
  ['Best Quote (PR)',best?money(best.total):'—',quotePr||'Complete offers','quote',IconChartBar]
 ] as const:page==='order'?[
  ['Total POs',pos.length,'Purchase orders','order',IconPackage],
  ['Open',pos.filter(o=>o.status==='Open').length,'Awaiting delivery','expected',IconTruckDelivery],
  ['Partially Received',pos.filter(o=>o.status==='Partially Received').length,'Outstanding items','receive',IconBuildingWarehouse],
  ['Total Value',money(pos.filter(o=>o.status!=='Cancelled').reduce((n,o)=>n+o.total,0)),'Excluding cancelled orders','order',IconChartBar]
 ] as const:page==='rfq'?[
  ['Total RFQs',rfqs.length,'All requests','rfq',IconPackage],
  ['Open',rfqs.filter(r=>r.status==='Open').length,'Awaiting first quote','rfq',IconTruckDelivery],
  ['Quoted',rfqs.filter(r=>r.status==='Quoted').length,'All quotes recorded','quote',IconChartBar],
  ['Pending Quotes',rfqs.filter(r=>['Open','In Progress'].includes(r.status)).reduce((n,r)=>n+r.pending,0),'Supplier item quotes','quote',IconAlertTriangle]
 ] as const:page==='request'?[
  ['Total Requisitions',requests.length,'All requests','request',IconPackage],
  ['Pending',requests.filter(r=>r.status==='Pending').length,'Awaiting approval','request',IconAlertTriangle],
  ['Approved',requests.filter(r=>r.status==='Approved').length,'Ready for quotation','rfq',IconChartBar],
  ['Issued',requests.filter(r=>r.status==='Issued').length,'Awaiting delivery','expected',IconTruckDelivery]
 ] as const:page==='profit'?[
  ['Units sold',sales.reduce((n,e)=>n-e.qty,0),'POS sales','movements',IconPackage],
  ['Net sales',money(revenue),'Including VAT','profit',IconChartBar],
  ['Cost of goods',cost===null?'Incomplete':money(cost),'Batch costs','expiry',IconBuildingWarehouse],
  ['Margin',cost===null?'—':money(revenue-cost),'Including VAT','profit',IconChartBar]
 ] as const:buying?[
  ['Total Suppliers',b.suppliers.length,'Registered','supplier',IconTruckDelivery],
  ['Open Orders',orders.length,'Awaiting delivery','expected',IconPackage],
  ['Receipts',b.events.filter(e=>e.kind==='receive').length,'Goods received','receive',IconBuildingWarehouse],
  ['Balance due',money(owed),'Supplier invoices','invoice',IconChartBar]
 ] as const:[
  ['Products',b.products.length,'In catalogue','product',IconPackage],
  ['Available Units',b.products.reduce((n,p)=>n+quantity(b,p.sku,'Shop',day),0),'In shop','overview',IconBuildingWarehouse],
  ['Reorder Needed',low,'At or below minimum','overview',IconAlertTriangle],
  ['Open Orders',orders.length,'Awaiting delivery','expected',IconTruckDelivery]
 ] as const
 const needs:Fields={product:'categories',price:'product',transfer:'product',adjust:'product',count:'product',request:'product',order:'supplier',rfq:'request',quote:'rfq',receive:'order',invoice:'receive',return:'receive',payment:'invoice'}
 const need=needs[action],missing=need==='categories'?!b.categories.length:need==='product'?!b.products.length:need==='supplier'?!b.suppliers.length:!!need&&!b.events.some(t=>t.kind===need)
 const start=missing?need:action
 const descriptions:Fields={
  rfq:'Request supplier quotations for approved requisitions and track responses.',
  request:'Create and track internal requests for goods and fuel.',
  profit:'Review sales, batch costs and margins by product.',locations:'Manage shop and warehouse stock locations.',
  supplier:'Manage supplier contacts, orders and balances.',overview:'Check stock levels, availability and reorder points.',
  movements:'Review stock changes across locations.',expiry:'Track product batches, unit costs and expiry dates.',
  quote:'Record and compare quotations from suppliers.',return:'Record and manage returns to suppliers.',invoice:'Capture, track and manage supplier invoices.',expected:'Track incoming purchase orders and receive outstanding items.',order:'Manage purchase orders and upcoming deliveries.',receive:'Receive deliveries and record product batches.',
  payment:'Record, track and manage payments to suppliers.',price:'Review and update retail selling prices.'
 }
 const offline=!demo&&(!saved||query.isError)
 return <div className="ic stock-pages">
  <div className="ic-banner" data-art={page}>
   <div><IconBuildingStore/>{demo?uiText('ui.Demo_station'):stationName||uiText('common.station')}<IconChevronRight/>{uiLabel(group)}{(page==='payment'||page==='return'||page==='invoice'||deliveries||page==='supplier'||page==='request'||page==='rfq'||page==='order'||page==='quote')&&<><IconChevronRight/>{uiLabel(titles[page])}</>}</div>
   <h1>{uiLabel(titles[page])}</h1>
   <span className="ic-photo" aria-hidden="true"/>
   <p>{descriptions[page]||(buying?uiText('ui.Track_purchases_deliveries_and_supplier_records'):uiText('ui.Manage_shop_products_stock_levels_and_replenishment_2'))}</p>
   <div>
    {!offline&&actions[start]&&permitted(start)&&<button className="ic-add" onClick={()=>show(start)}><IconPlus/>{start==='supplier'?uiText('ui.Add_Supplier'):start==='request'?uiText('ui.New_Requisition'):uiLabel(actions[start])}</button>}
    {canStatement&&<button onClick={()=>show('statement')}><IconFileText/>{uiText('ui.Supplier_Statement')}</button>}
    {offline&&!query.isLoading&&<button className="ic-add" onClick={()=>setDemo(sample())}>{uiText('ui.Try_isolated_demo')}</button>}
    {can('reports.view')&&!demo?<Link to="/reports/shop-sales-summary"><IconChartBar/>{uiText('ui.Shop_Reports')}</Link>:<Link to={url('product')}><IconPackage/>{uiText('ui.Products_2')}</Link>}
    {demo&&<button onClick={()=>setDemo(null)}>{uiText('ui.Exit_demo')}</button>}
   </div>
  </div>
  {notice}
  {offline&&<Alert color={query.isLoading?'blue':'orange'}>{query.isLoading?uiText('ui.Loading_station_records'):uiText('ui.Station_inventory_unavailable_Refresh_to_reconnect')}</Alert>}
  <div className="ic-stats">{stats.map(([label,value,caption,key,Icon])=><Link key={label} to={url(key)}><Icon/><div><b>{uiLabel(label)}</b><strong>{saved?value:'—'}</strong><small>{caption}</small></div></Link>)}</div>
  <div className="ic-panel">
   {page==='payment'?<PaymentList records={payments} invoices={invoices} money={money} canEdit={!offline&&permitted('payment')} view={id=>show('payment',id)}/>:page==='return'?<ReturnList records={returns} money={money} view={id=>show('return',id)}/>:page==='invoice'?<InvoiceList records={invoices} money={money} day={day} view={id=>show('invoice',id)}/>:deliveries?<DeliveryList key={page} orders={pos} receipts={receipts} expected={page==='expected'} day={day} money={money}
    view={id=>show(page==='expected'?'order':'receive',id)} receive={!offline&&permitted('receive')?id=>show('receive',id):undefined}/>:page==='quote'?<QuoteList records={quotes} view={id=>show('quote',id)} money={money} pr={quotePr} select={compare}/>:page==='order'?<OrderList book={b} money={money} records={pos} view={id=>show('order',id)}/>:page==='rfq'?<RfqList records={rfqs} view={id=>show('rfq',id)}/>:page==='request'?<RequisitionList records={requests} view={id=>show('requestDecision',id)}/>:<>
   <InventoryTabs active={buying&&page!=='supplier'?'order':page==='movements'?'movements':buying?'supplier':'overview'}/>
   {buying&&<nav className="record-steps" aria-label={uiText('ui.Purchasing_steps')}>{steps.map((k,i)=><Link key={k} data-active={k===page} to={url(k)}>{uiLabel(short[i])}</Link>)}</nav>}
  <Records headers={headers} rows={rows} page={page} products={b.products} key={page+station+!!demo}
   editSupplier={page==='supplier'&&!offline&&permitted('supplier')?name=>show('supplier',name):undefined}/>
   </>}
  </div>
  <div className="ic-foot">{page==='payment'?uiText('ui.Pending_shows_invoices_with_a_balance_Payment_entries_record_tra'):page==='return'?uiText('ui.Posting_a_return_reduces_stock_and_credits_the_supplier_invoice'):page==='invoice'?uiText('ui.Open_an_invoice_to_view_the_GRN_payments_and_returns'):deliveries?uiText('ui.Open_a_document_to_review_or_print_it_Partial_deliveries_stay_op'):page==='quote'?uiText('ui.Compare_valid_full_quotations_for_the_same_PR_Creating_a_PO_from'):page==='order'?uiText('ui.Open_a_PO_to_review_or_print_it_Receive_outstanding_items_under'):page==='rfq'?uiText('ui.Quotes_are_recorded_per_item_and_supplier_Open_an_RFQ_to_review'):page==='request'?uiText('ui.Open_a_requisition_to_review_its_items_Approved_items_are_availa'):page==='supplier'?uiText('ui.Inactive_suppliers_remain_in_your_purchase_history'):page==='profit'?uiText('ui.Sales_include_VAT_and_reflect_discounts'):uiText('ui.Shop_availability_excludes_expired_stock')}
   {!demo&&can('deliveries.receive')&&<Link to={url('device')}>{uiText('ui.Previous_device_records')}</Link>}
   {!demo&&<button onClick={()=>query.refetch()}><IconRefresh/>{uiText('common.refresh')}</button>}</div>
  {dialog}
 </div>
}
