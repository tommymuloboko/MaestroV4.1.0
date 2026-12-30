import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {differenceInCalendarDays,format} from 'date-fns'
import {useComputedColorScheme} from '@mantine/core'
import {
  IconArrowDown,IconArrowLeft,IconArrowRight,IconArrowUp,IconBuildingBank,IconCalendarEvent,
  IconChartBarPopular,IconChevronDown,IconChevronRight,IconCirclePercentage,IconDatabase,
  IconFileDollar,IconFileText,IconListDetails,IconRefresh,IconScale,IconStack2
} from '@tabler/icons-react'
import {EChart} from '@/components/charts/EChart'
import {GridActions} from '@/components/common/GridActions'
import type {GridData} from '@/components/common/gridFiles'
import {useAccess} from '@/features/access/useAccess'
import {TransactionRange} from '@/features/reports/components/TransactionRange'
import {financeLibrary} from '@/features/reports/financeLibrary'
import type {Entry} from '@/features/reports/financeData'
import type {Journal} from '@/features/reports/paymentData'
import {types,type AccountBook} from '../chartBook'
import type {Summary,Period} from '../ledger'
import {salesTrend,statements,taxStatement,trialBalance,type Statement} from '../accountReports'
import './accountReports.css'

const nav=[
  ['overview','Reports',IconChartBarPopular],['profit','Profit & Loss',IconFileDollar],
  ['balance','Balance Sheet',IconBuildingBank],['cash','Cash Flow',IconRefresh],
  ['vat','Sales Tax (VAT)',IconFileText],['trial','Trial Balance',IconListDetails],
  ['custom','Custom Reports',IconFileText]
] as const
type Tab=typeof nav[number][0]
type Props={
  data:Summary;book:AccountBook;period:Period;today:string;currency:string;entries:Entry[]
  journal:Journal;unavailable:boolean;training:boolean;view:(tab:string)=>void
}
const day=(iso:string)=>new Date(iso+'T12:00:00')
const number=(value:number)=>Math.abs(value).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
const amount=(n:number|null)=>n===null?null:n/100
const label=(n:number|null,code='')=>{
  if(n===null)return '—'
  const text=(code?code+' ':'')+number(n/100)
  return n<0?'('+text+')':text
}

function Change({value,previous,days}:{value:number;previous:number;days:number}){
  useUiLanguage();
  const change=previous?100*(value-previous)/Math.abs(previous):null
  const Arrow=change&&change<0?IconArrowDown:IconArrowUp
  return <small>{change===null?<span>{value?uiText('ui.No_prior_activity'):uiText('ui.No_change')}</span>:
    <b className={change<0?'lower':''}>{change!==0&&<Arrow/>}{change>0?'+':''}{change.toFixed(1)}%</b>}
    {change!==null&&(' vs. previous '+(days===1?'day':days+' days'))}</small>
}

function Trend({data,period,currency}:Pick<Props,'period'|'data'|'currency'>){
  useUiLanguage();
  const points=salesTrend(data,period)
  const dark=useComputedColorScheme('light')==='dark'
  const text=dark?'#e5ecff':'#26334b'
  const grid=dark?'#485269':'#dce3ef'
  return <section className="ar-sheet ar-trend">
    <div className="ar-title">
      <IconChartBarPopular/><h2>{uiText('ui.Sales_Trend')}</h2>
      <div className="ar-legend"><span>{uiText('dashboard.sales')}</span><span>{uiText('ui.Net_Profit')}</span></div>
    </div>
    <div className="ar-plot" role="img" aria-label={'Cumulative sales and net profit. '+points.map(p=>p.label+' '+label(p.sales,currency)+' and '+label(p.profit,currency)).join('. ')}>
      <EChart height="100%" notMerge option={{
        animation:false,backgroundColor:'transparent',
        grid:{top:11,bottom:7,left:5,right:9,containLabel:true},
        tooltip:{trigger:'axis',confine:true,renderMode:'richText',axisPointer:{type:'shadow',shadowStyle:{color:'#d3004a0b'}},
          valueFormatter:v=>label(Number(v),currency)},
        xAxis:{type:'category',data:points.map(p=>format(day(p.day),'dd MMM yyyy')),
          axisLabel:{color:text,fontSize:12,hideOverlap:true,formatter:(_,i)=>points[i].label},
          axisTick:{show:false},axisLine:{lineStyle:{color:grid}}},
        yAxis:{type:'value',splitNumber:5,axisLabel:{color:text,fontSize:12,hideOverlap:true,
          formatter:(n:number)=>(n/100).toLocaleString('en-GB',{maximumFractionDigits:2,notation:Math.abs(n)>=1e9?'compact':'standard'})},
          splitLine:{lineStyle:{color:grid}}},
        series:[
          {type:'bar',name:'Sales',data:points.map(p=>p.sales),barWidth:'59%',barMaxWidth:66,
            itemStyle:{color:{type:'linear',x:0,y:0,x2:0,y2:1,colorStops:[{offset:0,color:'#d90058'},{offset:1,color:'#c00048'}]}}},
          {type:'line',name:'Net Profit',data:points.map(p=>p.profit),symbol:'circle',symbolSize:10,z:4,showAllSymbol:true,
            itemStyle:{color:'#ff99cd',borderColor:'#fff',borderWidth:1.6},lineStyle:{color:'#ff9bcf',width:3}}
        ]
      }}/>
    </div>
  </section>
}

