import { uiText, useUiLanguage } from '@/lib/i18n';
import {useMemo,useRef,useState,type FormEvent} from 'react'
import {Alert,Modal,Pagination} from '@mantine/core'
import {IconArrowBackUp,IconBarcode,IconBox,IconBuildingStore,IconCalendar,IconClipboardText,IconExternalLink,IconEye,IconFileText,IconInfoCircle,IconMessage,IconPackageExport,IconSearch,IconStack2,IconTag,IconTrash} from '@tabler/icons-react'
import {nextReturn,receiptDocuments,returnDocuments,returnableItems,taxShare,today,type Book,type Fields} from '../stockroom'
import {GoodsReceipt} from './GoodsReceipt'
import {BusinessPaper,PaperProduct,PaperSummary,printPaper} from './BusinessPaper'
import './purchaseReturns.css'

type ReturnDoc=ReturnType<typeof returnDocuments>[number]
type Money=(n:number)=>string
type Props={book:Book,actor:string,station:string,demo:boolean,record?:ReturnDoc,busy:boolean,error:string,save:(input:Fields)=>Promise<void>,close:()=>void,money:Money,canEdit:boolean}
const dateLabel=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
const states=['Returns List','Pending','Approved','Posted','Completed','Cancelled']
const reasons=['Damaged Goods','Wrong Delivery','Expired Goods','Quality Issue','Excess Supply','Incorrect Specification','Other']

