import { uiText, useUiLanguage } from '@/lib/i18n';
import {ControllerCard} from './ControllerCard'
import {controllerChanges,controllerLog,type ControllerReport} from './deviceStatus'
import {ProbeCard} from './ProbeCard'
import {useState} from 'react'
import {ApiError} from '@/lib/api/errors'
import {period,localDay} from './questions'
import {observeDevices,readerDevice,deviceId,type Change,type Timeline} from './deviceStatus'
import {useQuery} from '@tanstack/react-query'
import {IconChevronRight,IconRefresh,IconGasStation,IconCylinder,IconServer,IconWifi,IconIdBadge2,IconCpu,IconHistory,IconActivity} from '@tabler/icons-react'
import {api} from '@/lib/api/client'
import {env} from '@/config/env'
import {usePumpConfiguration} from '@/hooks/useLivePumps'
import {applyPumpConfiguration,equipmentList,normalizePumpsResponse} from '../pumps/api/pumps.normalizers'
import {deviceAnswer,deviceLabel as label,type State,tankDevice,type Device,type deviceQuestion} from './deviceStatus'

type Query=NonNullable<ReturnType<typeof deviceQuestion>>
async function controller(options:RequestInit){
 try{
   return await api.get<ControllerReport>('/smart-questions/controller',options)
 }catch(error){
   if(!ApiError.isNotFound(error))throw error
   const logs=await api.get<{data:{timestamp:string,message:string}[]}>('/pts/logs',{...options,params:{limit:100}})
   return controllerLog(logs.data)
 }
}
async function check(ids:number[]|null,station:string){
 const options={signal:AbortSignal.timeout(5500),cache:'no-store' as const}
 const [health,pumps,tanks,reader,pts]=await Promise.allSettled([
   fetch(env.apiUrl+'/health',options),
   api.get<unknown>('/pts/pumps',options).then(normalizePumpsResponse),
   api.get<unknown>('/pts/tanks',options).then(data=>equipmentList(data,'tanks',tankDevice)),readers(options),controller(options)
 ])
 const devices:Device[]=[]
 devices.push({kind:'LAN',state:navigator.onLine?'Unknown':'Offline',detail:navigator.onLine?'Network adapter details unavailable':'Terminal reports no network'})
 const response=health.status==='fulfilled'?health.value:null
 devices.push({kind:'Server',state:response?.ok?'Online':response?'Unknown':'Offline',detail:response?('Health check · HTTP '+response.status):'Unreachable from this terminal'})
 const issues:string[]=[]
 const reported=pumps.status==='fulfilled'?pumps.value:[]
 const list=ids||reported.some(p=>p.configurationConfirmed)?applyPumpConfiguration(reported,ids):reported
 for(const pump of list)devices.push({kind:'Pump',number:pump.number,offlineSince:pump.offlineSince,
   state:pump.statusUnknown||pump.status==='error'?'Unknown':pump.status==='offline'?'Offline':'Online',
   detail:pump.statusUnknown?'No pump status':pump.status})
 if(!list.length){
   issues.push(pumps.status==='fulfilled'?'No pumps reported':'Pump report unavailable')
   for(const number of ids||[])devices.push({kind:'Pump',number,state:'Unknown',detail:'No pump report'})
 }
 if(tanks.status==='fulfilled'&&tanks.value.length){
   for(const t of tanks.value)devices.push({kind:'Tank',...t})
 }else issues.push(tanks.status==='fulfilled'?'No ATG probes reported':'ATG report unavailable')
 if(reader.status==='fulfilled'&&Array.isArray(reader.value)){
   for(const r of reader.value)devices.push(readerDevice(r))
 }else issues.push('Tag reader report unavailable')
 const report:ControllerReport=pts.status==='fulfilled'?pts.value:{state:'Unknown',lastReply:null,outages:[]}
 devices.push({kind:'PTS-2',state:report.state,detail:report.state==='Unknown'?'No recent confirmation':'Controller communication'})
 const local=record(station,devices,issues)
 const remote=controllerChanges(report)
 const changes=[...remote,...local.filter(e=>e.kind!=='PTS-2'||!remote.some(x=>x.state===e.state&&Math.abs(x.at-e.at)<90000))].sort((a,b)=>b.at-a.at)
 return {devices,issues,changes,report}
}

