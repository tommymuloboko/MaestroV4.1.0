import { uiText, useUiLanguage } from '@/lib/i18n';
import {useMemo,useRef,useState,type FormEvent} from 'react'
import {Alert,Modal,Pagination} from '@mantine/core'
import {IconFileText,IconBox,IconBarcode,IconBuildingStore,IconCalendar,IconCheck,IconClipboardText,IconExternalLink,IconEye,IconInfoCircle,IconPaperclip,IconPencil,IconSearch,IconStack2,IconTag} from '@tabler/icons-react'
import {billableReceipts,receiptDocuments,invoiceDocuments,today,type Book,type Fields} from '../stockroom'
import {GoodsReceipt} from './GoodsReceipt'
import {requestFile} from '../requestFiles'
import {BusinessPaper,PaperProduct,PaperSummary,printPaper} from './BusinessPaper'
import './supplierInvoices.css'

type Invoice=ReturnType<typeof invoiceDocuments>[number]
type Money=(n:number)=>string
type Props={book:Book,actor:string,station:string,demo:boolean,record?:Invoice,busy:boolean,error:string,save:(input:Fields)=>Promise<void>,close:()=>void,money:Money,canEdit:boolean}
const dateLabel=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
const termsList=['Cash on delivery','7 Days','14 Days','15 Days','30 Days','45 Days','60 Days','90 Days']
function dueDate(day:string,terms:string){
 const days=terms.match(/^(?:net\s*)?(\d{1,3})(?:\s*days?)?$/i)
 if(!day||(!days&&!/^(cash|cash on delivery|on delivery)$/i.test(terms)))return ''
 return new Date(Date.parse(day)+Number(days?.[1]||0)*86400000).toISOString().slice(0,10)
}