function Preview({statement,currency,caption,Icon,open}:{statement:Statement;currency:string;caption:string;Icon:typeof IconScale;open:()=>void}){
  useUiLanguage();
  return <section className="ar-sheet ar-preview">
    <div className="ar-title">
      <Icon/><div><h2>{statement.title}</h2><small>{caption}</small></div>
      <button type="button" aria-label={'View '+statement.title} onClick={open}>{uiText('ui.View_Report')}<IconArrowRight/></button>
    </div>
    <div className="ar-figures">{statement.figures.map(f=><div key={f.label} className={f.total?'ar-total':''}>
      <span>{f.label}</span><b title={f.value===null?statement.note:undefined}>{label(f.value,currency)}</b>
    </div>)}</div>
  </section>
}

function Detail({title,scope,grid,summary,note,currency}:{title:string;scope:string;grid:GridData;summary?:Statement;note?:string;currency:string}){
  useUiLanguage();
  const info=summary?.note||note
  const sections=summary?[{name:summary.title,headers:['Item',currency],rows:summary.figures.map(f=>[f.label,amount(f.value)])}]:[]
  return <section className="ar-sheet ar-detail">
    <div className="ar-title"><div><h2>{title}</h2><small>{scope} · {currency}</small></div>
      <GridActions title={title} scope={scope+' · '+currency+(info?' · '+info:'')} data={{...grid,sections}} disabled={!summary&&!grid.rows.length}/>
    </div>
    {summary&&<div className="ar-figures">{summary.figures.map(f=><div key={f.label} className={f.total?'ar-total':''}>
      <span>{f.label}</span><b>{label(f.value,currency)}</b>
    </div>)}</div>}
    {info&&<p>{info}</p>}
    <div className="ar-table"><table className="plain-table">
        <thead><tr>{grid.headers.map((h,i)=><th key={h} className={grid.rows.some(row=>typeof row[i]==='number')?'ar-value':''}>{h}</th>)}</tr></thead>
      <tbody>{grid.rows.map((row,i)=><tr key={i} className={row[0]==='Total'?'ar-total':''}>
        {row.map((cell,j)=><td key={j} className={typeof cell==='number'?'ar-value':''}>{typeof cell==='number'?label(Math.round(cell*100)):cell??'—'}</td>)}
      </tr>)}</tbody>
    </table></div>
    {!grid.rows.length&&<p>{uiText('ui.No_matching_records_in_this_period')}</p>}
  </section>
}

