import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
import { useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert,Collapse,Modal,Pagination,Switch } from '@mantine/core';
import { IconChevronDown,IconBroadcast,IconGasStation,IconDroplet,IconCoins,IconPlayerPlay,IconCircleCheck,IconX,IconChevronRight,IconSearch,IconBarcode,IconFilter,IconRestore,IconCreditCard,IconActivity,IconUser,IconUsers,IconReceipt,IconCar,IconListDetails,IconMaximize,IconMinimize,IconDotsVertical,IconArrowsSort,IconCalendar } from '@tabler/icons-react';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useMonitoredPumps } from '@/features/pumps/api/useMonitoredPumps';
import { TransactionRange } from '../components/TransactionRange';
import { formatMoney,formatVolume } from '@/lib/utils/money';
import { getPtsLiveTransactions } from '../api/ptsLiveReports.api';
import { stationShifts } from '../stationShifts';
import { bounds,valid } from '../fuelData';
import { ReportActions } from '../components/FuelReportParts';
import { customWindow,catStamp,catTime,presetDates,liveRows,matches,type Criteria,type LiveRow } from '../liveRows';
import './liveTransactions.css';

const choices=[
  ['pump','Pump','All Pumps',IconGasStation],['nozzle','Nozzle','All Nozzles',IconGasStation],
  ['fuel','Fuel Grade','All Grades',IconDroplet],['attendant','Attendant','All Attendants',IconUser],
  ['payment','Payment','All Payment Types',IconCreditCard],['status','Status','All Statuses',IconActivity],
  ['customerType','Customer Type','All Customers',IconUsers],['vehicleType','Vehicle Type','All Vehicles',IconCar],
  ['driver','Driver','All Drivers',IconUser],['ticketStatus','Ticket Status','All Tickets',IconReceipt],
] as const;
const limits=[['minVolume','Min. Volume (L)','10'],['maxVolume','Max. Volume (L)','100'],
  ['minAmount','Min. Amount (ZMW)','100'],['maxAmount','Max. Amount (ZMW)','10,000']] as const;
const decimal=(n:number|null)=>n==null?'-':Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const stamp=(value:string)=>catStamp(catTime(value)).replace('T',' ')||'-';
const headers=['Time','Ticket No.','Pump','Nozzle','Fuel Grade','Attendant','Vehicle / Driver','Volume (L)','Unit Price','Amount (ZMW)','Payment','Status'];
const fields=(r:LiveRow)=>[stamp(r.time),r.ticket,r.pump,r.nozzle,r.fuel,r.attendant,[r.vehicle,r.driver].filter(Boolean).join(' / '),r.volume,r.price,r.amount,r.payment,r.status];
const ranges=['Today','This Shift','This Week','This Month','Custom Range'];

