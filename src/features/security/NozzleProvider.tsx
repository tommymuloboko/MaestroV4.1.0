import {useEffect,useState,type ReactNode} from 'react'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {env} from '@/config/env'
import {paths} from '@/routes/paths'
import {useAuth} from '@/hooks/useAuth'
import {useAccess} from '../access/useAccess'
import {useDataSource} from '@/context/DataSourceContext'
import {api} from '@/lib/api/client'
import {useMonitoredPumps} from '../pumps/api/useMonitoredPumps'
import {useStationAlerts} from '../notifications/useStationAlerts'
import type {Notice} from '../notifications/alerts'
import {NozzleContext,type Report,type Source} from './nozzleContext'
import {observedChanges,type Activity} from './nozzleActivity'
import {activeCommunicationAlerts,defaults,NozzleWatch,restoreRules,titles,validateRules,type Incident,type Rules} from './nozzleWatch'

type Props={children:ReactNode}
const endpoint='/handover/nozzles'
export function NozzleProvider({children}:Props){
 const {user}=useAuth()
 const {session,can}=useAccess()
 const {useSimulator}=useDataSource()
 if(!user?.stationId||!['pumps.view','security.view','pumps.configure','pos.sell'].some(can))return children
 const scope=['nozzles',env.apiUrl,user.companyId,user.stationId,useSimulator?'simulation':'live'].join('|')
 return <MonitorSource key={scope+user.id} scope={scope} station={user.stationId} simulator={useSimulator}
   legacy={!!session.data?.legacy} edit={can('pumps.configure')&&can('pumps.stop')}>{children}</MonitorSource>
}

function MonitorSource({station,scope,simulator,legacy,edit,children}:Props&{
 station:string,scope:string,simulator:boolean,legacy:boolean,edit:boolean
}){
 const client=useQueryClient()
 const local=simulator||legacy
 const queryKey=['nozzle-monitor',scope]
 const remote=useQuery<Report>({
  queryKey,enabled:!local,retry:false,refetchInterval:q=>q.state.error?10000:2000,refetchIntervalInBackground:true,
  queryFn:async({signal})=>{
   const data=await api.get<Report>(endpoint,{signal})
   if(data.station!==station||!Array.isArray(data.rows)||!Array.isArray(data.events))throw Error('Station feed unavailable')
   return data
  },
 })
 const mode=simulator?'simulator':legacy?'device':'unavailable'
 const [fallback,publish]=useState<Source>(()=>({mode,station,now:Date.now(),rules:defaults,events:[],rows:[]}))
 const save=async(rules:Rules)=>{
  const data=await api.post<Report>(endpoint,{stationId:station,rules:validateRules(rules)})
  await client.cancelQueries({queryKey})
  client.setQueryData(queryKey,data)
 }
 const data=!local&&!remote.isError?remote.data:undefined
 // Keep the sale screen mounted across feed changes, including a transient API outage.
 return <>
  {!data&&<Desktop station={station} scope={scope} mode={mode} edit={local&&edit} publish={publish}/>}
  <Alerts value={data?{...data,mode:'station',save:edit?save:undefined}:fallback}>{children}</Alerts>
 </>
}

function localMonitor(scope:string){
 let rules=defaults
 let events:Incident[]=[]
 try{
  const stored=JSON.parse(localStorage.getItem(scope)??'{}')
  if(stored.rules)rules=restoreRules(stored.rules)
  if(Array.isArray(stored.events))events=stored.events.slice(0,100)
 }catch{/* A damaged local history must not disable the live monitor. */}
 const watch=new NozzleWatch(rules,event=>{
  events.unshift(event)
  events.length=Math.min(events.length,100)
  try{write(watch.rules)}catch{/* Keep the current session available if storage is full. */}
 })
 function write(next:Rules){localStorage.setItem(scope,JSON.stringify({rules:next,events}))}
 return {watch,events,write,samples:new Map<number,number>(),boot:Date.now()}
}

