import { uiText, useUiLanguage } from '@/lib/i18n';
import {useShiftOpeners} from '../model/useShiftOpeners';
import {Opening,type Openings} from '../../calibration/Opening'
import {shiftLabels} from '../model/shiftLabels';
import {GridActions} from '@/components/common/GridActions';
import {useRfidTags} from '@/features/rfidTags/api/rfidTags.hooks';
import {identifySales,saleTeam} from '../model/saleAttendants';
import {ShiftViews} from '../components/ShiftViews';
import {useZRead} from '../model/zRead';
import {electronicMeters} from '../model/closingReadings';
import {api} from '@/lib/api/client';
import {ShiftHistory} from '../components/ShiftHistory';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useQueries,useQuery} from '@tanstack/react-query';
import {useNavigate} from 'react-router-dom';
import {notifications} from '@mantine/notifications';
import {
  IconCalendarEvent,IconCircleCheck,IconClock,IconUsers,IconUser,IconDatabase,IconGasStation,
  IconPrinter,IconPlus,IconFileDescription,IconFlag,
} from '@tabler/icons-react';
import {useAccess} from '@/features/access/useAccess';
import {stationShifts} from '@/features/reports/stationShifts';
import {getStoredStationId,getStoredUser} from '@/lib/storage/secureStore';
import {defaultCurrency} from '@/config/stationDefaults';
import {paths} from '@/routes/paths';
import {type StationShiftDto} from '../api/stationShifts.api';
import {readSales,stationShiftKeys,useOpenShift,useShiftPtsSales} from '../api/stationShifts.hooks';
import {EndShift} from '../components/Handover';
import './shift-management.css';

const fmt=(n:number)=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const stamp=(time:string|null)=>time?new Date(time).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h12'}):'–';
const message=(e:unknown)=>notifications.show({color:'red',message:e instanceof Error?e.message:uiText('ui.Unable_to_complete_action')});
const colors=['#e4005a','#7137da','#788ca6','#009988','#ec8523','#3381dc'];
function FuelNozzle(){
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 18 13 8l4 4-10 10H3zM12 9l3-3 7-2M17 12l2-3-2-3M9 13l-6 1-1 3 2 2m9-3 2 3 3-3-1-4"/>
  </svg>;
}
const columns=['Shift ID','Started','Ended','Status','Duration','Attendant','Opened by'];
function elapsed(row:StationShiftDto,now:number){
  const minutes=Math.max(0,Math.floor(((row.end_datetime?Date.parse(row.end_datetime):now)-Date.parse(row.start_datetime))/60000));
  return Math.floor(minutes/60)+'h '+minutes%60+'m';
}