export function InvoiceDialog(props:Props){
  useUiLanguage();
 const {book,actor,station,demo,record,busy,error,save,close,money,canEdit}=props
 const choices=useMemo(()=>billableReceipts(book),[book])
 const [grn,pick]=useState(''),[preview,view]=useState(false)
 const [issued,date]=useState(()=>today(new Date().toISOString()))
 const [terms,setTerms]=useState(''),[due,setDue]=useState<string>()
 const [working,wait]=useState(false),[warning,warn]=useState(''),[confirm,ask]=useState(false)
 const paper=useRef<HTMLElement>(null)
 const selected=choices.find(r=>r.id===grn)
 const receipt=record?.receipt||(preview?receiptDocuments(book).find(r=>r.id===grn):selected)
 const invoice=record?.invoice
 const lines=record?.lines||selected?.lines||[]
 const total=invoice?.amount??selected?.total??0,vat=invoice?.vat??selected?.vat??0
 const credits=record?.credits??selected?.credits??0
 const rates=new Set(lines.map(l=>l.rate||0))
 const locked=busy||working
 function select(id:string){
  const doc=choices.find(r=>r.id===id)
  const quotes=doc?.lines.map(l=>book.events.find(o=>o.kind==='order'&&o.id===l.parent)?.parent)
  const conditions=new Set(book.events.filter(q=>q.kind==='quote'&&quotes?.includes(q.id)&&q.terms).map(q=>q.terms))
  const standard=book.suppliers.find(s=>s.name===doc?.first.supplier)?.terms
  setTerms(conditions.size===1?[...conditions][0]||'':conditions.size?'':standard||'')
  pick(id);setDue(undefined);warn('')
 }
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(locked||record||!selected)return
  const data=new FormData(event.currentTarget)
  const file=data.get('file')
  data.delete('file')
  const fields:Fields={...Object.fromEntries(data) as Fields,grn,invoiceDate:issued,terms,receiptIds:JSON.stringify(lines.map(l=>l.id))}
  wait(true);warn('')
  try{
   if(file instanceof File&&file.name){
    if(file.size>5242880||!['application/pdf','image/png','image/jpeg'].includes(file.type))throw Error('Choose a PDF, JPG or PNG up to 5 MB.')
    fields.attachment=crypto.randomUUID();fields.fileName=file.name.slice(-120)
    await requestFile(fields.attachment,file)
   }
   await save(fields)
  }catch(e){warn(e instanceof Error?e.message:'Unable to save invoice attachment.')}
  finally{wait(false)}
 }
 async function download(){
  if(!invoice?.attachment)return
  try{
   const file=await requestFile(invoice.attachment)
   if(!file)throw Error()
   const link=document.createElement('a')
   link.href=URL.createObjectURL(file);link.download=file.name;link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch{warn('Open the invoice attachment on the device where it was recorded.')}
 }
 const table=<table className="numbered-items"><thead><tr>{['#','Product / Item','Qty (Received)','Unit Cost','Amount'].map(h=><th key={h}>{h}</th>)}</tr></thead>
  <tbody>{lines.map((l,i)=><tr key={l.id}><td>{i+1}</td><td>{invoice?<PaperProduct sku={l.sku} name={l.productName||book.products.find(p=>p.sku===l.sku)?.name}/>:<><IconBox size={17}/>{l.productName||book.products.find(p=>p.sku===l.sku)?.name||l.sku} <small>{l.sku}</small></>}</td>
   <td>{l.qty}</td><td>{money(l.cost||0)}</td><td><b>{money(l.amount-(l.vat||0))}</b></td></tr>)}</tbody></table>
 const summary=<div className="print-totals">
  <p>{uiText('pos.cart.subtotal') + ' '}<b>{money(total-vat)}</b></p>
  <p>{uiText('ui.VAT') + ' '}{rates.size===1&&[...rates][0]?'('+[...rates][0]+'%)':rates.size>1?uiText('ui.mixed_rates'):''}<b>{money(vat)}</b></p>
  <p>{uiText('ui.Total_Invoice_Value') + ' '}<b>{money(total)}</b></p>
 </div>
 return <>
 <Modal opened centered size={835} radius={18} padding={0} yOffset={8} closeOnClickOutside={false} onClose={()=>!locked&&close()}
  classNames={{content:'sp-modal rfq-modal inv-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconFileText size={49}/><span>{invoice?'Supplier Invoice · '+invoice.ref:uiText('ui.Record_Supplier_Invoice')}
   <small>{record?record.status:uiText('ui.Capture_an_invoice_for_goods_received_from_a_supplier')}</small></span></>}>
 <form className="sp-form rfq-form po-form inv-form" onSubmit={submit}>
  {record&&invoice?<><BusinessPaper documentType="invoice" ref={paper} station={station} title={uiText('ui.Supplier_Invoice')} number={invoice.ref}
     audit={<>{uiText('ui.Recorded_by') + ' '}{invoice.actor}{' ' + uiText('ui.Maestro_Station')}{demo||document.documentElement.dataset.training==='true'?' ' + uiText('ui.Demo_document'):''}</>}>
    <dl className="print-meta">
     <div><dt>{uiText('ui.Supplier')}</dt><dd>{invoice.supplier}</dd></div><div><dt>{uiText('ui.GRN_Purchase_order')}</dt><dd>{receipt?.id} / {receipt?.po}</dd></div>
     <div><dt>{uiText('ui.Invoice_date_Payment_due')}</dt><dd>{dateLabel(invoice.invoiceDate||today(invoice.date))} / {dateLabel(invoice.due)}</dd></div>
     <div><dt>{uiText('ui.Terms_Status')}</dt><dd>{invoice.terms||'—'} / {record.status}</dd></div>
    </dl>
    {table}<PaperSummary notes={invoice.notes}>{summary}</PaperSummary>
    {!!credits&&<p>{uiText('ui.Purchase_returns') + ' '}{money(credits)}</p>}
    {record.payments.map(p=><p key={p.id}>{uiText('ui.Payment') + ' '}{dateLabel(today(p.date))} · {p.ref} · {money(p.amount)}</p>)}
    <p><strong>{uiText('ui.Balance_due') + ' '}{money(record.balance)}</strong></p>
    {invoice.detail&&<p className="print-note">{invoice.detail}</p>}

   </BusinessPaper>
  </>:<fieldset disabled={locked}>
   <section><h3><IconFileText/>{uiText('ui.Invoice_Details')}</h3>
    <div className="inv-pair">
     <label>{uiText('ui.Goods_Received_Note_GRN') + ' '}<em>*</em><span className="rfq-control"><IconClipboardText/>
      <select required aria-label={uiText('ui.Goods_Received_Note')} value={grn} onChange={e=>select(e.target.value)}>
       <option value="">{choices.length?uiText('ui.Select_a_goods_received_note'):uiText('ui.No_unbilled_receipts')}</option>
       {choices.map(r=><option key={r.id} value={r.id}>{r.id} — {r.first.supplier} · {r.po} · {r.first.ref}</option>)}
      </select></span></label>
     <label>{uiText('ui.Invoice_Number') + ' '}<em>*</em><span className="rfq-control"><IconBarcode/><input key={grn} name="ref" required maxLength={120} placeholder={uiText('ui.Supplier_invoice_number')}/></span></label>
    </div>
    <div className="inv-dates">
     <label>{uiText('ui.Supplier') + ' '}<em>*</em><span className="rfq-control"><IconBuildingStore/><input readOnly value={selected?.first.supplier||''}/></span></label>
     <label>{uiText('ui.Invoice_Date') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input type="date" required value={issued} onChange={e=>{date(e.target.value);setDue(undefined)}}/></span></label>
     <label>{uiText('ui.Payment_Due') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input name="due" type="date" required min={issued} value={due??dueDate(issued,terms)} onChange={e=>setDue(e.target.value)}/></span></label>
    </div>
    {selected&&<div className="rfq-row inv-info"><IconInfoCircle/>{grn} · {lines.length}{' ' + uiText('ui.unbilled') + ' '}{lines.length===1?uiText('ui.item'):uiText('ui.items_2')}{' ' + uiText('ui.Received_Qty') + ' '}{selected.qty}
     <button type="button" onClick={()=>view(true)}>{uiText('ui.View_GRN') + ' '}<IconExternalLink size={17}/></button></div>}
   </section>
   <section><h3><IconBox/>{uiText('ui.Invoice_Items')}</h3><div className="rfq-grid inv-grid">{table}</div>
    {!lines.length&&<p>{uiText('ui.Select_a_GRN_to_load_its_received_items_costs_and_VAT')}</p>}
   </section>
   <div className="po-bottom" key={grn}>
    <section><h3><IconFileText/>{uiText('ui.Additional_Information')}</h3>
     <label>{uiText('ui.Payment_Terms')}<span className="rfq-control"><IconCalendar/><input list="inv-terms" maxLength={120} placeholder={uiText('ui.e_g_30_Days')} value={terms} onChange={e=>{setTerms(e.target.value);setDue(undefined)}}/></span></label>
     <datalist id="inv-terms">{termsList.map(t=><option key={t}>{t}</option>)}</datalist>
     <label>{uiText('ui.Reference_Reason')}<span className="rfq-control"><IconTag/><input name="reason" maxLength={120} placeholder={'Supplier invoice for '+(grn||'GRN')}/></span></label>
     <label>{uiText('ui.Notes_Remarks')}<span className="rfq-control"><IconPencil/><input name="notes" maxLength={120} placeholder={uiText('ui.Additional_supplier_information')}/></span></label>
    </section>
    <section className="po-summary"><h3><IconStack2/>{uiText('ui.Invoice_Summary')}</h3>{summary}
     {!!credits&&<small>{uiText('ui.Returns') + ' '}{money(credits)}{' ' + uiText('ui.Payable') + ' '}{money(total-credits)}</small>}</section>
   </div>
   <section className="inv-file" key={'file'+grn}><h3><IconPaperclip/>{uiText('ui.Attach_Invoice_optional')}</h3>
    <input type="file" name="file" aria-label={uiText('ui.Invoice_attachment')} accept=".pdf,.jpg,.jpeg,.png"/><small>{uiText('ui.PDF_JPG_or_PNG_5_MB_This_device_only')}</small></section>
  </fieldset>}
  <footer>
   {(warning||error)&&<Alert color="red" role="alert">{warning||error}</Alert>}
   <button type="button" disabled={locked} onClick={close}>{record?uiText('common.close'):uiText('common.cancel')}</button>
   {invoice&&receipt&&<button type="button" onClick={()=>view(true)}>{uiText('ui.View_GRN')}</button>}
   {invoice?.attachment&&<button type="button" onClick={download}>{uiText('ui.Attachment_2')}</button>}
   {invoice&&record&&canEdit&&!record.paid&&record.status!=='Cancelled'&&<button type="button" disabled={locked}
    onClick={()=>confirm?save({cancel:invoice.id}):ask(true)}>{confirm?uiText('ui.Confirm_cancellation'):uiText('ui.Cancel_Invoice')}</button>}
   {record?<button type="button" onClick={()=>paper.current&&printPaper(paper.current).catch(()=>warn('Cannot open print preview.'))}>{uiText('pos.invoices.printInvoice')}</button>:
    <button type="submit" disabled={locked||!selected}><IconCheck/>{uiText('ui.Record_Invoice')}</button>}
  </footer>
 </form></Modal>
 {preview&&receipt&&<GoodsReceipt book={book} orders={[]} initial="" receipt={receipt}
  actor={actor} demo={demo} station={station} money={money} busy={false} error="" close={()=>view(false)} save={save}/>}
 </>
}

export function InvoiceList({records,view,money,day}:{records:Invoice[],view:(id:string)=>void,money:Money,day:string}){
  useUiLanguage();
 const [tab,choose]=useState('Invoices List'),[term,search]=useState(''),[page,move]=useState(1)
 const filtered=records.filter(r=>(tab==='Invoices List'||tab===r.status||tab==='Pending Payment'&&r.balance>0||tab==='Overdue'&&r.balance>0&&r.invoice.due<day)&&
  [r.invoice.ref,r.invoice.supplier,r.receipt?.id,r.receipt?.po].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 const pages=Math.max(1,Math.ceil(filtered.length/5)),current=Math.min(pages,page),start=(current-1)*5
 return <>
  <nav className="pr-tabs">{['Invoices List','Pending Payment','Partially Paid','Overdue','Paid','Credited','Cancelled'].map(t=>
   <button key={t} aria-pressed={t===tab} onClick={()=>{choose(t);move(1)}}>{t}</button>)}</nav>
  <div className="ic-bar"><label><IconSearch/><input type="search" placeholder={uiText('ui.Search_invoice_supplier_GRN_or_PO')} value={term} onChange={e=>{search(e.target.value);move(1)}}/></label></div>
  <div className="records-scroll pr-list inv-list"><table><thead><tr>{['#','Invoice Number','Supplier','GRN','Invoice Date','Due Date','Total','Balance','Status','View'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{filtered.slice(start,start+5).map(({invoice:i,receipt,status,balance},n)=><tr key={i.id}>
    <td>{start+n+1}</td><td><button onClick={()=>view(i.id)}>{i.ref}</button></td><td>{i.supplier}</td><td>{receipt?.id}</td>
    <td>{dateLabel(i.invoiceDate||today(i.date))}</td><td>{dateLabel(i.due)}</td><td>{money(i.amount)}</td><td>{money(balance)}</td>
    <td><span data-state={status}>{status}</span></td><td><button aria-label={'View '+i.ref} onClick={()=>view(i.id)}><IconEye/></button></td>
   </tr>)}</tbody></table></div>
  {!filtered.length&&<div className="ic-empty">{records.length?uiText('ui.No_matching_invoices'):uiText('ui.No_supplier_invoices_yet')}</div>}
  <div className="ic-pages"><span>{filtered.length}{' ' + uiText('ui.invoices')}</span><Pagination color="pink" total={pages} value={current} onChange={move}/></div>
 </>
}
