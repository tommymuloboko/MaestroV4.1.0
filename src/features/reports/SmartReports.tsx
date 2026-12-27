import {useState} from 'react'
import {Link} from 'react-router-dom'
import {IconArrowRight,IconFileAnalytics,IconSearch,IconX} from '@tabler/icons-react'
import {paths} from '@/routes/paths'
import {reportGroups} from './reportGroups'
import {reportUrl} from './fuelLibrary'
import {period} from './questions'
import {findReports,reportWords,type ReportEntry} from './smartReportSearch'

const extra=[
  [paths.reports,'Reports Overview','Station dashboard and report library'],
  [paths.generalMaestroReport,'General Maestro Report','Consolidated station operations'],
  [paths.fuelPosReports,'Fuel POS Reports','Point of sale reports'],
  [paths.reportShiftSummary,'Attendant Shift Summary','Shift details, sales, reconciliation and variance'],
  [paths.reportDailySales,'Daily Sales by Payment','Daily payments, grades and attendants'],
  [paths.reportPumpTotals,'Pump Totals','Pump transaction totals'],
  [paths.reportTankInventory,'Tank Inventory','Inventory by fuel tank'],
  [paths.reportFuelDelivery,'Fuel Delivery Report','Fuel receipts and delivery records'],
  [paths.reportVariance,'Variance Report','Compare expected and actual values'],
  [paths.reportDebtorsTransactions,'Debtors Transactions','Customer account activity'],
  [paths.reportTankVsPump,'Tank vs Pump','Compare tank readings with pump sales'],
  [paths.reportExceptionOfflineSales,'Offline Sales','Sales recorded while offline'],
  [paths.reportExceptionTankVsPumpVariance,'Tank vs Pump Variance','Wet stock discrepancy exceptions'],
] as const

type Card=ReportEntry & {icon:typeof IconFileAnalytics}
const cards:Card[]=reportGroups.flatMap<Card>(g=>g.reports.map(r=>({
  ...r,path:reportUrl(r.slug),group:g.label,range:!['x-read','unclosed-shifts'].includes(r.slug)
})))
for(const [path,title,description] of extra){
  if(!cards.some(c=>c.path===path))cards.push({path,title,description,group:'Other Reports',icon:IconFileAnalytics,range:path===paths.reports})
}
export const reportCards=cards

export function reportRequest(text:string,items:Card[]){
  if(/\breports?\b/i.test(text)||/^\s*(open|find|run|view)\b/i.test(text))return true
  const words=reportWords(text).join(' ')
  return !!words&&!/^(how|what|who|which|when|is|are)\b/i.test(text.trim())&&items.some(c=>reportWords(c.title).join(' ')===words)
}

export function SmartReports({items,query,close}:{items:Card[];query:string;close:()=>void}){
  const [search,setSearch]=useState(query)
  const [category,setCategory]=useState('')
  const [count,setCount]=useState(9)
  const groups=[...new Set(items.map(r=>r.group))]
  const matches=findReports(category?items.filter(r=>r.group===category):items,search)
  const dates=period(search.toLowerCase(),new Date())
  const selected=dates&&!dates.label.includes('assumed')&&dates.label!=='current shift'?dates:null
  return <section className="mq-library" aria-label="Report library">
    <div className="mq-library-title"><h2><IconFileAnalytics/>All Reports <span>{items.length}</span></h2>
      <button onClick={close}><IconX size={16}/>Close</button></div>
    <div className="mq-search"><IconSearch aria-hidden="true"/>
      <input type="search" aria-label="Search all reports" placeholder="Search by name or topic" value={search}
        maxLength={300} onChange={e=>{setSearch(e.target.value);setCount(9)}}/></div>
    <nav aria-label="Report categories">{['',...groups].map(group=>
      <button key={group} aria-pressed={group===category} onClick={()=>{setCategory(group);setCount(9)}}>
        {group?group.replace(/ Reports$/,''):'All'}</button>)}</nav>
    <small role="status">{matches.length} {matches.length===1?'report':'reports'}{selected?' / '+selected.from+' to '+selected.to:''}</small>
    {!matches.length&&<p>Try a shorter topic like pump, VAT or stock. <button onClick={()=>{setSearch('');setCategory('')}}>Show all reports</button></p>}
    <div className="mq-report-grid">{matches.slice(0,count).map(({title,description,path,icon:Icon,range})=>
      <Link key={path} to={path+(range&&selected?'?day='+selected.to+'&from='+selected.from:'')}>
        <Icon/><div><strong>{title}</strong><small>{description}</small>{selected&&!range&&<small>Uses its own reporting period</small>}</div><IconArrowRight size={17}/>
      </Link>)}</div>
    {matches.length>count&&<button className="mq-more" onClick={()=>setCount(count+12)}>Show more reports ({matches.length-count} remaining)</button>}
  </section>
}
