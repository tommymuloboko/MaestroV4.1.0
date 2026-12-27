import {useAccess} from '@/features/access/useAccess'
import {SmartReports,reportCards,reportRequest} from './SmartReports'
import {findReports} from './smartReportSearch'
import {useState} from 'react'
import {IconFileAnalytics,IconSearch,IconArrowRight,IconDatabase,IconMessageQuestion,IconSparkles} from '@tabler/icons-react'
import {askStation} from './askStation'
import {useStationConfig} from '@/hooks/useStationConfig'
import {useAuth} from '@/hooks/useAuth'
import {getStoredStationId} from '@/lib/storage/secureStore'
import {examples,tankExamples,type Answer} from './questions'
import {examples as deviceExamples,deviceQuestion} from './deviceStatus'
import {DeviceStatus} from './DeviceStatusPanel'
import './questions.css'

export function SmartQuestions(){
 const {user}=useAuth()
 const {stationName,stationId}=useStationConfig()
 return <Questions stationKey={user?.stationId||getStoredStationId()||stationId||stationName||''} key={[user?.id,user?.stationId||getStoredStationId()||stationId,stationName].join('-')} station={stationName||'Current station'}/>
}

function Questions({station,stationKey}:{station:string,stationKey:string}){
 const {allows}=useAccess()
 const reports=reportCards.filter(r=>allows(r.path))
 const [browse,setBrowse]=useState<string|null>(null)
 const [category,setCategory]=useState('sales')
 const [devices,setDevices]=useState<ReturnType<typeof deviceQuestion>>(null)
 const suggestions=category==='devices'?deviceExamples:category==='tanks'?tankExamples:examples
 const [text,setText]=useState('')
 const [result,setResult]=useState<Answer>()
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState('')
 async function ask(question:string){
   if(loading||!question.trim())return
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
   setResult(undefined)
   try{
     const answer=await askStation(question.trim(),stationKey)
     if(!answer?.answer)throw Error()
     if(!answer.plan&&findReports(reports,question).length){setBrowse(question);return}
     setResult(answer)
   }catch{
     setError('Could not read station records. Check your connection and report access, then try again.')
   }finally{setLoading(false)}
 }
 const p=result?.plan
 const largest=Math.max(1,...(result?.rows.map(r=>Math.abs(r.value))||[]))
 return <main className="mq">
  <div className="mq-hero">
  <header><span><IconMessageQuestion size={28}/></span><div><h1>Smart Questions</h1><small>{station}</small></div></header>
  <section className="mq-ask">
   <div className="mq-prompt"><label htmlFor="mq-input">What would you like to know?</label>
    <button disabled={loading} aria-expanded={browse!==null} onClick={()=>setBrowse(browse===null?'':null)}><IconFileAnalytics size={17}/>All Reports</button></div>
   <form onSubmit={event=>{event.preventDefault();void ask(text)}}>
    <div className="mq-search"><IconSearch aria-hidden="true"/>
    <input id="mq-input" maxLength={300} disabled={loading} value={text} onChange={e=>{setText(e.target.value);setBrowse(null);setDevices(null);setResult(undefined);setError('')}} placeholder={suggestions[0]}/></div>
    <button disabled={loading||!text.trim()}>{loading?'Checking…':'Ask'} <IconArrowRight size={19}/></button>
   </form>
   <small>Ask a question or try "Show pump performance last week".</small>
  </section>
  </div>
  {browse!==null&&<SmartReports key={browse} items={reports} query={browse} close={()=>setBrowse(null)}/>}
  <div aria-live="polite" hidden={browse!==null}>
   {devices&&<DeviceStatus key={devices.text} request={devices} station={stationKey}/>}
   {loading&&<p role="status">Checking station records...</p>}
   {error&&<p role="alert">{error}</p>}
   {result&&<section className="mq-result">
    <div className="mq-answer"><IconDatabase size={22}/><h2>{result.answer}</h2></div>
    {p&&<>
     <div className="mq-tags">{[p.metric,'By '+p.group,p.dates.from?p.dates.from+' – '+p.dates.to:p.dates.label,'tank' in p&&p.tank?'Tank '+p.tank:'','threshold' in p&&p.threshold!=null?(p.below?'Below ':'Above ')+p.threshold+p.unit:'',p.fuel,p.pump?'Pump '+p.pump:'',p.unpaid?'Unpaid':p.paid?'Paid':'',p.lowest?'Lowest first':'Highest first'].filter(Boolean).map(tag=><span key={tag}>{tag}</span>)}</div>
     {result.rows.length>0&&<table>
      <thead><tr><th>{p.group}</th><th>{p.metric}</th></tr></thead>
      <tbody>{result.rows.map(r=><tr key={r.label}><td>{r.label}{'detail' in r&&r.detail&&<small>{r.detail}</small>}</td><td><i style={{width:65*Math.abs(r.value)/largest+'%'}}/>{r.display}</td></tr>)}</tbody>
      {!!result.total&&result.groups!=null&&result.groups>1&&<tfoot><tr><th>{p.group==='tank'?'Total for '+result.groups+' tanks':'Total across all '+result.groups+' groups'}</th><th>{result.total}</th></tr></tfoot>}
     </table>}
     {p.group!=='tank'&&(result.groups??0)>15&&<small>Showing the first 15 groups.</small>}
     <small><IconDatabase size={16}/>{result.source} · Zambia time</small>
    </>}
   </section>}
  </div>
  <section className="mq-examples" hidden={browse!==null}>
   <h2><IconSparkles size={20}/> Try a question</h2>
   <nav aria-label="Question categories">
    <button aria-pressed={category==='devices'} onClick={()=>setCategory('devices')}>Devices &amp; Network</button>
    <button aria-pressed={category==='tanks'} onClick={()=>setCategory('tanks')}>ATG &amp; Tanks</button>
    <button aria-pressed={category==='sales'} onClick={()=>setCategory('sales')}>Sales &amp; Cashiers</button>
   </nav>
   <div>{suggestions.map(q=><button key={q} disabled={loading} onClick={()=>void ask(q)}>{q}<IconArrowRight size={16}/></button>)}</div>
  </section>
 </main>
}