function exportCsv(rows:string[][]){
    const escape=(cell:string)=>'"'+cell.replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"';
    const file=new Blob(['\uFEFF'+[columns,...rows].map(row=>row.map(escape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(file);
  link.download='station-shifts.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export function StationShiftsScreen(){
  useUiLanguage();
  const {can}=useAccess();
  const user=getStoredUser();
  const station=user?.stationId||getStoredStationId()||'';
  const navigate=useNavigate();
  const {printZ,isPrinting:printingZ}=useZRead();
  const open=useOpenShift();
  const [starting,setStarting]=useState(false);
  const [ending,setEnding]=useState('');
  const [now,setNow]=useState(Date.now);
  const [ledgerOpen,setLedgerOpen]=useState(false);
  const [firstRow,setFirstRow]=useState(0);
  const [pageSize,setPageSize]=useState(6);
  const grid=useRef<HTMLDivElement>(null);
  const heading=useRef<HTMLDivElement>(null);
  const summary=useRef<HTMLDivElement>(null);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),15000);return ()=>clearInterval(timer)},[]);
  const list=useQuery({queryKey:[...stationShiftKeys.lists(),station,'management'],queryFn:()=>stationShifts(station),enabled:!!station,refetchInterval:30000});
  const shifts=list.data??[];
  const active=shifts.filter(s=>s.status==='open');
  const current=active[0];
  useEffect(()=>{setFirstRow(0);setNow(Date.now())},[current?.id]);
  const today=new Date(now).toDateString();
  const closed=shifts.filter(s=>s.end_datetime&&new Date(s.end_datetime).toDateString()===today).length;
  const sales=useShiftPtsSales(current?.id,current?.start_datetime);
  useLayoutEffect(()=>{
    const table=grid.current;
    if(!table)return;
    const fit=()=>{
      const body=table.querySelector('tbody');
      if(!body)return;
      const remaining=window.innerHeight-body.getBoundingClientRect().top-window.scrollY-8;
      const row=Number.parseFloat(getComputedStyle(table).getPropertyValue('--shift-row-height'));
      // Reserve space for the full-width station when at least two rows still fit.
      const artHeight=Math.min(table.clientWidth*0.29,Math.max(0,remaining-2*row-42));
      const available=remaining-artHeight;
      const pager=shifts.length*row>available?42:0;
      setPageSize(Math.max(1,Math.min(6,Math.floor((available-pager)/row))));
    };
    fit();
    const observer=new ResizeObserver(fit);
    for(const el of [heading.current,summary.current,table])if(el)observer.observe(el);
    window.addEventListener('resize',fit);
    return ()=>{observer.disconnect();window.removeEventListener('resize',fit)};
  },[shifts.length,sales.isError]);
  const page=Math.min(Math.floor(firstRow/pageSize),Math.max(0,Math.ceil(shifts.length/pageSize)-1));
  const start=page*pageSize;
  const visible=shifts.slice(start,start+pageSize);
  const ids=[...new Set([...active,...visible].map(s=>s.id))];
  const tags=useRfidTags();
  const teams=useQueries({queries:ids.map(id=>{
    const opened=active.find(s=>s.id===id)?.start_datetime;
    return {queryKey:[...stationShiftKeys.ptsSales(id),opened],queryFn:()=>readSales(id,opened),
      select:(data:Awaited<ReturnType<typeof readSales>>)=>saleTeam(identifySales(data.transactions,tags.data??[]),id),
      staleTime:opened?30000:300000,retry:false};
  })});
  const team=(id:string)=>teams[ids.indexOf(id)];
  const attendants=new Set(active.flatMap(s=>team(s.id)?.data?.map(a=>a.attendant_id||a.full_name)??[]));
  const ready=!!station&&!!list.data;
  const label=shiftLabels(shifts);
  const openedBy=useShiftOpeners(visible);
  const rows=visible.map(s=>{
    const people=team(s.id);
    const names=[...new Set(people?.data?.map(a=>a.full_name).filter(Boolean))].join(', ');
    return [label(s.id),stamp(s.start_datetime),stamp(s.end_datetime),s.status.toUpperCase(),elapsed(s,now),names||(people?.isLoading?'…':people?.isError?'Unavailable':'–'),openedBy(s)];
  });
  const totals=new Map<string,number>();
  const gradeAmount=new Map<string,number>();
  let amount=0;
  for(const sale of sales.data?.transactions??[]){
    const name=(sale.FuelGradeName||sale.fuel_grade||'Other').trim();
    const label=name.charAt(0).toUpperCase()+name.slice(1).toLowerCase();
    totals.set(label,(totals.get(label)??0)+Number(sale.Volume??sale.volume??0));
    const value=Number(sale.Amount??sale.amount??0);
    gradeAmount.set(label,(gradeAmount.get(label)??0)+value);
    amount+=value;
  }
  const standard=['Petrol','Diesel','Kerosene'];
  const grades=totals.size?[...new Set([...standard.filter(n=>totals.has(n)),...totals.keys()])]:standard;
  const litres=[...totals.values()].reduce((a,b)=>a+b,0);
  let angle=0;
  const fuels=grades.map((name,i)=>{
    const value=totals.get(name)??0;
    const share=litres?100*value/litres:0;
    const from=angle;
    angle+=share;
    const color=colors[(standard.includes(name)?standard.indexOf(name):i+3)%colors.length];
    return {name,value,share,color,arc:color+' '+from+'% '+Math.max(from,angle-.55)+'%, white '+Math.max(from,angle-.55)+'% '+angle+'%'};
  });
  const missing=!ready||!!current&&!sales.data;
  const metrics=[
    {icon:IconCalendarEvent,label:'Open Shifts',value:active.length},
    {icon:IconCircleCheck,label:'Closed Shifts (Today)',value:closed},
    {icon:IconClock,label:'Current Shift Duration',value:current?elapsed(current,now):'–'},
    {icon:IconUsers,label:'Active Attendants',value:active.some(s=>!team(s.id)?.data)?'–':attendants.size},
  ];
  const [opening,showOpening]=useState(false)
  async function startShift(readings:Openings){
    if(!user?.companyId||!station||starting||current)return;
    setStarting(true);
    try{
      // Sample before opening so the first sale cannot enter the baseline.
      const meters=await api.get<unknown>('/pts/pumps',{signal:AbortSignal.timeout(10000)})
        .then(electronicMeters).catch(()=>undefined);
      const opened=await open.mutateAsync({company_id:user.companyId,station_id:station});
      showOpening(false)
      try{
        // The server has its own meters. These fill in for an older server.
        await api.post('/handover/opening',{id:opened.id,readings,totals:Object.fromEntries(meters?.values??[])});
      }catch{
        notifications.show({color:'orange',message:uiText('ui.Shift_is_open_Opening_readings_could_not_be_confirmed_Check_tank')});
      }
      await list.refetch();
      setFirstRow(0);
      notifications.show({color:'green',message:uiText('ui.Shift_opened')});
    }catch(e){message(e)}finally{setStarting(false)}
  }
  return <section className="sm-page" id="shift-management">
    {opening&&<Opening close={()=>showOpening(false)} start={startShift} busy={starting}/>}
    <ShiftViews/>
    <div className="sm-heading" ref={heading}>
      <div className="sm-title"><span><IconCalendarEvent/></span><div><h1>{uiText('nav.stationShifts')}</h1>{uiText('ui.Create_monitor_and_close_station_shifts')}</div></div>
      <div className="sm-tools no-print">
        {current&&<button onClick={()=>navigate(paths.shiftXRead(current.id))}>{uiText('stationShifts.xRead')}</button>}
        {can('shifts.reconcile')&&<button onClick={()=>setLedgerOpen(true)}>{uiText('ui.Reconciliation')}</button>}
        <GridActions title={uiText('nav.stationShifts')} file="station-shifts" scope={'Rows '+(start+1)+' to '+(start+rows.length)+' of '+shifts.length}
          disabled={!rows.length||visible.some(s=>team(s.id)?.isLoading)} csv={()=>exportCsv(rows)}
          data={{headers:columns,rows,name:'Shift history',sections:current&&!missing?[{
            name:'Open shift since '+stamp(current.start_datetime),headers:['Fuel grade','Litres', 'Sales ('+defaultCurrency.code+')'],
            rows:[...fuels.map(f=>[f.name,f.value,gradeAmount.get(f.name)??0]),['Grand total',litres,amount]]
          }]:[]}}/>
        {current?can('shifts.close')&&<button className="sm-end" onClick={()=>setEnding(current.id)}><IconPlus/>{uiText('shifts.endShift')}</button>:
          can('shifts.open')&&<button className="sm-end" disabled={!ready||starting||open.isPending} onClick={()=>showOpening(true)}><IconPlus/>{uiText('stationShifts.openShift')}</button>}
      </div>
    </div>
    <div className="sm-panel">
      <div ref={summary}>
      <div className="sm-kpis">{metrics.map(({icon:Icon,label,value})=><article key={label}><span><Icon/></span><div>{label}<strong>{ready?value:'–'}</strong></div></article>)}</div>
      <div className="sm-middle">
        <div className="sm-sales"><div><IconDatabase/>{uiText('ui.Total_Sales_Shift')}</div><strong>{missing?'–':defaultCurrency.code+' '+fmt(amount)}</strong><i/></div>
        <div className="sm-breakdown">
          <div className="sm-products"><b><IconGasStation/>{uiText('ui.Fuel_Sold_Litres')}</b>
            <div>{fuels.map(f=><article key={f.name} style={{'--grade':f.color} as React.CSSProperties}>
              <b><FuelNozzle/>{f.name}</b><strong>{missing?'–':fmt(f.value)+' L'}</strong>
              <div><span><i style={{width:f.share+'%'}}/></span>{missing?'–':f.share.toFixed(1)+'%'}</div>
            </article>)}</div>
          </div>
          <div className="sm-ring" style={{background:litres?'conic-gradient('+fuels.filter(f=>f.share>0).map(f=>f.arc).join(',')+')':'#e7ebf3'}}>
            <div><b>{missing?'–':fmt(litres)+' L'}</b>{uiText('pos.quickClearPopup.totalLitres')}</div>
          </div>
          <div className="sm-legend">{fuels.map(f=><div key={f.name}><i style={{background:f.color}}/>{f.name}<b>{missing?'–':fmt(f.value)+' L ('+f.share.toFixed(1)+'%)'}</b></div>)}</div>
        </div>
      </div>
      {current&&sales.isSuccess&&sales.data.transactions.length===0&&<div role="status">{uiText('ui.No_pump_sales_reported_since_this_shift_opened_at') + ' '}{stamp(current.start_datetime)}. <button type="button" disabled={sales.isFetching} onClick={()=>sales.refetch()}>{uiText('ui.Refresh_sales')}</button>
      </div>}
      {current&&sales.isError&&<div role="alert">{uiText('ui.Sales_update_unavailable') + ' '}<button onClick={()=>sales.refetch()}>{uiText('common.retry')}</button></div>}
      </div>
      <div className="sm-grid" ref={grid}><table><thead><tr>{[...columns,'Actions'].map((title,i)=>{
        const Icon=[null,IconCalendarEvent,IconCalendarEvent,IconClock,IconClock,IconUser][i];
        return <th key={title}>{Icon&&<Icon/>}{title}</th>
      })}</tr></thead><tbody>
        {visible.map((s,i)=><tr key={s.id} onClick={()=>navigate(paths.stationShiftDetails(s.id))}>
          {rows[i].map((v,k)=><td key={k}>{k===3?<span className={'sm-status '+s.status}>{v}</span>:<>{k===4?<IconClock/>:null}{k>=5?<span className="sm-names" title={v}><IconUser/>{v}</span>:v}</>}</td>)}
          <td onClick={e=>e.stopPropagation()}><button onClick={()=>navigate(paths.stationShiftDetails(s.id))}><IconFileDescription/>{uiText('common.details')}</button>
            {s.status==='open'?can('shifts.close')&&<button onClick={()=>setEnding(s.id)}><IconFlag/>{uiText('shifts.endShift')}</button>:can('reports.print')&&can('shifts.reconcile')&&<button disabled={printingZ} title={s.status==='reconciled'?uiText('ui.Print_reconciled_Z_Read'):uiText('ui.Print_pending_Z_Read')} onClick={()=>void printZ(s.id)}><IconPrinter/>{uiText('ui.Z_Read')}</button>}
          </td>
        </tr>)}
        {!visible.length&&<tr><td colSpan={8}>{!station?uiText('ui.Select_a_station_2'):list.isLoading?uiText('ui.Loading_shifts'):list.isError?uiText('ui.Unable_to_load_station_shifts'):uiText('ui.No_shifts_recorded_yet')}</td></tr>}
      </tbody></table></div>
      {list.isError&&<button onClick={()=>list.refetch()}>{uiText('ui.Retry_shift_list')}</button>}
      {shifts.length>pageSize&&<div className="sm-pages no-print"><button disabled={!start} onClick={()=>setFirstRow(start-pageSize)}>{uiText('ui.Previous')}</button>{start+1}–{start+visible.length}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{shifts.length}{' ' + uiText('ui.Exports_use_this_page')}<button disabled={start+pageSize>=shifts.length} onClick={()=>setFirstRow(start+pageSize)}>{uiText('ui.Next_2')}</button></div>}
    </div>
    <div className="sm-art no-print" aria-hidden="true"/>
    {can('shifts.reconcile')&&ledgerOpen&&<ShiftHistory shifts={shifts} onClose={()=>setLedgerOpen(false)}/>}
    {ending&&<EndShift id={ending} onClose={()=>setEnding('')}/>}
  </section>;
}
