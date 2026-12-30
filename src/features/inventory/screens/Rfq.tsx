import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState,type FormEvent} from 'react'
import {Alert,Modal,MultiSelect,Pagination} from '@mantine/core'
import {IconBox,IconCircleCheck,IconEye,IconFileText,IconSearch,IconSend,IconUsers,IconCalendar,IconExternalLink,IconMapPin,IconMessage,IconPencil,IconPaperclip,IconBuildingStore} from '@tabler/icons-react'
import {nextRfq,requisitions,rfqDocuments,today,type Book,type Fields} from '../stockroom'
import {requestFile} from '../requestFiles'
import {RequisitionDialog} from './Requisitions'
import {BusinessPaper,PaperProduct,PaperSummary,printPaper} from './BusinessPaper'
import './rfq.css'

type Document=ReturnType<typeof rfqDocuments>[number]
type Props={book:Book,station:string,demo:boolean,record?:Document,busy:boolean,error:string,save:(input:Fields)=>Promise<void>,close:()=>void}
const dateLabel=(date:string)=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})

export function RfqDialog({book,station,demo,record,busy,error,save,close}:Props){
  useUiLanguage();
 const [pr,select]=useState(record?.pr||'')
 const [review,view]=useState(false)
 const [all,open]=useState(false)
 const [names,choose]=useState<string[]>([])
 const [warning,warn]=useState(''),[working,wait]=useState(false)
 const [issued,date]=useState(()=>today(new Date().toISOString()))
 const [deadline,setDeadline]=useState('')
 const [attachment,setAttachment]=useState('')
 const defaultDeadline=new Date(Date.parse(issued||today(new Date().toISOString()))+7*86400000).toISOString().slice(0,10)+'T17:00'
 const [number]=useState(()=>nextRfq(book))
 const paper=useRef<HTMLElement>(null)
 const requests=requisitions(book)
 const choices=requests.filter(r=>['Approved','Issued'].includes(r.status)&&r.available.length)
 const current=requests.find(r=>r.request.id===pr)
 const first=record?.first
 const lines=record?current?.lines.filter(l=>record.lines.some(e=>e.parent===l.id))||[]:current?.available||[]
 const active=book.suppliers.filter(s=>s.active!==false).map(s=>s.name)
 const invited=new Set(book.events.filter(e=>e.kind==='rfq'&&lines.some(l=>l.id===e.parent)).map(e=>e.supplier))
 const available=active.filter(n=>!invited.has(n))
 const locked=busy||working
 const table=<table className="numbered-items"><thead><tr>{['#','Product / Item','Specification','Quantity','UoM'].map(h=><th key={h}>{h}</th>)}</tr></thead>
  <tbody>{lines.map((l,i)=>{
   const product=book.products.find(p=>p.sku===l.sku)
   return <tr key={l.id}><td>{i+1}</td><td>{record?<><PaperProduct sku={l.sku} name={l.name||product?.name}/><small>{l.location}</small></>:<><IconBox size={17}/>{l.name||product?.name||l.sku} <small>{l.sku} · {l.location}</small></>}</td>
    <td>{l.remarks||'—'}</td><td><b>{l.qty}</b></td><td>{l.unit||product?.unit||'—'}</td></tr>
  })}</tbody></table>
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(locked||record)return
  const data=new FormData(event.currentTarget)
  const file=data.get('file')
  data.delete('file')
  const [due,time]=String(data.get('due')).split('T')
  data.set('due',due)
  data.set('deadline',time)
  const input:Fields={...Object.fromEntries(data) as Fields,number,parent:pr,issued,all:all?'1':'0',suppliers:JSON.stringify(names)}
  if(!all&&!names.length)return warn('Select at least one supplier.')
  wait(true);warn('')
  try{
   if(file instanceof File&&file.name){
    if(file.size>5242880||!['image/jpeg','image/png','application/pdf'].includes(file.type))throw Error('Choose a PDF, JPG or PNG up to 5 MB.')
    input.attachment=crypto.randomUUID()
    input.fileName=file.name.slice(-120)
    await requestFile(input.attachment,file)
   }
   await save(input)
  }catch(e){warn(e instanceof Error?e.message:'Unable to save the attachment.')}
  finally{wait(false)}
 }
 async function download(){
  if(!first?.attachment)return
  try{
   const file=await requestFile(first.attachment)
   if(!file)throw Error()
   const a=document.createElement('a')
   a.href=URL.createObjectURL(file);a.download=file.name;a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch{warn('Open this attachment on the device that created the RFQ.')}
 }
 return <>
 <Modal opened centered size={950} padding={0} radius={18} yOffset={10} closeOnClickOutside={false}
  onClose={()=>!locked&&close()} classNames={{content:'sp-modal rfq-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconFileText size={48}/><span>{record?'Request for Quotation · '+record.id:uiText('ui.Create_Request_for_Quotation_RFQ')}
   <small>{record?record.status:uiText('ui.Select_an_approved_requisition_to_load_its_outstanding_items')}</small></span></>}>
  <form className="sp-form rfq-form" onSubmit={submit}>
   {record&&first?<><BusinessPaper documentType="rfq" ref={paper} station={station} title={uiText('ui.Request_for_Quotation')} number={record.id}
     audit={<>{uiText('ui.Prepared_by') + ' '}{first.actor}{' ' + uiText('ui.Maestro_Station')}{demo||document.documentElement.dataset.training==='true'?' ' + uiText('ui.Demo_document'):''}</>}>
     <dl className="print-meta">
      <div><dt>{uiText('ui.Suppliers')}</dt><dd>{record.suppliers.join(', ')}</dd></div>
      <div><dt>{uiText('ui.Requisition_status_2')}</dt><dd>{pr} / {record.status}</dd></div>
      <div><dt>{uiText('ui.RFQ_date')}</dt><dd>{dateLabel(first.requestDate||today(first.date))}</dd></div>
      <div><dt>{uiText('ui.Quote_deadline')}</dt><dd>{dateLabel(first.due)} {first.deadline}</dd></div>
     </dl>
     <p className="print-note">{first.ref||current?.request.detail}</p>
     {table}
     <PaperSummary><div className="print-totals"><p>{uiText('ui.Total_items') + ' '}<b>{lines.length}</b></p></div></PaperSummary>
     <p>{uiText('ui.Delivery_location_2') + ' '}{first.delivery||first.location}</p>
     {first.detail&&<p className="print-note">{uiText('ui.Instructions') + ' '}{first.detail}</p>}

    </BusinessPaper>
   </>:<fieldset disabled={locked}>
    <section><h3><IconBox/>{uiText('ui.Purchase_Requisition')}</h3>
     <div className="rfq-select"><label>{uiText('ui.Select_Purchase_Requisition_PR') + ' '}<em>*</em>
      <span className="rfq-control"><IconBox/>
      <select required aria-label={uiText('ui.Purchase_requisition')} value={pr} onChange={e=>{select(e.target.value);choose([]);open(false);warn('')}}>
       <option value="">{choices.length?uiText('ui.Select_an_approved_PR'):uiText('ui.No_approved_PRs_with_outstanding_items')}</option>
       {choices.map(({request:r})=><option key={r.id} value={r.id}>{r.id} — {r.detail}</option>)}
      </select></span></label>
      {current&&<div className="rfq-selected"><IconCircleCheck/><span><b>{uiText('ui.PR_Selected')}</b>{lines.length}{' ' + uiText('ui.items_Total_Qty') + ' '}{lines.reduce((n,l)=>n+l.qty,0)}</span></div>}
      {current&&<button type="button" onClick={()=>view(true)}>{uiText('ui.View_PR') + ' '}<IconExternalLink size={17}/></button>}
     </div>
    </section>
    <section><h3><IconFileText/>{uiText('ui.RFQ_Information')}</h3>
     <div className="rfq-fields">
      <label>{uiText('ui.RFQ_Number')}<span className="rfq-control"><IconFileText/><input readOnly value={number}/></span></label>
      <label>{uiText('ui.RFQ_Date') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input required type="date" value={issued} onChange={e=>date(e.target.value)}/></span></label>
      <label>{uiText('ui.Quote_Deadline') + ' '}<em>*</em><span className="rfq-control"><IconCalendar/><input required type="datetime-local" name="due" min={issued+'T00:00'} value={deadline||defaultDeadline} onChange={e=>setDeadline(e.target.value)}/></span></label>
     </div>
     <label key={pr}>{uiText('ui.Subject_Description') + ' '}<em>*</em><span className="rfq-control"><IconPencil/><input required name="ref" maxLength={120} defaultValue={current?.request.detail||''} placeholder={uiText('ui.Describe_the_supply_required')}/></span></label>
    </section>
    <section><div className="rfq-row"><h3><IconUsers/>{uiText('ui.Suppliers')}</h3>
     <label><input type="radio" name="scope" checked={!all} onChange={()=>open(false)}/>{' ' + uiText('ui.Select_Suppliers')}</label>
     <label><input type="radio" name="scope" checked={all} disabled={!!invited.size||!active.length} onChange={()=>open(true)}/>{' ' + uiText('ui.All_Active_Suppliers')}{active.length})</label>
    </div>
    {!active.length?uiText('ui.Register_an_active_supplier_first'):!available.length?uiText('ui.All_active_suppliers_have_already_been_invited'):
     !all&&<MultiSelect searchable clearable radius="md" leftSection={<IconBuildingStore size={18}/>} comboboxProps={{withinPortal:false}} aria-label={uiText('ui.Select_suppliers')} placeholder={names.length?'':uiText('ui.Choose_suppliers')} data={available} value={names} onChange={choose}/>}
    {!!invited.size&&<small>{uiText('ui.Suppliers_already_invited_for_these_items_are_excluded')}</small>}
    </section>
    <section><div className="rfq-row"><h3><IconBox/>{pr?'Items from '+pr:uiText('ui.Items_from_requisition')}</h3>
     <strong>{lines.length} {lines.length===1?uiText('reports.zReadFull.colItem'):uiText('ui.Items')}</strong></div>
     {lines.length>0&&<div className="rfq-grid">{table}</div>}
    </section>
    <section><h3><IconBox/>{uiText('ui.Additional_Information')}</h3>
     <div className="rfq-extra">
      <label>{uiText('ui.Delivery_Location')}<span className="rfq-control"><IconMapPin/><input required name="delivery" maxLength={120} defaultValue={station} list="rfq-sites"/></span></label>
      <datalist id="rfq-sites">{[station,...book.locations].map((l,i)=><option key={i} value={l}/>)}</datalist>
      <label>{uiText('ui.Notes_Instructions')}<span className="rfq-control"><IconMessage/><input name="notes" maxLength={120} placeholder={uiText('ui.Delivery_warranty_or_other_terms')}/></span></label>
     </div>
    </section>
   </fieldset>}
   <footer>
    {(warning||error)&&<Alert color="red" role="alert">{warning||error}</Alert>}
    <button type="button" disabled={locked} onClick={close}>{record?uiText('common.close'):uiText('common.cancel')}</button>
    {!record&&<label className="rfq-attach"><IconPaperclip size={17}/><span>{attachment||uiText('ui.Attach_file')}<small>{uiText('ui.PDF_JPG_or_PNG_5_MB_This_device_only')}</small></span>
     <input type="file" name="file" disabled={locked} accept=".pdf,.jpg,.jpeg,.png" onChange={e=>setAttachment(e.target.files?.[0]?.name||'')}/></label>}
    {record&&current&&<button type="button" onClick={()=>view(true)}>{uiText('ui.View_PR')}</button>}
    {first?.attachment&&<button type="button" onClick={download}>{uiText('ui.Attachment_2')}</button>}
    {record?<button type="button" onClick={()=>paper.current&&printPaper(paper.current).catch(()=>warn('Could not open print preview.'))}>{uiText('ui.Print_RFQ')}</button>:
     <button type="submit" disabled={locked||!lines.length||!available.length}><IconSend/>{uiText('ui.Create_RFQ')}</button>}
   </footer>
  </form>
 </Modal>
 {review&&current&&<RequisitionDialog book={book} demo={demo} station={station} record={current} close={()=>view(false)} busy={false} actor="" canDecide={false} error="" save={save}/>}
 </>
}

export function RfqList({records,view}:{records:Document[],view:(id:string)=>void}){
  useUiLanguage();
 const [term,search]=useState(''),[page,move]=useState(1),[tab,choose]=useState('RFQ List')
 const filtered=records.filter(r=>(tab==='RFQ List'||tab==='Pending Quotes'&&r.pending>0||r.status===tab)&&[r.id,r.pr,r.first.ref,...r.suppliers,...r.lines.map(l=>l.sku)].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 const pages=Math.max(1,Math.ceil(filtered.length/5)),current=Math.min(page,pages),start=(current-1)*5
 return <>
  <nav className="pr-tabs">{['RFQ List','Pending Quotes','Open','In Progress','Quoted','Closed','Cancelled'].map(t=>
   <button key={t} aria-pressed={t===tab} onClick={()=>{choose(t);move(1)}}>{t}</button>)}</nav>
  <div className="ic-bar"><label><IconSearch/><input placeholder={uiText('ui.Search_RFQ_PR_supplier_or_SKU')} type="search" value={term} onChange={e=>{search(e.target.value);move(1)}}/></label></div>
  <div className="records-scroll pr-list rfq-list"><table><thead><tr>{['#','RFQ Number','Requisition','Subject','RFQ Date','Deadline','Suppliers','Quotes','Status','View'].map(h=><th key={h}>{h}</th>)}</tr></thead>
  <tbody>{filtered.slice(start,start+5).map((r,i)=><tr key={r.id}><td>{start+i+1}</td>
   <td><button onClick={()=>view(r.id)}>{r.id}</button></td><td>{r.pr}</td><td>{r.first.ref||r.first.sku}</td>
   <td>{dateLabel(r.first.requestDate||today(r.first.date))}</td><td>{dateLabel(r.first.due)} {r.first.deadline}</td>
   <td title={r.suppliers.join(', ')}>{r.suppliers.length}</td><td>{r.received} / {r.entries.length}</td>
   <td><span data-state={r.status}>{r.status}</span></td><td><button aria-label={'View '+r.id} onClick={()=>view(r.id)}><IconEye/></button></td>
  </tr>)}</tbody></table></div>
  {!filtered.length&&<div className="ic-empty">{records.length?uiText('ui.No_matching_RFQs'):uiText('ui.No_RFQs_yet')}</div>}
  <div className="ic-pages"><span>{filtered.length?'Showing '+(start+1)+' – '+Math.min(start+5,filtered.length)+' of '+filtered.length+' RFQs':uiText('ui.0_RFQs')}</span><Pagination color="pink" total={pages} value={current} onChange={move}/></div>
 </>
}
