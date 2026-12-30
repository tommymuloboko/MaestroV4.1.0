import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {Alert,Button,Group,Menu,Modal,NumberInput,SimpleGrid,Stack,Table,Text} from '@mantine/core'
import {notifications} from '@mantine/notifications'
import {formatMoney,formatVolume} from '@/lib/utils/money'
import {IconSettings,IconAlertTriangle,IconBellOff,IconBellRinging,IconChevronRight,IconCircleCheckFilled,IconClockHour4,
 IconDotsVertical,IconFileText,IconGasStation,IconGasStationFilled,IconHandStop,IconInfoCircle,
 IconPlayerPauseFilled,IconPlayerPlayFilled,IconPlayerStopFilled,IconPlugConnectedX,IconX} from '@tabler/icons-react'
import {Refueling} from '@/features/pumps/components/Refueling'
import {elapsed,eventLabels,pumpActivity,statusLabels,type PumpActivity,type LogEntry} from '../nozzleActivity'
import './nozzles.css'
import {useNozzles,type Monitor} from '../nozzleContext'
import {minimumNoFlow,seconds,titles,validateRules,type Rules} from '../nozzleWatch'

const labels:Record<keyof Rules,string>={
 warning:'Inactivity warning',suspicious:'Suspicious inactivity',stop:'No-flow limit',resume:'Investigate if flow resumes after',
 gap:'Minimum pause to count',interruptions:'Flag after this many pauses',lifted:'Notify manager after lift',communication:'Controller timeout',
}
const meter=(litres?:number,amount?:number)=><>
 <Text size="sm" fw={600}>{litres===undefined?'—':formatVolume(litres)}</Text>
 <Text size="xs" c="dimmed">{amount===undefined?'—':formatMoney(amount)}</Text>
</>
function Settings({monitor,close}:{monitor:Monitor,close:()=>void}){
  useUiLanguage();
 const [draft,setDraft]=useState({...monitor.rules,stop:Math.max(minimumNoFlow,monitor.rules.stop)})
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const shared=monitor.mode==='station'
 return <Modal size="lg" opened onClose={close} title={uiText('ui.Nozzle_monitoring_rules')}>
  <form onSubmit={async e=>{
   e.preventDefault()
   if(!monitor.save)return
   setBusy(true)
   try{
    await monitor.save(validateRules(draft))
    notifications.show({message:shared?uiText('ui.Station_rules_updated'):uiText('ui.Local_alert_rules_saved'),color:'green'})
    close()
   }catch(err){setError((err as Error).message)}
   finally{setBusy(false)}
  }}>
   <Stack>
    <Text size="sm">{shared?uiText('ui.Changes_apply_immediately_to_all_pumps_including_active_transact'):uiText('ui.These_settings_control_alerts_on_this_device_only_No_command_wil')}</Text>
    {shared&&monitor.rules.stop<minimumNoFlow&&<Alert color="orange">{uiText('ui.The_station_still_uses') + ' '}{monitor.rules.stop}{' ' + uiText('ui.seconds_Save_the_longer_limit_and_update_the_station_service_for')}</Alert>}
    <Text size="sm">{uiText('ui.The_no_flow_limit_is_at_least') + ' '}{minimumNoFlow}{' ' + uiText('ui.seconds_Fueling_can_continue_for_longer_Each_increase_in_litres')}</Text>
    {shared&&<Text size="sm">{monitor.autoClose?uiText('ui.After_the_limit_passes_the_station_checks_for_continued_inactivi'):uiText('ui.This_station_requests_a_pump_stop_only_Update_the_station_servic')}</Text>}
    <SimpleGrid cols={{base:1,sm:2}}>
     {(Object.keys(labels) as (keyof Rules)[]).map(k=><NumberInput key={k} label={labels[k]} min={k==='stop'?minimumNoFlow:1} max={86400} required
      allowDecimal={false} value={draft[k]||''} onChange={v=>setDraft({...draft,[k]:Number(v)})}
      suffix={k==='interruptions'?' pauses':' s'} />)}
    </SimpleGrid>
    <Text size="xs" c="dimmed">{uiText('ui.Set_the_timeout_above_the_normal_interval_between_controller_upd')}</Text>
    {error&&<Alert color="red">{error}</Alert>}
    <Group justify="end"><Button variant="default" onClick={close}>{uiText('common.cancel')}</Button>
     <Button color="pink" type="submit" loading={busy}>{shared?uiText('ui.Save_station_rules'):uiText('ui.Save_on_this_device')}</Button></Group>
   </Stack>
  </form>
 </Modal>
}