function CustomReports({data,currency,period,scope}:Pick<Props,'data'|'currency'|'period'>&{scope:string}){
  useUiLanguage();
  const {allows}=useAccess()
  const [type,setType]=useState('')
  const [search,setSearch]=useState('')
  const [active,setActive]=useState(false)
  const visible=financeLibrary.filter(r=>allows('/reports/'+r.slug))
  const lines=trialBalance(data).filter(r=>(!type||r.type===type)&&(!active||r.debit||r.credit)&&
    (r.code+' '+r.name).toLowerCase().includes(search.toLowerCase().trim()))
  return <>
    <div className="ar-report-filter">
      <input type="search" aria-label={uiText('ui.Search_accounts')} placeholder={uiText('ui.Account_name_or_code')} value={search} onChange={e=>setSearch(e.target.value)}/>
      <select aria-label={uiText('ui.Report_account_type')} value={type} onChange={e=>setType(e.target.value)}>
        <option value="">{uiText('ui.All_Account_Types')}</option>{types.map(k=><option key={k}>{k}</option>)}</select>
      <label><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/>{' ' + uiText('ui.With_activity_only')}</label>
    </div>
    <Detail title={uiText('ui.Account_Activity')} scope={scope} currency={currency}
      note="Opening and closing balances are debit positive and credit negative."
      grid={{headers:['Code','Account','Type','Opening','Debits','Credits','Closing'],
        rows:lines.map(r=>[r.code,r.name,r.type,r.opening/100,r.debit/100,r.credit/100,r.value/100])}}/>
    {!!visible.length&&<section className="ar-sheet ar-library"><h2>{uiText('ui.Financial_Tax_Reports')}</h2>
      <div className="acc-reports">{visible.map(({icon:Icon,title,slug,description})=>
        <Link key={slug} to={'/reports/'+slug+'?from='+period.from+'&day='+period.to}>
          <Icon/><span><b>{title}</b>{description}</span><IconChevronRight/></Link>)}</div>
    </section>}
  </>
}

