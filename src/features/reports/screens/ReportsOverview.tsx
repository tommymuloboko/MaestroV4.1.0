import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, periodLabel } from '../fuelData';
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
  const language=useUiLanguage();
  const [params,setParams]=useSearchParams();
  const {stationName}=useStationConfig();
  const today=getLocalDayKey(new Date());
  const category=params.get('library') || 'fuel';
  const [search,setSearch]=useState('');
  const query=search.trim().toLowerCase();
  const library=query?allReports.filter(r=>[r.title,r.description,uiLabel(r.title),uiLabel(r.description)].join(' ').toLowerCase().includes(query))
    :(reportGroups.find(g=>g.key===category)??reportGroups[0]).reports;
  function selectLibrary(library:string){
    setSearch('');
    setParams({day,library});
  }
  const chosen=params.get('day') || '';
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [period,setPeriod]=useState<Range>({from:reportStart(params,day),to:day});
  const scope=periodLabel(period);
  const range=period.start?period:{from:shiftDay(day,-6),to:day};
  const summary=usePtsSummary(bounds(period));
  const history=usePtsLiveTransactions(bounds(range));
  const payments=useQuery({queryKey:['reports','verified-payments',stationName],
    queryFn:async()=>(await getApiService()).getVerifiedTransactionsSummary(),staleTime:60000});
  const totals=summary.data?.success?summary.data.totals:undefined;
  const gradeSummary=gradeTotals(summary.data?.by_fuel_grade??[]);
  const grades=summary.data?.by_fuel_grade.map(g=>({name:uiLabel(g.fuel_grade),value:Number(g.volume)}))??[];
  const methods=payments.data?.byPaymentType.filter(p=>p.currency===stationCurrency.code).map(p=>({name:uiLabel(p.paymentType),value:p.totalAmount}))??[];
  const series=history.data?.success?seriesFor(history.data.transactions,range,'Daily'):[];
  const previous=series[5];
  const revenue=totals?.total_amount;
  const discount=totals?.total_discounts;
  const net=revenue!=null && discount!=null ? (Math.round(revenue*100)-Math.round(discount*100))/100 : null;
  const stats=[
    {label:'Total Litres Sold',value:totals?formatVolume(totals.total_volume):'-',icon:IconGasStation,amount:totals?.total_volume,prior:previous?.volume},
    {label:'Revenue',value:revenue!=null?formatMoney(revenue):'-',icon:IconDatabase,amount:revenue,prior:previous?.amount},
    {label:'Discounts',value:discount!=null?formatMoney(discount):'-',icon:IconTag},
    {label:'Net Sales',value:net!=null?formatMoney(net):'-',icon:IconReceipt},
  ];
  const sheet:Sheet={headers:['Period','Measure','Value','Unit'],rows:[
    [scope,'Total litres sold',totals?.total_volume??null,'L'],[scope,'Revenue',revenue??null,stationCurrency.code],
    [scope,'Discounts',discount??null,stationCurrency.code],[scope,'Net sales',net,stationCurrency.code],
    ...grades.map(g=>[scope,g.name,g.value,'L']),...series.map(s=>[s.name,'Daily sales',s.volume,'L']),
    ...methods.map(m=>['Station-wide (all dates)',m.name,m.value,stationCurrency.code]),
  ]};
  return <div id="report-content" className="fuel-reports fr-overview">
    <div className="fr-head">
      <div><h1>{uiText('nav.reports')}</h1><span>{uiText('ui.Sales_fuel_pumps_tanks_attendants_and_operational_reports')}</span></div>
      <div className="fr-tools no-print">
        <ReportPeriod value={period} change={v=>{setPeriod(v);setParams({day:v.to,library:category});}}/>
        <ReportActions title={uiText('ui.Reports_overview')} totals={[gradeSummary]} file={'reports_'+day} sheet={sheet} disabled={!totals}/>
      </div>
    </div>
    <div className="print-only"><h2>{stationName} · {scope}</h2><ReportTable sheet={sheet}/></div>
    <div className="fr-stats no-print">
      {stats.map(({label,icon:Icon,value,amount,prior})=>{
        const change=period.from===period.to&&!period.start&&prior && amount!=null?(amount/prior-1)*100:null;
        return <div key={label} className="fr-box"><Icon/><div>{uiLabel(label)}<strong>{value}</strong></div>
          {change!=null && <small><b style={{color:change<0?'#b62748':'#008329'}}>{change<0?'↓':'↑'} {Math.abs(change).toFixed(1)}%</b>{' ' + uiText('ui.vs_previous_day_2')}</small>}
        </div>;
      })}
    </div>
    {!totals && <div className="no-print">{summary.isLoading?uiText('ui.Loading_sales'):uiText('ui.Sales_unavailable_2')} <button onClick={()=>void summary.refetch()}>{uiText('common.refresh')}</button></div>}
    <GradeTotals summary={gradeSummary}/>
        <div className="fr-charts no-print">
      <section className="fr-box"><h2><IconChartBar/>{uiText('ui.Fuel_Sales_Trend_Litres')}</h2>
        {series.length?<div className="fr-plot"><SalesPlot height="100%" values={series.map(s=>[new Date(s.name+'T12:00:00').toLocaleDateString(language==='en'?'en-GB':language,{day:'numeric',month:'short'}),s.volume])}/></div>:<p>{history.isLoading?uiText('ui.Loading'):uiText('ui.Trend_unavailable')}</p>}
      </section>
      <section className="fr-box"><h2><IconChartBar/>{uiText('reports.dailySales.salesByFuelGrade')}</h2>
        {grades.length?<SplitChart items={grades}/>:<p>{totals?uiText('ui.No_sales_in_this_range'):uiText('ui.No_grade_data')}</p>}</section>
      <section className="fr-box"><h2><IconChartBar/>{uiText('ui.Sales_by_Payment_Type_all_dates')}</h2>
        <small>{uiText('ui.Verified_station_payments_All_dates') + ' '}{stationCurrency.code}</small>
        {methods.length?<SplitChart items={methods} money/>:<p>{payments.isLoading?uiText('ui.Loading'):payments.isError?uiText('ui.Payments_unavailable'):`No verified ${stationCurrency.code} payments`}</p>}
      </section>
    </div>
    <section className="fr-library fr-box no-print">
      <div className="fr-library-head">
        <div><h2><IconChartBar/>{uiText('ui.Reports_Library')}</h2><span>{uiText('ui.Access_all_fuel_station_reports')}</span></div>
        <label><IconSearch size={18}/><input type="search" placeholder={uiText('ui.Search_reports')} aria-label={uiText('ui.Search_reports_2')}
          value={search} onChange={e=>setSearch(e.target.value)}/></label>
      </div>
      <div className="fr-tabs">
        {reportGroups.map(group=>{
          const Icon=group.reports[0].icon;
          return <button key={group.key} aria-pressed={!query && category===group.key} onClick={()=>selectLibrary(group.key)}><Icon/>{uiLabel(group.label)}</button>;
        })}
      </div>
      {!library.length && <p>{uiText('ui.No_matching_reports')}</p>}
      <div className="fr-links">{library.map(({slug,title,description,icon:Icon})=>
        <Link key={slug} to={reportUrl(slug)+'?day='+day}>
          <Icon/><span><b>{uiLabel(title)}</b>{uiLabel(description)}</span><IconArrowRight/>
        </Link>)}</div>
    </section>
  </div>;
}
