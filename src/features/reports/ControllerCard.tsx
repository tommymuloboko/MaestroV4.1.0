import {dateText,timeText,elapsed} from './probeOutages'
import {localDay} from './questions'
import type {ControllerReport} from './deviceStatus'

const show=(at?:number|null)=>at?dateText(at)+' · '+timeText(at):'Unavailable'
export function ControllerCard({report,now,from,to}:{report:ControllerReport,now:number,from?:string,to?:string}){
 const outage=report.outages.find(o=>(!from||localDay(new Date(o.restored??now))>=from)&&(!to||localDay(new Date(o.started))<=to))
 const start=outage?Date.parse(outage.started):null
 const end=outage?.restored?Date.parse(outage.restored):null
 return <div className="mq-outage">
   <h3>PTS-2 controller · Connection report</h3>
   <table><thead><tr><th>Event</th><th>Zambia time</th></tr></thead>
   <tbody>
    <tr><td>Current status</td><td><span data-state={report.state}>{report.state}</span></td></tr>
    <tr><td>Latest controller reply</td><td>{show(report.lastReply)}</td></tr>
    {start&&<>
     <tr><td>First offline reading</td><td>{show(start)}</td></tr>
     <tr><td>Last reply before outage</td><td>{show(outage?.last_reply?Date.parse(outage.last_reply):null)}</td></tr>
     <tr><td>Back online</td><td>{end?show(end):'No recovery recorded'}</td></tr>
     <tr><td>Offline duration</td><td>{end||report.state==='Offline'?elapsed(start,end??now):'Unknown'}</td></tr>
    </>}
   </tbody></table>
   <small>{!start?'No confirmed outage in the available records. ':''}Two consecutive network failures confirm an outage. The first successful controller response marks recovery.</small>
 </div>
}