function logKey(station:string){
 return 'maestro.device-times.v1:'+JSON.stringify([env.apiUrl,station])
}
function record(station:string,devices:Device[],issues:string[]){
 const key=logKey(station)
 const empty:Timeline={last:{},changes:[]}
 let history=empty
 try{
   const prior=JSON.parse(localStorage.getItem(key)||'null')||empty
   history=observeDevices(prior,devices,Date.now())
   localStorage.setItem(key,JSON.stringify(history))
 }catch{issues.push('Device history could not be saved on this terminal.')}
 return history.changes
}
type Reader={reader_id:number,reader_name:string,connected?:boolean,is_active?:boolean}
async function readers(options:RequestInit){
 try{
   return (await api.get<{readers:Reader[]}>('/smart-questions/readers',options)).readers
 }catch(error){
   if(!ApiError.isNotFound(error))throw error
   const {reader}=await api.get<{reader:Reader|null}>('/enrollment/reader',options)
   return reader?.is_active?[reader]:[]
 }
}
function useDeviceCheck(station:string){
 const {ids}=usePumpConfiguration()
 return useQuery({
   queryKey:['smart-devices',logKey(station),ids],
   queryFn:()=>check(ids,station),networkMode:'always',retry:false,enabled:!!station,
   refetchInterval:15000,refetchOnMount:'always',gcTime:0
 })
}
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Lusaka',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
const stamp=(time?:number)=>time?clock.format(time):'—'
export function DeviceStatus({request,station}:{request:Query,station:string}){
  useUiLanguage();
 const {data,isFetching,isError,dataUpdatedAt,refetch}=useDeviceCheck(station)
 const [limit,setLimit]=useState(20)
 const match=(d:Device|Change)=>(!request.kinds.length||request.kinds.includes(d.kind))&&
   (Number.isNaN(request.number)||request.number===d.number)
 const rows=(data?.devices||[]).filter(match)
 const [filter,setFilter]=useState<State|null>(request.historical?null:request.filter)
 const shown=rows.filter(d=>!filter||d.state===filter)
 const range=request.historical?period(request.text,new Date()):null
 const ranged=range&&!range.label.includes('assumed')&&range.label!=='current shift'
 const changes=(data?.changes||[]).filter(match)
 const events=changes.filter(e=>{
   if(request.eventState&&request.eventState!==e.state)return false
   const day=localDay(new Date(e.at))
   return !ranged||day>=range.from&&day<=range.to
 })
 const latest=(d:Device,state:Change['state'])=>changes.find(e=>deviceId(e)===deviceId(d)&&e.state===state)
 const answer=deviceAnswer(rows,request,events.length)
 const states=['Online','Offline','Unknown'] as const
 const icons={Tank:IconCylinder,Pump:IconGasStation,Server:IconServer,LAN:IconWifi,'Tag reader':IconIdBadge2,'PTS-2':IconCpu}
 const StatusIcon=request.kinds.length===1?icons[request.kinds[0]]:IconActivity
 const percent=rows.length?Math.round(answer.count/rows.length*100):0
 return <section className="mq-devices">
   <div className="mq-response">
    <div>
      <div className="mq-eyebrow"><IconActivity size={16}/>{request.historical?uiText('ui.Connection_history'):uiText('ui.Device_status')}</div>
      <h2>{!station?uiText('ui.Select_a_station_2'):isError?uiText('ui.Unable_to_check_devices'):!data?uiText('ui.Checking_device_status'):answer.title}</h2>
      {data&&!isError&&<small>{request.historical?(ranged?range.label:'Last 30 days')+' / ':''}{uiText('ui.Checked') + ' '}{stamp(dataUpdatedAt)}{' ' + uiText('ui.middot_Zambia_time_middot_Updates_every_15s')}</small>}
    </div>
    <button disabled={isFetching||!station} onClick={()=>void refetch()}><IconRefresh size={16}/>{isFetching?uiText('ui.Checking'):uiText('common.refresh')}</button>
   </div>
   {isError?<p role="alert">{uiText('ui.Check_the_station_connection_and_refresh')}</p>:data&&<>
    {!!rows.length&&<div className="mq-breakdown">
      {!request.historical&&rows.length>1&&<div aria-label={percent+"% "+answer.status.toLowerCase()} className="mq-meter" data-tone={answer.status} style={{background:'conic-gradient(var(--accent) '+percent+'%,#e7edf6 0)'}}><b>{percent}%</b></div>}
      <div className="mq-choices" role="group" aria-label={uiText('ui.Filter_current_device_status')}>
       {states.map(state=>{
         const n=rows.filter(d=>d.state===state).length
         return <button key={state} data-tone={state} aria-pressed={filter===state}
           onClick={()=>setFilter(filter===state?null:state)}><span><StatusIcon aria-hidden="true"/>{state}</span><b>{n}</b></button>
       })}
      </div>
    </div>}
    {shown.some(d=>d.kind==='PTS-2')&&<ControllerCard report={data.report} now={dataUpdatedAt} from={ranged?range.from:undefined} to={ranged?range.to:undefined}/>}
    {shown.filter(d=>d.kind==='Tank'&&(d.state==='Offline'||request.historical)).map(d=>
      <ProbeCard key={deviceId(d)} device={d} station={station} now={dataUpdatedAt}
        history={!!ranged||d.state!=='Offline'} from={ranged?range.from:undefined} to={ranged?range.to:undefined}/>)}
    {request.historical&&<>
      <h3>{uiText('ui.Connection_history') + ' '}{ranged?'· '+range.label:uiText('ui.Last_30_days')}</h3>
      {events.length?<><div className="mq-scroll"><table><thead><tr><th>{uiText('ui.Device')}</th><th>{uiText('common.time')}</th><th>{uiText('ui.Source')}</th><th>{uiText('settings.fuelPrice.colChange')}</th></tr></thead>
       <tbody>{events.slice(0,limit).map(e=><tr key={deviceId(e)+e.at}><td>{label(e)}</td><td>{stamp(e.at)}</td><td>{e.source}</td><td><span data-state={e.state}>{e.state}</span></td></tr>)}</tbody>
      </table></div>{events.length>limit&&<button onClick={()=>setLimit(limit+20)}>{uiText('ui.Show_more_2')}</button>}</>:<p>{uiText('ui.No_matching_changes_recorded_on_this_terminal')}</p>}

    </>}
    {!!rows.length&&<div className="mq-list-head"><h3>{filter?filter+' devices':uiText('ui.All_devices')} ({shown.length})</h3>
      {filter&&shown.length<rows.length&&<button onClick={()=>setFilter(null)}>{uiText('ui.Show_all') + ' '}{rows.length}</button>}
    </div>}
    {shown.length?<div className="mq-device-list">{shown.map(d=>{
      const Icon=icons[d.kind]
      return <div key={deviceId(d)} className="mq-device" data-tone={d.state}>
        <span><Icon size={22}/></span><div><strong>{label(d)}</strong><small>{d.detail==='OK'?uiText('ui.Normal_operation'):d.detail}</small></div>
        <b>{d.state}</b>
      </div>
    })}</div>:rows.length?<p>{uiText('ui.No_devices_match_this_filter')}</p>:null}
    {data.issues.map(issue=><small key={issue}>{issue}</small>)}
    {!!shown.length&&<details className="mq-times">
      <summary><IconHistory size={17}/>{uiText('ui.Last_connection_changes')}<IconChevronRight size={18}/></summary>
      {shown.some(d=>latest(d,'Online')||latest(d,'Offline'))?<div className="mq-scroll"><table>
        <thead><tr><th>{uiText('ui.Device')}</th><th>{uiText('ui.Observed_offline')}</th><th>{uiText('ui.Observed_online')}</th></tr></thead>
        <tbody>{shown.map(d=><tr key={deviceId(d)}><td>{label(d)}</td>{(['Offline','Online'] as const).map(state=>{
          const entry=latest(d,state)
          return <td key={state}>{entry?stamp(entry.at)+(entry.source==='After gap'?' (after monitoring gap)':''):uiText('ui.Not_recorded')}</td>
        })}</tr>)}</tbody>
      </table></div>:<small>{uiText('ui.No_connection_changes_recorded_for_these_devices')}</small>}
    </details>}
   </>}
 </section>
}