const clock=(stamp:number)=>new Date(stamp).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
const two=(n:number)=>String(n).padStart(2,'0')
const empty='—'
const statusIcons={
 dispensing:IconPlayerPlayFilled,idle:IconPlayerPlayFilled,inactivity:IconPlayerPauseFilled,
 suspicious:IconAlertTriangle,blocked:IconHandStop,offline:IconPlugConnectedX,checking:IconClockHour4,
}

function Controls({monitor,configure}:{monitor:Monitor,configure:()=>void}){
  useUiLanguage();
 const {now,pausedUntil,pauseAlerts}=monitor
 return <div className="nm-controls">
  {monitor.save&&<button className="nm-button accent" onClick={configure}><IconSettings/>{uiText('ui.Configure_Rules')}</button>}
  {pausedUntil>now?<button className="nm-button" onClick={()=>pauseAlerts(0)}><IconBellRinging/>{uiText('ui.Resume_Alerts')}</button>:
   <Menu shadow="md" position="bottom-end" width={280}>
    <Menu.Target><button className="nm-button"><IconBellOff/>{uiText('ui.Pause_Alerts')}</button></Menu.Target>
    <Menu.Dropdown>
     <Text size="sm" p="xs">{uiText('ui.Silence_nozzle_pop_ups_on_this_device_Monitoring_logging_and_sta')}</Text>
     {[5,15,30].map(n=><Menu.Item key={n} onClick={()=>pauseAlerts(n)} leftSection={<IconClockHour4 size={17}/>}>{uiText('ui.Pause_for') + ' '}{n}{' ' + uiText('ui.minutes')}</Menu.Item>)}
    </Menu.Dropdown>
   </Menu>}
 </div>
}

function NozzleIcon(){
 return <svg viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
  <path d="M7 25 15 15 21 20 13 29 8 31 4 28Z" fill="currentColor"/>
  <path d="M7 25 4 28Q1 33 7 33L12 29M15 15 22 7H30L33 10V16L27 10H24L22 13"/>
  <path d="M17 16 21 10 28 15 21 21Z" fill="currentColor"/>
  <path d="M18 24Q23 29 27 24L31 19 26 14M20 20 24 22M11 24 15 20" />
  <circle cx="20" cy="15" r="2.2" stroke="none" fill="white"/>
 </svg>
}

function Summary({pumps}:{pumps:PumpActivity[]}){
 const online=pumps.filter(p=>!p.row.offline)
 const cards=[
  {label:'Pumps Online',value:online.length+' / '+pumps.length,Icon:IconGasStationFilled,colour:'green'},
  {label:'Dispensing',value:online.filter(p=>p.row.flow==='Flowing').length,Icon:NozzleIcon,colour:'blue'},
  {label:'Idle (No Flow)',value:online.filter(p=>p.status==='idle').length,Icon:IconPlayerPauseFilled,colour:'grey'},
  {label:'Suspicious',value:pumps.filter(p=>p.suspicious).length,Icon:IconAlertTriangle,colour:'orange'},
  {label:'Blocked',value:pumps.filter(p=>p.blocked).length,Icon:IconHandStop,colour:'pink'},
 ]
 return <div className="nm-summary">{cards.map(({label,value,Icon,colour})=>
  <div key={label} className={'nm-stat '+colour}><span><Icon/></span>
   <div>{label}<strong>{pumps.length?value:empty}</strong></div>
  </div>)}</div>
}

