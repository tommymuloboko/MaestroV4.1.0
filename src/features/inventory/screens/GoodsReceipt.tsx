import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState,type FormEvent} from 'react'
import {Alert,Modal,Pagination} from '@mantine/core'
import {IconTruckDelivery,IconClipboardText,IconFileText,IconBox,IconShoppingCart,IconCalendar,IconBuildingStore,IconUser,IconBarcode,IconBuildingWarehouse,IconCircleCheckFilled,IconPaperclip,IconCheck,IconEye,IconSearch,IconMessage,IconStack2} from '@tabler/icons-react'
import {orderDocuments,receiptDocuments,remaining,taxShare,today,type Book,type Fields} from '../stockroom'
import {requestFile} from '../requestFiles'
import {BusinessPaper,PaperProduct,PaperSummary,printPaper} from './BusinessPaper'
import './goodsReceipt.css'

type Order=ReturnType<typeof orderDocuments>[number]
type Receipt=ReturnType<typeof receiptDocuments>[number]
type Money=(n:number)=>string
type Props={book:Book,orders:Order[],initial:string,receipt?:Receipt,actor:string,station:string,demo:boolean,busy:boolean,error:string,
 money:Money,close:()=>void,save:(input:Fields)=>Promise<void>}
const dateLabel=(v:string)=>new Date(v+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
const openOrder=(o:Order)=>['Open','Partially Received'].includes(o.status)

export function GoodsReceipt({book,orders,initial,receipt,actor,station,demo,busy,error,money,close,save}:Props){
  useUiLanguage();
 const [po,select]=useState(initial),[quantities,set]=useState<Fields>({})
 const [warning,warn]=useState(''),[working,wait]=useState(false)
 const [file,attach]=useState<File>()
 const paper=useRef<HTMLElement>(null)
 const day=today(new Date().toISOString()),locked=busy||working
 const choices=orders.filter(openOrder)
 const order=choices.find(o=>o.id===po)
 const first=receipt?.first
 const rows=(order?.lines||[]).map(l=>{
  const pending=remaining(book,l)
  const value=quantities[l.id]??String(pending)
  const qty=Number(value)
  const valid=Number.isInteger(qty)&&qty>=0&&qty<=pending
  return {l,pending,value,qty,valid,net:valid?qty*(l.cost||0):0,vat:valid?taxShare(l,l.qty-pending,qty):0}
 }).filter(r=>r.pending>0)
 const locations=[...new Set(rows.map(r=>r.l.location))]
 const totalQty=rows.reduce((n,r)=>n+(r.valid?r.qty:0),0)
 const subtotal=rows.reduce((n,r)=>n+r.net,0),vat=rows.reduce((n,r)=>n+r.vat,0)
 const rates=new Set(rows.filter(r=>r.qty>0).map(r=>r.l.rate||0))
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(locked||receipt||!order||!totalQty||rows.some(r=>!r.valid))return
  const fields=Object.fromEntries(new FormData(event.currentTarget)) as Fields
  fields.parent=po
  fields.lines=JSON.stringify(rows.filter(r=>r.qty>0).map(r=>({id:r.l.id,qty:r.qty})))
  wait(true);warn('')
  try{
   if(file){
    if(file.size>5242880||!['application/pdf','image/png','image/jpeg'].includes(file.type))throw Error('Choose a PDF, JPG or PNG up to 5 MB.')
    fields.attachment=crypto.randomUUID();fields.fileName=file.name.slice(-120)
    await requestFile(fields.attachment,file)
   }
   await save(fields)
  }catch(e){warn(e instanceof Error?e.message:'Unable to save delivery note.')}
  finally{wait(false)}
 }
 async function download(){
  if(!first?.attachment)return
  try{
   const stored=await requestFile(first.attachment)
   if(!stored)throw Error()
   const a=document.createElement('a')
   a.href=URL.createObjectURL(stored);a.download=stored.name;a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch{warn('Open the delivery note on the device that received these goods.')}
 }
 return <Modal opened centered size={930} radius={18} padding={0} yOffset={8} closeOnClickOutside={false} onClose={()=>!locked&&close()}
  classNames={{content:'sp-modal rfq-modal gr-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconTruckDelivery size={52}/><span>{receipt?'Goods Received Note · '+receipt.id:uiText('ui.Receive_Goods_Goods_Receipt')}
   <small>{receipt?receipt.po+' · '+receipt.first.supplier:uiText('ui.Record_items_received_from_a_supplier_against_a_purchase_order')}</small></span></>}>
  <form className="sp-form rfq-form po-form gr-form" onSubmit={submit}>
   {receipt&&first?<><BusinessPaper documentType="receive" ref={paper} station={station} title={uiText('ui.Goods_Received_Note')} number={receipt.id}
     audit={<>{uiText('ui.Recorded_by') + ' '}{first.actor}{' ' + uiText('ui.Maestro_Station')}{demo||document.documentElement.dataset.training==='true'?' ' + uiText('ui.Demo_document'):''}</>}>
     <dl className="print-meta">
      <div><dt>{uiText('ui.Supplier_Purchase_order')}</dt><dd>{first.supplier} / {receipt.po}</dd></div>
      <div><dt>{uiText('ui.Received_by_Date')}</dt><dd>{first.receivedBy||first.actor} / {dateLabel(first.receivedDate||today(first.date))}</dd></div>
      <div><dt>{uiText('ui.Delivery_note')}</dt><dd>{first.ref}</dd></div>
      <div><dt>{uiText('ui.Batch_Expiry')}</dt><dd>{first.detail} / {first.expiry?dateLabel(first.expiry):'—'}</dd></div>
     </dl>
     <table><thead><tr>{['Product / Item','Stock location','Received','Unit cost','Amount'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{receipt.lines.map(l=><tr key={l.id}><td><PaperProduct sku={l.sku} name={l.productName||book.products.find(p=>p.sku===l.sku)?.name}/></td>
       <td>{l.location}</td><td>{l.qty}</td><td>{money(l.cost||0)}</td><td>{money(l.amount-(l.vat||0))}</td></tr>)}</tbody></table>
     <PaperSummary notes={first.notes}><div className="print-totals"><p>{uiText('pos.cart.subtotal') + ' '}<b>{money(receipt.total-receipt.vat)}</b></p><p>{uiText('ui.VAT') + ' '}<b>{money(receipt.vat)}</b></p>
      <p>{uiText('ui.Total_Receipt_Value') + ' '}<b>{money(receipt.total)}</b></p></div></PaperSummary>
    </BusinessPaper>
   </>:<fieldset disabled={locked}>
    <section><h3><IconClipboardText/>{uiText('ui.Delivery_Details')}</h3>
     <div className="gr-head"><label>{uiText('ui.Purchase_Order_PO') + ' '}<em>*</em><span className="rfq-control"><IconFileText/>
      <select required aria-label={uiText('ui.Purchase_Order')} value={po} onChange={e=>{select(e.target.value);set({});warn('');attach(undefined)}}>
       <option value="">{choices.length?uiText('ui.Select_a_purchase_order'):uiText('ui.No_outstanding_purchase_orders')}</option>
       {choices.map(o=><option key={o.id} value={o.id}>{o.id} — {o.first.supplier}{o.first.ref?' · '+o.first.ref:''}</option>)}
      </select></span></label>
      <div className="gr-badge"><IconShoppingCart/><span><b>{uiText('ui.PO_Summary')}</b>
       {order?order.lines.length+' items · Ordered Qty '+order.lines.reduce((n,l)=>n+l.qty,0)+' · Outstanding '+rows.reduce((n,r)=>n+r.pending,0):uiText('ui.Select_an_order_to_load_its_items')}</span></div>
     </div>
     <div className="gr-details" key={po}>
      <label>{uiText('ui.Supplier') + ' '}<em>*</em><span className="rfq-control"><IconBuildingStore/><input readOnly value={order?.first.supplier||''}/></span></label>
      <label>{uiText('ui.Goods_Received_Date') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input type="date" required name="receivedDate" defaultValue={day} min={order&&(order.first.requestDate||today(order.first.date))} max={day}/></span></label>
      <label>{uiText('ui.Delivery_Note_No') + ' '}<em>*</em><span className="rfq-control"><IconFileText/><input required name="ref" maxLength={120} placeholder={uiText('ui.Supplier_delivery_note')}/></span></label>
      <label>{uiText('ui.Batch_Lot_Number')}<span className="rfq-control"><IconBarcode/><input name="batch" maxLength={120} placeholder={uiText('ui.Defaults_to_GRN_number')}/></span></label>
      <label>{uiText('ui.Expiry_Date_optional')}<span className="rfq-control"><IconCalendar/><input name="expiry" type="date" min={day}/></span></label>
      <label>{uiText('ui.Received_By') + ' '}<em>*</em><span className="rfq-control"><IconUser/><input name="receivedBy" required maxLength={120} defaultValue={actor}/></span></label>
     </div>
    </section>
    <section><div className="rfq-row"><h3><IconBox/>{uiText('ui.Items_Received')}</h3>
     {order&&<small>{uiText('ui.Enter_0_for_items_not_delivered')}</small>}</div>
     <div className="rfq-grid gr-grid"><table><thead><tr>{['#','Product / Item','Ordered Qty','Received Qty','Unit Cost','Amount',''].map(h=><th key={h}>{h}{h==='Received Qty'&&<em> *</em>}</th>)}</tr></thead>
      <tbody>{rows.map(({l,pending,value,qty,valid,net},i)=><tr key={l.id}>
       <td>{i+1}</td><td><IconBox size={17}/>{l.productName||book.products.find(p=>p.sku===l.sku)?.name||l.sku}<small>{l.location}</small></td>
       <td>{l.qty}{pending!==l.qty&&<small>{pending}{' ' + uiText('ui.left')}</small>}</td>
       <td><input aria-label={'Received quantity '+(i+1)} required type="number" min={0} step={1} max={pending} value={value}
         onChange={e=>set({...quantities,[l.id]:e.target.value})}/></td>
       <td>{money(l.cost||0)}</td><td><b>{money(net)}</b></td>
       <td>{valid&&qty===pending?<IconCircleCheckFilled color="#11983e" size={19}/>:!valid?uiText('ui.Invalid'):qty?uiText('ui.Partial'):'—'}</td>
      </tr>)}</tbody></table></div>
    </section>
    <div className="gr-bottom" key={'delivery'+po}>
     <section><h3><IconClipboardText/>{uiText('ui.Receipt_Information')}</h3>
      <label>{uiText('ui.Warehouse_Stock_Location') + ' '}<em>*</em><span className="rfq-control"><IconBuildingWarehouse/>
       <select name="location" defaultValue={locations.length===1?locations[0]:''}>
        {locations.length!==1&&<option value="">{uiText('ui.Use_PO_locations_per_item')}</option>}
        {book.locations.map(l=><option key={l}>{l}</option>)}
       </select></span></label>
      <label className="gr-attach">{uiText('ui.Delivery_Note_Attachment')}<span><IconPaperclip size={16}/>{file?.name||uiText('ui.Attach_File')}</span>
       <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e=>attach(e.target.files?.[0])}/></label>
      <small>{uiText('ui.PDF_JPG_or_PNG_5_MB_This_device_only')}</small>
     </section>
     <section><h3><IconMessage/>{uiText('ui.Notes_Remarks')}</h3><textarea name="notes" maxLength={120} aria-label={uiText('ui.Receipt_notes')} placeholder={uiText('ui.Condition_of_goods_short_delivery_or_damages')}/></section>
     <section className="po-summary"><h3><IconStack2/>{uiText('ui.Total_Received_Qty') + ' '}<strong>{totalQty}</strong></h3>
      <p>{uiText('pos.cart.subtotal') + ' '}<b>{money(subtotal)}</b></p><p>{uiText('ui.VAT') + ' '}{rates.size===1?'('+[...rates][0]+'%)':''}<b>{money(vat)}</b></p>
      <p>{uiText('ui.Total_Receipt_Value') + ' '}<b>{money(subtotal+vat)}</b></p>
     </section>
    </div>
   </fieldset>}
   <footer>
    {(warning||error)&&<Alert role="alert" color="red">{warning||error}</Alert>}
    <button type="button" disabled={locked} onClick={close}>{receipt?uiText('common.close'):uiText('common.cancel')}</button>
    {first?.attachment&&<button type="button" onClick={download}>{uiText('ui.Delivery_note')}</button>}
    {receipt?<button type="button" onClick={()=>paper.current&&printPaper(paper.current).catch(()=>warn('Could not print this receipt.'))}>{uiText('ui.Print_GRN')}</button>:
     <button type="submit" disabled={locked||!totalQty||rows.some(r=>!r.valid)}><IconCheck/>{uiText('ui.Receive_Goods')}</button>}
   </footer>
  </form></Modal>
}

export function DeliveryList({orders,receipts,expected,day,view,receive,money}:{orders:Order[],receipts:Receipt[],expected:boolean,day:string,view:(id:string)=>void,receive?:(id:string)=>void,money:Money}){
  useUiLanguage();
 const [term,search]=useState(''),[page,move]=useState(1),[tab,choose]=useState('Expected Deliveries')
 const data=expected?orders.filter(o=>o.status!=='Cancelled').map(o=>({
  id:o.id,po:o.id,first:o.first,qty:o.lines.reduce((n,l)=>n+l.qty,0),total:o.total,date:o.first.due,
  state:openOrder(o)&&o.first.due<day?'Overdue':o.status==='Open'?'Expected':o.status==='Partially Received'?'Partial':o.status,open:openOrder(o)
 })):receipts.map(r=>({id:r.id,po:r.po,first:r.first,qty:r.qty,total:r.total,date:r.first.receivedDate||today(r.first.date),state:'Received',open:false}))
 const filtered=data.filter(r=>(!expected||(tab==='Expected Deliveries'?r.open:tab==='All'||tab===r.state))&&
  [r.id,r.po,r.first.supplier,r.first.ref].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 const pages=Math.max(1,Math.ceil(filtered.length/5)),current=Math.min(pages,page),offset=(current-1)*5
 return <>
  {expected&&<nav className="pr-tabs">{['Expected Deliveries','Expected','Partial','Overdue','Received','Closed','All'].map(t=>
   <button key={t} aria-pressed={tab===t} onClick={()=>{choose(t);move(1)}}>{t}</button>)}</nav>}
  <div className="ic-bar"><label><IconSearch/><input type="search" placeholder={uiText('ui.Search_PO_supplier_or_reference')} value={term} onChange={e=>{search(e.target.value);move(1)}}/></label></div>
  <div className="records-scroll pr-list gr-list"><table><thead><tr>{[expected?'PO Number':'GRN Number','Supplier',expected?'Reference':'PO Number',expected?'Expected Delivery':'Received Date',expected?'Ordered Qty':'Received Qty','Total Value',expected?'Status':'Delivery Note','View'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{filtered.slice(offset,offset+5).map(r=><tr key={r.id}>
    <td><button onClick={()=>view(r.id)}>{r.id}</button></td><td>{r.first.supplier}</td><td>{expected?r.first.ref||'—':r.po}</td>
    <td>{dateLabel(r.date)}</td><td>{r.qty}</td><td>{money(r.total)}</td><td>{expected?<span data-state={r.state}>{r.state}</span>:r.first.ref}</td>
    <td><div className="gr-actions"><button aria-label={'View '+r.id} onClick={()=>view(r.id)}><IconEye/></button>
     {r.open&&receive&&<button aria-label={'Receive '+r.id} onClick={()=>receive(r.id)}><IconTruckDelivery/></button>}</div></td>
   </tr>)}</tbody></table></div>
  {!filtered.length&&<div className="ic-empty">{uiText('ui.No_matching') + ' '}{expected?uiText('ui.deliveries'):uiText('ui.receipts')}</div>}
  <div className="ic-pages"><span>{filtered.length} {expected?uiText('ui.deliveries'):uiText('ui.receipts')}</span><Pagination color="pink" total={pages} value={current} onChange={move}/></div>
 </>
}
