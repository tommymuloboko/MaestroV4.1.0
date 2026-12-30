import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {useStationConfig} from '@/hooks/useStationConfig'
import {IconSearch,IconLayoutGrid,IconList,IconBuildingStore,IconChevronRight} from '@tabler/icons-react'
import { useAccess } from '@/features/access/useAccess';
import { useMonitoredPumps } from '../api/useMonitoredPumps';
import { useState } from 'react';
import { useNavigate,useSearchParams } from 'react-router-dom';
import { Alert, Menu, Modal, Pagination } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { IconArrowRight,IconCalendar,IconChartBar,IconChevronDown,IconCircleCheck,IconClock,IconCoins,IconGasStation,IconPlayerPause,IconPlayerPlay,IconBroadcast,IconRefresh } from '@tabler/icons-react';
import type { TablerIcon } from '@tabler/icons-react';
import { useDashboardPumpPerformance,getLocalDayKey } from '@/features/dashboard/api/dashboard.hooks';
import type { PumpTransactionRecord } from '@/features/dashboard/api/dashboard.types';
import { formatMoney,formatVolume } from '@/lib/utils/money';
import { paths } from '@/routes/paths';
import { PumpCard,Grade,PumpTime } from '../components/PumpCard';
import { usePhaseResolver } from '../components/useNozzlePhase';
import { pumpPhase } from '../api/pumpDisplay';
import { useElementSize } from '@mantine/hooks';
import './pumpStatus.css';
import './pumpWorkspace.css';

function Metric({icon:Icon,color,label,value}:{icon:TablerIcon;color:string;label:string;value:string|number}){
  return <div className="ps-panel ps-metric"><span style={{color}}><Icon/></span><div><strong>{value}</strong>{label}</div></div>;
}
const pink='#e80062',green='#00ae24',purple='#9200cb',orange='#ff8200',gray='#939db4';

