import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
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
  ['minAmount',`Min. Amount (${stationCurrency.code})`,'100'],['maxAmount',`Max. Amount (${stationCurrency.code})`,'10,000']] as const;
const decimal=(n:number|null)=>n==null?'-':Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const stamp=(value:string)=>catStamp(catTime(value)).replace('T',' ')||'-';
const headers=['Time','Ticket No.','Pump','Nozzle','Fuel Grade','Attendant','Vehicle / Driver','Volume (L)','Unit Price',`Amount (${stationCurrency.code})`,'Payment','Status'];
const fields=(r:LiveRow)=>[stamp(r.time),r.ticket,r.pump,r.nozzle,r.fuel,r.attendant,[r.vehicle,r.driver].filter(Boolean).join(' / '),r.volume,r.price,r.amount,r.payment,r.status];
const ranges=['Today','This Shift','This Week','This Month','Custom Range'];

export function LiveTransactionsScreen(){
  useUiLanguage();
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
    <header><IconBroadcast/><div><Link className="no-print" to={'/reports?library=pumps&day='+period.to.slice(0,10)}>{uiText('ui.Forecourt_Pump_Reports') + ' '}<IconChevronRight/></Link>
      <h1>{uiText('ui.Live_Transactions')}</h1>{uiText('ui.Real_time_fueling_transactions')}</div>
      <div className="lt-actions no-print"><ReportActions title={uiText('ui.Live_transactions')} totals={[gradeSummary]} file={'live-transactions_'+(range===4?custom.from.replace(':','-'):window.from.slice(0,10))+'_'+period.to.replace(':','-')} sheet={sheet} disabled={!rows.length||history.isError}/></div>
    </header>
    <div className="lt-summary">{metrics.map(([label,value,Icon,color],i)=><article key={label} title={i===1||i===2?uiText('ui.Completed_transactions_only'):label}>
      <Icon style={{color}}/><div><strong>{!ready||history.isLoading||history.isError?'-':value}</strong>{label}</div></article>)}</div>
    <form className="lt-panel no-print" onSubmit={e=>{e.preventDefault();if(!invalid){setFilters(draft);setPage(1);}}}>
      <div className="lt-tools"><label className="lt-search"><IconSearch/><input type="search" aria-label={uiText('ui.Search_transactions')} placeholder={uiText('ui.Search_by_Ticket_No_Attendant_Vehicle_Driver_Card_Tag_or_Custome')} value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/><IconBarcode/></label>
        <b>{uiText('ui.Quick_Range')}</b>{ranges.slice(0,4).map((text,i)=><button key={text} type="button" aria-pressed={i===range} onClick={()=>changeRange(i)}>{text}</button>)}
        <TransactionRange opened={picker} today={today} label={range===4?customLabel:range===1&&!shift?uiText('ui.Today'):ranges[range]}
          initial={{from:window.from.slice(0,16),to:window.to.slice(0,16)}} shift={shift?catStamp(catTime(shift.start_datetime)):''}
          loading={shifts.isLoading} onClose={()=>setPicker(false)} onApply={(next,name)=>{
            const quick=ranges.indexOf(name);
            setCustom(next);setCustomLabel(name);changeRange(quick<0?4:quick);setPicker(false);
          }}>
          <button type="button" aria-pressed={range===4} onClick={()=>setPicker(!picker)}><IconCalendar/>{ranges[4]}</button>
        </TransactionRange>
        <button type="button" className="lt-filter-toggle" aria-expanded={showFilters} aria-pressed={activeFilters>0} onClick={()=>setShowFilters(!showFilters)}>
          <IconFilter/>{uiText('ui.Filters')}{activeFilters>0&&' ('+activeFilters+')'}<IconChevronDown className="lt-filter-chevron"/></button></div>
      <Collapse in={showFilters}>
      <div className="lt-options">{choices.slice(0,7).map(choice)}</div>
      <div className="lt-options">{choices.slice(7).map(choice)}{limits.map(([key,label,hint],i)=><label key={key}>{i<2?<IconFilter/>:<IconCoins/>}
        <span>{label}<input type="number" min="0" step="any" placeholder={'e.g. '+hint} value={draft[key]||''} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></span></label>)}
        <button className="lt-primary"><IconFilter/>{uiText('ui.Apply')}</button><button type="button" onClick={reset}><IconRestore/>{uiText('ui.Clear')}</button></div>
      </Collapse>
      {!!invalid&&<small role="alert">{uiText('ui.Minimum_values_must_be_less_than_or_equal_to_maximum_values')}</small>}
    </form>
    {warning&&<Alert color="orange">{warning}</Alert>}
    <GradeTotals summary={gradeSummary}/>
        <section className="lt-panel lt-results">
      <div className="lt-toolbar"><IconListDetails/><div><h2>{stationName||uiText('common.station')}{' ' + uiText('ui.Live_Transactions_2') + ' '}<span>({scope})</span></h2>{rows.length}{' ' + uiText('ui.records')}</div>
        <div className="lt-actions no-print">
          {current&&<Switch labelPosition="left" label={uiText('ui.Auto_Refresh')} color="green" checked={!paused} onChange={e=>setPaused(e.currentTarget.checked?null:source)}/>}
          <span>{!current?uiText('ui.Historical'):paused?uiText('ui.Paused'):uiText('ui.Updates_every_10_seconds')}</span>
          <button onClick={()=>{setPaused(null);void history.refetch();}} disabled={!ready} title={uiText('ui.Refresh_transactions')}><i/>{current&&!paused?uiText('ui.Live_Real_Time'):uiText('common.refresh')}</button>
          <button aria-label={expanded?uiText('ui.Exit_full_screen'):uiText('ui.Full_screen')} onClick={()=>setExpanded(!expanded)}>{expanded?<IconMinimize/>:<IconMaximize/>}</button>
        </div></div>
      <div className="lt-scroll no-print"><table><thead><tr><th>#</th>{headers.map((h,i)=><th key={h}>{i===0?<button aria-label={uiText('ui.Sort_by_time')} onClick={()=>{setAscending(!ascending);setPage(1);}}>{uiText('common.time') + ' '}<IconArrowsSort/></button>:h}</th>)}<th className="no-print">{uiText('settings.attendantsPanel.colActions')}</th></tr></thead>
        <tbody>{rows.slice(offset,offset+size).map((r,i)=><tr key={i}><td>{offset+i+1}</td>{fields(r).map((v,j)=><td key={j}>
          {j===4&&v?<span className={'lt-pill '+(/diesel/i.test(String(v))?'violet':'')}><IconDroplet/>{v}</span>:
          j===11?<span className={'lt-pill '+(r.status==='Dispensing'?'violet':r.status==='Completed'?'':'red')}>{r.status==='Dispensing'?<IconPlayerPlay/>:r.status==='Completed'?<IconCircleCheck/>:<IconX/>}{v}</span>:
          j>=7&&j<=9?decimal(v as number|null):<>{v&&j===5?<IconUser/>:v&&j===6?<IconCar/>:v&&j===10?<IconCreditCard/>:null}{v||'-'}</>}</td>)}
          <td className="no-print"><button aria-label={'Details for '+(r.ticket||'pump '+r.pump)} onClick={()=>setSelected(r)}><IconDotsVertical/></button></td></tr>)}</tbody>
      </table>{!rows.length&&<p>{history.isLoading?uiText('ui.Loading_transactions'):warning?uiText('ui.No_records_available'):uiText('ui.No_transactions_match_this_selection')}</p>}</div>
      <div className="print-only"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r,i)=><tr key={i}>{fields(r).map((v,j)=><td key={j}>{v??'-'}</td>)}</tr>)}</tbody>
      </table></div>
      <footer className="no-print"><span>{uiText('ui.Showing') + ' '}{rows.length?offset+1:0} - {Math.min(offset+size,rows.length)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{rows.length}{' ' + uiText('ui.transactions')}</span>
        <label>{uiText('ui.Rows_per_page') + ' '}<select value={size} onChange={e=>{setSize(Number(e.target.value));setPage(1);}}>{[5,10,20,50,100].map(n=><option key={n}>{n}</option>)}</select></label>
        <Pagination size="sm" color="pink" total={count} value={active} withEdges onChange={setPage}/></footer>
    </section>

    <Modal opened={!!selected} onClose={()=>setSelected(undefined)} title={uiText('ui.Transaction_details')} centered>
      {selected&&<dl className="lt-details">{[...headers,'Customer','Customer Type','Vehicle Type','Ticket Status'].map((name,i)=><div key={name}><dt>{name}</dt><dd>{[...fields(selected),selected.customer,selected.customerType,selected.vehicleType,selected.ticketStatus][i]??'-'}</dd></div>)}</dl>}
    </Modal>
  </div>;
}
