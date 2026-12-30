import { uiText, useUiLanguage } from '@/lib/i18n';
import {useAccess} from '@/features/access/useAccess'
import {SmartReports,reportCards,reportRequest} from './SmartReports'
import {findReports} from './smartReportSearch'
import {useState} from 'react'
import {IconCalendar,IconFilter,IconArrowsSort,IconChartBar,IconInfoCircle,IconFileAnalytics,IconSearch,IconArrowRight,IconDatabase,IconMessageQuestion,IconSparkles} from '@tabler/icons-react'
import {askStation,type StationAnswer,type PeakPeriod} from './askStation'
import {useQuery} from '@tanstack/react-query'
import {PeakReport} from './PeakReport'
import {useStationConfig} from '@/hooks/useStationConfig'
import {useAuth} from '@/hooks/useAuth'
import {getStoredStationId} from '@/lib/storage/secureStore'
import {examples,tankExamples,localDay} from './questions'
import {examples as deviceExamples,deviceQuestion} from './deviceStatus'
import {DeviceStatus} from './DeviceStatusPanel'
import './questions.css'
import './peak.css'

export function SmartQuestions(){
 const {user}=useAuth()
 const {stationName,stationId}=useStationConfig()
 return <Questions stationKey={user?.stationId||getStoredStationId()||stationId||stationName||''} key={[user?.id,user?.stationId||getStoredStationId()||stationId,stationName].join('-')} station={stationName||'Current station'}/>
}