export function PumpsScreen(){
  useUiLanguage();
  const {can}=useAccess();
  const navigate=useNavigate();
  const [params,setParams]=useSearchParams();
  const {stationName}=useStationConfig()
  const [search,find]=useState(''),[grade,choose]=useState(''),[compact,view]=useState(false)
  const status=params.get('status')||''
  const filter=(value:string)=>{
    const next=new URLSearchParams(params)
    if(value)next.set('status',value)
    else next.delete('status')
    setParams(next)
    setPage(1)
  }
  const today=getLocalDayKey(new Date());
  const [day,setDay]=useState(today);
  const [page,setPage]=useState(1);
  const [detail,setDetail]=useState<'transactions'|'availability'|null>(null);
  const {ref,width,height}=useElementSize();
  const {live,pumps}=useMonitoredPumps();
  const resolvePhase=usePhaseResolver();
  const countsReady=!!live.data;
  const sales=useDashboardPumpPerformance(day);
  const transactions=[...(sales.data?.data??[])].sort((a,b)=>Date.parse(b.DateTime)-Date.parse(a.DateTime));
  const latest=new Map<number,PumpTransactionRecord>();
  let volume=0,amount=0;
  for(const row of transactions){
    if(!latest.has(row.Pump))latest.set(row.Pump,row);
    volume+=Number(row.Volume)||0;
    amount+=Number(row.Amount)||0;
  }
  const total=pumps.length;
  const states=new Map(pumps.map(p=>{
    const phase=resolvePhase(pumpPhase(p),p.number);
    const state=phase==='Offline'?'offline':phase==='Closed'?'idle':phase==='Unknown'?'unknown':p.status;
    return [p.number,state];
  }));
  const known=pumps.filter(p=>states.get(p.number)!=='unknown');
  const offline=known.filter(p=>states.get(p.number)==='offline');
  const active=known.filter(p=>states.get(p.number)==='fueling');
  const idle=known.filter(p=>states.get(p.number)==='idle').length;
  const faults=known.filter(p=>states.get(p.number)==='error').length;
  const online=known.length-offline.length-faults;
  const percent=(n:number)=>total?Number((100*n/total).toFixed(1))+'%':'-';
  const breakdown=[
    {label:'Online',n:online,color:'#06d82e'},
    {label:'Dispensing',n:active.length,color:'#a100d6'},
    {label:'Idle',n:idle,color:'#ff9800'},
    {label:'Offline',n:offline.length,color:'#acb5c9'},
    {label:'Fault',n:faults,color:'#ef4141'},
    {label:'Unknown',n:total-known.length,color:'#d6dce9'},
  ];
  let start=0;
  // Dispensing and idle are included in the online total. Count each pump once in the ring.
  const slices=breakdown.map(b=>b.label==='Online'?{...b,n:online-active.length-idle}:b).filter(b=>b.n>0);
  const stops=slices.map(b=>{
    const from=start;
    start+=360*b.n/total;
    const gap=slices.length>1?Math.min(1.2,(start-from)/5):0;
    return 'var(--ps-card) '+from+'deg '+(from+gap)+'deg,'+b.color+' '+(from+gap)+'deg '+start+'deg';
  });
  const grades=[...new Set(pumps.flatMap(p=>p.nozzles.map(n=>n.fuelType)).filter(Boolean))]
  const list=pumps.filter(p=>(!status||states.get(p.number)===status)&&
    (!grade||p.nozzles.some(n=>n.fuelType===grade))&&
    ['Pump '+p.number,p.currentTransaction?.attendant,...p.nozzles.map(n=>n.fuelType)].some(v=>v?.toLowerCase().includes(search.trim().toLowerCase())))
  // Keep the grid to two rows, including when the navigation sidebar is toggled.
  const rowView=compact && width>=690;
  const columns=compact || width<470 ? 1 : width<690 ? 2 : width<1040 || list.length<=6 ? 3 : 4;
  const pageSize=rowView ? (height>=720?8:6) : columns*2;
  const pages=Math.max(1,Math.ceil(list.length/pageSize));
  const current=Math.min(page,pages);
  const rows=[
    ...(today===day?active.map(p=>({time:p.currentTransaction?.startTime,pump:p.number,fuel:p.currentTransaction?.fuelType,
      volume:p.currentTransaction?.volume,amount:p.currentTransaction?.amount,user:p.currentTransaction?.attendant,active:true})):[]),
    ...transactions.slice(0,4).map(t=>({time:t.DateTime,pump:t.Pump,fuel:t.FuelGradeName,volume:t.Volume,amount:t.Amount,user:t.AttendantName,active:false})),
  ].slice(0,4);
  const report=(path:string)=>navigate(path+'?day='+day);
  const busy=live.isFetching||sales.isFetching;
  const startIndex=(current-1)*pageSize;
  const transactionsTitle=today===day?'Latest Transactions (Today)':'Transactions · '+day;
  return <div className="ps-page" ref={ref}>
    <header className="ps-heading">
      <div><b><IconBuildingStore/>{stationName||uiText('common.station')}<IconChevronRight/>{uiText('nav.fuelManagement')}</b><h1>{uiText('monitoring.pumpStatus')}</h1><span>{uiText('ui.Monitor_live_fueling_pump_availability_and_sales')}</span></div>
      <div className="ps-actions">
        <DatePickerInput aria-label={uiText('ui.Report_date')} leftSection={<IconCalendar/>} rightSection={<IconChevronDown/>}
          value={new Date(day+'T12:00:00')} maxDate={new Date()} valueFormat={today===day?'[Today,] DD MMM YYYY':'ddd, DD MMM YYYY'}
          onChange={value=>{if(value)setDay(typeof value==='string'?value.slice(0,10):getLocalDayKey(new Date(value)));}}/>
        <button onClick={()=>report(paths.reportPumpPerformance)}><IconChartBar/>{uiText('ui.Pump_Report')}</button>
        <button className="ps-refresh" disabled={busy} onClick={()=>{void live.refetch();void sales.refetch();}}><IconRefresh/>{uiText('common.refresh')}</button>
        <Menu position="bottom-end" shadow="md">
          <Menu.Target><button className="ps-more">{uiText('ui.More_Actions')}<IconChevronDown/></button></Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={()=>report(paths.reportPumpTransactions)}>{uiText('ui.Pump_transactions')}</Menu.Item>
            <Menu.Item onClick={()=>report(paths.reportPumpTotalizers)}>{uiText('ui.Pump_totalizers')}</Menu.Item>
            <Menu.Item onClick={()=>report(paths.reportPumpDowntime)}>{uiText('ui.Pump_downtime')}</Menu.Item>
            <Menu.Item disabled={!can('pumps.configure')||!can('settings.stations')} onClick={()=>navigate(paths.settings+'?tab=pumps-config')}>{uiText('ui.Pump_configuration')}</Menu.Item>
            <Menu.Item disabled={!can('forecourt.controls')} onClick={()=>navigate(paths.forecourtUnitMaster)}>{uiText('ui.Forecourt_controls')}</Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </div>
    </header>
    <div className="ps-metrics">
      <Metric icon={IconGasStation} color={pink} label={uiText('ui.Total_Pumps')} value={countsReady?total:'-'}/>
      <Metric icon={IconCircleCheck} color={green} label={uiText('ui.Online')} value={countsReady?online:'-'}/>
      <Metric icon={IconPlayerPlay} color={purple} label={uiText('ui.Dispensing')} value={countsReady?active.length:'-'}/>
      <Metric icon={IconPlayerPause} color={gray} label={uiText('pumps.status.offline')} value={countsReady?offline.length:'-'}/>
      <Metric icon={IconClock} color={orange} label={uiText('pumps.status.idle')} value={countsReady?idle:'-'}/>
      <Metric icon={IconGasStation} color={purple} label={uiText('ui.Total_Dispensed')} value={sales.data?formatVolume(volume):'-'}/>
      <Metric icon={IconCoins} color={green} label={uiText('monitoring.totalSales')} value={sales.data?formatMoney(amount):'-'}/>
    </div>
    {(live.isError||sales.isError)&&<Alert color="orange">{live.isError&&uiText('ui.Pump_status_unavailable') + ' '}{sales.isError&&uiText('ui.Transaction_history_unavailable') + ' '}{uiText('ui.Use_Refresh_to_retry')}</Alert>}
    <div className="ps-panel ps-board">
     <div className="ps-toolbar">
     <nav aria-label={uiText('ui.Pump_status_filters')}>{[['','All Pumps'],['fueling','Dispensing'],['idle','Idle'],['offline','Offline'],['error','Fault'],['unknown','Unknown']].map(([value,title])=>
       <button key={value} aria-pressed={value===status} onClick={()=>filter(value)}>{uiLabel(title)}</button>)}</nav>
     <div className="ps-filters">
      <label><IconSearch/><input aria-label={uiText('ui.Search_pumps')} type="search" placeholder={uiText('ui.Pump_attendant_or_fuel')} value={search} onChange={e=>{find(e.target.value);setPage(1)}}/></label>
      <select aria-label={uiText('ui.Fuel_grade')} value={grade} onChange={e=>{choose(e.target.value);setPage(1)}}><option value="">{uiText('ui.All_fuel_grades')}</option>{grades.map(g=><option key={g}>{g}</option>)}</select>
      <div>{[IconLayoutGrid,IconList].map((I,i)=><button key={i} aria-label={i?uiText('ui.List_view'):uiText('ui.Grid_view')} aria-pressed={compact===!!i} onClick={()=>{view(!!i);setPage(1)}}><I/></button>)}</div>
     </div>
     </div>
    {live.isLoading?uiText('ui.Loading_pumps'):!list.length?<div className="ps-panel">{live.isError?uiText('ui.Pump_status_unavailable'):uiText('ui.No_matching_pumps_2')}</div>:
      <div className={rowView?'ps-grid ps-row-view':'ps-grid'} style={{gridTemplateColumns:`repeat(${columns}, minmax(0, 1fr))`}}>{list.slice(startIndex,startIndex+pageSize).map(p=>
        <PumpCard key={p.number} pump={p} today={day===today} lastTransaction={latest.get(p.number)}/>)}</div>}
    {pages>1&&<div className="ps-pages">
      <span>{uiText('ui.Showing') + ' '}{startIndex+1} – {Math.min(startIndex+pageSize,list.length)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{list.length}{' ' + uiText('pumps.pumps')}</span>
      <Pagination size="sm" color="pink" total={pages} value={current} onChange={setPage}/>
    </div>}
    </div>
    <div className="ps-bottom">
      <div className="ps-panel">
        <button className="ps-detail" onClick={()=>setDetail('transactions')} aria-haspopup="dialog">
          <IconBroadcast/><strong>{transactionsTitle}</strong>
          {sales.data&&<span>{transactions.length}{' ' + uiText('ui.sales') + ' '}{formatMoney(amount)}</span>}
          <IconChevronRight/>
        </button>
        <button className="ps-link" onClick={()=>report(paths.reportPumpTransactions)}>{uiText('dashboard.viewAll') + ' '}<IconArrowRight/></button>
      </div>
      <div className="ps-panel">
        <button className="ps-detail" onClick={()=>setDetail('availability')} aria-haspopup="dialog">
          <IconChartBar/><strong>{uiText('ui.Pump_Availability')}</strong>
          {countsReady&&<span>{percent(online)}{' ' + uiText('ui.online')}{online}/{total})</span>}
          <IconChevronRight/>
        </button>
      </div>
    </div>
    <Modal opened={detail==='transactions'} onClose={()=>setDetail(null)} title={transactionsTitle} size="xl" centered>
      <div className="ps-report">
        <div className="ps-scroll"><table>
          <thead><tr>{['Time','Pump','Fuel Grade','Litres','Amount','Attendant','Status'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r,i)=><tr key={i}><td><PumpTime value={r.time}/></td><td>{r.pump}</td><td><Grade name={r.fuel||''}/></td>
            <td>{r.volume==null?'-':formatVolume(r.volume)}</td><td>{r.amount==null?'-':formatMoney(r.amount)}</td>
            <td>{r.user||'-'}</td><td><span className="ps-grade" style={{color:r.active?purple:green}}>{r.active?uiText('ui.Dispensing'):uiText('ui.Completed')}</span></td></tr>)}</tbody>
        </table></div>
        {!rows.length&&<p>{sales.isLoading?uiText('ui.Loading_transactions'):sales.isError?uiText('ui.Sales_unavailable'):uiText('ui.No_transactions_for_this_date')}</p>}
        <button className="ps-link" onClick={()=>report(paths.reportPumpTransactions)}>{uiText('dashboard.viewAll') + ' '}<IconArrowRight/></button>
      </div>
    </Modal>
    <Modal opened={detail==='availability'} onClose={()=>setDetail(null)} title={uiText('ui.Pump_Availability')} size="lg" centered>
      <div className="ps-report">
        <div className="ps-availability">
          <div className="ps-ring" role="img" aria-label={countsReady?online+' of '+total+' pumps online, including '+active.length+' dispensing and '+idle+' idle':uiText('ui.Awaiting_pump_configuration')} style={{background:stops.length?'conic-gradient('+stops.join(',')+')':'#edf0f6'}}>
            <div><strong>{percent(online)}</strong><span>{uiText('ui.Online')}</span><span>{countsReady?'('+online+'/'+total+')':'-'}</span></div>
          </div>
          <div className="ps-legend">{breakdown.map((b,i)=>i>3&&!b.n?null:
            <div key={b.label}><i style={{background:b.color}}/>{uiLabel(b.label)}<b>{countsReady?b.n:'-'}</b><span>{percent(b.n)}</span></div>)}</div>
        </div>
      </div>
    </Modal>
  </div>;
}