function Connection({monitor}:{monitor:Monitor}){
  useUiLanguage();
 const [dismissed,dismiss]=useState<Monitor['mode']>()
 const {mode,pausedUntil,now}=monitor
 return <>
  {mode!=='station'&&mode!==dismissed&&<div className="nm-banner" role="status"><IconInfoCircle/>
   <div><strong>{mode==='simulator'?uiText('ui.Simulation'):mode==='device'?uiText('ui.Monitoring_on_this_device_only'):uiText('ui.Station_protection_status_unavailable')}</strong>
   {mode==='device'?uiText('ui.Install_the_station_service_update_for_automatic_transaction_clo') + ' ':''}{uiText('ui.This_screen_uses_local_readings_while_Maestro_is_open_It_cannot')}</div>
   <button className="nm-icon" aria-label={uiText('ui.Dismiss_monitoring_notice')} onClick={()=>dismiss(mode)}><IconX/></button>
  </div>}
  {pausedUntil>now&&<div className="nm-banner" role="status"><IconBellOff/>
   <div>{uiText('ui.Nozzle_pop_ups_paused_for') + ' '}{elapsed(Math.ceil((pausedUntil-now)/1000))}{' ' + uiText('ui.on_this_device_Monitoring_and_logging_continue')}</div>
  </div>}
 </>
}

