import { uiText, useUiLanguage } from '@/lib/i18n';
import {dateText,timeText,elapsed} from './probeOutages'
import {localDay} from './questions'
import type {ControllerReport} from './deviceStatus'

const show=(at?:number|null)=>at?dateText(at)+' · '+timeText(at):'Unavailable'
export function ControllerCard({report,now,from,to}:{report:ControllerReport,now:number,from?:string,to?:string}){
  useUiLanguage();
 const outage=report.outages.find(o=>(!from||localDay(new Date(o.restored??now))>=from)&&(!to||localDay(new Date(o.started))<=to))
 const start=outage?Date.parse(outage.started):null
 const end=outage?.restored?Date.parse(outage.restored):null
 return <div className="mq-outage">
   <h3>{uiText('ui.PTS_2_controller_Connection_report')}</h3>
   <table><thead><tr><th>{uiText('ui.Event')}</th><th>{uiText('ui.Zambia_time')}</th></tr></thead>
   <tbody>
    <tr><td>{uiText('ui.Current_status')}</td><td><span data-state={report.state}>{report.state}</span></td></tr>
    <tr><td>{uiText('ui.Latest_controller_reply')}</td><td>{show(report.lastReply)}</td></tr>
    {start&&<>
     <tr><td>{uiText('ui.First_offline_reading')}</td><td>{show(start)}</td></tr>
     <tr><td>{uiText('ui.Last_reply_before_outage')}</td><td>{show(outage?.last_reply?Date.parse(outage.last_reply):null)}</td></tr>
     <tr><td>{uiText('ui.Back_online')}</td><td>{end?show(end):uiText('ui.No_recovery_recorded')}</td></tr>
     <tr><td>{uiText('ui.Offline_duration')}</td><td>{end||report.state==='Offline'?elapsed(start,end??now):uiText('common.unknown')}</td></tr>
    </>}
   </tbody></table>
   <small>{!start?uiText('ui.No_confirmed_outage_in_the_available_records') + ' ':''}{uiText('ui.Two_consecutive_network_failures_confirm_an_outage_The_first_suc')}</small>
 </div>
}
