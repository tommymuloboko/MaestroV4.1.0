import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState,type FormEvent} from 'react'
import {Alert,Modal,Pagination} from '@mantine/core'
import {IconBox,IconFileText,IconStack2,IconCheck,IconTrash,IconPlus,IconEye,IconSearch,IconLink,IconCalendar,IconBuildingStore,IconShoppingCart,IconBarcode,IconMapPin,IconBuildingWarehouse} from '@tabler/icons-react'
import {nextOrder,orderDocuments,orderTax,requisitions,rfqDocuments,remaining,today,quoteDocuments,type Book,type Fields} from '../stockroom'
import {BusinessPaper,ExpectedItems,PaperProduct,PaperSummary,printPaper} from './BusinessPaper'
import './purchaseOrders.css'

type Order=ReturnType<typeof orderDocuments>[number]
type Money=(n:number)=>string
type Props={book:Book,station:string,demo:boolean,record?:Order,busy:boolean,error:string,save:(input:Fields)=>Promise<void>,close:()=>void,money:Money,rate:number,canEdit:boolean,expected?:boolean}
const blank=()=>({key:crypto.randomUUID(),sku:'',qty:'',cost:'',spec:'',location:'',source:'',rfq:'',quote:''})
const showDate=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
const states=['Purchase Orders','Open','Partially Received','Received','Closed','Cancelled']
function deliveryDate(issued:string,lead=''){
 const days=lead.trim().match(/^(\d{1,4})\s*days?$/i)
 if(!issued||(!days&&!/^same day$/i.test(lead.trim())))return ''
 return new Date(Date.parse(issued)+Number(days?.[1]||0)*86400000).toISOString().slice(0,10)
}