export function AccountingReports(props:Props){
  useUiLanguage();
  const {data,book,currency,today,period,entries,journal,unavailable,training,view}=props
  const {allows}=useAccess()
  const canTax=allows('/reports/vat-report')
  const [params,setParams]=useSearchParams()
  const [picker,open]=useState(false)
  const active=nav.find(([id])=>id===params.get('report'))?.[0]??'overview'
  const {from,to}=period
  const days=differenceInCalendarDays(day(to),day(from))+1
  const end=format(day(to),'dd MMM yyyy')
  const scope=from===to?end:format(day(from),from.slice(0,4)===to.slice(0,4)?'dd MMM':'dd MMM yyyy')+' – '+end
  const go=(report:Tab)=>setParams({tab:'reports',from,day:to,report})
  const {profit,balance,cashFlow,movements,cashStart,initial}=statements(data,book)
  const {vat,documents}=taxStatement(data,period,entries,journal,unavailable)
  const accounts=trialBalance(data)
  const metrics=[
    ['Total Sales',IconDatabase,data.sales,0-data.prior.sales],
    ['Total Expenses',IconStack2,data.expenses,data.priorExpenses],
    ['Net Profit',IconChartBarPopular,data.profit,data.priorIncome-data.priorExpenses],
    ['Cash & Bank Balance',IconBuildingBank,data.bank,null]
  ] as const
  const total=(key:'debit'|'credit'|'dr'|'cr')=>accounts.reduce((n,r)=>n+r[key],0)/100
  const statementGrid=(category:'profit'|'balance'):GridData=>{
    const results=accounts.filter(r=>r.type==='Income'||r.type==='Expense')
    const rows=accounts.filter(r=>['Income','Expense'].includes(r.type)===(category==='profit')).map(r=>[
      r.code,r.name,r.type,category==='profit'?(r.credit-r.debit)/100:(r.type==='Asset'?r.value:0-r.value)/100
    ])
    if(category==='balance')rows.push(['','Cumulative earnings','Equity',results.reduce((n,r)=>n-r.value,0)/100])
    return {headers:['Code','Account','Type',category==='profit'?'Net income / (expense)':'Closing balance'],rows}
  }
  return <div className="ar-page">
    <div className="ar-head">
      <button className="ar-home" title={uiText('ui.Back_to_Accounting')} aria-label={uiText('ui.Back_to_Accounting')} onClick={()=>view('overview')}>
        <IconChartBarPopular/><IconArrowLeft/></button>
      <div><h1>{uiText('ui.Accounting_Reports')}</h1><p>{uiText('ui.Financial_performance_balances_and_statutory_reports')}</p></div>
      <TransactionRange opened={picker} datesOnly includeThirtyDays today={today} initial={{from:from+'T00:00',to:to+'T23:59'}}
        onClose={()=>open(false)} onApply={r=>{
          setParams({tab:'reports',report:active,from:r.from.slice(0,10),day:r.to.slice(0,10)})
          open(false)
        }}>
        <button className="ar-date" onClick={()=>open(!picker)}><IconCalendarEvent/>
          {to===today&&[7,30].includes(days)?'Last '+days+' days ('+scope+')':scope}<IconChevronDown/></button>
      </TransactionRange>
    </div>
    <nav className="ar-tabs" aria-label={uiText('ui.Accounting_reports')}>
      {nav.map(([id,text,Icon])=><button key={id} disabled={id==='vat'&&!canTax} aria-current={active===id?'page':undefined}
        onClick={()=>go(id)}><Icon/>{text}</button>)}
    </nav>
    {active==='overview'&&<>
      <div className="ar-metrics">
        {metrics.map(([name,Icon,value,previous],i)=><button key={name} className="ar-sheet" onClick={()=>i===3?view('banking'):go('profit')}>
          <i><Icon stroke={2.2}/></i>
          <span>{name}<strong>{label(value,currency)}</strong>
            {previous!==null&&<Change value={value} previous={previous} days={days}/>}</span>
          {previous===null&&<IconChevronRight/>}
        </button>)}
      </div>
      <div className="ar-main">
        <Preview statement={profit} currency={currency} caption={scope} Icon={IconChartBarPopular} open={()=>go('profit')}/>
        <Trend {...props}/>
      </div>
      <div className="ar-bottom">
        <Preview statement={balance} currency={currency} caption={'As at '+end} Icon={IconScale} open={()=>go('balance')}/>
        <Preview statement={cashFlow} currency={currency} caption={scope} Icon={IconDatabase} open={()=>go('cash')}/>
        {canTax?<Preview statement={vat} currency={currency} caption={vat.figures.at(-1)?.value===null?'Incomplete VAT records':scope} Icon={IconCirclePercentage} open={()=>go('vat')}/>:
          <section className="ar-sheet"><h2>{uiText('ui.Sales_Tax_VAT')}</h2><p>{uiText('ui.Financial_report_access_required')}</p></section>}
      </div>
    </>}
    {active==='profit'&&<Detail title={profit.title} summary={profit} scope={scope} currency={currency} grid={statementGrid('profit')}/>}
    {active==='balance'&&<Detail title={balance.title} summary={balance} scope={'As at '+end} currency={currency} grid={statementGrid('balance')}/>}
    {active==='cash'&&<Detail title={cashFlow.title} scope={scope} currency={currency} summary={{...cashFlow,
      figures:[{label:'Opening Cash & Bank',value:cashStart},...(initial?[{label:'Opening Entries',value:initial}]:[]),
        ...cashFlow.figures,{label:'Closing Cash & Bank',value:data.bank,total:true}]}}
      grid={{headers:['Date','Reference','Activity','Description','Cash movement'],
        rows:movements.map(m=>[m.date,m.ref,m.activity,m.memo,m.value/100])}}/>}
    {active==='vat'&&(canTax?<Detail title={vat.title} scope={scope} currency={currency} summary={vat}
      grid={{headers:['Date','Reference','Source','Taxable sales','Output VAT','Input VAT'],
        rows:documents.map(d=>[d.date,d.ref,d.source,amount(d.taxable),amount(d.output),amount(d.input)])}}/>:<p>{uiText('ui.Financial_report_access_required')}</p>)}
    {active==='trial'&&<Detail title={uiText('ui.Trial_Balance')} scope={scope} currency={currency}
      note="Period activity and closing balances include all accounts, including inactive accounts."
      grid={{headers:['Code','Account','Period debits','Period credits','Closing debit','Closing credit'],
        rows:[...accounts.map(r=>[r.code,r.name,r.debit/100,r.credit/100,r.dr/100,r.cr/100]),
          ['Total',null,total('debit'),total('credit'),total('dr'),total('cr')]]}}/>}
    {active==='custom'&&<CustomReports {...props} scope={scope}/>}
    {active!=='overview'&&<p className="ar-note">{training?uiText('ui.Demo_includes_simulated_activity') + ' ':''}{uiText('ui.Estimates_use_this_device_s_records_and_available_station_data')}</p>}
  </div>
}
