import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState,type FormEvent} from 'react'
import {BusinessPaper,PaperProduct,PaperSummary,printPaper} from './BusinessPaper'
import {Alert,Modal,Pagination} from '@mantine/core'
import {IconCalendar,IconCheck,IconClipboardText,IconBox,IconEye,IconFileInvoice,IconPaperclip,IconPlus,IconSearch,
 IconShoppingCart,IconSitemap,IconTrash,IconUser,IconUserEdit} from '@tabler/icons-react'
import {nextRequest,requisitions,today,type Book,type Fields} from '../stockroom'
import {requestFile} from '../requestFiles'
import {IconUpload} from '@tabler/icons-react'
import {readRequest,requestTemplate} from '../requestUpload'
import './requisitions.css'

type Request=ReturnType<typeof requisitions>[number]
type Props={book:Book,actor:string,busy:boolean,error:string,close:()=>void,save:(input:Fields)=>Promise<void>,
 record?:Request,canDecide:boolean,station:string,demo:boolean}
const departments=['Shop','Forecourt','Warehouse','Maintenance','Administration','Accounts','Other']
const blank=(book:Book)=>({key:crypto.randomUUID(),sku:'',location:book.locations[0]||'',qty:'',remarks:''})
const formatDate=(value:string)=>new Date(value+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})

