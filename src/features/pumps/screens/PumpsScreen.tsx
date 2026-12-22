import { useAccess } from '@/features/access/useAccess';
import { useMonitoredPumps } from '../api/useMonitoredPumps';
import { useState } from 'react';
import { useNavigate,useSearchParams } from 'react-router-dom';
import { Alert, Menu, Pagination } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { IconArrowRight,IconCalendar,IconChartBar,IconChevronDown,IconCircleCheck,IconClock,IconCoins,IconGasStation,IconPlayerPause,IconPlayerPlay,IconBroadcast,IconRefresh } from '@tabler/icons-react';
import type { TablerIcon } from '@tabler/icons-react';
import { useDashboardPumpPerformance,getLocalDayKey } from '@/features/dashboard/api/dashboard.hooks';
import type { PumpTransactionRecord } from '@/features/dashboard/api/dashboard.types';
import { formatMoney,formatVolume } from '@/lib/utils/money';
import { paths } from '@/routes/paths';
import { PumpCard,Grade,PumpTime } from '../components/PumpCard';
import { CollapsibleSection } from '@/components/common/CollapsibleSection';
import './pumpStatus.css';

function Metric({icon:Icon,color,label,value}:{icon:TablerIcon;color:string;label:string;value:string|number}){
  return <div className="ps-panel ps-metric"><span style={{color}}><Icon/></span><div><strong>{value}</strong>{label}</div></div>;
}
const pink='#e80062',green='#00ae24',purple='#9200cb',orange='#ff8200',gray='#939db4';