function Desktop({station,scope,mode,edit,publish}:{
 station:string,scope:string,mode:Source['mode'],edit:boolean,publish:(data:Source)=>void
}){
 const {pumps}=useMonitoredPumps()
 const [state]=useState(()=>localMonitor(scope))
 const {watch,samples,events,boot}=state
 useEffect(()=>{
  for(const pump of pumps){
   if(mode!=='simulator'&&!pump.configurationConfirmed&&!pump.configurationInferred&&
      (pump.statusUnknown||pump.status==='offline')&&!samples.has(pump.number))continue
   const sample=pump.sampledAt??Date.parse(pump.lastUpdated)
   if(!Number.isFinite(sample)||sample<boot-watch.rules.communication*1000||sample<=(samples.get(pump.number)??0))continue
   samples.set(pump.number,sample)
   watch.observe(pump,sample)
  }
 },[watch,pumps,samples,boot,mode])
 useEffect(()=>{
  const save=async(rules:Rules)=>{
   const next=validateRules(rules)
   state.write(next)
   watch.rules=next
   update()
  }
  function update(){
   const now=Date.now()
   watch.tick(now)
   const silent=!samples.size&&now-boot>=watch.rules.communication*1000
   const records:Incident[]=silent?[{id:'feed-'+boot,at:boot+watch.rules.communication*1000,pump:0,
    kind:'communication',idle:0,interruptions:0},...events]:[...events]
   publish({station,now,mode,rules:watch.rules,rows:watch.snapshot(),events:records,feedLost:silent,save:edit?save:undefined})
  }
  update()
  const timer=setInterval(update,1000)
  return ()=>clearInterval(timer)
 },[watch,station,edit,mode,boot,samples,events,publish,state])
 return null
}

function Alerts({children,value}:Props&{value:Source}){
 const {now,mode,events,station,rows}=value
 const [pausedUntil,setPausedUntil]=useState(0)
 const pauseAlerts=(minutes:number)=>setPausedUntil(minutes>0?now+minutes*60000:0)
 const [history,setHistory]=useState({mode,rows,activity:[] as Activity[]})
 if(history.rows!==rows||history.mode!==mode){
  const changes=history.mode===mode?observedChanges(history.rows,rows,value.rules.gap):[]
  setHistory({mode,rows,activity:changes.length?[...changes,...history.activity].slice(0,100):history.activity})
 }
 const {can}=useAccess()
 const review=can('security.view')||can('pumps.configure')||can('pumps.view')
 const outages=activeCommunicationAlerts(events,value.rows,value.feedLost)
 const someResponding=value.rows.some(row=>!row.offline)
 const recent=events.filter(e=>e.kind==='communication'?outages.has(e.id):
  now-e.at<86400000&&!['requested','closing','closed'].includes(e.kind)&&(review||e.kind!=='lifted'))
 const notices:Notice[]=recent.map(e=>({
  id:'nozzle-'+mode+'-'+e.id,
  title:(mode==='simulator'?'Simulation · ':'')+(e.kind==='communication'&&someResponding?'Pump communication lost':titles[e.kind]),
  message:[e.pump?'Pump '+e.pump:'Forecourt',e.transaction&&'Sale '+e.transaction,e.attendant,e.idle&&e.idle+'s without flow'].filter(Boolean).join(' · '),
  to:review?paths.nozzleMonitoring:paths.posTerminal,
  guidance:e.kind==='communication'?'Check the forecourt controller connection and the affected pumps.':
   mode==='station'?'Check the pump and review this event with the station manager.':
   'Local monitoring only. No pump command was sent from this device.',
 }))
 useStationAlerts(now<pausedUntil?[]:notices.filter((_,i)=>now-recent[i].at<60000),station)
 return <NozzleContext.Provider value={{...value,notices,activity:history.activity,pausedUntil,pauseAlerts}}>{children}</NozzleContext.Provider>
}