export function RequisitionDialog({book,actor,busy,error,close,save,record,canDecide,station,demo}:Props){
  useUiLanguage();
 const paper=useRef<HTMLElement>(null)
 async function print(){
  if(!paper.current)return
  wait(true);warn('')
  try{
   await printPaper(paper.current)
  }
  catch{warn('Could not open the print dialog. Please try again.')}
  finally{wait(false)}
 }
 const [items,setItems]=useState(()=>[blank(book)])
 const [bulk,setBulk]=useState(false)
 const [feedback,setFeedback]=useState('')
 const [uploadError,setUploadError]=useState('')
 const [loading,setLoading]=useState(false)
 async function spreadsheet(source?:File){
  setLoading(true);setFeedback('');setUploadError('')
  try{
   if(!source){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(await requestTemplate(book))
    a.download='Requisition-Items.xlsx'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    return
   }
   const rows=(await readRequest(source,book)).map(row=>({...row,key:crypto.randomUUID()}))
   setItems(prev=>[...prev.filter(l=>l.sku||l.qty||l.remarks),...rows])
   setFeedback(rows.length+' item(s) added. Review before submitting.')
  }catch(e){setUploadError(e instanceof Error?e.message:'Could not process the workbook.')}
  finally{setLoading(false)}
 }
 const [issue,warn]=useState('')
 const [working,wait]=useState(false)
 const [file,setFile]=useState<File>()
 const [number]=useState(()=>nextRequest(book))
 const request=record?.request
 const review=request&&book.events.find(e=>e.kind==='requestDecision'&&e.parent===request.id)
 const locked=busy||working||loading
 const products=book.products.filter(p=>p.trackStock!==false)
 const update=(index:number,change:Partial<typeof items[number]>)=>setItems(prev=>prev.map((line,i)=>i===index?{...line,...change}:line))
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(locked||request)return
  const fields=Object.fromEntries(new FormData(event.currentTarget)) as Fields
  const input:Fields={...fields,number,lines:JSON.stringify(items.map(({sku,location,qty,remarks})=>({sku,location,qty:Number(qty),remarks})))}
  warn('');wait(true)
  try{
   if(file){
    if(file.size>5*1024*1024||!['image/jpeg','image/png','application/pdf'].includes(file.type))throw Error('Choose a PDF, JPG or PNG up to 5 MB.')
    input.fileName=file.name.slice(-120)
    input.attachment=crypto.randomUUID()
    await requestFile(input.attachment,file)
   }
   await save(input)
  }catch(err){warn(err instanceof Error?err.message:'Could not store the attachment.')}
  finally{wait(false)}
 }
 async function download(){
  if(!request?.attachment)return
  try{
   const stored=await requestFile(request.attachment)
   if(!stored)throw Error()
   const link=document.createElement('a')
   link.href=URL.createObjectURL(stored)
   link.download=stored.name
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch{warn('Open this attachment on the device where the request was created.')}
 }
 const decision=(decision:string)=>request&&void save({parent:request.id,decision})
 return <Modal opened centered size={808} radius={18} padding={0} yOffset={10} closeOnClickOutside={false}
  onClose={()=>{if(!locked)close()}} overlayProps={{backgroundOpacity:.12}}
  classNames={{content:'sp-modal pr-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconShoppingCart size={60}/><span>{request?uiText('ui.Purchase_Requisition'):uiText('ui.Create_Purchase_Requisition')}
   <small>{record?record.request.id+' · '+record.status:uiText('ui.Request_products_fuel_or_shop_items_for_stock_replenishment')}</small></span></>}>
  <form className="sp-form pr-form" onSubmit={submit}>
   {record&&request?<>
    <BusinessPaper documentType="request" ref={paper} className="pr-paper" station={station} title={uiText('ui.Purchase_Requisition')} number={request.id}
     audit={<>{uiText('ui.Generated_from_Maestro_Station')}{(demo||document.documentElement.dataset.training==='true')?' ' + uiText('ui.Demo_document_2'):''}</>}>
     <dl className="print-meta">
      <div><dt>{uiText('ui.Requested_by')}</dt><dd>{request.requestedBy||request.actor}</dd></div>
      <div><dt>{uiText('ui.Document_status')}</dt><dd>{request.id} / {record.status}</dd></div>
      <div><dt>{uiText('ui.Request_date')}</dt><dd>{formatDate(request.requestDate||today(request.date))}</dd></div>
      <div><dt>{uiText('ui.Department_cost_centre')}</dt><dd>{request.department||'—'}</dd></div>
     </dl>
     <p className="print-note"><strong>{uiText('ui.Purpose_reason') + ' '}</strong>{request.detail||'—'}</p>
     <table>
      <thead><tr>{['Product / Item','Stock location','Quantity','Unit','Remarks'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{record.lines.map(line=>{
       const product=products.find(p=>p.sku===line.sku)
       return <tr key={line.id}><td><PaperProduct sku={line.sku} name={line.name||product?.name}/></td>
        <td>{line.location}</td><td>{line.qty.toLocaleString('en-GB')}</td>
        <td>{line.unit||product?.unit||'—'}</td><td>{line.remarks||'—'}</td></tr>
      })}</tbody>
     </table>
     <PaperSummary><div className="print-totals"><p>{uiText('ui.Total_items') + ' '}<b>{record.lines.length}</b></p></div></PaperSummary>
     {request.fileName&&<div>{uiText('ui.Attachment') + ' '}{request.fileName}</div>}
     <dl className="print-meta">
      <div><dt>{uiText('ui.Prepared_by')}</dt><dd>{request.actor}</dd></div>
      <div><dt>{review?.detail==='Cancelled'?uiText('ui.Cancelled_by'):uiText('ui.Approved_by')}</dt>
       <dd>{review?review.actor+' · '+formatDate(today(review.date)):record.status==='Pending'?uiText('ui.Awaiting_approval'):uiText('ui.Not_recorded')}</dd></div>
     </dl>

    </BusinessPaper>
    {request.attachment&&<div className="pr-files"><button type="button" onClick={download}><IconPaperclip size={16}/>{uiText('ui.Download_attachment')}</button></div>}
   </>:<fieldset disabled={locked}>
    <section>
     <h3><IconUserEdit/>{uiText('ui.Requisition_Details')}</h3>
     <div className="sp-fields">
      <label>{uiText('ui.Requisition_Number') + ' '}<em>*</em><span className="sp-control"><IconFileInvoice/><input readOnly value={number}/></span></label>
      <label>{uiText('ui.Requisition_Date') + ' '}<em>*</em><span className="sp-control"><IconCalendar/><input type="date" required name="requestDate"
       defaultValue={today(new Date().toISOString())}/></span></label>
      <label>{uiText('ui.Requested_By') + ' '}<em>*</em><span className="sp-control"><IconUser/><input required name="requestedBy" maxLength={120}
       defaultValue={actor}/></span></label>
      <label>{uiText('ui.Department_Cost_Centre')}<span className="sp-control"><IconSitemap/>
       <input name="department" list="pr-departments" maxLength={120} defaultValue={'Shop'}/>
       <datalist id="pr-departments">{departments.map(d=><option key={d}>{d}</option>)}</datalist></span></label>
      <label className="pr-wide">{uiText('ui.Purpose_Reason') + ' '}<em>*</em><span className="sp-control"><IconClipboardText/>
       <input name="ref" required maxLength={120} placeholder={uiText('ui.e_g_Replenishment_low_stock_special_request')}/></span></label>
     </div>
    </section>
    <section className="pr-items">
     <h3><IconBox/>{uiText('ui.Items_to_Request')}<button type="button" aria-expanded={bulk} onClick={()=>setBulk(!bulk)}><IconUpload/>{uiText('ui.Bulk_Upload')}</button>
      <button type="button" onClick={()=>setItems(prev=>[...prev,blank(book)])}><IconPlus/>{uiText('ui.Add_Item')}</button>
     </h3>
     {bulk&&<div className="pr-upload">
      <span>{uiText('ui.Fill_in_Items_using_the_Products_and_Locations_sheets_Upload_add')}</span>
      <button type="button" disabled={locked} onClick={()=>spreadsheet()}>{uiText('ui.Download_Excel_Template')}</button>
      <label>{uiText('ui.Upload_Excel_xlsx_max_5_MB')}<input type="file" accept=".xlsx" disabled={locked} onChange={e=>{
        const source=e.currentTarget.files?.[0]
        e.currentTarget.value=''
        if(source)void spreadsheet(source)
       }}/>
      </label>
      {uploadError&&<span role="alert">{uploadError}</span>}
      {(loading||feedback)&&<span role="status">{loading?uiText('ui.Processing_workbook'):feedback}</span>}
     </div>}
     <div className="pr-line pr-labels"><span>#</span><span>{uiText('ui.Product_Item_2') + ' '}<em>*</em></span><span>{uiText('ui.Stock_Location') + ' '}<em>*</em></span>
      <span>{uiText('common.quantity') + ' '}<em>*</em></span><span>{uiText('ui.UoM')}</span><span>{uiText('ui.Remarks')}</span><span>{uiText('enrollment.action')}</span></div>
     {items.map((line,i)=>{
      const product=products.find(p=>p.sku===line.sku)
      return <div className="pr-line" key={line.key}>
       <b>{i+1}</b>
       <select required aria-label={'Product '+(i+1)} value={line.sku} onChange={e=>update(i,{sku:e.currentTarget.value})}>
        <option value="">{uiText('ui.Select_product')}</option>
        {products.map(p=><option key={p.sku} value={p.sku}>{p.name} · {p.sku}</option>)}
       </select>
       <select required aria-label={'Stock location '+(i+1)} value={line.location} onChange={e=>update(i,{location:e.currentTarget.value})}>
        {book.locations.map(l=><option key={l}>{l}</option>)}
       </select>
       <input aria-label={'Quantity '+(i+1)} required type="number" min={1} step={1} max={9999999} placeholder={uiText('ui.Qty')}
        value={line.qty} onChange={e=>update(i,{qty:e.currentTarget.value})}/>
       <input aria-label={'Unit of measure '+(i+1)} readOnly placeholder={uiText('ui.Unit')} value={product?.unit||''}/>
       <input aria-label={'Remarks '+(i+1)} placeholder={uiText('ui.Remarks')} maxLength={120} value={line.remarks} onChange={e=>update(i,{remarks:e.currentTarget.value})}/>
       <button type="button" disabled={items.length===1} aria-label={'Remove item '+(i+1)}
        onClick={()=>setItems(prev=>prev.filter(item=>item.key!==line.key))}><IconTrash size={21}/></button>
      </div>
     })}
    </section>
    <section>
     <h3><IconPaperclip/>{uiText('ui.Attachments') + ' '}<small>{uiText('ui.Optional_2')}</small></h3>
     <div className="pr-files">
      <input type="file" aria-label={uiText('ui.Attachment_2')} accept=".pdf,.jpg,.jpeg,.png" onChange={e=>{warn('');setFile(e.target.files?.[0])}}/>
      <small>{uiText('ui.PDF_JPG_or_PNG_Max_5_MB_Stored_on_this_device')}</small></div>
    </section>
   </fieldset>}
   <footer>
    {(issue||error)&&<Alert color="red" role="alert">{issue||error}</Alert>}
    <button type="button" disabled={locked} onClick={close}>{request?uiText('common.close'):uiText('common.cancel')}</button>
    {request&&<button type="button" disabled={locked} onClick={print}>{uiText('ui.Print_PR')}</button>}
    {canDecide&&record&&['Pending','Approved'].includes(record.status)&&<button type="button" disabled={locked} onClick={()=>decision('Cancelled')}>{uiText('ui.Cancel_Request')}</button>}
    {canDecide&&record?.status==='Pending'&&<button className="pr-approve" type="button" disabled={locked} onClick={()=>decision('Approved')}><IconCheck/>{uiText('ui.Approve')}</button>}
    {!request&&<button type="submit" disabled={locked}><IconCheck/>{locked?uiText('ui.Submitting'):uiText('ui.Submit_Requisition')}</button>}
   </footer>
  </form>
 </Modal>
}

export function RequisitionList({records,view}:{records:Request[],view:(id:string)=>void}){
  useUiLanguage();
 const [tab,choose]=useState('Requisition List'),[term,search]=useState(''),[page,move]=useState(1)
 const filtered=records.filter(({request:r,lines,status})=>(tab==='Requisition List'||status===tab)&&
  [r.id,r.requestedBy,r.actor,r.department,r.detail,...lines.flatMap(l=>[l.sku,'name' in l?l.name:''])].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 const pages=Math.max(1,Math.ceil(filtered.length/5)),current=Math.min(page,pages),offset=(current-1)*5
 return <>
  <nav className="pr-tabs" aria-label={uiText('ui.Requisition_status')}>{['Requisition List','Pending','Approved','Issued','Received','Cancelled'].map(t=>
   <button key={t} aria-pressed={tab===t} onClick={()=>{choose(t);move(1)}}>{t}</button>)}</nav>
  <div className="ic-bar"><label><IconSearch/><input type="search" placeholder={uiText('ui.Search_by_reference_product_or_requester')} aria-label={uiText('ui.Search_requisitions')}
   value={term} onChange={e=>{search(e.target.value);move(1)}}/></label></div>
  <div className="records-scroll pr-list"><table><thead><tr>{['#','Reference','Date','Requested By','Department','Items','Status','View'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{filtered.slice(offset,offset+5).map(({request:r,status,lines},i)=><tr key={r.id}>
    <td>{offset+i+1}</td><td><button onClick={()=>view(r.id)}>{r.id}</button></td><td>{formatDate(r.requestDate||today(r.date))}</td>
    <td>{r.requestedBy||r.actor}</td><td>{r.department||'—'}</td><td>{lines.length}</td>
    <td><span data-state={status}>{status}</span></td>
    <td><button aria-label={'View '+r.id} onClick={()=>view(r.id)}><IconEye/></button></td>
   </tr>)}</tbody></table></div>
  {!filtered.length&&<div className="ic-empty">{records.length?uiText('ui.No_matching_requisitions'):uiText('ui.No_requisitions_yet')}</div>}
  <div className="ic-pages"><span>{filtered.length?'Showing '+(offset+1)+' – '+Math.min(offset+5,filtered.length)+' of '+filtered.length+' requisitions':''}</span>
   <Pagination color="pink" total={pages} value={current} onChange={move}/></div>
 </>
}
