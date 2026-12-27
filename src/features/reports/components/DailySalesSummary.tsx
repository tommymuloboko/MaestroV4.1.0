import {reportStart} from '../smartReportSearch';
import { GradeDisclosure } from '../components/GradeTotals';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, periodLabel, inPeriod } from '../fuelData';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { IconChartBar, IconClock, IconDatabase, IconDroplet, IconGasStation, IconReceipt, IconRefresh, IconStack, IconTag, IconTicket, IconUser } from '@tabler/icons-react';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useAuth } from '@/hooks/useAuth';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { getShiftSummary } from '@/features/shifts/api/stationShifts.api';
import type { ReportType } from '@/types/reports';
import { stationShifts } from '../stationShifts';
import { usePtsLiveTransactions, usePtsSummary } from '../api/ptsLiveReports.hooks';
import { bounds, seriesFor, shiftDay, type Sheet } from '../fuelData';
import { ReportActions, SalesPlot, SplitChart } from './FuelReportParts';
import { ReportPicker } from './ReportPicker';
import '../screens/fuelReports.css';
import './dailySummary.css';

function dateTime(value:string) {
  return new Date(value).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true});
}

export function DailySalesSummary({onChange}:{onChange:(value:ReportType)=>void}) {
  const [params,setParams]=useSearchParams();
  const {stationName}=useStationConfig();
  const {user}=useAuth();
  const station=user?.stationId || getStoredStationId() || '';
  const [entered,setEntered]=useState('');
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day') || '';
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [period,setPeriod]=useState<Range>({from:reportStart(params,day),to:day});
  const scope=periodLabel(period);
  const range=period.start?period:{from:shiftDay(day,-6),to:day};
  const summary=usePtsSummary(bounds(period));
  const history=usePtsLiveTransactions(bounds(range));

  const shifts=useQuery({queryKey:['reports','station-shifts',station],queryFn:()=>stationShifts(station),enabled:!!station});
  const records=(shifts.data??[]).filter(s=>inPeriod(s.start_datetime,period)).reverse();
  const payments=useQuery({
    queryKey:['reports','daily-payments',station,day,records.map(s=>s.id)],
    enabled:!!records.length,
    queryFn:async()=>{
      const amounts=[0,0,0,0];
      const summaries=await Promise.all(records.map(s=>getShiftSummary(s.id)));
      for(const [index,s] of summaries.entries()){
        if(!s.success || s.shift.id!==records[index].id) throw new Error('Payment data unavailable');
        const g=s.grand_totals;
        [g.total_cash,g.total_card,g.total_mobile,g.total_debtor].forEach((value,i)=>{amounts[i]+=Number(value)});
      }
      return ['Cash','Card','Mobile Money','Account'].map((name,i)=>({name,value:amounts[i]})).filter(m=>m.value>0);
    },
  });
  const methods=payments.data??[];
  const data=summary.data?.success && !summary.isError?summary.data:undefined;
  const totals=data?.totals;
  const grades=data?.by_fuel_grade.map(g=>({name:g.fuel_grade,value:Number(g.volume)}))??[];
  const reported=totals?.total_discounts;
  const invalid=reported==null && entered!=='' && (Number(entered)<0 || Number(entered)>Number(totals?.total_amount));
  const series=history.data?.success?seriesFor(history.data.transactions,range,'Daily'):[];
  const previous=series[5];
  const revenue=totals?.total_amount;
  const discount=reported??(invalid || !entered?null:Number(entered));
  const net=revenue!=null && discount!=null ? (Math.round(revenue*100)-Math.round(discount*100))/100 : null;
  const stats=[
    {label:'Total Litres Sold',value:totals?formatVolume(totals.total_volume):'-',icon:IconGasStation,amount:totals?.total_volume,prior:previous?.volume},
    {label:'Revenue',value:revenue!=null?formatMoney(revenue):'-',icon:IconDatabase,amount:revenue,prior:previous?.amount},
    {label:'Discounts',value:discount!=null?formatMoney(discount):'-',icon:IconTag},
    {label:'Net Sales',value:net!=null?formatMoney(net):'-',icon:IconReceipt},
    {label:'Transactions',value:totals?.transaction_count?.toLocaleString()??'-',icon:IconTicket},
  ];

  const source=reported!=null?'Station':discount==null?'Unavailable':'Manual';
  const rows=(data?.by_fuel_grade??[]).map(g=>{
    const deduction=discount===0?0:grades.length===1?discount:null;
    return {name:g.fuel_grade,count:g.count,volume:g.volume,amount:g.amount,deduction,
      balance:deduction==null?null:(Math.round(g.amount*100)-Math.round(deduction*100))/100};
  });
  if(totals) rows.push({name:'Total',count:totals.transaction_count,volume:totals.total_volume,
    amount:totals.total_amount,deduction:discount,balance:net});
  const headers=['Fuel Grade','Transactions','Litres Sold','Revenue (ZMW)','Discounts','Net Sales (ZMW)'];
  const sheet:Sheet={headers:['Station','Date',...headers,'Discount source'],
    rows:rows.map(r=>[stationName,scope,r.name,r.count,r.volume,r.amount,r.deduction,r.balance,source])};
  const refreshing=[summary,history,shifts,payments].some(q=>q.isFetching);
  function refresh(){
    void summary.refetch();
    void history.refetch();
    if(station) void shifts.refetch();
    if(records.length) void payments.refetch();
  }
  return <div className="fuel-reports ds" id="report-content">
    <div className="fr-head no-print">
      <div><h1>Reports</h1><span>Sales, fuel, pumps, tanks, attendants and operational reports</span></div>
      <div className="fr-tools"><ReportActions title="Daily Sales Summary" file={'daily_sales_summary_'+day} sheet={sheet} disabled={!totals || invalid}/></div>
    </div>
    <ReportPicker value="daily-sales-summary" onChange={onChange}/>
    <div className="fr-box ds-title">
      <h2>Daily Sales Summary</h2>
      <div className="fr-tools no-print">
        <ReportPeriod value={period} change={v=>{setPeriod(v);setParams({day:v.to});setEntered('');}}/>
        <button onClick={refresh} disabled={refreshing}><IconRefresh size={20}/>{refreshing?'Refreshing…':'Refresh'}</button>
      </div>
      <div className="print-only">{stationName} · {scope} · Discounts - {source}</div>
    </div>
    <div className="fr-stats">
      {stats.map(({label,icon:Icon,value,amount,prior})=>{
        const change=period.from===period.to&&!period.start&&prior && amount!=null?(amount/prior-1)*100:null;
        return <div key={label} className="fr-box"><Icon/><div>{label}<strong>{value}</strong></div>
          {change!=null && <small><b style={{color:change<0?'#b62748':'#008329'}}>{change<0?'↓':'↑'} {Math.abs(change).toFixed(1)}%</b></small>}
        </div>;
      })}
    </div>
    {!totals && <div className="no-print">{summary.isLoading?'Loading sales…':'Sales unavailable.'} <button onClick={()=>void summary.refetch()}>Refresh</button></div>}
    <div className="fr-charts no-print">
      <section className="fr-box"><h2><IconChartBar/>Fuel Sales Trend (Litres)</h2>
        {series.length?<div className="fr-plot"><SalesPlot height="100%" values={series.map(s=>[new Date(s.name+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}),s.volume])}/></div>:<p>{history.isLoading?'Loading…':'Trend unavailable'}</p>}
      </section>
      <section className="fr-box"><h2><IconChartBar/>Sales by Fuel Grade</h2>
        {grades.length?<SplitChart items={grades}/>:<p>{totals?'No sales in this range':'No grade data'}</p>}</section>
      <section className="fr-box"><h2><IconChartBar/>Sales by Payment Type</h2>
        <small>Declared payments · Shifts starting in this range</small>
        {methods.length?<SplitChart items={methods} money/>:<p>{payments.isLoading?'Loading…':payments.isError || shifts.isError || !station?'Payments unavailable':'No declared payments'}</p>}
      </section>
    </div>

    <div className="ds-base">
      <section className="fr-box">
        <GradeDisclosure title="Sales Summary by Fuel Grade">
          <div className="fr-table"><table>
            <thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
            <tbody>{rows.map((r,i)=><tr key={i}>
              <td>{i<grades.length && <IconDroplet size={18} color={['#09b82d','#a00071','#ff8200','#0092f8'][i%4]}/>}{r.name}</td>
              <td>{r.count}</td><td>{formatVolume(r.volume)}</td><td>{formatMoney(r.amount)}</td>
              <td>{r.deduction==null?'-':formatMoney(r.deduction)}</td><td>{r.balance==null?'-':formatMoney(r.balance)}</td>
            </tr>)}</tbody>
          </table></div>
        </GradeDisclosure>
        {totals && reported==null && <label className="ds-discount no-print">Unreported discounts (ZMW)
          <input type="number" min="0" max={revenue} step="0.01" value={entered} placeholder="Optional" onChange={e=>setEntered(e.target.value)}/>
          {invalid?'Enter an amount between zero and revenue.':'For this report only. Enter 0 if none.'}</label>}
        {!!discount && grades.length>1 && <small>Only the total discount is available.</small>}
      </section>
      <section className="fr-box"><h2><IconStack/>Shift Information</h2>
        {!records.length && <p>{shifts.isLoading?'Loading…':shifts.isError || !station?'Shifts unavailable':'No shifts started on this date.'}</p>}
        {records.map((s,i)=><div key={s.id} className="ds-shift">
          <div><IconStack/>Shift <b>Shift {i+1} · {s.status}</b></div>
          <div><IconClock/>Opened <b>{dateTime(s.start_datetime)}</b></div>
          <div><IconClock/>Closed <b>{s.end_datetime?dateTime(s.end_datetime):s.status==='open'?'- (Open)':'-'}</b></div>
          <div><IconUser/>Opened by <b>{s.created_by===user?.id?user?.name||user?.username:s.created_by||'-'}</b></div>
        </div>)}
      </section>
    </div>
  </div>;
}
