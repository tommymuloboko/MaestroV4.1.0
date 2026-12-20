import { allReports,reportGroups } from '../reportGroups';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { IconSearch, IconArrowRight, IconChartBar, IconDatabase, IconGasStation, IconReceipt, IconTag } from '@tabler/icons-react';
import { getApiService } from '@/lib/api/apiAdapter';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { useStationConfig } from '@/hooks/useStationConfig';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { usePtsLiveTransactions, usePtsSummary } from '../api/ptsLiveReports.hooks';
import { ReportActions, ReportTable, SalesPlot, SplitChart } from '../components/FuelReportParts';
import { bounds, seriesFor, shiftDay, type Sheet } from '../fuelData';
import { reportUrl } from '../fuelLibrary';
import './fuelReports.css';

export function ReportsOverview() {
  const [params,setParams]=useSearchParams();
  const {stationName}=useStationConfig();
  const today=getLocalDayKey(new Date());
  const category=params.get('library') || 'fuel';
  const [search,setSearch]=useState('');
  const query=search.trim().toLowerCase();
  const library=query?allReports.filter(r=>(r.title+' '+r.description).toLowerCase().includes(query))
    :(reportGroups.find(g=>g.key===category)??reportGroups[0]).reports;
  function selectLibrary(library:string){
    setSearch('');
    setParams({day,library});
  }
  const chosen=params.get('day') || '';
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const range={from:shiftDay(day,-6),to:day};
  const summary=usePtsSummary(bounds({from:day,to:day}));
  const history=usePtsLiveTransactions(bounds(range));
  const payments=useQuery({queryKey:['reports','verified-payments',stationName],
    queryFn:async()=>(await getApiService()).getVerifiedTransactionsSummary(),staleTime:60000});
  const totals=summary.data?.success?summary.data.totals:undefined;
  const grades=summary.data?.by_fuel_grade.map(g=>({name:g.fuel_grade,value:Number(g.volume)}))??[];
  const methods=payments.data?.byPaymentType.filter(p=>p.currency==='ZMW').map(p=>({name:p.paymentType,value:p.totalAmount}))??[];
  const series=history.data?.success?seriesFor(history.data.transactions,range,'Daily'):[];
  const previous=series[5];
  const revenue=totals?.total_amount;
  const discount=totals?.total_discounts;
  const net=revenue!=null && discount!=null ? (Math.round(revenue*100)-Math.round(discount*100))/100 : null;
  const stats=[
    {label:'Total Litres Sold',value:totals?formatVolume(totals.total_volume):'—',icon:IconGasStation,amount:totals?.total_volume,prior:previous?.volume},
    {label:'Revenue',value:revenue!=null?formatMoney(revenue):'—',icon:IconDatabase,amount:revenue,prior:previous?.amount},
    {label:'Discounts',value:discount!=null?formatMoney(discount):'—',icon:IconTag},
    {label:'Net Sales',value:net!=null?formatMoney(net):'—',icon:IconReceipt},
  ];
  const sheet:Sheet={headers:['Period','Measure','Value','Unit'],rows:[
    [day,'Total litres sold',totals?.total_volume??null,'L'],[day,'Revenue',revenue??null,'ZMW'],
    [day,'Discounts',discount??null,'ZMW'],[day,'Net sales',net,'ZMW'],
    ...grades.map(g=>[day,g.name,g.value,'L']),...series.map(s=>[s.name,'Daily sales',s.volume,'L']),
    ...methods.map(m=>['Station-wide',m.name,m.value,'ZMW']),
  ]};
  return <div id="report-content" className="fuel-reports fr-overview">
    <div className="fr-head">
      <div><h1>Reports</h1><span>Sales, fuel, pumps, tanks, attendants and operational reports</span></div>
      <div className="fr-tools no-print">
        <input type="date" aria-label="Report date" value={day} max={today} onChange={e=>{
          if(e.target.value && e.target.validity.valid) setParams({day:e.target.value,library:category});
        }}/>
        <ReportActions file={'reports_'+day} sheet={sheet} disabled={!totals}/>
      </div>
    </div>
    <div className="print-only"><h2>{stationName} · {day}</h2><ReportTable sheet={sheet}/></div>
    <div className="fr-stats no-print">
      {stats.map(({label,icon:Icon,value,amount,prior})=>{
        const change=prior && amount!=null?(amount/prior-1)*100:null;
        return <div key={label} className="fr-box"><Icon/><div>{label}<strong>{value}</strong></div>
          {change!=null && <small><b style={{color:change<0?'#b62748':'#008329'}}>{change<0?'↓':'↑'} {Math.abs(change).toFixed(1)}%</b> vs previous day</small>}
        </div>;
      })}
    </div>
    {!totals && <div className="no-print">{summary.isLoading?'Loading sales…':'Sales unavailable.'} <button onClick={()=>void summary.refetch()}>Refresh</button></div>}
    <div className="fr-charts no-print">
      <section className="fr-box"><h2><IconChartBar/>Fuel Sales Trend (Litres)</h2>
        {series.length?<div className="fr-plot"><SalesPlot height="100%" values={series.map(s=>[new Date(s.name+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}),s.volume])}/></div>:<p>{history.isLoading?'Loading…':'Trend unavailable'}</p>}
      </section>
      <section className="fr-box"><h2><IconChartBar/>Sales by Fuel Grade</h2>
        {grades.length?<SplitChart items={grades}/>:<p>{totals?'No sales for this day':'No grade data'}</p>}</section>
      <section className="fr-box"><h2><IconChartBar/>Sales by Payment Type</h2>
        <small>Verified station payments · All dates · ZMW</small>
        {methods.length?<SplitChart items={methods} money/>:<p>{payments.isLoading?'Loading…':payments.isError?'Payments unavailable':'No verified ZMW payments'}</p>}
      </section>
    </div>
    <section className="fr-library fr-box no-print">
      <div className="fr-library-head">
        <div><h2><IconChartBar/>Reports Library</h2><span>Access all fuel station reports</span></div>
        <label><IconSearch size={18}/><input type="search" placeholder="Search reports..." aria-label="Search reports"
          value={search} onChange={e=>setSearch(e.target.value)}/></label>
      </div>
      <div className="fr-tabs">
        {reportGroups.map(group=>{
          const Icon=group.reports[0].icon;
          return <button key={group.key} aria-pressed={!query && category===group.key} onClick={()=>selectLibrary(group.key)}><Icon/>{group.label}</button>;
        })}
      </div>
      {!library.length && <p>No matching reports.</p>}
      <div className="fr-links">{library.map(({slug,title,description,icon:Icon})=>
        <Link key={slug} to={reportUrl(slug)+'?day='+day}>
          <Icon/><span><b>{title}</b>{description}</span><IconArrowRight/>
        </Link>)}</div>
    </section>
  </div>;
}
