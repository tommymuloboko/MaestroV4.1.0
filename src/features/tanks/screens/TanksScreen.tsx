import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import { useAccess } from '@/features/access/useAccess';
import { productColor } from '../productColor';
import { loadTankHistory } from '@/features/reports/loadTankHistory';
import { bounds,shiftDay } from '@/features/reports/fuelData';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useEffect, useState } from 'react';
import { queryKeys } from '@/lib/query/keys';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Alert, Button, Center, Loader, Modal } from '@mantine/core';
import { IconAlertTriangle, IconChartBar, IconCircleCheck, IconCircleDashed, IconClock,
  IconDatabase, IconDroplet, IconGasStation, IconRuler2, IconTemperature, IconTruckDelivery } from '@tabler/icons-react';
import { DataSourceToggle } from '@/components/DataSourceToggle';
import { useDataSource } from '@/context/DataSourceContext';
import { createInitialSimTanks, tickSimTanks } from '@/features/monitoring/simulators/tankSimulator';
import { paths } from '@/routes/paths';
import type { Tank } from '@/types/tanks';
import { getTanks } from '../api/tanks.api';
import { FuelDeliveryReport } from '../components/FuelDeliveryReport';
import { TankGauge } from '../components/TankGauge';
import { VolumeTrend } from '../components/VolumeTrend';
import { CollapsibleSection } from '@/components/common/CollapsibleSection';
import './tanks.css';

const tabs = [
  {label:'Tanks',icon:IconDatabase}, {label:'Deliveries',icon:IconTruckDelivery},
  {label:'Trends',icon:IconChartBar}, {label:'Alarms',icon:IconAlertTriangle},
];
const unavailable = (tank: Tank) => ['offline','sensor_fault'].includes(tank.status);
const number = (v: number) => Math.round(v).toLocaleString('en-US');
const litres = (v: number) => number(v)+' L';
const mm = (v: number) => Number.isFinite(v) ? number(v)+' mm' : '-';
const status = (tank: Tank) => uiLabel(tank.status==='normal'?'Normal':tank.status.replaceAll('_',' '));
const clock = (value: string) => new Date(value).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});

function Status({tank}: {tank: Tank}) {
  const warning = tank.status === 'normal' && tank.alarms?.some(a => a.type !== 'delivery');
  const Icon = !warning && tank.status === 'normal' ? IconCircleCheck : IconAlertTriangle;
  return <span className="tm-status" data-status={warning ? 'low' : tank.status}><Icon/>{warning ? uiLabel('Attention') : status(tank)}</span>;
}

function TankPanel({tank}: {tank: Tank}) {
  useUiLanguage();
  const missing = unavailable(tank);
  const color=productColor(tank.fuelType);
  const productVolume = missing ? '-' : litres(tank.currentVolume);
  const metrics = [
    {label:'Product Height',value:missing?'-':mm(tank.productHeight),icon:IconRuler2},
    {label:'Product Volume',value:productVolume,icon:IconDroplet},
    {label:'Capacity',value:litres(tank.capacity),icon:IconDatabase},
    {label:'Ullage',value:missing?'-':litres(tank.ullage),icon:IconDroplet},
    {label:'Temperature',value:missing?'-':tank.temperature.toFixed(1)+' °C',icon:IconTemperature},
    {label:'Water Height',value:missing?'-':mm(tank.waterHeight),icon:IconRuler2},
  ];
  return <article className="tm-panel tm-card">
    <div className="tm-row"><h2><IconDroplet style={{color}}/>{uiText('common.tank') + ' '}{tank.number} - {uiLabel(tank.fuelType)}</h2><Status tank={tank}/></div>
    <TankGauge color={color} percent={tank.currentLevel} volume={productVolume} unavailable={missing}/>
    <div className="tm-readings">{metrics.map(({label,value,icon:Icon})=>
      <div key={label}><Icon style={{color:Icon===IconDroplet?color:Icon===IconTemperature?'#e50060':'#172447'}}/><div>{uiLabel(label)}<strong>{value}</strong></div></div>)}</div>
  </article>;
}