export function ReturnDialog({book,actor,station,demo,record,busy,error,save,close,money,canEdit}:Props){
  useUiLanguage();
 const [grn,pick]=useState(record?.grn||''),[preview,view]=useState(false)
 const [qty,set]=useState<Fields>({}),[removed,hide]=useState<string[]>([])
 const [draft,queue]=useState(false),[warning,warn]=useState('')
 const receipts=useMemo(()=>receiptDocuments(book),[book])
 const receipt=receipts.find(r=>r.id===grn)
 const items=useMemo(()=>returnableItems(book,grn),[book,grn])
 const first=record?.first
 const paper=useRef<HTMLElement>(null)
 const day=today(new Date().toISOString())
 const rows=items.filter(r=>!removed.includes(r.line.id)).map(({line,prior,available})=>{
  const value=qty[line.id]??''
  const count=Number(value)
  const valid=Number.isInteger(count)&&count>=0&&count<=available
  const net=valid?count*(line.cost||0):0
  return {line,value,count,valid,available,net,vat:valid?taxShare(line,prior,count):0}
 })
 const totalQty=rows.reduce((n,r)=>n+(r.valid?r.count:0),0)
 const net=rows.reduce((n,r)=>n+r.net,0),vat=rows.reduce((n,r)=>n+r.vat,0)
 const disabled=busy||!totalQty||rows.some(r=>!r.valid)
 const name=(l:{sku:string,productName?:string})=>l.productName||book.products.find(p=>p.sku===l.sku)?.name||l.sku
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(record||disabled)return
  const data=Object.fromEntries(new FormData(event.currentTarget)) as Fields
  void save({...data,number:nextReturn(book),grn,draft:draft?'1':'0',lines:JSON.stringify(rows.filter(r=>r.count>0).map(r=>({id:r.line.id,qty:r.count})))})
 }
 const actions:Record<string,string[]>={Pending:['Cancelled','Approved'],Approved:['Cancelled','Posted'],Posted:['Completed']}
 const labels:Fields={Cancelled:'Cancel Return',Approved:'Approve',Posted:'Post Return',Completed:'Mark Completed'}
 return <>
 <Modal opened centered size={870} radius={18} padding={0} yOffset={8} closeOnClickOutside={false} onClose={()=>!busy&&close()}
  classNames={{content:'sp-modal rfq-modal rt-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconPackageExport size={52}/><span>{record?'Purchase Return · '+record.id:uiText('ui.Return_Goods_Purchase_Return')}
   <small>{record?record.status:uiText('ui.Record_goods_being_returned_to_a_supplier_from_a_received_delive')}</small></span></>}>
 <form className="sp-form rfq-form po-form inv-form rt-form" onSubmit={submit}>
  {record&&first?<><BusinessPaper documentType="return" ref={paper} station={station} title={uiText('ui.Purchase_Return')} number={record.id}
     audit={<>{uiText('ui.Recorded_by') + ' '}{first.actor}{' ' + uiText('ui.Maestro_Station')}{demo||document.documentElement.dataset.training==='true'?' ' + uiText('ui.Demo_document'):''}</>}>
    <dl className="print-meta">
     <div><dt>{uiText('ui.Supplier')}</dt><dd>{first.supplier}</dd></div><div><dt>{uiText('ui.GRN_Purchase_order')}</dt><dd>{record.grn} / {receipt?.po}</dd></div>
     <div><dt>{uiText('ui.Return_date_Status')}</dt><dd>{dateLabel(first.returnDate||today(first.date))} / {record.status}</dd></div>
     <div><dt>{uiText('ui.Reference_Reason')}</dt><dd>{first.ref}</dd></div>
    </dl>
    <table><thead><tr>{['Product / Item','Location','Return Qty','Unit Cost','Amount'].map(h=><th key={h}>{h}</th>)}</tr></thead>
     <tbody>{record.lines.map(l=><tr key={l.id}><td><PaperProduct sku={l.sku} name={name(l)}/></td><td>{l.location}</td><td>{l.qty}</td>
      <td>{money(l.cost||0)}</td><td>{money(l.amount-(l.vat||0))}</td></tr>)}</tbody></table>
    <PaperSummary notes={first.notes}><div className="print-totals"><p>{uiText('ui.Total_Return_Qty') + ' '}<b>{record.qty}</b></p><p>{uiText('pos.cart.subtotal') + ' '}<b>{money(record.total-record.vat)}</b></p>
     <p>{uiText('ui.VAT') + ' '}<b>{money(record.vat)}</b></p><p>{uiText('ui.Total_Return_Value') + ' '}<b>{money(record.total)}</b></p></div></PaperSummary>
    {!record.posted&&<p>{uiText('ui.Stock_and_supplier_balances_have_not_been_adjusted')}</p>}

   </BusinessPaper>
  </>:<fieldset disabled={busy}>
   <section><h3><IconFileText/>{uiText('ui.Return_Details')}</h3>
    <div className="inv-pair">
     <label>{uiText('ui.Goods_Received_Note_GRN') + ' '}<em>*</em><span className="rfq-control"><IconClipboardText/>
      <select required aria-label={uiText('ui.Goods_Received_Note')} value={grn} onChange={e=>{pick(e.target.value);set({});hide([])}}>
       <option value="">{uiText('ui.Select_a_received_delivery')}</option>
       {receipts.map(r=><option key={r.id} value={r.id}>{r.id} — {r.first.supplier} · {r.first.ref}</option>)}
      </select></span></label>
     <label>{uiText('ui.Return_Number') + ' '}<em>*</em><span className="rfq-control"><IconBarcode/><input readOnly value={nextReturn(book)}/></span></label>
    </div>
    <div className="inv-dates">
     <label>{uiText('ui.Supplier') + ' '}<em>*</em><span className="rfq-control"><IconBuildingStore/><input readOnly value={receipt?.first.supplier||''}/></span></label>
     <label>{uiText('ui.Return_Date') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input type="date" name="returnDate" required defaultValue={day} max={day} min={receipt&&(receipt.first.receivedDate||today(receipt.first.date))}/></span></label>
     <label>{uiText('ui.Reference_Reason') + ' '}<em>*</em><span className="rfq-control"><IconTag/><select name="ref" required defaultValue=""><option value="">{uiText('ui.Select_reason')}</option>{reasons.map(r=><option key={r}>{r}</option>)}</select></span></label>
    </div>
    {receipt&&<div className="rfq-row inv-info"><IconInfoCircle/>{grn} · {receipt.lines.length}{' ' + uiText('ui.items_Total_Received') + ' '}{receipt.qty}
     <button type="button" onClick={()=>view(true)}>{uiText('ui.View_GRN') + ' '}<IconExternalLink size={17}/></button></div>}
   </section>
   <section><div className="rfq-row"><h3><IconBox/>{uiText('ui.Items_to_Return')}</h3>
    {!!removed.length&&<button type="button" onClick={()=>hide([])}>{uiText('ui.Restore_removed_items')}</button>}</div>
    <div className="rfq-grid rt-grid"><table><thead><tr>{['#','Product / Item','Received Qty','Return Qty','Unit Cost','Return Value',''].map(h=><th key={h}>{h}{h==='Return Qty'&&<em> *</em>}</th>)}</tr></thead>
     <tbody>{rows.map(({line,value,valid,available,net},i)=><tr key={line.id}>
      <td>{i+1}</td><td><IconBox size={17}/>{name(line)} <small>{line.location}</small></td>
      <td>{line.qty}{available!==line.qty&&<small>{available}{' ' + uiText('ui.available')}</small>}</td>
      <td><input type="number" min={0} max={available} step={1} aria-label={'Return quantity '+(i+1)} disabled={!available} placeholder="0" value={value}
       onChange={e=>set({...qty,[line.id]:e.target.value})}/></td>
      <td>{money(line.cost||0)}</td><td><b>{valid?money(net):uiText('ui.Invalid')}</b></td>
      <td><button type="button" aria-label={'Remove '+name(line)} onClick={()=>{hide([...removed,line.id]);set({...qty,[line.id]:''})}}><IconTrash size={18}/></button></td>
     </tr>)}</tbody></table></div>
    {!receipt?<p>{uiText('ui.Select_a_GRN_to_load_the_received_items')}</p>:!items.some(i=>i.available)&&<p>{uiText('ui.No_stock_remains_at_the_original_receiving_locations')}</p>}
   </section>
   <div className="po-bottom">
    <section><h3><IconMessage/>{uiText('ui.Return_Notes') + ' '}<small>{uiText('ui.optional')}</small></h3>
     <textarea name="notes" aria-label={uiText('ui.Return_Notes')} placeholder={uiText('ui.Describe_the_damage_wrong_delivery_or_other_details')} maxLength={120}/>
     <label className="rt-pending"><input type="checkbox" checked={draft} onChange={e=>queue(e.target.checked)}/>{' ' + uiText('ui.Save_for_approval_before_posting')}</label>
    </section>
    <section className="po-summary"><h3><IconStack2/>{uiText('ui.Return_Summary')}</h3>
     <p>{uiText('ui.Total_Return_Qty') + ' '}<b>{totalQty}</b></p>
     {!!vat&&<p>{uiText('ui.VAT') + ' '}<b>{money(vat)}</b></p>}
     <p>{uiText('ui.Total_Return_Value') + ' '}<b>{money(net+vat)}</b></p>
    </section>
   </div>
  </fieldset>}
  <footer>
   {(warning||error)&&<Alert role="alert" color="red">{warning||error}</Alert>}
   <button type="button" disabled={busy} onClick={close}>{record?uiText('common.close'):uiText('common.cancel')}</button>
   {record&&receipt&&<button type="button" onClick={()=>view(true)}>{uiText('ui.View_GRN')}</button>}
   {record&&canEdit&&actions[record.status]?.map(decision=><button type="button" key={decision} disabled={busy} onClick={()=>save({parent:record.id,decision})}>{labels[decision]}</button>)}
   {record?<button type="button" onClick={()=>paper.current&&printPaper(paper.current).catch(()=>warn('Unable to print the return.'))}>{uiText('ui.Print_Return')}</button>:
    <button type="submit" disabled={disabled}><IconArrowBackUp/>{draft?uiText('ui.Save_Pending_Return'):uiText('ui.Return_Goods')}</button>}
  </footer>
 </form></Modal>
 {preview&&receipt&&<GoodsReceipt book={book} orders={[]} initial="" receipt={receipt} actor={actor} demo={demo} station={station} money={money} busy={false} error="" close={()=>view(false)} save={save}/>}
 </>
}

export function ReturnList({records,view,money}:{records:ReturnDoc[],view:(id:string)=>void,money:Money}){
  useUiLanguage();
 const [tab,choose]=useState(states[0]),[term,search]=useState(''),[page,move]=useState(1)
 const filtered=records.filter(r=>(tab===states[0]||tab===r.status)&&
  [r.id,r.grn,r.first.supplier,r.first.ref,...r.lines.map(l=>l.sku)].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 const pages=Math.max(1,Math.ceil(filtered.length/5)),current=Math.min(pages,page),start=(current-1)*5
 return <>
  <nav className="pr-tabs">{states.map(t=><button key={t} aria-pressed={t===tab} onClick={()=>{choose(t);move(1)}}>{t}</button>)}</nav>
  <div className="ic-bar"><label><IconSearch/><input type="search" placeholder={uiText('ui.Search_return_no_GRN_or_supplier')} value={term} onChange={e=>{search(e.target.value);move(1)}}/></label></div>
  <div className="records-scroll pr-list inv-list rt-list"><table><thead><tr>{['#','Return Number','GRN','Supplier','Date','Reason','Qty','Total Value','Status','View'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{filtered.slice(start,start+5).map(({id,first,grn,status,total,qty},i)=><tr key={id}>
    <td>{start+i+1}</td><td><button onClick={()=>view(id)}>{id}</button></td><td>{grn}</td><td>{first.supplier}</td><td>{dateLabel(first.returnDate||today(first.date))}</td>
    <td>{first.ref}</td><td>{qty}</td><td>{money(total)}</td><td><span data-state={status}>{status}</span></td>
    <td><button aria-label={'View '+id} onClick={()=>view(id)}><IconEye/></button></td>
   </tr>)}</tbody></table></div>
  {!filtered.length&&<div className="ic-empty">{records.length?uiText('ui.No_matching_returns'):uiText('ui.No_purchase_returns_yet')}</div>}
  <div className="ic-pages"><span>{filtered.length}{' ' + uiText('ui.returns')}</span><Pagination color="pink" total={pages} value={current} onChange={move}/></div>
 </>
}