export function LiveTransactionsScreen(){
  const {stationName,stationId}=useStationConfig();
  const [params]=useSearchParams();
  const today=catStamp(new Date().getTime()).slice(0,10);
  const [picker,setPicker]=useState(false);
  const [customLabel,setCustomLabel]=useState('Custom Range');
  const chosen=params.get('day');
  const initial=chosen&&chosen<=today&&catStamp(catTime(chosen+'T12:00:00')).slice(0,10)===chosen?chosen:today;
  const [range,setRange]=useState(initial===today&&!params.has('from')?0:4);
  const [custom,setCustom]=useState({from:reportStart(params,initial)+'T00:00',to:initial+'T23:59'});
  const [draft,setDraft]=useState<Criteria>({});
  const [filters,setFilters]=useState<Criteria>({});
  const [search,setSearch]=useState('');
  const [ascending,setAscending]=useState(false);
  const [page,setPage]=useState(1);
  const [size,setSize]=useState(10);
  const [expanded,setExpanded]=useState(false);
  const [selected,setSelected]=useState<LiveRow>();
  const [showFilters,setShowFilters]=useState(false);
  const [paused,setPaused]=useState<LiveRow[]|null>(null);
  const {pumps,live}=useMonitoredPumps();
  const shifts=useQuery({queryKey:['live-shift',stationId],enabled:(picker||range===1)&&!!stationId,
    queryFn:()=>stationShifts(stationId!),refetchInterval:paused?false:30000});
  const shift=shifts.data?.find(s=>s.status==='open');
  const period=range===4?custom:presetDates(ranges[range],today);
  const window=range===4?customWindow(custom):bounds(period);
  if(range===1&&shift)window.from=stamp(shift.start_datetime).replace(' ','T');
  const ready=valid(period)&&period.to.slice(0,10)<=today&&(range!==1||!!shift);
  const now=new Date().getTime();
  const current=ready&&catTime(window.from)<=now&&now<=catTime(window.to)+999;
  const history=useQuery({
    queryKey:['live-report',stationId,window.from,window.to],enabled:ready&&!paused,
    queryFn:async()=>{
      const result=await getPtsLiveTransactions(window);
      if(!result.success)throw new Error('Report unavailable');
      return result.transactions;
    },refetchInterval:current&&!paused?10000:false,retry:1,
  });
  const source=paused??(ready?liveRows(history.data??[],current?pumps:[],catTime(window.from),catTime(window.to)+999):[]);
  const rows=source.filter(r=>matches(r,filters,search)).sort((a,b)=>((catTime(a.time)||Infinity)-(catTime(b.time)||Infinity))*(ascending?1:-1));
  const completed=rows.filter(r=>r.status==='Completed');
  const metrics=[
    ['Transactions',rows.length,IconGasStation,'#ee0060'],
    ['Total Volume',formatVolume(completed.reduce((s,r)=>s+Number(r.volume||0),0)),IconDroplet,'#00a926'],
    ['Total Sales',formatMoney(completed.reduce((s,r)=>s+Number(r.amount||0),0)),IconCoins,'#ff8500'],
    ['Dispensing',rows.filter(r=>r.status==='Dispensing').length,IconPlayerPlay,'#8c00da'],
    ['Completed',completed.length,IconCircleCheck,'#00ab22'],
    ['Voided / Cancelled',rows.filter(r=>r.status==='Voided / Cancelled').length,IconX,'#f62331'],
  ] as const;
  const gradeSummary=gradeTotals(completed.map(r=>({fuel_grade:r.fuel,volume:r.volume,amount:r.amount})),'Completed sales by grade');
  const count=Math.max(1,Math.ceil(rows.length/size));
  const active=Math.min(count,page);
  const offset=(active-1)*size;
  const scope=range===4?period.from.replace('T',' ')+' - '+period.to.replace('T',' '):ranges[range];
  const sheet={headers:['Station','Period',...headers,'Customer','Customer Type','Vehicle Type','Ticket Status'],rows:rows.map(r=>[stationName||'',window.from+' to '+window.to,...fields(r),r.customer,r.customerType,r.vehicleType,r.ticketStatus])};
  const invalid=(draft.minVolume&&draft.maxVolume&&+draft.minVolume>+draft.maxVolume)||(draft.minAmount&&draft.maxAmount&&+draft.minAmount>+draft.maxAmount);
  const activeFilters=Object.values(filters).filter(Boolean).length;
  function reset(){setFilters({});setDraft({});setSearch('');setPage(1);}
  function changeRange(i:number){setRange(i);setPaused(null);setPage(1);}
  function choice([key,label,all,Icon]:typeof choices[number]){
    const values=[...new Set(source.map(r=>r[key]).concat(draft[key]||'').filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
    return <label key={key}><Icon/><span>{label}<select value={draft[key]||''} onChange={e=>setDraft({...draft,[key]:e.target.value})}>
      <option value="">{all}</option>{values.map(v=><option key={v}>{v}</option>)}</select></span></label>;
  }
  const warning=range===1&&!shift?(shifts.isLoading?'Checking current shift…':shifts.isError?'Shift history unavailable.':'No open shift found.'):
    !ready?'Choose a start date and time no later than the end. Both dates must be today or earlier.':history.isError?'Transaction history unavailable. Totals may be incomplete.':
    current&&live.isError?'Live pump readings unavailable. Showing reported transactions.':'';
  return <div className={'lt-page'+(expanded?' lt-expanded':'')} id="report-content" onKeyDown={e=>{if(e.key==='Escape')setExpanded(false);}}>
    <header><IconBroadcast/><div><Link className="no-print" to={'/reports?library=pumps&day='+period.to.slice(0,10)}>Forecourt &amp; Pump Reports <IconChevronRight/></Link>
      <h1>Live Transactions</h1>Real-time fueling transactions</div>
      <div className="lt-actions no-print"><ReportActions title="Live transactions" totals={[gradeSummary]} file={'live-transactions_'+(range===4?custom.from.replace(':','-'):window.from.slice(0,10))+'_'+period.to.replace(':','-')} sheet={sheet} disabled={!rows.length||history.isError}/></div>
    </header>
    <div className="lt-summary">{metrics.map(([label,value,Icon,color],i)=><article key={label} title={i===1||i===2?'Completed transactions only':label}>
      <Icon style={{color}}/><div><strong>{!ready||history.isLoading||history.isError?'-':value}</strong>{label}</div></article>)}</div>
    <form className="lt-panel no-print" onSubmit={e=>{e.preventDefault();if(!invalid){setFilters(draft);setPage(1);}}}>
      <div className="lt-tools"><label className="lt-search"><IconSearch/><input type="search" aria-label="Search transactions" placeholder="Search by Ticket No., Attendant, Vehicle, Driver, Card/Tag, or Customer…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/><IconBarcode/></label>
        <b>Quick Range</b>{ranges.map((text,i)=><button key={text} type="button" aria-pressed={i===range} onClick={()=>i===4?setPicker(true):changeRange(i)}>{i===4&&<IconCalendar/>}{text}</button>)}
        <button type="button" className="lt-filter-toggle" aria-expanded={showFilters} aria-pressed={activeFilters>0} onClick={()=>setShowFilters(!showFilters)}>
          <IconFilter/>Filters{activeFilters>0&&' ('+activeFilters+')'}<IconChevronDown className="lt-filter-chevron"/></button></div>
      <Collapse in={showFilters}>
      <div className="lt-options">{choices.slice(0,7).map(choice)}</div>
      <div className="lt-options">{choices.slice(7).map(choice)}{limits.map(([key,label,hint],i)=><label key={key}>{i<2?<IconFilter/>:<IconCoins/>}
        <span>{label}<input type="number" min="0" step="any" placeholder={'e.g. '+hint} value={draft[key]||''} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></span></label>)}
        <button className="lt-primary"><IconFilter/>Apply</button><button type="button" onClick={reset}><IconRestore/>Clear</button></div>
      </Collapse>
      {!!invalid&&<small role="alert">Minimum values must be less than or equal to maximum values.</small>}
    </form>
    {warning&&<Alert color="orange">{warning}</Alert>}
    <GradeTotals summary={gradeSummary}/>
        <section className="lt-panel lt-results">
      <div className="lt-toolbar"><IconListDetails/><div><h2>{stationName||'Station'} - Live Transactions <span>({scope})</span></h2>{rows.length} records</div>
        <div className="lt-actions no-print">
          {current&&<Switch labelPosition="left" label="Auto Refresh" color="green" checked={!paused} onChange={e=>setPaused(e.currentTarget.checked?null:source)}/>}
          <span>{!current?'Historical':paused?'Paused':'Updates every 10 seconds'}</span>
          <button onClick={()=>{setPaused(null);void history.refetch();}} disabled={!ready} title="Refresh transactions"><i/>{current&&!paused?'Live (Real-Time)':'Refresh'}</button>
          <button aria-label={expanded?'Exit full screen':'Full screen'} onClick={()=>setExpanded(!expanded)}>{expanded?<IconMinimize/>:<IconMaximize/>}</button>
        </div></div>
      <div className="lt-scroll no-print"><table><thead><tr><th>#</th>{headers.map((h,i)=><th key={h}>{i===0?<button aria-label="Sort by time" onClick={()=>{setAscending(!ascending);setPage(1);}}>Time <IconArrowsSort/></button>:h}</th>)}<th className="no-print">Actions</th></tr></thead>
        <tbody>{rows.slice(offset,offset+size).map((r,i)=><tr key={i}><td>{offset+i+1}</td>{fields(r).map((v,j)=><td key={j}>
          {j===4&&v?<span className={'lt-pill '+(/diesel/i.test(String(v))?'violet':'')}><IconDroplet/>{v}</span>:
          j===11?<span className={'lt-pill '+(r.status==='Dispensing'?'violet':r.status==='Completed'?'':'red')}>{r.status==='Dispensing'?<IconPlayerPlay/>:r.status==='Completed'?<IconCircleCheck/>:<IconX/>}{v}</span>:
          j>=7&&j<=9?decimal(v as number|null):<>{v&&j===5?<IconUser/>:v&&j===6?<IconCar/>:v&&j===10?<IconCreditCard/>:null}{v||'-'}</>}</td>)}
          <td className="no-print"><button aria-label={'Details for '+(r.ticket||'pump '+r.pump)} onClick={()=>setSelected(r)}><IconDotsVertical/></button></td></tr>)}</tbody>
      </table>{!rows.length&&<p>{history.isLoading?'Loading transactions…':warning?'No records available.':'No transactions match this selection.'}</p>}</div>
      <div className="print-only"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r,i)=><tr key={i}>{fields(r).map((v,j)=><td key={j}>{v??'-'}</td>)}</tr>)}</tbody>
      </table></div>
      <footer className="no-print"><span>Showing {rows.length?offset+1:0} - {Math.min(offset+size,rows.length)} of {rows.length} transactions</span>
        <label>Rows per page <select value={size} onChange={e=>{setSize(Number(e.target.value));setPage(1);}}>{[5,10,20,50,100].map(n=><option key={n}>{n}</option>)}</select></label>
        <Pagination size="sm" color="pink" total={count} value={active} withEdges onChange={setPage}/></footer>
    </section>
    {picker&&<TransactionRange today={today} label={range===4?customLabel:range===1&&!shift?'Today':ranges[range]}
      initial={{from:window.from.slice(0,16),to:window.to.slice(0,16)}} shift={shift?catStamp(catTime(shift.start_datetime)):''}
      loading={shifts.isLoading} onClose={()=>setPicker(false)} onApply={(next,name)=>{
        const quick=ranges.indexOf(name);
        setCustom(next);setCustomLabel(name);changeRange(quick<0?4:quick);setPicker(false);
      }}/>}
    <Modal opened={!!selected} onClose={()=>setSelected(undefined)} title="Transaction details" centered>
      {selected&&<dl className="lt-details">{[...headers,'Customer','Customer Type','Vehicle Type','Ticket Status'].map((name,i)=><div key={name}><dt>{name}</dt><dd>{[...fields(selected),selected.customer,selected.customerType,selected.vehicleType,selected.ticketStatus][i]??'-'}</dd></div>)}</dl>}
    </Modal>
  </div>;
}