export function PumpsScreen(){
  const {can}=useAccess();
  const navigate=useNavigate();
  const [params,setParams]=useSearchParams();
  const offlineOnly=params.get('status')==='offline';
  const today=getLocalDayKey(new Date());
  const [day,setDay]=useState(today);
  const [page,setPage]=useState(1);
  const {live,pumps}=useMonitoredPumps();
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
  const known=pumps.filter(p=>!p.statusUnknown);
  const offline=known.filter(p=>p.status==='offline');
  const active=known.filter(p=>p.status==='fueling');
  const idle=known.filter(p=>p.status==='idle').length;
  const faults=known.filter(p=>p.status==='error').length;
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
  const list=offlineOnly?offline:pumps;
  const pages=Math.max(1,Math.ceil(list.length/8));
  const current=Math.min(page,pages);
  const rows=[
    ...(today===day?active.map(p=>({time:p.currentTransaction?.startTime,pump:p.number,fuel:p.currentTransaction?.fuelType,
      volume:p.currentTransaction?.volume,amount:p.currentTransaction?.amount,user:p.currentTransaction?.attendant,active:true})):[]),
    ...transactions.slice(0,4).map(t=>({time:t.DateTime,pump:t.Pump,fuel:t.FuelGradeName,volume:t.Volume,amount:t.Amount,user:t.AttendantName,active:false})),
  ].slice(0,4);
  const report=(path:string)=>navigate(path+'?day='+day);
  const busy=live.isFetching||sales.isFetching;
  return <div className="ps-page">
    <header className="ps-heading">
      <div><h1>Pump Status</h1>Real-time pump operation, fueling activity and sales performance</div>
      <div className="ps-actions">
        <DatePickerInput aria-label="Report date" leftSection={<IconCalendar/>} rightSection={<IconChevronDown/>}
          value={new Date(day+'T12:00:00')} maxDate={new Date()} valueFormat={today===day?'[Today,] DD MMM YYYY':'ddd, DD MMM YYYY'}
          onChange={value=>{if(value)setDay(typeof value==='string'?value.slice(0,10):getLocalDayKey(new Date(value)));}}/>
        <button onClick={()=>report(paths.reportPumpPerformance)}><IconChartBar/>Pump Report</button>
        <button className="ps-refresh" disabled={busy} onClick={()=>{void live.refetch();void sales.refetch();}}><IconRefresh/>Refresh</button>
        <Menu position="bottom-end" shadow="md">
          <Menu.Target><button className="ps-more">More Actions<IconChevronDown/></button></Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={()=>report(paths.reportPumpTransactions)}>Pump transactions</Menu.Item>
            <Menu.Item onClick={()=>report(paths.reportPumpTotalizers)}>Pump totalizers</Menu.Item>
            <Menu.Item onClick={()=>report(paths.reportPumpDowntime)}>Pump downtime</Menu.Item>
            <Menu.Item disabled={!can('pumps.configure')||!can('settings.stations')} onClick={()=>navigate(paths.settings+'?tab=pumps-config')}>Pump configuration</Menu.Item>
            <Menu.Item disabled={!can('forecourt.controls')} onClick={()=>navigate(paths.forecourtUnitMaster)}>Forecourt controls</Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </div>
    </header>
    <div className="ps-metrics">
      <Metric icon={IconGasStation} color={pink} label="Total Pumps" value={countsReady?total:'-'}/>
      <Metric icon={IconCircleCheck} color={green} label="Online" value={countsReady?online:'-'}/>
      <Metric icon={IconPlayerPlay} color={purple} label="Dispensing" value={countsReady?active.length:'-'}/>
      <Metric icon={IconPlayerPause} color={gray} label="Offline" value={countsReady?offline.length:'-'}/>
      <Metric icon={IconClock} color={orange} label="Idle" value={countsReady?idle:'-'}/>
      <Metric icon={IconGasStation} color={purple} label="Total Dispensed" value={sales.data?formatVolume(volume):'-'}/>
      <Metric icon={IconCoins} color={green} label="Total Sales" value={sales.data?formatMoney(amount):'-'}/>
    </div>
    {(live.isError||sales.isError)&&<Alert color="orange">{live.isError&&'Pump status unavailable. '}{sales.isError&&'Transaction history unavailable. '}Use Refresh to retry.</Alert>}
    {offlineOnly&&<button className="ps-link" onClick={()=>{setParams({});setPage(1);}}>Showing offline pumps · Show all</button>}
    {live.isLoading?'Loading pumps…':!list.length&&!live.isError?<div className="ps-panel">{offlineOnly?'No confirmed offline pumps.':'No pumps available.'}</div>:
      <div className="ps-grid">{list.slice((current-1)*8,current*8).map(p=>
        <PumpCard key={p.number} pump={p} today={day===today} lastTransaction={latest.get(p.number)}/>)}</div>}
    {pages>1&&<Pagination size="sm" color="pink" total={pages} value={current} onChange={setPage}/>}
    <div className="ps-bottom">
      <CollapsibleSection id="pumps-transactions" className="ps-panel" icon={IconBroadcast}
        title={today===day?'Latest Transactions (Today)':'Transactions · '+day}
        summary={sales.data?transactions.length+' sales · '+formatMoney(amount):undefined}
        actions={<button className="ps-link" onClick={()=>report(paths.reportPumpTransactions)}>View All <IconArrowRight/></button>}>
        <div className="ps-scroll"><table>
          <thead><tr>{['Time','Pump','Fuel Grade','Litres','Amount','Attendant','Status'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r,i)=><tr key={i}><td><PumpTime value={r.time}/></td><td>{r.pump}</td><td><Grade name={r.fuel||''}/></td>
            <td>{r.volume==null?'-':formatVolume(r.volume)}</td><td>{r.amount==null?'-':formatMoney(r.amount)}</td>
            <td>{r.user||'-'}</td><td><span className="ps-grade" style={{color:r.active?purple:green}}>{r.active?'Dispensing':'Completed'}</span></td></tr>)}</tbody>
        </table></div>
        {!rows.length&&<p>{sales.isLoading?'Loading transactions…':sales.isError?'Sales unavailable':'No transactions for this date.'}</p>}
      </CollapsibleSection>
      <CollapsibleSection id="pumps-availability" className="ps-panel" icon={IconChartBar} title="Pump Availability"
        summary={countsReady?percent(online)+' online ('+online+'/'+total+')':undefined}>
        <div className="ps-availability">
          <div className="ps-ring" role="img" aria-label={countsReady?online+' of '+total+' pumps online, including '+active.length+' dispensing and '+idle+' idle':'Awaiting pump configuration'} style={{background:stops.length?'conic-gradient('+stops.join(',')+')':'#edf0f6'}}>
            <div><strong>{percent(online)}</strong><span>Online</span><span>{countsReady?'('+online+'/'+total+')':'-'}</span></div>
          </div>
          <div className="ps-legend">{breakdown.map((b,i)=>i>3&&!b.n?null:
            <div key={b.label}><i style={{background:b.color}}/>{b.label}<b>{countsReady?b.n:'-'}</b><span>{percent(b.n)}</span></div>)}</div>
        </div>
      </CollapsibleSection>
    </div>
  </div>;
}
