import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {IconMessage,IconCalendarEvent,IconAdjustmentsHorizontal,IconChartBar,IconTrophyFilled,IconDatabase,IconChartBarPopular} from '@tabler/icons-react'
import {localDay,type Plan,type Row} from './questions'
import type {PeakPeriod} from './askStation'

const number=(value:number)=>value.toLocaleString('en-GB')
const date=(day:string,year=true)=>new Date(day+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:year?'numeric':undefined})
function scale(max:number){
 const base=10**Math.floor(Math.log10(max))
 const step=Math.max(1,Math.ceil(([1,1.5,2,2.5,3,4,5,6,8,10].find(x=>x*base>=max)??10)*base/5))
 return {step,limit:step*Math.min(5,Math.ceil(max/step))}
}
type Props={hours:Row[],days:Row[],plan:Plan,source:string,busy:boolean,apply:(range:PeakPeriod)=>void}
export function PeakReport({hours,days,plan,source,busy,apply}:Props){
  useUiLanguage();
 const [daily,group]=useState(false),[low,sort]=useState(plan.lowest)
 const [selecting,toggle]=useState(false)
 const [from,start]=useState(plan.dates.from),[to,end]=useState(plan.dates.to)
 const rows=[...(daily?days:hours)].sort((a,b)=>(low?1:-1)*(a.value-b.value)||a.label.localeCompare(b.label))
 const top=rows[0].value,leaders=rows.filter(r=>r.value===top)
 const total=rows.reduce((n,r)=>n+r.value,0)
 const label=(r:Row)=>daily?date(r.label):r.label.replace('–',' – ')
 const {limit,step}=scale(Math.max(...rows.map(r=>r.value)))
 const shown=rows.slice(0,6)
 const period=date(plan.dates.from)+' – '+date(plan.dates.to)
 const when=plan.dates.label==='current shift'?'during the current shift':plan.dates.label.replace(' (assumed)','')
 const unit=daily?'Day':'Hour'
 const filter=[plan.unpaid?'unpaid':plan.paid?'paid':'',plan.fuel,'transactions',plan.pump?'on Pump '+plan.pump:''].filter(Boolean).join(' ')
 const subject='the '+(low?'fewest':'most')+' '+filter+' '+when
 const tooLong=Date.parse(to)-Date.parse(from)>365*86400000
 return <div className="peak">
  <div className="peak-question"><IconMessage/><h2>{uiText('ui.Which') + ' '}{unit.toLowerCase()}{' ' + uiText('ui.had') + ' '}{subject}?</h2>
   <span><IconCalendarEvent/>{period}</span></div>
  <div className="peak-summary"><IconTrophyFilled/><h2>
   <strong>{label(leaders[0])}</strong>{leaders.length>1?' and '+(leaders.length-1)+' more tied for':' ' + uiText('ui.had')} {subject} — <strong>{number(top)}{leaders.length>1?' ' + uiText('ui.each'):''}.</strong>
  </h2></div>
  <nav aria-label={uiText('ui.Transaction_breakdown')}>
   <button aria-pressed={!daily} onClick={()=>group(false)}><IconChartBar/>{uiText('ui.Transactions_by_Hour')}</button>
   <button aria-pressed={daily} onClick={()=>group(true)}><IconCalendarEvent/>{uiText('ui.By_Day')}</button>
   <button aria-expanded={selecting} onClick={()=>toggle(!selecting)}><IconCalendarEvent/>{uiText('ui.Date_Range')}</button>
   <button onClick={()=>sort(!low)} title={low?uiText('ui.Sort_highest_first'):uiText('ui.Sort_lowest_first')}><IconAdjustmentsHorizontal/>{low?uiText('ui.Lowest'):uiText('ui.Highest')}{' ' + uiText('ui.First')}</button>
  </nav>
  {selecting&&<form className="peak-dates" onSubmit={e=>{e.preventDefault();if(!tooLong){toggle(false);apply({from,to})}}}>
   <label>{uiText('ui.From') + ' '}<input type="date" required max={localDay(new Date())} value={from} onChange={e=>start(e.target.value)}/></label>
   <label>{uiText('ui.To') + ' '}<input type="date" required min={from} max={localDay(new Date())} value={to} onChange={e=>end(e.target.value)}/></label>
   <button disabled={busy||tooLong}>{uiText('ui.Apply_dates')}</button>{tooLong&&<small>{uiText('ui.Choose_366_days_or_fewer')}</small>}
  </form>}
  <div className="peak-data">
   <div className="peak-table" tabIndex={0} aria-label={'Transactions by '+unit.toLowerCase()}>
    <table>
     <thead><tr><th>{unit}</th><th>{uiText('nav.transactions')}</th><th>{uiText('ui.Share')}</th></tr></thead>
     <tbody>{rows.map(r=><tr key={r.label} data-leader={r.value===top}>
      <td>{label(r)}</td><td>{number(r.value)}</td>
      <td><div>{(100*r.value/total).toFixed(1)}%<span><b style={{width:100*r.value/limit+'%'}}/></span></div></td>
     </tr>)}</tbody>
    </table>
   </div>
   <div className="peak-chart">
    <h3><IconChartBarPopular/>{low?uiText('ui.Lowest'):uiText('ui.Top')} {unit}{uiText('ui.s_by_Transactions')}</h3>
    <div className="peak-plot">
     <div className="peak-axis">{Array.from({length:limit/step+1},(_,i)=><span key={i}>{number(limit-step*i)}</span>)}</div>
     {shown.map(r=><div key={r.label} className="peak-column">
      <div data-leader={r.value===top} style={{height:r.value/limit*100+'%'}}><b>{number(r.value)}</b></div>
      <span>{daily?date(r.label,false):r.label.split('–').join('\n')}</span>
     </div>)}
    </div>
   </div>
   <div className="peak-total"><span><IconCalendarEvent/>{uiText('ui.Period') + ' '}{period}</span><span><IconDatabase/>{uiText('ui.Total_Transactions') + ' '}<b>{number(total)}</b></span></div>
  </div>
  <small className="peak-source">{source}{' ' + uiText('ui.Zambia_time_2')}</small>
 </div>
}
