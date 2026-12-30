import { uiText, useUiLanguage } from '@/lib/i18n';
import {useMemo,useRef,useState,type FormEvent} from 'react'
import {Alert,Modal,Pagination} from '@mantine/core'
import {IconFileText,IconBox,IconCalendar,IconTruck,IconBarcode,IconBuildingStore,IconPencil,IconRefresh,IconCheck,IconEye,IconSearch,IconStack2,IconInfoCircle} from '@tabler/icons-react'
import {eligibleRequests,nextQuote,orderTax,pendingInvites,quoteDocuments,today,type Book,type Fields} from '../stockroom'
import {BusinessPaper,PaperProduct,PaperSummary,printPaper} from './BusinessPaper'
import './supplierQuotes.css'

type Quote=ReturnType<typeof quoteDocuments>[number]
type Money=(value:number)=>string
type Props={book:Book,station:string,demo:boolean,record?:Quote,busy:boolean,error:string,save:(input:Fields)=>Promise<void>,close:()=>void,money:Money,rate:number,canEdit:boolean}
const dateLabel=(value:string)=>value?new Date(value+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'—'
export function bestQuote(records:Quote[],pr:string){
 return records.filter(r=>r.pr===pr&&r.usable&&r.complete&&r.first.quoteId).sort((a,b)=>a.total-b.total)[0]
}
export function QuoteDialog({book,station,demo,record,busy,error,save,close,money,rate,canEdit}:Props){
  useUiLanguage();
 const [rfq,pick]=useState(''),[supplier,choose]=useState(''),[prices,set]=useState<Fields>({})
 const [issued,date]=useState(()=>today(new Date().toISOString()))
 const [valid,until]=useState<string>()
 const [warning,warn]=useState('')
 const paper=useRef<HTMLElement>(null)
 const invites=useMemo(()=>pendingInvites(book),[book])
 const requested=useMemo(()=>eligibleRequests(book),[book])
 const current=invites.find(d=>d.id===rfq)
 const suppliers=[...new Set(current?.entries.map(e=>e.supplier))]
 const first=record?.first
 const lines=record?.lines||current?.entries.filter(e=>e.supplier===supplier)||[]
 const rows=lines.map(l=>{
  const product=book.products.find(p=>p.sku===l.sku)
  const item=requested.find(t=>t.id===l.parent)
  const net=(record?l.cost||0:Math.round(Number(prices[l.id]||0)*100))*l.qty
  const tax=record?{vat:l.vat||0,rate:l.rate||0}:orderTax(net,product,rate)
  return {...l,...tax,net,name:l.productName||item?.name||product?.name||l.sku,remarks:l.spec||item?.remarks||'—'}
 })
 const net=rows.reduce((n,l)=>n+l.net,0),vat=rows.reduce((n,l)=>n+l.vat,0)
 const rates=new Set(rows.map(l=>l.rate))
 const summary=<div className="print-totals"><p>{uiText('pos.cart.subtotal') + ' '}<b>{money(net)}</b></p>
  <p>{uiText('ui.VAT') + ' '}{rates.size>1?uiText('ui.mixed_rates'):'('+(rows[0]?.rate??rate)+'%)'} <b>{money(vat)}</b></p>
  <p>{uiText('ui.Total_Quotation') + ' '}<b>{money(net+vat)}</b></p></div>
 const table=<table className="numbered-items"><thead><tr>{['#','Product / Item','Specification','Quantity','Unit Cost','Amount'].map(h=><th key={h}>{h}{!record&&h==='Unit Cost'&&<em> *</em>}</th>)}</tr></thead>
  <tbody>{rows.map((l,i)=><tr key={l.id}><td>{i+1}</td><td>{record?<PaperProduct sku={l.sku} name={l.name}/>:<><IconBox size={16}/>{l.name}<small>{l.sku}</small></>}</td>
   <td>{l.remarks}</td><td>{l.qty}</td><td>{record?money(l.cost||0):<input type="number" aria-label={'Unit cost '+(i+1)} step="0.01" min="0.01" max="9999999.99" required
    placeholder="0.00" value={prices[l.id]||''} onChange={e=>set({...prices,[l.id]:e.target.value})}/>}</td>
   <td><b>{money(l.net)}</b></td></tr>)}</tbody></table>
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(record||busy||!lines.length)return
  const fields=Object.fromEntries(new FormData(event.currentTarget)) as Fields
  void save({...fields,parent:rfq,supplier,issued,rate:String(rate),total:String(net+vat),lines:JSON.stringify(lines.map(l=>({id:l.id,cost:prices[l.id]})))})
 }
 const reviewable=record&&canEdit&&['Under Review','Evaluated','Rejected'].includes(record.status)
 return <Modal opened centered size={900} radius={18} padding={0} yOffset={8} closeOnClickOutside={false} onClose={()=>!busy&&close()}
  classNames={{content:'sp-modal rfq-modal sq-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconFileText size={50}/><span>{first?'Supplier Quotation · '+first.ref:uiText('ui.Record_Supplier_Quotation')}
   <small>{record?record.status:uiText('ui.Enter_the_supplier_s_prices_and_terms_against_a_request_for_quot')}</small></span></>}>
  <form className="sp-form rfq-form po-form sq-form" onSubmit={submit}>
   {first&&record?<><BusinessPaper documentType="quote" ref={paper} station={station} title={uiText('ui.Supplier_Quotation')} number={first.ref}
     audit={<>{uiText('ui.Recorded_by') + ' '}{first.actor}{' ' + uiText('ui.Maestro_Station')}{demo||document.documentElement.dataset.training==='true'?' ' + uiText('ui.Demo_document'):''}</>}>
     <dl className="print-meta">
      <div><dt>{uiText('ui.Supplier')}</dt><dd>{first.supplier}</dd></div><div><dt>{uiText('ui.RFQ_PR')}</dt><dd>{record.rfq} / {record.pr}</dd></div>
      <div><dt>{uiText('ui.Quote_date_Valid_until')}</dt><dd>{dateLabel(first.requestDate||today(first.date))} / {dateLabel(first.due)}</dd></div>
      <div><dt>{uiText('settings.attendantsPanel.colStatus')}</dt><dd>{record.status}</dd></div>
      <div><dt>{uiText('ui.Payment_terms')}</dt><dd>{first.terms||'—'}</dd></div><div><dt>{uiText('ui.Delivery_lead_time')}</dt><dd>{first.lead||'—'}</dd></div>
     </dl>
     {table}<PaperSummary notes={first.notes}>{summary}</PaperSummary>
    </BusinessPaper></>:<fieldset disabled={busy}>
    <section><h3><IconInfoCircle/>{uiText('ui.Quotation_Details')}</h3>
     <div className="sq-fields">
      <label>{uiText('ui.Request_for_Quotation_RFQ') + ' '}<em>*</em><span className="rfq-control"><IconFileText/>
       <select required aria-label={uiText('ui.RFQ')} value={rfq} onChange={e=>{
        const id=e.target.value
        pick(id)
        const names=[...new Set(invites.find(r=>r.id===id)?.entries.map(l=>l.supplier))]
        choose(names.length===1?names[0]:'')
       }}><option value="">{invites.length?uiText('ui.Select_RFQ'):uiText('ui.No_outstanding_RFQ_items')}</option>
        {invites.map(d=><option key={d.id} value={d.id}>{d.id} — {d.first.ref||d.pr}</option>)}</select></span></label>
      <label>{uiText('ui.Supplier') + ' '}<em>*</em><span className="rfq-control"><IconBuildingStore/>
       <select required aria-label={uiText('ui.Supplier')} disabled={!current} value={supplier} onChange={e=>choose(e.target.value)}>
        <option value="">{uiText('ui.Select_invited_supplier')}</option>{suppliers.map(n=><option key={n}>{n}</option>)}</select></span></label>
     </div>
     <div className="sq-fields sq-dates">
      <label>{uiText('ui.Supplier_Quote_Number') + ' '}<em>*</em><span className="rfq-control"><IconBarcode/><input required name="ref" maxLength={120} defaultValue={nextQuote(book)}/></span></label>
      <label>{uiText('ui.Quote_Date') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input required type="date" value={issued} onChange={e=>date(e.target.value)}/></span></label>
      <label>{uiText('ui.Validity_Until') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input type="date" name="due" required min={issued} value={valid??(issued?new Date(Date.parse(issued)+14*86400000).toISOString().slice(0,10):'')} onChange={e=>until(e.target.value)}/></span></label>
     </div>
    </section>
    <section><div className="rfq-row"><h3><IconBox/>{uiText('ui.Quoted_Items')}</h3>
     <button type="button" disabled={!rows.length} onClick={()=>document.querySelector<HTMLInputElement>('.sq-grid input')?.focus()}><IconRefresh size={16}/>{rows.length?rows.length+' items imported · Enter prices':uiText('ui.Import_RFQ_Items')}</button></div>
     <div className="rfq-grid sq-grid">{table}</div>
     {!rows.length&&<p className="sq-hint">{uiText('ui.Select_an_RFQ_and_supplier_to_load_outstanding_items_automatical')}</p>}
    </section>
    <div className="po-bottom">
     <section><h3><IconFileText/>{uiText('ui.Terms_Notes')}</h3>
      <div className="sq-fields">
       <label>{uiText('ui.Payment_Terms')}<span className="rfq-control"><IconCalendar/><input name="terms" maxLength={120} list="sq-terms" placeholder={uiText('ui.e_g_30_Days')}/></span></label>
       <label>{uiText('ui.Delivery_Lead_Time')}<span className="rfq-control"><IconTruck/><input name="lead" maxLength={120} list="sq-lead" placeholder={uiText('ui.e_g_5_Days')}/></span></label>
      </div>
      <datalist id="sq-terms">{['Cash','On delivery','7 Days','14 Days','30 Days','60 Days','90 Days'].map(t=><option key={t}>{t}</option>)}</datalist>
      <datalist id="sq-lead">{['Same day','1 Day','3 Days','5 Days','7 Days','14 Days','30 Days'].map(t=><option key={t}>{t}</option>)}</datalist>
      <label>{uiText('ui.Notes_Remarks')}<span className="rfq-control"><IconPencil/><input name="notes" maxLength={120} placeholder={uiText('ui.Delivery_warranty_or_other_conditions')}/></span></label>
     </section>
     <section className="po-summary"><h3><IconStack2/>{uiText('ui.Quotation_Summary')}</h3>{summary}<small>{uiText('ui.Enter_unit_costs_excluding_VAT')}</small></section>
    </div>
   </fieldset>}
   <footer>
    {(error||warning)&&<Alert role="alert" color="red">{error||warning}</Alert>}
    <button type="button" disabled={busy} onClick={close}>{record?uiText('common.close'):uiText('common.cancel')}</button>
    {reviewable&&record&&['Under Review','Evaluated','Rejected'].filter(d=>d!==record.status).map(decision=>
     <button key={decision} disabled={busy} type="button" onClick={()=>save({parent:record.id,decision})}>{decision==='Rejected'?uiText('ui.Reject'):decision==='Evaluated'?uiText('ui.Mark_Evaluated'):uiText('ui.Reopen')}</button>)}
    {record?<button type="button" onClick={()=>paper.current&&printPaper(paper.current).catch(()=>warn('Unable to print the quotation.'))}>{uiText('ui.Print_Quote')}</button>:
     <button type="submit" disabled={busy||!rows.length}><IconCheck/>{uiText('ui.Save_Quotation')}</button>}
   </footer>
  </form>
 </Modal>
}

export function QuoteList({records,view,money,pr,select}:{records:Quote[],view:(id:string)=>void,money:Money,pr:string,select:(id:string)=>void}){
  useUiLanguage();
 const [tab,choose]=useState('Quotations List'),[term,search]=useState(''),[page,move]=useState(1)
 const compare=tab==='Compare Quotes'
 const best=bestQuote(records,pr)
 const filtered=records.filter(r=>(compare?r.pr===pr:tab==='Quotations List'||r.status===tab)&&[r.first.ref,r.first.supplier,r.rfq,r.pr,...r.lines.map(l=>l.sku)].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 if(compare)filtered.sort((a,b)=>Number(b.complete&&b.usable)-Number(a.complete&&a.usable)||a.total-b.total)
 const pages=Math.max(1,Math.ceil(filtered.length/5)),current=Math.min(pages,page),start=(current-1)*5
 return <>
  <nav className="pr-tabs">{['Quotations List','Compare Quotes','Under Review','Evaluated','Selected','Expired','Rejected'].map(t=>
   <button key={t} aria-pressed={tab===t} onClick={()=>{choose(t);move(1);search('')}}>{t}</button>)}</nav>
  <div className="ic-bar"><label><IconSearch/><input type="search" placeholder={uiText('ui.Search_quote_supplier_RFQ_or_PR')} value={term} onChange={e=>{search(e.target.value);move(1)}}/></label>
   {compare&&<select aria-label={uiText('ui.Compare_requisition')} value={pr} onChange={e=>{select(e.target.value);move(1)}}>{[...new Set(records.map(r=>r.pr))].map(id=><option key={id}>{id}</option>)}</select>}
  </div>
  <div className="records-scroll pr-list sq-list"><table><thead><tr>{['#','Quote Number','Supplier','RFQ',...(compare?['Terms','Lead time']:['Quote Date']),'Valid Until','Items','Total','Status','View'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{filtered.slice(start,start+5).map((r,i)=><tr key={r.id}>
    <td>{start+i+1}</td><td><button onClick={()=>view(r.id)}>{r.first.ref}</button></td><td>{r.first.supplier}</td><td>{r.rfq}</td>
    {compare?<><td>{r.first.terms||'—'}</td><td>{r.first.lead||'—'}</td></>:<td>{dateLabel(r.first.requestDate||today(r.first.date))}</td>}
    <td>{dateLabel(r.first.due)}</td><td>{r.lines.length}{!r.complete?' ' + uiText('ui.Partial_2'):''}</td>
    <td>{money(r.total)}{compare&&r.usable&&r.complete&&r.first.quoteId&&r.total===best?.total&&<strong>{uiText('ui.Lowest')}</strong>}</td>
    <td><span data-state={r.status}>{r.status}</span></td><td><button aria-label={'View '+r.first.ref} onClick={()=>view(r.id)}><IconEye/></button></td>
   </tr>)}</tbody></table></div>
  {!filtered.length&&<div className="ic-empty">{records.length?uiText('ui.No_matching_quotes'):uiText('ui.No_supplier_quotations_yet')}</div>}
  <div className="ic-pages"><span>{filtered.length?'Showing '+(start+1)+' – '+Math.min(start+5,filtered.length)+' of '+filtered.length+' quotations':uiText('ui.0_quotations')}</span>
   <Pagination color="pink" total={pages} value={current} onChange={move}/></div>
 </>
}