interface EventRow { time: string; text: string; alarm: boolean }

function Events({events,full=false}: {events: EventRow[];full?: boolean}) {
  return <div className="tm-events">{events.map(({time,text,alarm},i)=>{
    const Icon = alarm ? IconAlertTriangle : IconCircleCheck;
    return <div key={i}><Icon color={alarm?'#ed7100':'#03ae25'}/><span>{text}</span>
      <time>{full ? new Date(time).toLocaleString() : clock(time)}</time></div>;
  })}</div>;
}

export function TanksScreen() {
  useUiLanguage();
  const {can}=useAccess();
  const { useSimulator } = useDataSource();
  const [sim,setSim] = useState<Tank[]>(createInitialSimTanks);
  const permitted=['tanks.levels','tanks.deliveries','tanks.trends','tanks.alarms'].map(can);
  const [requested,setTab] = useState(0);
  const tab=permitted[requested]?requested:permitted.indexOf(true);
  const [page,setPage] = useState(0);
  const [activityOpen,setActivityOpen] = useState(false);
  const live = useQuery({queryKey:queryKeys.tanks.list(), queryFn:getTanks, enabled:!useSimulator, refetchInterval:15000});
  useEffect(()=>{
    if (!useSimulator) return;
    const timer = setInterval(()=>setSim(tickSimTanks),1500);
    return ()=>clearInterval(timer);
  },[useSimulator]);
  const tanks = [...(useSimulator ? sim : live.data ?? [])].sort((a,b)=>a.number-b.number);
  const simulated = useSimulator || tanks.some(t=>t.atgSource==='SIMULATOR');
  const {stationId}=useStationConfig();
  const day=getLocalDayKey(new Date());
  const recent=useQuery({
    queryKey:['tank-monitor','offloads',stationId,day,tanks.map(t=>t.number)],
    enabled:permitted[1]&&!simulated&&!!tanks.length&&tab===0,
    queryFn:()=>loadTankHistory(bounds({from:shiftDay(day,-6),to:day}),true,false),
    refetchInterval:120000,staleTime:60000,retry:1,
  });
  const deliveries=(simulated?tanks.flatMap(t=>(t.deliveries??[]).map(d=>({
    ...d,tank:t.number,fuelGrade:t.fuelType,driver:undefined,noteRef:undefined,source:'simulator'
  }))):(recent.data??[]).flatMap(h=>h.deliveries))
    .sort((a,b)=>Date.parse(b.endTime)-Date.parse(a.endTime));
  const valid = tanks.filter(t=>!unavailable(t));
  const volume = valid.reduce((n,t)=>n+t.currentVolume,0);
  const capacity = tanks.reduce((n,t)=>n+t.capacity,0);
  const measurable = valid.filter(t=>t.capacity>0);
  const average = measurable.reduce((n,t)=>n+100*t.ullage/t.capacity,0)/measurable.length;
  const events: EventRow[] = [];
  for (const tank of tanks) {
    const name = 'Tank '+tank.number;
    if (!unavailable(tank)) {
      events.push({time:tank.lastUpdated,text:name+' level updated - '+litres(tank.currentVolume)+' ('+tank.currentLevel.toFixed(0)+'%)',alarm:false});
      events.push({time:tank.lastUpdated,text:name+' temperature - '+tank.temperature.toFixed(1)+' °C',alarm:false});
    }
    if (tank.status!=='normal') events.push({time:tank.lastUpdated,text:name+' - '+status(tank),alarm:true});
    for (const a of tank.alarms ?? []) events.push({time:a.time,text:name+' - '+a.message,alarm:a.type!=='delivery'});
    for (const d of tank.deliveries ?? []) events.push({time:d.endTime,text:name+' delivery - '+litres(d.volumeDelivered),alarm:false});
  }
  for(const d of deliveries){
    if(!simulated)events.push({time:d.endTime,text:'Tank '+d.tank+(d.source==='pts-scan'?' estimated delivery - ':' delivery - ')+litres(d.volumeDelivered),alarm:false});
  }
  events.sort((a,b)=>Date.parse(b.time)-Date.parse(a.time) || Number(b.alarm)-Number(a.alarm));
  const alarms = events.filter(e=>e.alarm);
  const metrics = [
    {label:'Tanks',value:tanks.length,icon:IconDatabase},
    {label:valid.length===tanks.length?'Total Volume':'Reported Volume',value:valid.length?litres(volume):'-',icon:IconDroplet},
    {label:'Total Capacity',value:litres(capacity),icon:IconGasStation},
    {label:'Average Ullage',value:Number.isFinite(average)?average.toFixed(1)+'%':'-',icon:IconCircleDashed},
    {label:'Tank Status',value:alarms.length?'Attention':'Normal',icon:alarms.length?IconAlertTriangle:IconCircleCheck},
  ];
  const current = Math.min(page,Math.max(0,Math.ceil(tanks.length/2)-1));
  const visible = tanks.slice(current*2,current*2+2);
  return <div className="tank-monitor">
    <div className="tm-header">
      <div className={tab === 1 ? "delivery-title" : undefined}>{tab === 1 && <IconDatabase aria-hidden="true"/>}<h1>{uiText('nav.tankMonitoring')}</h1>{simulated?uiText('ui.Simulator') + ' ':uiText('ui.PTS_2') + ' '}{uiText('ui.Real_time_tank_levels_volumes_capacity_and_alerts')}</div>
      <nav aria-label={uiText('ui.Tank_views')}>
        {can('tanks.recordDip')&&<Link to="/tank-stock/manual">{uiText('ui.Manual_dips')}</Link>}
        {can('tanks.charts')&&<Link to="/tank-stock/charts">{uiText('ui.Strapping_tables')}</Link>}{tabs.map(({label,icon:Icon},i)=>
        permitted[i]&&<button key={label} aria-pressed={tab===i} onClick={()=>setTab(i)}><Icon/>{uiLabel(label)}</button>)}</nav>
    </div>
    {!useSimulator && live.isLoading && <Center><Loader color="pink"/></Center>}
    {!useSimulator && live.isError && <Alert color="red">{uiText('ui.Tank_readings_unavailable') + ' '}<Button size="xs" onClick={()=>void live.refetch()}>{uiText('common.retry')}</Button></Alert>}
    {!tanks.length && !live.isLoading && !live.isError && <p>{uiText('ui.No_tanks_available')}</p>}
    {!!tanks.length && permitted[0] && <div className="tm-summary">{metrics.map(({label,value,icon:Icon},i)=>
      <div className="tm-panel" key={label} data-warning={i===4 && !!alarms.length}><Icon/><div><strong>{i===4?uiLabel(String(value)):value}</strong>{uiLabel(label)}</div></div>)}</div>}
    {!!tanks.length && tab===0 && <div className="tm-layout tm-stack">
      <div className="tm-top">
        <div className="tm-pair">{visible.map(tank=>simulated ? <TankPanel key={tank.id} tank={tank}/> :
          <Link key={tank.id} to={paths.tankDetails(tank.id)}><TankPanel tank={tank}/></Link>)}</div>
        {permitted[2]&&<VolumeTrend tanks={visible} simulator={simulated} expanded={false}/>}
      </div>
      {tanks.length>2 && <div className="tm-pager tm-row"><span>{uiText('ui.Showing_tanks') + ' '}{current*2+1}-{Math.min(tanks.length,current*2+2)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{tanks.length}</span>
        <div><button disabled={!current} onClick={()=>setPage(current-1)}>{uiText('ui.Previous')}</button>
          {current+1} / {Math.ceil(tanks.length/2)}
          <button disabled={(current+1)*2>=tanks.length} onClick={()=>setPage(current+1)}>{uiText('ui.Next_2')}</button></div></div>}
      <CollapsibleSection id="tanks-inventory" className="tm-panel tm-inventory" icon={IconDatabase} title={uiText('nav.tankInventory')}
        summary={tanks.length+' tanks · '+(valid.length?litres(volume):'-')+' in stock'}>
        <div className="tm-table"><table><thead><tr>
          {['Tank','Product','Capacity (L)','Product Height (mm)','Product Volume (L)','Ullage (L)','Level','Temp (°C)','Status'].map(h=><th key={h}>{h}</th>)}
        </tr></thead><tbody>{tanks.map(t=><tr key={t.id}>
          <td>{uiText('common.tank') + ' '}{t.number}</td><td><IconDroplet style={{color:productColor(t.fuelType)}}/>{t.fuelType}</td>
          <td>{number(t.capacity)}</td><td>{unavailable(t)||!Number.isFinite(t.productHeight)?'-':number(t.productHeight)}</td>
          <td>{unavailable(t)?'-':number(t.currentVolume)}</td>
          <td>{unavailable(t)?'-':number(t.ullage)}</td><td><span className="tm-status" style={{color:productColor(t.fuelType),background:productColor(t.fuelType)+'19'}}>{unavailable(t)?'-':t.currentLevel.toFixed(0)+'%'}</span></td>
          <td>{unavailable(t)?'-':t.temperature.toFixed(1)}</td><td><Status tank={t}/></td>
        </tr>)}</tbody></table></div>
      </CollapsibleSection>
      {permitted[1]&&<CollapsibleSection id="tanks-offloads" className="tm-panel tm-offloads" icon={IconTruckDelivery} title={uiText('ui.Fuel_Offloaded_Recently')}
        summary={!simulated&&recent.isLoading?'Loading…':deliveries.length+' deliveries · last 7 days'}
        actions={<button className="tm-link" onClick={()=>setTab(1)}>{uiText('dashboard.viewAll')}</button>}>
        <div className="tm-table"><table>
          <thead><tr>{['Date & Time','Product','Volume (L)','Tank','Driver','Delivery Note'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{deliveries.slice(0,3).map((d,i)=><tr key={i}>
            <td>{new Date(d.endTime).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</td>
            <td><IconDroplet style={{color:productColor(d.fuelGrade)}}/>{d.fuelGrade}</td>
            <td>{d.source==='pts-scan'?uiText('ui.Est') + ' ':''}{number(d.volumeDelivered)}</td>
            <td>{uiText('common.tank') + ' '}{d.tank}</td><td>{d.driver||'-'}</td><td>{d.noteRef||'-'}</td>
          </tr>)}
          {!deliveries.length&&<tr><td colSpan={6}>{!simulated&&recent.isLoading?uiText('ui.Loading_deliveries'):!simulated&&recent.isError?uiText('ui.Delivery_history_unavailable'):uiText('ui.No_deliveries_recorded_in_the_last_seven_days')}</td></tr>}</tbody>
        </table></div>
      </CollapsibleSection>}
      {permitted[3]&&<CollapsibleSection id="tanks-activity" className="tm-panel tm-recent" icon={IconClock} title={uiText('ui.Recent_Tank_Activity')}
        summary={alarms.length?alarms.length+' alarm'+(alarms.length===1?'':'s'):'No alarms'}
        actions={<button className="tm-link" onClick={()=>setActivityOpen(true)}>{uiText('dashboard.viewAll')}</button>}>
        <Events events={events.slice(0,4)}/>
      </CollapsibleSection>}
    </div>}
    {tab===1 && <FuelDeliveryReport key={String(simulated)} tanks={tanks} dashboard simulated={simulated}/>}
    {tab===2 && <VolumeTrend tanks={tanks} simulator={simulated} expanded/>}
    {tab===3 && <section className="tm-panel"><h2>{uiText('reports.zReadFull.tankAlarms')}</h2>
      {alarms.length ? <Events events={alarms} full/> : <p>{tanks.length?uiText('ui.No_alarms_reported'):uiText('ui.No_tank_readings_available')}</p>}
    </section>}
    <div className="tm-source"><DataSourceToggle/></div>
    <Modal opened={activityOpen} onClose={()=>setActivityOpen(false)} title={uiText('ui.Recent_Tank_Activity')} size="lg">
      <Events events={events} full/>
    </Modal>
  </div>;
}
