import { uiText, useUiLanguage } from '@/lib/i18n';
import {useQuery} from '@tanstack/react-query'
import {api} from '@/lib/api/client'
import {env} from '@/config/env'
import {localDay} from './questions'
import {dateText,timeText,elapsed,probeOutages,type Sample} from './probeOutages'
import type {Device} from './deviceStatus'

async function readLog(tank:number,now:number,history:boolean){
 const from=(days:number)=>new Date(now-days*86400000).toISOString()
 async function read(days:number,end:string){
   const {data}=await api.get<{data:Sample[]}>('/pts/reports/tank-measurements',{
     params:{tank,start:from(days),end,limit:50000},signal:AbortSignal.timeout(15000),cache:'no-store'
   })
   if(!Array.isArray(data)||data.length>=50000)throw Error('Incomplete log')
   return data
 }
 const recent=await read(1,from(0))
 const last=probeOutages(recent,tank,now)
 if(last[0]?.online&&!history)return last
 const older=await read(30,from(1))
 return probeOutages([...older,...recent],tank,now)
}

export function ProbeCard({device,station,now,from,to,history}:{device:Device,station:string,now:number,from?:string,to?:string,history:boolean}){
  useUiLanguage();
 const tank=device.number!
 const {data,isError}=useQuery({
   queryKey:['probe-outages',env.apiUrl,station,tank,device.state,history],
   queryFn:()=>readLog(tank,Date.now(),history),retry:false,staleTime:60000,refetchInterval:300000
 })
 const event=data?.find(e=>(!from||localDay(new Date(e.end??now))>=from)&&(!to||localDay(new Date(e.start))<=to))
 const title='ATG tank '+tank
 if(!event)return <p>{title} · {isError?uiText('ui.Could_not_read_PTS_measurement_history'):!data?uiText('ui.Checking_PTS_readings'):uiText('ui.No_recorded_offline_reading_in_the_selected_period')}</p>
 const {start,online,end,stock,grade}=event
 const show=(time?:number)=>time==null?'Unavailable':(localDay(new Date(time))===localDay(new Date(start))?'':dateText(time)+' ')+timeText(time)
 const active=!end&&device.state==='Offline'
 return <div className="mq-outage">
   <h3>{title}{grade?' · '+grade:''}{' ' + uiText('ui.PTS_measurement_log')}</h3>
   <table><thead><tr><th>{uiText('ui.Event')}</th><th>{uiText('ui.Zambia_time')}</th></tr></thead>
    <tbody>
     <tr><td>{uiText('common.date')}</td><td>{dateText(start)}</td></tr>
     <tr><td>{uiText('ui.Last_online_reading')}</td><td>{show(online)}</td></tr>
     <tr><td>{uiText('ui.First_offline_reading')}</td><td><span data-state="Offline">{show(start)}</span></td></tr>
     <tr><td>{uiText('ui.Last_recorded_stock')}</td><td>{stock==null?uiText('ui.Unavailable'):stock.toLocaleString('en-GB',{maximumFractionDigits:3})+' L'}</td></tr>
     {end&&<tr><td>{uiText('ui.First_reading_back_online')}</td><td>{show(end)}</td></tr>}
     <tr><td>{uiText('ui.Offline_duration')}{active?' at '+timeText(now,false):''}</td><td>{end||active?elapsed(start,end??now):uiText('ui.Awaiting_confirmed_readings')}</td></tr>
    </tbody>
   </table>
   <small>{uiText('ui.Most_recent_recorded_outage_in_the_last_30_days_Stock_is_the_las')}</small>
 </div>
}
