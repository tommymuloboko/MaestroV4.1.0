import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState,type FormEvent} from 'react'
import {Alert,Modal,Pagination} from '@mantine/core'
import {IconWallet,IconFileText,IconBuildingStore,IconCalendar,IconCreditCard,IconTag,IconBuildingBank,IconCash,IconDeviceMobile,IconDots,IconCheck,IconCircleCheckFilled,IconMessage,IconEye,IconSearch} from '@tabler/icons-react'
import {supplierPaymentMethods,today,type invoiceDocuments,type paymentDocuments,type Fields} from '../stockroom'
import {BusinessPaper,PaperSummary,printPaper} from './BusinessPaper'
import './supplierPayments.css'

type Payment=ReturnType<typeof paymentDocuments>[number]
type Invoice=ReturnType<typeof invoiceDocuments>[number]
type Money=(value:number)=>string
type Props={invoices:Invoice[],initial:string,station:string,demo:boolean,record?:Payment,busy:boolean,error:string,save:(input:Fields)=>Promise<void>,close:()=>void,money:Money,canEdit:boolean}
const icons=[IconBuildingBank,IconCash,IconDeviceMobile,IconCreditCard,IconDots]
const dateLabel=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
const decimal=(n:number)=>(n/100).toFixed(2)

export function PaymentDialog({invoices,initial,station,demo,record,busy,error,save,close,money,canEdit}:Props){
  useUiLanguage();
 const choices=invoices.filter(r=>r.balance>0)
 const [parent,pick]=useState(initial)
 const [amount,change]=useState(()=>decimal(choices.find(r=>r.invoice.id===initial)?.balance||0))
 const [method,select]=useState(supplierPaymentMethods[0])
 const [warning,warn]=useState(''),[cancelling,cancel]=useState(false)
 const paper=useRef<HTMLElement>(null)
 const day=today(new Date().toISOString())
 const selected=choices.find(r=>r.invoice.id===parent)
 const invoice=record?.invoice||selected?.invoice
 const payment=record?.payment
 const outstanding=selected?.balance||0
 const paid=Math.round(Number(amount)*100)
 const balance=outstanding-paid
 const valid=!!selected&&/^\d{1,7}(\.\d{1,2})?$/.test(amount)&&paid>0&&balance>=0
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(busy)return
  const fields=Object.fromEntries(new FormData(event.currentTarget)) as Fields
  if(payment){
   if(canEdit&&cancelling&&fields.reason.trim())void save({cancel:payment.id,reason:fields.reason})
  }else if(valid)void save({...fields,parent,amount,method})
 }
 return <Modal opened centered size={805} radius={18} padding={0} yOffset={8} closeOnClickOutside={false} onClose={()=>!busy&&close()}
  classNames={{content:'sp-modal rfq-modal pay-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconWallet size={53}/><span>{payment?'Supplier Payment · '+payment.id:uiText('ui.Record_Supplier_Payment')}
   <small>{record?record.status:uiText('ui.Record_a_payment_already_made_against_an_invoice_No_funds_are_tr')}</small></span></>}>
 <form className="sp-form rfq-form pay-form" onSubmit={submit}>
  {payment&&record?<><BusinessPaper documentType="payment" ref={paper} station={station} title={uiText('ui.Supplier_Payment')} number={payment.id}
     audit={<>{uiText('ui.Recorded_by') + ' '}{payment.actor}{' ' + uiText('ui.Maestro_Station')}{demo||document.documentElement.dataset.training==='true'?' ' + uiText('ui.Demo_document'):''}</>}>
    <dl className="print-meta">
     <div><dt>{uiText('ui.Supplier')}</dt><dd>{payment.supplier}</dd></div><div><dt>{uiText('ui.Supplier_invoice')}</dt><dd>{invoice?.ref||payment.parent}</dd></div>
     <div><dt>{uiText('ui.Payment_date')}</dt><dd>{dateLabel(payment.paymentDate||today(payment.date))}</dd></div><div><dt>{uiText('pos.cart.method')}</dt><dd>{payment.method||uiText('ui.Not_recorded')}</dd></div>
     <div><dt>{uiText('debtors.enquiry.colReference')}</dt><dd>{payment.ref}</dd></div><div><dt>{uiText('settings.attendantsPanel.colStatus')}</dt><dd>{record.status}</dd></div>
    </dl>
    {record.cancellation&&<p className="print-note">{uiText('ui.Cancelled_by') + ' '}{record.cancellation.actor} · {dateLabel(today(record.cancellation.date))} · {record.cancellation.detail}</p>}
    <PaperSummary notes={payment.notes}><div className="print-totals">
     {invoice&&<p>{uiText('ui.Invoice_amount') + ' '}<b>{money(invoice.amount)}</b></p>}
     <p>{record.cancellation?uiText('ui.Cancelled_amount'):uiText('ui.Payment_amount')} <b>{money(payment.amount)}</b></p>
     {payment.balanceAfter!==undefined&&!record.cancellation&&<p>{uiText('ui.Balance_after_payment') + ' '}<b>{money(payment.balanceAfter)}</b></p>}
     <p>{uiText('ui.Current_invoice_balance') + ' '}<b>{money(record.balance)}</b></p>
    </div></PaperSummary>
   </BusinessPaper>
   {cancelling&&<div className="pay-cancel"><label>{uiText('ui.Reason_for_cancelling_this_entry')}<span className="rfq-control"><IconTag/><input required name="reason" maxLength={120} pattern=".*\S.*"/></span></label>
    <small>{uiText('ui.This_restores') + ' '}{money(payment.amount)}{' ' + uiText('ui.to_the_invoice_balance_It_does_not_reverse_a_transfer')}</small></div>}
  </>:<fieldset disabled={busy}>
   <section><h3><IconFileText/>{uiText('ui.Invoice_Details')}</h3>
    <div className="pay-pair"><label>{uiText('ui.Supplier_Invoice') + ' '}<em>*</em><span className="rfq-control"><IconFileText/>
     <select aria-label={uiText('ui.Supplier_Invoice')} required value={parent} onChange={e=>{
      const id=e.target.value
      pick(id);change(decimal(choices.find(r=>r.invoice.id===id)?.balance||0))
     }}>
      <option value="">{choices.length?uiText('ui.Select_an_outstanding_invoice'):uiText('ui.No_outstanding_invoices')}</option>
      {choices.map(r=><option key={r.invoice.id} value={r.invoice.id}>{r.invoice.ref} — {r.invoice.supplier} · {money(r.balance)}</option>)}
     </select></span></label>
     <div className="pay-badge"><IconBuildingStore/><span>{invoice?<><b>{invoice.supplier}</b>{invoice.ref}{' ' + uiText('ui.Qty_2') + ' '}{invoice.qty}{' ' + uiText('ui.Due_2') + ' '}{dateLabel(invoice.due)}</>:uiText('ui.Choose_an_invoice_to_see_the_supplier_and_due_date')}</span></div>
    </div>
    <div className="pay-totals">
     <label>{uiText('ui.Invoice_Amount')}<output>{money(invoice?.amount||0)}</output></label>
     <label>{uiText('pos.invoices.amountPaid') + ' '}<em>*</em><span className="pay-amount"><span>{money(0).split(' ')[0]}</span>
      <input required aria-label={uiText('pos.invoices.amountPaid')} name="amount" inputMode="decimal" placeholder="0.00" disabled={!selected} value={amount} onChange={e=>change(e.target.value)}/></span></label>
     <label>{uiText('common.balance')}<output data-valid={valid}>{money(Number.isFinite(balance)?balance:outstanding)}</output></label>
    </div>
    {selected&&<div className="pay-history">{uiText('ui.Previously_paid') + ' '}{money(selected.paid)}{' ' + uiText('ui.Returns_2') + ' '}{money(selected.credits)}{' ' + uiText('ui.Outstanding_2') + ' '}{money(outstanding)}
     <button type="button" onClick={()=>change(decimal(outstanding))}>{uiText('ui.Use_full_balance')}</button></div>}
    {selected&&!valid&&<small role="alert">{uiText('ui.Enter_an_amount_from') + ' '}{money(1)}{' ' + uiText('ui.to') + ' '}{money(Math.min(outstanding,999999999))}{' ' + uiText('ui.with_up_to_two_decimal_places')}</small>}
   </section>
   <section key={parent}><h3><IconCreditCard/>{uiText('ui.Payment_Details')}</h3>
    <div className="pay-pair">
     <label>{uiText('ui.Payment_Date') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input required type="date" name="paymentDate" min={invoice&&(invoice.invoiceDate||today(invoice.date))} max={day} defaultValue={day}/></span></label>
     <label>{uiText('ui.Payment_Reference')}<span className="rfq-control"><IconTag/><input name="ref" maxLength={120} placeholder={uiText('ui.Bank_reference_cheque_number_etc')}/></span></label>
    </div>
    <b>{uiText('common.paymentMethod') + ' '}<em>*</em></b>
    <div className="pay-methods" role="radiogroup" aria-label={uiText('ui.Payment_method')}>
     {supplierPaymentMethods.map((name,i)=>{
      const Icon=icons[i]
      return <label key={name}><input type="radio" name="method" value={name} checked={method===name} onChange={()=>select(name)}/>
       <span><Icon size={32}/>{name}{method===name&&<IconCircleCheckFilled className="pay-check" size={20}/>}</span></label>
     })}
    </div>
   </section>
   <section key={'notes'+parent}><h3><IconMessage/>{uiText('common.notes') + ' '}<small>{uiText('ui.optional')}</small></h3>
    <textarea aria-label={uiText('ui.Payment_notes')} name="notes" maxLength={120} placeholder={uiText('ui.Part_payment_settlement_details_or_other_notes')}/>
   </section>
  </fieldset>}
  <footer>
   {(warning||error)&&<Alert role="alert" color="red">{warning||error}</Alert>}
   <button type="button" disabled={busy} onClick={close}>{record?uiText('common.close'):uiText('common.cancel')}</button>
   {record&&canEdit&&!record.cancellation&&<button type="button" disabled={busy} onClick={()=>cancel(!cancelling)}>{cancelling?uiText('ui.Keep_Payment'):uiText('ui.Cancel_Payment')}</button>}
   {record&&!cancelling?<button type="button" onClick={()=>paper.current&&printPaper(paper.current).catch(()=>warn('Unable to print the payment.'))}>{uiText('ui.Print_Payment')}</button>:
    <button type="submit" disabled={busy||(!record&&!valid)}><IconCheck/>{cancelling?uiText('ui.Confirm_Cancellation'):uiText('pos.invoices.recordPayment')}</button>}
  </footer>
 </form></Modal>
}

export function PaymentList({records,invoices,view,money,canEdit}:{records:Payment[],invoices:Invoice[],view:(id:string)=>void,money:Money,canEdit:boolean}){
  useUiLanguage();
 const [tab,choose]=useState('Payments List'),[term,search]=useState(''),[page,move]=useState(1)
 const pending=tab==='Pending'
 const matches=(values:(string|undefined)[])=>values.join(' ').toLowerCase().includes(term.trim().toLowerCase())
 const paid=records.filter(r=>(tab==='Payments List'||r.status===tab)&&matches([r.payment.id,r.invoice?.ref,r.payment.ref,r.payment.supplier,r.payment.method]))
 const open=invoices.filter(r=>r.balance>0&&matches([r.invoice.ref,r.invoice.supplier]))
 const count=pending?open.length:paid.length
 const pages=Math.max(1,Math.ceil(count/5)),current=Math.min(page,pages),start=(current-1)*5
 return <>
  <nav className="pr-tabs">{['Payments List','Pending','Partially Paid','Paid','Cancelled'].map(t=>
   <button key={t} aria-pressed={t===tab} onClick={()=>{choose(t);move(1)}}>{t}</button>)}</nav>
  <div className="ic-bar"><label><IconSearch/><input type="search" placeholder={uiText('ui.Search_payment_invoice_or_supplier')} value={term} onChange={e=>{search(e.target.value);move(1)}}/></label></div>
  <div className="records-scroll pr-list inv-list pay-list"><table><thead><tr>{(pending?['Invoice','Supplier','Due Date','Amount','Paid','Returns','Balance','Action']:['Payment Number','Supplier','Invoice','Date','Method','Reference','Amount','Status','View']).map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{pending?open.slice(start,start+5).map(r=><tr key={r.invoice.id}><td>{r.invoice.ref}</td><td>{r.invoice.supplier}</td><td>{dateLabel(r.invoice.due)}</td>
    <td>{money(r.invoice.amount)}</td><td>{money(r.paid)}</td><td>{money(r.credits)}</td><td>{money(r.balance)}</td>
    <td>{canEdit&&<button onClick={()=>view(r.invoice.id)}>{uiText('pos.invoices.recordPayment')}</button>}</td></tr>):
    paid.slice(start,start+5).map(({payment:p,invoice,status})=><tr key={p.id}>
     <td><button onClick={()=>view(p.id)}>{p.id}</button></td><td>{p.supplier}</td><td>{invoice?.ref||p.parent}</td><td>{dateLabel(p.paymentDate||today(p.date))}</td>
     <td>{p.method||'—'}</td><td>{p.ref}</td><td>{money(p.amount)}</td><td><span data-state={status}>{status}</span></td>
     <td><button aria-label={'View '+p.id} onClick={()=>view(p.id)}><IconEye/></button></td>
    </tr>)}</tbody></table></div>
  {!count&&<div className="ic-empty">{pending?uiText('ui.No_outstanding_invoices'):uiText('ui.No_matching_payments')}</div>}
  <div className="ic-pages"><span>{count} {pending?uiText('ui.invoices'):uiText('ui.payments')}</span><Pagination color="pink" total={pages} value={current} onChange={move}/></div>
 </>
}