function rowExplanation(p:PumpActivity){
 if(p.alert==='communication')return 'Communication lost'
 if(p.alert==='nonzero')return 'Nonzero opening reading'
 if(p.alert==='lifted')return 'Manager review · nozzle lifted too long'
 if(p.alert==='stop'&&p.lifted!==undefined)return 'No flow · stop threshold reached'
 return p.alert?titles[p.alert]:''
}
type OpenLog=(pump?:number)=>void
function ActivityRow({item,monitor,openLog,details}:{item:PumpActivity,monitor:Monitor,openLog:OpenLog,details:()=>void}){
  useUiLanguage();
 const {row:r,lifted,idle,status}=item
 const {now}=monitor
 const Icon=statusIcons[status]
 const since=r.lastFlow===undefined?idle:seconds(now,r.lastFlow)
 const duration=r.started!==undefined?seconds(r.ended??(r.offline?r.seen:now),r.started):undefined
 const reason=rowExplanation(item)
 const nozzle=[r.nozzle&&'N'+r.nozzle,r.offline?'Disconnected':
   r.position==='Up'?'Up'+(lifted===undefined?'':' '+elapsed(lifted)):r.position==='Down'?'Down':''].filter(Boolean).join(' · ')
 return <tr data-state={status}>
  <th scope="row"><div className="nm-pump">
   <Refueling n={r.pump} product="" fueling={false}/><span>{two(r.pump)}</span>
   <div>{uiText('common.pump') + ' '}{r.pump}<small>{nozzle||empty}</small></div>
  </div></th>
  <td><span className="nm-state"><Icon/>{statusLabels[status]}</span>{reason&&<small className="nm-reason">{reason}</small>}</td>
  <td>{r.offline?empty:r.flow==='Flowing'?r.flowRate!==undefined?r.flowRate.toFixed(2)+' L/min':uiText('ui.Flowing'):idle!==undefined?uiText('ui.No_flow'):empty}</td>
  <td>{r.offline||since===undefined?empty:elapsed(since)}</td>
  <td>{r.interruptions}</td>
  <td>{r.litres===undefined&&r.amount===undefined?empty:meter(r.litres,r.amount)}</td>
  <td>{duration===undefined?empty:elapsed(duration)}{r.transaction&&<small>#{r.transaction}</small>}</td>
  <td><span className="nm-auth" data-auth={item.authorisation}>
    {item.authorisation==='Authorised'&&<IconCircleCheckFilled/>}
    {item.authorisation==='Pending'&&<IconClockHour4/>}
    {item.authorisation}
   </span>
   {r.blocked&&r.flow!=='Flowing'&&!r.offline&&<small>{item.blocked?uiText('ui.New_sale_blocked'):uiText('ui.Await_completion')}</small>}</td>
  <td className="nm-person">{r.attendant||empty}</td>
  <td><Menu shadow="md" position="bottom-end">
   <Menu.Target><button className="nm-icon" aria-label={'Pump '+r.pump+' actions'}><IconDotsVertical/></button></Menu.Target>
   <Menu.Dropdown>
    <Menu.Item leftSection={<IconGasStation size={17}/>} onClick={details}>{uiText('ui.View_pump_details')}</Menu.Item>
    <Menu.Item leftSection={<IconFileText size={17}/>} onClick={()=>openLog(r.pump)}>{uiText('ui.View_pump_activity_log')}</Menu.Item>
   </Menu.Dropdown>
  </Menu></td>
 </tr>
}

function alertText(item:PumpActivity){
 const {alert,idle,lifted}=item
 if(alert==='communication')return 'Check the pump and controller connection.'
 if(alert==='warning'||alert==='suspicious'||alert==='stop'||alert==='lifted'){
  return (lifted!==undefined?'Nozzle up '+elapsed(lifted)+' · ':'')+(idle!==undefined?'No flow '+elapsed(idle):'Manager review')
 }
 return rowExplanation(item)
}
function eventIcon(kind:LogEntry['kind']){
 if(kind==='started'||kind==='flowingAgain')return <span className="nm-dot go"><IconPlayerPlayFilled/></span>
 if(kind==='completed'||kind==='closed'||kind==='restored')return <span className="nm-dot go"><IconCircleCheckFilled/></span>
 if(kind==='paused'||kind==='docked')return <span className="nm-dot"><IconPlayerStopFilled/></span>
 if(kind==='liftedNozzle')return <span className="nm-dot up"><IconGasStation/></span>
 return <span className="nm-dot warn"><IconAlertTriangle/></span>
}

function SidePanels({monitor,pumps,log,openLog,details}:{monitor:Monitor,pumps:PumpActivity[],log:LogEntry[],openLog:OpenLog,details:(pump:number)=>void}){
  useUiLanguage();
 const alerts=pumps.filter(p=>p.alert)
 const lost=monitor.feedLost
 const count=alerts.length+(lost?1:0)
 return <aside className="nm-side">
  <section className="nm-panel nm-alerts">
   <h2><IconBellRinging/>{uiText('monitoring.activeAlerts') + ' '}<em>({count})</em></h2>
   <div className="nm-alert-list">
    {lost&&<button className="nm-alert critical" onClick={()=>openLog()}><IconPlugConnectedX/><span>{uiText('ui.Controller_disconnected')}<small>{uiText('ui.Waiting_for_controller_readings')}</small></span><IconChevronRight/></button>}
    {alerts.map(p=>{
     const {row:r,alert}=p
     const event=monitor.events.find(e=>e.pump===r.pump&&e.kind===alert&&(!r.transaction||e.transaction===r.transaction))
     const critical=r.offline||p.blocked||alert==='nonzero'
     return <button key={r.pump} className={'nm-alert'+(critical?' critical':'')} onClick={()=>details(r.pump)}>
      <span className="nm-dot warn">{critical?<IconAlertTriangle/>:<IconPlayerPauseFilled/>}</span>
      <span><b>{uiText('common.pump') + ' '}{r.pump} – {r.offline?uiText('pumps.status.offline'):p.blocked?uiText('ui.Blocked'):p.idle!==undefined?uiText('ui.No_Flow'):statusLabels[p.status]}</b>
       {event&&<time>{clock(event.at)}</time>}
       <small>{alertText(p)}</small>
      </span><IconChevronRight/>
     </button>
    })}
   </div>
   {!count&&<div className="nm-empty"><IconCircleCheckFilled/>{pumps.length?uiText('dashboard.noActiveAlerts'):uiText('ui.Waiting_for_readings')}</div>}
  </section>
  <section className="nm-panel nm-recent">
   <h2><IconClockHour4/>{uiText('ui.Recent_Nozzle_Events')}</h2>
   <div>{log.slice(0,5).map(e=><button key={e.id} className="nm-event" onClick={()=>openLog(e.pump||undefined)}>
    {eventIcon(e.kind)}<span>{e.pump?'Pump '+e.pump+' – ':''}{eventLabels[e.kind]}</span><time>{clock(e.at)}</time>
   </button>)}</div>
   {!log.length&&<div className="nm-empty">{uiText('ui.No_nozzle_events_recorded_yet')}</div>}
   <button className="nm-button accent" onClick={()=>openLog()}><IconFileText/>{uiText('ui.View_Activity_Log')}</button>
  </section>
 </aside>
}

function ActivityLog({log,pump,close}:{log:LogEntry[],pump?:number,close:()=>void}){
  useUiLanguage();
 const [filter,setFilter]=useState(pump)
 const filtered=log.filter(e=>filter===undefined||e.pump===filter)
 return <Modal opened onClose={close} size="min(1080px, 96vw)" title={uiText('ui.Nozzle_Activity_Log')} radius="lg">
  <Group justify="space-between" mb="md">
   <Text size="sm" c="dimmed">{uiText('ui.Recorded_incidents_plus_pump_activity_observed_during_this_sessi')}</Text>
   <select aria-label={uiText('ui.Filter_activity_by_pump')} className="nm-select" value={filter??''} onChange={e=>setFilter(e.target.value?Number(e.target.value):undefined)}>
    <option value="">{uiText('ui.All_pumps')}</option>
    {[...new Set([...log.map(e=>e.pump),filter])].filter(n=>!!n).sort((a,b)=>Number(a)-Number(b)).map(n=><option key={n} value={n}>{uiText('common.pump') + ' '}{n}</option>)}
   </select>
  </Group>
  {filtered.length?<Table.ScrollContainer minWidth={800}><Table verticalSpacing="sm" striped>
   <Table.Thead><Table.Tr>{['Time','Pump / sale','Event','No flow','Pauses','Delivery','Attendant'].map(k=><Table.Th key={k}>{k}</Table.Th>)}</Table.Tr></Table.Thead>
   <Table.Tbody>{filtered.map(e=><Table.Tr key={e.id}>
    <Table.Td>{new Date(e.at).toLocaleString('en-GB')}</Table.Td>
    <Table.Td>{e.pump?'Pump '+e.pump:uiText('common.station')}{e.transaction&&' / #'+e.transaction}</Table.Td>
    <Table.Td><Text size="sm" fw={600}>{eventLabels[e.kind]}</Text></Table.Td>
    <Table.Td>{elapsed(e.idle)}</Table.Td><Table.Td>{e.interruptions}</Table.Td>
    <Table.Td>{meter(e.litres,e.amount)}</Table.Td><Table.Td>{e.attendant||empty}</Table.Td>
   </Table.Tr>)}</Table.Tbody>
  </Table></Table.ScrollContainer>:<Text py="lg" ta="center" c="dimmed">{uiText('ui.No_activity_recorded_yet')}</Text>}
 </Modal>
}

function PumpDetails({item,monitor,close,log}:{item:PumpActivity,monitor:Monitor,close:()=>void,log:()=>void}){
  useUiLanguage();
 const {row:r,status,lifted,idle}=item
 const {rules}=monitor
 return <Modal opened centered radius="lg" onClose={close} title={'Pump '+r.pump+' · '+statusLabels[status]}>
  <Stack>
   {item.alert&&<Alert color={r.offline||item.blocked?'red':'orange'} title={titles[item.alert]}>{alertText(item)}</Alert>}
   <SimpleGrid cols={2}>{[
    ['Nozzle',[r.nozzle&&'N'+r.nozzle,r.offline?'Disconnected':r.position,lifted!==undefined&&elapsed(lifted)].filter(Boolean).join(' · ')],
    ['Last reading',clock(r.seen)],['Sale',r.transaction?'#'+r.transaction:empty],['Attendant',r.attendant||empty],
    ['Litres',r.litres===undefined?empty:formatVolume(r.litres)],['Amount',r.amount===undefined?empty:formatMoney(r.amount)],
    ['Authorisation',item.authorisation],['No flow',idle===undefined?empty:elapsed(idle)],
   ].map(([label,value])=><div key={label}><Text size="xs" c="dimmed">{label}</Text><Text fw={650}>{value}</Text></div>)}</SimpleGrid>
   <Text size="sm">{uiText('tankAlerts.warning') + ' '}{rules.warning}{uiText('ui.s_Suspicious') + ' '}{rules.suspicious}s · {monitor.autoClose?uiText('ui.Stop_and_close'):monitor.mode==='station'?uiText('ui.Stop_request'):uiText('ui.Stop_alert')} {rules.stop}{uiText('ui.s_Controller_timeout') + ' '}{rules.communication}s</Text>
   {monitor.mode!=='station'&&<Text size="sm" c="dimmed">{uiText('ui.Monitoring_on_this_device_only_No_automatic_pump_commands_are_se')}</Text>}
   <Button color="pink" onClick={log}>{uiText('ui.View_pump_activity_log')}</Button>
  </Stack>
 </Modal>
}

export function NozzlesScreen(){
  useUiLanguage();
 const monitor=useNozzles()
 const [settings,setSettings]=useState(false)
 const [logView,setLogView]=useState<{pump?:number}>()
 const [selected,select]=useState<number>()
 if(!monitor)return <Alert>{uiText('ui.Select_a_station_to_view_nozzle_activity')}</Alert>
 const {rows,events,rules,now,mode,activity}=monitor
 const pumps=rows.map(r=>pumpActivity(r,now,rules,mode==='station'))
 const log=[...activity,...events].sort((a,b)=>b.at-a.at)
 const openLog:OpenLog=pump=>{select(undefined);setLogView({pump})}
 const details=pumps.find(p=>p.row.pump===selected)
 const disconnected=monitor.feedLost||!!pumps.length&&pumps.every(p=>p.row.offline)
 return <div className="nm-page">
  <div className="nm-heading">
   <IconGasStationFilled/>
   <div><h1>{uiText('ui.Nozzle_Monitoring')}</h1><p>{monitor.autoClose?'Automatic closure after more than '+rules.stop+'s without flow. Active fueling has no time limit.':mode==='station'?uiText('ui.Stop_requests_only_Update_the_station_service_for_automatic_tran'):uiText('ui.Real_time_pump_and_nozzle_activity_inactivity_alerts_and_transac')}</p></div>
   <Controls monitor={monitor} configure={()=>setSettings(true)}/>
  </div>
  <Summary pumps={pumps}/>
  <Connection monitor={monitor}/>
  <div className="nm-layout">
   <section className="nm-panel nm-live">
    <div className="nm-top">
     <h2><IconGasStation/>{uiText('ui.Pump_Activity_Live')}<span className="nm-live-tag" data-offline={disconnected}>{disconnected?uiText('ui.Disconnected'):!pumps.length?uiText('ui.Waiting'):mode==='simulator'?uiText('ui.Simulation'):mode==='station'?uiText('status.live'):uiText('ui.Live_Local')}</span>
     </h2>
     <div className="nm-key">{['Dispensing','No Flow','Inactivity','Blocked'].map(label=><span key={label}><i/>{label}</span>)}</div>
    </div>
    <div className="nm-scroll">
     <table className="plain-table" aria-label={uiText('ui.Live_pump_and_nozzle_activity')}>
      <thead><tr>{['Pump / Nozzle','Status','Fuel Flow','Since Flow','Pauses','Delivery','Duration','Authorisation','Attendant','Actions'].map(k=>
       <th scope="col" key={k}>{k==='Actions'?<span className="nm-sr">{uiText('settings.attendantsPanel.colActions')}</span>:k}</th>)}</tr></thead>
      <tbody>{pumps.map(item=><ActivityRow key={item.row.pump} item={item} monitor={monitor} openLog={openLog} details={()=>select(item.row.pump)}/>)}</tbody>
     </table>
    </div>
    {!pumps.length&&<div className="nm-empty">{disconnected?uiText('ui.Controller_disconnected'):uiText('ui.Waiting_for_controller_readings_2')}</div>}
    {pumps.some(p=>p.row.offline)&&<p className="nm-footnote">{uiText('ui.Offline_pumps_show_their_last_recorded_delivery_A_dash_means_no')}</p>}
   </section>
   <SidePanels monitor={monitor} pumps={pumps} log={log} openLog={openLog} details={select}/>
  </div>
  {details&&<PumpDetails monitor={monitor} item={details} close={()=>select(undefined)} log={()=>openLog(selected)}/>}
  {logView&&<ActivityLog log={log} pump={logView.pump} close={()=>setLogView(undefined)}/>}
  {settings&&monitor.save&&<Settings monitor={monitor} close={()=>setSettings(false)}/>}
 </div>
}