export function OrderDialog({book,station,demo,record,busy,error,save,close,money,rate,canEdit,expected}:Props){
  useUiLanguage();
 const title=expected?'Expected Delivery':'Purchase Order'
 const [items,setItems]=useState(()=>[blank()])
 const [number]=useState(()=>nextOrder(book))
 const [issued,date]=useState(()=>today(new Date().toISOString()))
 const [supplier,select]=useState('')
 const [location,change]=useState(book.locations[0]||'')
 const [mode,setMode]=useState('direct')
 const [quoteId,setQuoteId]=useState('')
 const [due,setDue]=useState<string>()
 const form=useRef<HTMLFormElement>(null)
 const draft=useRef({ref:'',delivery:station,notes:'',supplier:'',due:undefined as string|undefined})
 const [issue,warn]=useState('')
 const [confirm,setConfirm]=useState('')
 const paper=useRef<HTMLElement>(null)
 const products=book.products.filter(p=>p.trackStock!==false)
 const suppliers=book.suppliers.filter(s=>s.active!==false)
 const requests=requisitions(book).filter(r=>['Approved','Issued'].includes(r.status)&&r.available.length)
 const available=requests.flatMap(r=>r.available)
 const quotes=quoteDocuments(book,today(new Date().toISOString()))
 const invitations=new Map(book.events.filter(e=>e.kind==='rfq').map(e=>[e.id,e]))
 const options=quotes.filter(q=>q.usable).map(q=>({...q,lines:q.lines.filter(l=>available.some(a=>a.id===invitations.get(l.parent)?.parent))})).filter(q=>q.lines.length)
 const selected=options.find(q=>q.id===quoteId)
 const origin=selected&&invitations.get(selected.rfq)
 const offers=options.flatMap(q=>q.lines)
 const sources:{id:string,label:string,rows:ReturnType<typeof blank>[],supplier:string}[]=[]
 const rowFor=(l:typeof available[number])=>({...blank(),sku:l.sku,qty:String(l.qty),spec:l.remarks||'',source:l.id,location:l.location})
 if(mode==='request'||mode==='import')for(const r of requests){
  sources.push({id:r.request.id,label:r.request.id+' · '+r.request.detail,rows:r.available.map(rowFor),supplier:''})
 }
 function loadQuote(id:string){
  const q=options.find(o=>o.id===id)
  const keep=items.filter(r=>!r.quote&&(r.sku||r.qty||r.cost||r.spec))
  if(q&&keep.some(r=>r.rfq&&supplier!==q.first.supplier))return warn('Remove the other supplier’s RFQ items first.')
  if(q&&!quoteId&&form.current){
   const fields=new FormData(form.current)
   draft.current={ref:String(fields.get('ref')||''),notes:String(fields.get('notes')||''),delivery:String(fields.get('delivery')||''),supplier:items.some(r=>r.quote)?'':supplier,due}
  }
  const rows=(q?.lines||[]).map(line=>({
   ...blank(),sku:line.sku,location:line.location,qty:String(line.qty),cost:((line.cost||0)/100).toFixed(2),
   spec:line.spec||'',source:invitations.get(line.parent)!.parent,rfq:line.parent,quote:line.id
  }))
  const next=[...rows,...keep.filter(r=>!rows.some(l=>l.source===r.source))]
  setItems(next.length?next:[blank()])
  select(q?.first.supplier||draft.current.supplier)
  setQuoteId(id);setDue(id?undefined:draft.current.due);warn('')
  setMode(id?'quote':'direct')
 }
 function changeMode(value:string){
  if(quoteId&&value!=='quote')loadQuote('')
  setMode(value);warn('')
 }
 if(mode==='rfq'||mode==='import')for(const doc of rfqDocuments(book)){
  for(const name of doc.suppliers){
   if(!suppliers.some(s=>s.name===name))continue
   const rows:ReturnType<typeof blank>[]=[]
   for(const entry of doc.entries.filter(e=>e.supplier===name)){
    const line=available.find(l=>l.id===entry.parent)
    const quote=offers.find(q=>q.parent===entry.id)
    if(!line)continue
    rows.push({...rowFor(line),rfq:entry.id,quote:quote?.id||'',cost:quote?.cost?(quote.cost/100).toFixed(2):''})
   }
   const refs=[...new Set(rows.map(row=>offers.find(q=>q.id===row.quote)?.ref).filter(Boolean))]
   if(rows.length)sources.push({id:doc.id+'|'+name,label:[doc.id,...refs,name,rows.length+' items'].join(' · '),rows,supplier:name})
  }
 }
 const update=(i:number,patch:Partial<ReturnType<typeof blank>>)=>setItems(prev=>prev.map((r,n)=>i===n?{...r,...patch}:r))
 function importRows(id:string){
  const source=sources.find(s=>s.id===id)
  if(!source)return
  if(source.supplier&&supplier&&supplier!==source.supplier)return warn('Select the same supplier as the RFQ before importing.')
  const rows=source.rows.filter(r=>!items.some(l=>l.source===r.source))
  if(!rows.length)return warn('These items are already in this order.')
  if(source.supplier)select(source.supplier)
  setItems([...items.filter(r=>r.sku||r.spec||r.qty||r.cost),...rows])
  warn('')
 }
 const values=items.map(row=>{
  const net=Math.round(Number(row.cost)*100)*Number(row.qty)
  return {net,...orderTax(net,products.find(p=>p.sku===row.sku),rate)}
 })
 const subtotal=values.reduce((n,l)=>n+l.net,0)
 const vat=values.reduce((n,l)=>n+l.vat,0)
 const first=record?.first
 const linkedQuotes=record?quotes.filter(q=>q.lines.some(l=>record.lines.some(line=>line.parent===l.id))):[]
 const rates=[...new Set(record?record.lines.map(l=>l.rate||0):values.map(v=>v.rate))]
 const summary=<div className="print-totals">
  <p>{uiText('pos.cart.subtotal') + ' '}<b>{money(record?record.total-record.vat:subtotal)}</b></p>
  <p>{uiText('ui.VAT') + ' '}{rates.length===1?'('+rates[0]+'%)':uiText('ui.mixed_rates')} <b>{money(record?record.vat:vat)}</b></p>
  <p>{uiText('ui.Total_Order_Value') + ' '}<b>{money(record?record.total:subtotal+vat)}</b></p>
 </div>
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(record||busy)return
  const data=Object.fromEntries(new FormData(e.currentTarget)) as Fields
  const lines=items.map(r=>({...r,qty:Number(r.qty),location:r.location||location}))
  warn('')
  void save({...data,number,issued,supplier,rate:String(rate),total:String(subtotal+vat),lines:JSON.stringify(lines)})
 }
 const decision=record?.status==='Open'?'Cancelled':record?.status==='Received'?'Closed':''
 return <Modal opened centered size={960} radius={18} padding={0} yOffset={8} closeOnClickOutside={false}
  onClose={()=>!busy&&close()} classNames={{content:'sp-modal rfq-modal po-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconFileText size={50}/><span>{record?title+' · '+record.id:uiText('ui.Create_Purchase_Order')}
   <small>{record?record.status:uiText('ui.Create_a_purchase_order_for_goods_shop_items_or_fuel')}</small></span></>}>
 <form ref={form} className="sp-form rfq-form po-form" onSubmit={submit}>
  {record&&first?<><BusinessPaper ref={paper} documentType={expected?'expected':'order'} station={station} title={title} number={record.id}
     audit={<>{uiText('ui.Prepared_by') + ' '}{first.actor}{' ' + uiText('ui.Maestro_Station')}{demo||document.documentElement.dataset.training==='true'?' ' + uiText('ui.Demo_document'):''}
    {record.decision&&' · '+record.status+' by '+record.decision.actor}</>}>
    <dl className="print-meta">
     <div><dt>{uiText('ui.Supplier')}</dt><dd>{first.supplier}</dd></div>
     <div><dt>{uiText('ui.Document_status')}</dt><dd>{record.id} / {record.status}</dd></div>
     <div><dt>{uiText('ui.Order_date_Expected_delivery')}</dt><dd>{showDate(first.requestDate||today(first.date))} / {showDate(first.due)}</dd></div>
     <div><dt>{uiText('ui.Delivery_location')}</dt><dd>{first.delivery||first.location}</dd></div>
    </dl>
    {first.ref&&<p className="print-note">{uiText('ui.Reference') + ' '}{first.ref}</p>}
    {linkedQuotes.map(q=><p key={q.id} className="print-note">{uiText('ui.Supplier_quotation') + ' '}{q.first.ref} · {q.rfq}
     {q.first.terms&&' · Payment terms · '+q.first.terms}{q.first.lead&&' · Lead time · '+q.first.lead}</p>)}
    {expected?<ExpectedItems notes={first.notes} lines={record.lines.map(l=>({
     sku:l.sku,name:l.productName||book.products.find(p=>p.sku===l.sku)?.name,location:l.location,qty:l.qty,pending:remaining(book,l)
    }))}/>:<><table><thead><tr>{['Product / Item','Stock location','Quantity','Unit cost (excl. VAT)','Amount'].map(h=><th key={h}>{h}</th>)}</tr></thead>
     <tbody>{record.lines.map(l=><tr key={l.id}><td><PaperProduct sku={l.sku} name={l.productName||book.products.find(p=>p.sku===l.sku)?.name}/>
      <small>{[l.spec,l.sourceLine,l.parent].filter(Boolean).join(' · ')}</small></td><td>{l.location}</td><td>{l.qty}</td><td>{money(l.cost||0)}</td><td>{money(l.amount-(l.vat||0))}</td></tr>)}</tbody>
    </table><PaperSummary notes={first.notes}>{summary}</PaperSummary></>}
   </BusinessPaper>
  </>:<fieldset disabled={busy}>
   <section><h3><IconFileText/>{uiText('ui.Order_Details')}</h3>
    <div className="po-fields">
     <label>{uiText('ui.Order_Source') + ' '}<em>*</em><span className="rfq-control"><IconShoppingCart/><select value={mode} onChange={e=>changeMode(e.target.value)}>
      <option value="direct">{uiText('ui.Direct_Purchase')}</option><option value="quote">{uiText('ui.Supplier_Quotation')}</option><option value="request">{uiText('ui.Purchase_Requisition')}</option>
      <option value="rfq">{uiText('ui.Request_for_Quotation')}</option><option value="import">{uiText('ui.Import_from_PR_RFQ')}</option>
     </select></span></label>
     <label>{uiText('ui.PO_Number') + ' '}<em>*</em><span className="rfq-control"><IconBarcode/><input readOnly value={number}/></span></label>
     <label>{uiText('ui.Supplier_Quotation') + ' '}{mode==='quote'&&<em>*</em>}<span className="rfq-control"><IconFileText/>
      <select aria-label={uiText('ui.Supplier_Quotation')} required={mode==='quote'} value={quoteId} onChange={e=>loadQuote(e.target.value)}>
       <option value="">{options.length?uiText('ui.Select_quotation'):uiText('ui.No_valid_quotations_with_outstanding_items')}</option>
       {options.map(q=><option key={q.id} value={q.id}>{q.first.ref} · {q.first.supplier} · {q.rfq} · {money(q.lines.reduce((sum,l)=>sum+l.amount,0))}</option>)}
      </select></span></label>
     <label>{uiText('ui.Supplier') + ' '}<em>*</em><span className="rfq-control"><IconBuildingStore/><select aria-label={uiText('ui.Supplier')} required disabled={!!selected||items.some(r=>r.rfq)} value={supplier} onChange={e=>select(e.target.value)}>
      <option value="">{uiText('ui.Select_supplier')}</option>{suppliers.map(s=><option key={s.name}>{s.name}</option>)}</select></span></label>
     <label>{uiText('ui.Order_Date') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input required type="date" value={issued} onChange={e=>date(e.target.value)}/></span></label>
     <label>{uiText('ui.Expected_Delivery') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input name="due" type="date" required min={issued} value={due??deliveryDate(issued,selected?.first.lead)} onChange={e=>setDue(e.target.value)}/></span></label>
     <label className="po-reference">{uiText('ui.Reference_Reason')}<span className="rfq-control"><input key={quoteId} name="ref" defaultValue={selected?.first.ref||draft.current.ref} maxLength={120} placeholder={uiText('ui.Stock_replenishment_monthly_order')}/></span></label>
    </div>
   </section>
   <section><div className="rfq-row"><h3><IconBox/>{uiText('ui.Items')}</h3>
    <button type="button" onClick={()=>setItems([...items,blank()])}><IconPlus size={17}/>{uiText('ui.Add_Item')}</button>
    {!selected&&<button type="button" onClick={()=>changeMode(mode==='import'?'direct':'import')}><IconLink size={17}/>{uiText('ui.Import_from_PR_RFQ_2')}</button>}</div>
    {mode!=='direct'&&mode!=='quote'&&<span className="rfq-control po-import"><IconLink/><select aria-label={uiText('ui.Import_items')} value="" onChange={e=>importRows(e.target.value)}>
     <option value="">{sources.length?uiText('ui.Select_a_document_to_add_its_outstanding_items'):uiText('ui.No_eligible_documents_available')}</option>
     {sources.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></span>}
    <div className="po-lines"><div className="po-row po-labels"><span>#</span><span>{uiText('ui.Product_Item')}</span><span>{uiText('ui.Specification')}</span><span>{uiText('ui.Quantity')}</span><span>{uiText('ui.Unit_Cost')}</span><span>{uiText('common.amount')}</span><span>{uiText('enrollment.action')}</span></div>
     {items.map((r,i)=><div className="po-row" key={r.key}>
      <b>{i+1}</b><div><select aria-label={'Product '+(i+1)} required value={r.sku} disabled={!!r.source} onChange={e=>update(i,{sku:e.target.value})}>
       <option value="">{uiText('ui.Select_product')}</option>{products.map(p=><option key={p.sku} value={p.sku}>{p.name} · {p.sku}</option>)}</select>
       {r.source&&<small>{r.quote||r.rfq||r.source} · {r.location}</small>}</div>
      <input aria-label={'Specification '+(i+1)} placeholder={uiText('ui.Optional')} maxLength={120} value={r.spec} onChange={e=>update(i,{spec:e.target.value})}/>
      <input aria-label={'Quantity '+(i+1)} required type="number" min="1" max="9999999" step="1" readOnly={!!r.source} value={r.qty} onChange={e=>update(i,{qty:e.target.value})}/>
      <input aria-label={'Unit cost '+(i+1)} required type="number" step="0.01" min="0.01" max="9999999.99" readOnly={!!r.quote} value={r.cost} onChange={e=>update(i,{cost:e.target.value})}/>
      <b>{money(values[i].net)}</b><button type="button" aria-label={'Remove item '+(i+1)} onClick={()=>{
       if(selected&&r.quote&&items.filter(l=>l.quote).length===1)loadQuote('')
       else setItems(items.length===1?[blank()]:items.filter((_,n)=>n!==i))
      }}><IconTrash size={18}/></button>
     </div>)}
    </div>
   </section>
   <div className="po-bottom">
    <section><h3><IconBox/>{uiText('ui.Delivery_Stock')}</h3><div className="po-fields">
     <label>{uiText('ui.Stock_Location') + ' '}<em>*</em><span className="rfq-control"><IconBuildingWarehouse/>
      {items.every(r=>r.source)?<input readOnly value={[...new Set(items.map(r=>r.location))].join(', ')}/>:<select required value={location} onChange={e=>change(e.target.value)}>{book.locations.map(l=><option key={l}>{l}</option>)}</select>}</span></label>
     <label>{uiText('ui.Delivery_Location')}<span className="rfq-control"><IconMapPin/><input key={quoteId} required name="delivery" defaultValue={selected?origin?.delivery||station:draft.current.delivery} maxLength={120}/></span></label>
    </div></section>
    <section className="po-summary"><h3><IconStack2/>{uiText('ui.Order_Summary')}</h3>{summary}<small>{uiText('ui.Unit_costs_exclude_VAT')}</small>
     {selected&&<small>{[selected.rfq,selected.first.terms&&'Terms · '+selected.first.terms,selected.first.lead&&'Delivery · '+selected.first.lead].filter(Boolean).join(' · ')}</small>}</section>
    <section><h3><IconFileText/>{uiText('ui.Notes_Instructions')}</h3><textarea key={quoteId} defaultValue={selected?selected.first.notes||'':draft.current.notes} name="notes" maxLength={120} aria-label={uiText('common.notes')} placeholder={uiText('ui.Delivery_instructions_payment_terms_or_other_notes')}/></section>
   </div>
  </fieldset>}
  <footer>
   {(issue||error)&&<Alert color="red" role="alert">{issue||error}</Alert>}
   <button type="button" disabled={busy} onClick={close}>{record?uiText('common.close'):uiText('common.cancel')}</button>
   {record&&canEdit&&decision&&<button type="button" disabled={busy} onClick={()=>confirm?save({parent:record.id,decision}):setConfirm(decision)}>
    {confirm?uiText('common.confirm') + ' ':''}{decision==='Cancelled'?uiText('ui.Cancel_Order'):uiText('ui.Close_Order')}</button>}
   {record?<button type="button" onClick={()=>paper.current&&printPaper(paper.current).catch(()=>warn('Unable to print the document.'))}>{expected?uiText('ui.Print_expected_delivery'):uiText('ui.Print_PO')}</button>:
    <button type="submit" disabled={busy}><IconCheck/>{uiText('ui.Create_Purchase_Order')}</button>}
  </footer>
 </form></Modal>
}

export function OrderList({records,view,money,book}:{records:Order[],view:(id:string)=>void,money:Money,book:Book}){
  useUiLanguage();
 const [tab,choose]=useState(states[0]),[term,search]=useState(''),[page,move]=useState(1)
 const filtered=records.filter(r=>(tab===states[0]||r.status===tab)&&[r.id,r.first.supplier,r.first.ref,...r.lines.flatMap(l=>[l.sku,l.productName])].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 const pages=Math.max(1,Math.ceil(filtered.length/5)),current=Math.min(page,pages),start=(current-1)*5
 return <>
  <nav className="pr-tabs">{states.map(t=><button key={t} aria-pressed={t===tab} onClick={()=>{choose(t);move(1)}}>{t}</button>)}</nav>
  <div className="ic-bar"><label><IconSearch/><input type="search" placeholder={uiText('ui.Search_PO_supplier_or_product')} value={term} onChange={e=>{search(e.target.value);move(1)}}/></label></div>
  <div className="records-scroll pr-list rfq-list"><table><thead><tr>{['#','PO Number','Supplier','Order Date','Expected Delivery','Items','Total Value','Status','View'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{filtered.slice(start,start+5).map((r,i)=><tr key={r.id}><td>{start+i+1}</td><td><button onClick={()=>view(r.id)}>{r.id}</button></td>
    <td>{r.first.supplier}</td><td>{showDate(r.first.requestDate||today(r.first.date))}</td><td>{showDate(r.first.due)}</td>
    <td title={r.lines.map(l=>l.sku+' · '+remaining(book,l)+' outstanding').join(', ')}>{r.lines.length}</td><td>{money(r.total)}</td>
    <td><span data-state={r.status}>{r.status}</span></td><td><button aria-label={'View '+r.id} onClick={()=>view(r.id)}><IconEye/></button></td></tr>)}</tbody>
  </table></div>
  {!filtered.length&&<div className="ic-empty">{records.length?uiText('ui.No_matching_orders'):uiText('ui.No_purchase_orders_yet')}</div>}
  <div className="ic-pages"><span>{filtered.length}{' ' + uiText('ui.purchase_orders')}</span><Pagination color="pink" total={pages} value={current} onChange={move}/></div>
 </>
}