function Questions({station,stationKey}:{station:string,stationKey:string}){
  useUiLanguage();
 const {allows}=useAccess()
 const {user}=useAuth()
 const reports=reportCards.filter(r=>allows(r.path))
 const [browse,setBrowse]=useState<string|null>(null)
 const [category,setCategory]=useState('sales')
 const [devices,setDevices]=useState<ReturnType<typeof deviceQuestion>>(null)
 const suggestions=category==='devices'?deviceExamples:category==='tanks'?tankExamples:examples
 const defaultQuestion='How many unpaid transactions are there this shift?'
 const [text,setText]=useState(defaultQuestion)
 const [initial,setInitial]=useState(true)
 const opening=useQuery({queryKey:['smart-unpaid',user?.companyId,user?.id,stationKey,localDay(new Date())],enabled:initial&&!!stationKey,
  queryFn:()=>askStation(defaultQuestion,stationKey),retry:false,refetchOnWindowFocus:false,staleTime:60000})
 const [manual,setResult]=useState<StationAnswer>()
 const result=initial?opening.data:manual
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState('')
 async function ask(question:string,range?:PeakPeriod){
   if(loading||!question.trim())return
   if(range&&initial)setResult(opening.data)
   setInitial(false)
   setText(question)
   if(reportRequest(question,reports)){
     setDevices(null);setResult(undefined);setError('')
     setBrowse(/^(show )?(all )?reports?$/i.test(question.trim())?'':question)
     return
   }
   setBrowse(null)
   const request=deviceQuestion(question)
   setDevices(request)
   if(request){setError('');setResult(undefined);return}
   setLoading(true)
   setError('')
   if(!range)setResult(undefined)
   try{
     const answer=await askStation(question.trim(),stationKey,range)
     if(!answer?.answer)throw Error()
     if(!answer.plan&&findReports(reports,question).length){setBrowse(question);return}
     setResult(answer)
   }catch{
     setError('Could not read station records. Check your connection and report access, then try again.')
   }finally{setLoading(false)}
 }
 const p=result?.plan
 const headline=result?.answer.match(/^(.+) \u2014 ([^\u2014]+)\.$/)
 const tags=p?[
   [IconMessageQuestion,p.metric],[IconChartBar,'By '+p.group],
   [IconCalendar,p.dates.from?p.dates.from+' \u2013 '+p.dates.to:p.dates.label],
   [IconFilter,[
     'tank' in p&&p.tank?'Tank '+p.tank:'',
     'threshold' in p&&p.threshold!=null?(p.below?'Below ':'Above ')+p.threshold+p.unit:'',
     p.fuel,p.pump?'Pump '+p.pump:'',p.unpaid?'Unpaid':p.paid?'Paid':''
   ].filter(Boolean).join(' \u00b7 ')],
   [IconArrowsSort,p.lowest?'Lowest first':'Highest first']
 ] as const:[]
 const largest=Math.max(1,...(result?.rows.map(r=>Math.abs(r.value))||[]))
 return <main className="mq">
  <div className="mq-hero">
  <header><span><IconMessageQuestion size={28}/></span><div><h1>{uiText('ui.Smart_Questions')}</h1><small>{station}</small></div></header>
  <section className="mq-ask">
   <div className="mq-prompt"><label htmlFor="mq-input">{uiText('ui.What_would_you_like_to_know')}</label>
    <button disabled={loading} aria-expanded={browse!==null} onClick={()=>setBrowse(browse===null?'':null)}><IconFileAnalytics size={17}/>{uiText('ui.All_Reports')}</button></div>
   <form onSubmit={event=>{event.preventDefault();void ask(text)}}>
    <div className="mq-search"><IconSearch aria-hidden="true"/>
    <input id="mq-input" maxLength={300} disabled={loading} value={text} onFocus={e=>{if(initial)e.target.select()}} onChange={e=>{setInitial(false);setText(e.target.value);setBrowse(null);setDevices(null);setResult(undefined);setError('')}} placeholder={suggestions[0]}/></div>
    <button disabled={loading||!text.trim()}>{loading?uiText('ui.Checking_2'):uiText('ui.Ask')} <IconArrowRight size={19}/></button>
   </form>
  </section>
  </div>
  {browse!==null&&<SmartReports key={browse} items={reports} query={browse} close={()=>setBrowse(null)}/>}
  <div aria-live="polite" hidden={browse!==null}>
   {devices&&<DeviceStatus key={devices.text} request={devices} station={stationKey}/>}
   {(loading||initial&&opening.isLoading)&&<p role="status">{uiText('ui.Checking_station_records')}</p>}
   {initial&&opening.isError&&<p role="alert">{uiText('ui.Unable_to_load_shift_transactions_Check_the_station_connection_a')}</p>}
   {error&&<p role="alert">{error}</p>}
   {result?.daily&&p?.group==='hour'&&'journal' in p&&result.rows.length?
    <PeakReport key={text} hours={result.rows} days={result.daily} plan={p} source={result.source}
      busy={loading} apply={period=>void ask(text,period)}/>:
    result&&<section className="mq-result">
    <div className="mq-answer"><IconDatabase size={22}/><h2>{headline?<>{headline[1]} <strong>{headline[2]}</strong></>:result.answer}</h2></div>
    {p&&<>
     <div className="mq-tags">{tags.map(([Icon,label])=>label&&<span key={label}><Icon size={19}/>{label}</span>)}</div>
     {result.rows.length>0&&<table>
      <thead><tr><th>{p.group}</th><th>{p.metric}</th></tr></thead>
      <tbody>{result.rows.map(r=><tr key={r.label}><td>{r.label}{'detail' in r&&r.detail&&<small>{r.detail}</small>}</td><td><i style={{width:65*Math.abs(r.value)/largest+'%'}}/>{r.display}</td></tr>)}</tbody>
      {!!result.total&&result.groups!=null&&result.groups>1&&<tfoot><tr><th>{p.group==='tank'?'Total for '+result.groups+' tanks':'Total across all '+result.groups+' groups'}</th><th>{result.total}</th></tr></tfoot>}
     </table>}
     {p.group!=='tank'&&(result.groups??0)>result.rows.length&&<small>{uiText('ui.Showing_the_first') + ' '}{result.rows.length}{' ' + uiText('ui.groups')}</small>}
     <small><IconInfoCircle size={18}/>{result.source}{' ' + uiText('ui.Zambia_time_2')}</small>
    </>}
   </section>}
  </div>
  <section className="mq-examples" hidden={browse!==null}>
   <h2><IconSparkles size={20}/>{' ' + uiText('ui.Try_a_question')}</h2>
   <nav aria-label={uiText('ui.Question_categories')}>
    <button aria-pressed={category==='devices'} onClick={()=>setCategory('devices')}>{uiText('ui.Devices_Network')}</button>
    <button aria-pressed={category==='tanks'} onClick={()=>setCategory('tanks')}>{uiText('ui.ATG_Tanks')}</button>
    <button aria-pressed={category==='sales'} onClick={()=>setCategory('sales')}>{uiText('ui.Sales_Cashiers')}</button>
   </nav>
   <div>{suggestions.map(q=><button key={q} disabled={loading} onClick={()=>void ask(q)}>{q}<IconArrowRight size={16}/></button>)}</div>
  </section>
 </main>
}
