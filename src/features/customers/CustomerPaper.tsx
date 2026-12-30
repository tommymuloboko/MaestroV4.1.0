import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState} from 'react'
import {Modal} from '@mantine/core'
import {IconPrinter,IconFileSpreadsheet,IconFileTypePdf} from '@tabler/icons-react'
import {BusinessPaper,StatementBody,printPaper} from '../inventory/screens/BusinessPaper'
import '../inventory/screens/businessPaper.css'
import {useAccess} from '../access/useAccess'
import {useAuth} from '@/hooks/useAuth'
import type {Customer} from './model'
import type {Grid} from './reports'

function formatted(grid:Grid){
 return grid.rows.map(row=>row.map((v,i)=>typeof v==='number'&&/amount|funds|outstanding|debit|credit|balance|total|vat|price|sales$|discount|limit|deposit|revenue|profit|cost|purchases|overdue|available$|open$|payment|refund|cash|redeemed/i.test(grid.headers[i])&&!['Sales','Days overdue','Redeemed'].includes(grid.headers[i])?v.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}):v))
}
export function Table({grid}:{grid:Grid}){
 return <table><thead><tr>{grid.headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{formatted(grid).map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>
}
export function Exports({grid,subtitle}:{grid:Grid,subtitle:string}){
 const [error,warn]=useState('')
 async function download(excel:boolean){
  try{
   if(excel){
    const x=await import('@e965/xlsx')
    const workbook=x.utils.book_new()
    x.utils.book_append_sheet(workbook,x.utils.aoa_to_sheet([[grid.title],[subtitle],grid.headers,...grid.rows,[grid.note||'']]),'Customers')
    x.writeFile(workbook,grid.title+'.xlsx')
   }else{
    const {jsPDF}=await import('jspdf'),{autoTable}=await import('jspdf-autotable')
    const doc=new jsPDF({orientation:grid.headers.length>6?'landscape':'portrait'})
    doc.setFontSize(17).text(grid.title,12,15)
    doc.setFontSize(10).text(subtitle,12,23,{maxWidth:185})
    autoTable(doc,{startY:34,head:[grid.headers],body:formatted(grid),styles:{fontSize:grid.headers.length>10?6:9},headStyles:{fillColor:[184,0,70]},horizontalPageBreak:true,margin:12})
    if(grid.note)autoTable(doc,{body:[[grid.note]],theme:'plain',margin:12})
    doc.save(grid.title+'.pdf')
   }
  }catch(e){warn(String(e))}
 }
 return <><button onClick={()=>download(true)}><IconFileSpreadsheet/>Excel</button><button onClick={()=>download(false)}><IconFileTypePdf/>PDF</button>{error&&<span role="alert">{error}</span>}</>
}
export function Drafts({c,subject,body}:{c:Customer,subject:string,body:string}){
  useUiLanguage();
 const phone=c.profile.phone?.replace(/[^0-9+]/g,'')||''
 const text=encodeURIComponent(body)
 return <>
  {c.profile.email&&<a href={'mailto:'+encodeURIComponent(c.profile.email)+'?subject='+encodeURIComponent(subject)+'&body='+text}>{uiText('ui.Email_draft')}</a>}
  {/^\+?\d{7,15}$/.test(phone)&&<>
   <a href={'sms:'+phone+'?body='+text}>{uiText('ui.SMS_draft')}</a>
   {phone.startsWith('+')&&<a href={'https://wa.me/'+phone.slice(1)+'?text='+text} target="_blank" rel="noreferrer">{uiText('ui.WhatsApp_draft')}</a>}
  </>}
 </>
}
export function CustomerPaper({grid,c,currency,close,number}:{grid:Grid,c:Customer,currency:string,close:()=>void,number:string}){
  useUiLanguage();
 const ref=useRef<HTMLElement>(null),{session}=useAccess(),{user}=useAuth()
 const station=session.data?.stations.find(s=>s.id===user?.stationId)?.name||'Maestro Station'
 const subtitle=[station,c.profile.name,c.id,currency,number].join(' · ')
 const email=[subtitle,grid.headers.join(' | '),...formatted(grid).map(r=>r.join(' | ')),grid.note].join('\n')
 return <Modal opened onClose={close} centered size={900} title={grid.title} zIndex={4700}>
  <div className="cu cu-tools"><button onClick={()=>ref.current&&printPaper(ref.current)}><IconPrinter/>{uiText('common.print')}</button>
   <Exports grid={grid} subtitle={subtitle}/>
   <Drafts c={c} subject={grid.title+' '+number} body={email}/></div>
  <div style={{overflowX:'auto'}}><BusinessPaper documentType={grid.documentType} ref={ref} title={grid.title} number={number} station={station} audit={user?.name||station}>
   {grid.documentType==='customerStatement'?<StatementBody party={c.profile.name+' · '+c.id} currency={currency}
    details={[c.profile.address,c.profile.email,c.profile.tpin].filter(Boolean).join(' · ')} rows={grid.rows} note={grid.note}/>:<>
    <p><strong>{c.profile.name} · {c.id}</strong> · {currency}</p><p>{[c.profile.address,c.profile.email,c.profile.tpin].filter(Boolean).join(' · ')}</p>
    <Table grid={grid}/><p>{grid.note}</p>
   </>}
  </BusinessPaper></div>
 </Modal>
}
