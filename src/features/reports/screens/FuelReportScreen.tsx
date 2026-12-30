import { reportNote } from '../reportLanguage';
﻿import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals,rowTotals } from '../gradeTotals';
import { ReportPeriod } from '../components/ReportPeriod';
import { useState, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Loader } from '@mantine/core';
import { usePriceLog } from '@/features/forecourt/api/forecourt.hooks';
import { getLocalDayKey } from '@/features/dashboard/api/dashboard.hooks';
import { useStationConfig } from '@/hooks/useStationConfig';
import { usePtsLiveTransactions } from '../api/ptsLiveReports.hooks';
import { ReportActions, ReportTable, SalesPlot } from '../components/FuelReportParts';
import { periodLabel, bounds, compareSales, priceSheet, salesSheet, shiftDay, valid, type Interval, type Range } from '../fuelData';
import type { FuelReport } from '../fuelLibrary';
import './fuelReports.css';

export function FuelReportScreen({report}:{report:FuelReport}) {
  useUiLanguage();
  const [params]=useSearchParams();
  const {stationName}=useStationConfig();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day') || '';
  const day=/^\d{4}-\d{2}-\d{2}$/.test(chosen) && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const {slug,title,description}=report;
  const pricing=slug==='fuel-price-changes';
  const compare=slug==='fuel-sales-comparison';
  const trend=slug==='fuel-sales-trend';
  const [range,setRange]=useState<Range>({from:reportStart(params,day,shiftDay(day,pricing?-29:trend?-6:0)),to:day});
  const [other,setOther]=useState<Range>({from:shiftDay(day,-1),to:shiftDay(day,-1)});
  const [interval,setInterval]=useState<Interval>('Daily');
  const [costs,setCosts]=useState<Record<string,string>>({});
  const [printing,setPrinting]=useState(false);
  useEffect(()=>{
    const before=()=>flushSync(()=>setPrinting(true));
    const after=()=>setPrinting(false);
    window.addEventListener('beforeprint',before);
    window.addEventListener('afterprint',after);
    return ()=>{
      window.removeEventListener('beforeprint',before);
      window.removeEventListener('afterprint',after);
    };
  },[]);
  const [page,setPage]=useState(0);
  const [search,setSearch]=useState('');
  const validDates=valid(range) && range.to<=today && (!compare || (valid(other) && other.to<=today));
  const main=usePtsLiveTransactions(!pricing && validDates?bounds(range):null);
  const second=usePtsLiveTransactions(compare && validDates?bounds(other):null);
  const prices=usePriceLog(500,pricing);
  const loading=pricing?prices.isLoading:main.isLoading || (compare && second.isLoading);
  const failed=pricing?prices.isError || !prices.data?.success:main.isError || !main.data?.success ||
    (compare && (second.isError || !second.data?.success));
  const rows=main.data?.transactions ?? [];
  const sheet=pricing?priceSheet(prices.data?.log ?? [],range):
    compare?compareSales(rows,second.data?.transactions ?? [],range,other):
    salesSheet(slug,rows,validDates?range:{from:today,to:today},interval,costs);
  const filtered=search ? sheet.rows.filter(row=>row.join(' ').toLowerCase().includes(search.toLowerCase())) : sheet.rows;
  const size=20;
  const gradeSummary=pricing?undefined:slug==='fuel-transactions'
    ?rowTotals(filtered,4,6,8):gradeTotals(rows,compare?'Selected period by grade':'Totals per grade');
  const comparison=compare?gradeTotals(second.data?.transactions??[],'Comparison period by grade'):undefined;
  const last=Math.max(0,Math.ceil(filtered.length/size)-1);
  const index=Math.min(last,page);
  const ready=validDates && !loading && !failed;
  const period=periodLabel(range);
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?day='+day}>{uiText('ui.Reports_Overview')}</Link>
        <h1>{uiLabel(title)}</h1><span>{uiLabel(description)}</span></div>
      <div className="fr-tools no-print"><ReportActions title={title} totals={[gradeSummary,comparison]} disabled={!ready} file={slug+'_'+range.from+'_'+range.to}
        sheet={{headers:['From','To',...sheet.headers],rows:filtered.map(row=>[bounds(range).from,bounds(range).to,...row])}}/></div>
    </div>
    <div className="fr-tools fr-box no-print">
      <ReportPeriod label={uiText('ui.Custom_Range')} value={range} change={v=>{setRange(v);setCosts({});setPage(0);}}/>
      {compare && <ReportPeriod label={uiText('ui.Compare_with')} value={other} change={setOther}/>}
      {trend && <select aria-label={uiText('ui.Group_sales_by')} value={interval} onChange={e=>{setInterval(e.target.value as Interval);setPage(0);}}>
        {['Daily','Weekly','Monthly','Annual'].map(v=><option key={v}>{v}</option>)}
      </select>}
      {slug==='fuel-transactions' && <input type="search" placeholder={uiText('ui.Search_transactions')} aria-label={uiText('ui.Search_transactions')} value={search}
        onChange={e=>{setSearch(e.target.value);setPage(0);}}/>}
    </div>
    {!validDates ? <Alert color="orange">{uiText('ui.Choose_valid_dates_in_chronological_order_through_today')}</Alert> :
      loading ? <Loader color="pink"/> : failed ? <Alert color="red">{uiText('ui.Report_data_unavailable')}<button onClick={()=>{if(pricing) void prices.refetch();else {void main.refetch();if(compare) void second.refetch();}}}>{uiText('common.retry')}</button>
      </Alert> : <>
        {slug==='fuel-profitability' && sheet.rows.length>0 && <div className="fr-tools fr-box no-print">
          <b>{uiText('ui.Cost_per_litre')}{stationCurrency.code})</b>
          {sheet.rows.map(row=>{
            const key=String(row[0]);
            return <label key={key}>{key} <input type="number" min="0" step="0.01" placeholder={uiText('ui.Cost_per_litre_2')} value={costs[key]??''}
              onChange={e=>setCosts({...costs,[key]:e.target.value})}/></label>;
          })}
        </div>}
        {sheet.chart && <section className="fr-box no-print"><h2>{uiLabel(sheet.chart.label)}</h2><SalesPlot values={sheet.chart.values}/></section>}
        <section className="fr-box">
          <h2>{stationName} · {period}</h2>
          {sheet.note && <p>{reportNote(sheet.note??"")}</p>}
          {pricing && <p>{uiText('ui.Showing_matches_from_the_latest') + ' '}{prices.data?.log.length}{' ' + uiText('ui.log_entries_up_to_500')}</p>}
          <GradeTotals summary={gradeSummary}/><GradeTotals summary={comparison}/>
        {!filtered.length?<p>{uiText('ui.No_matching_records')}</p>:<>
            <div className="no-print"><ReportTable sheet={{...sheet,rows:filtered.slice(index*size,index*size+size)}}/></div>
            {printing && <div className="print-only"><ReportTable sheet={{...sheet,rows:filtered}}/></div>}
            {last>0 && <div className="fr-tools no-print">
              <button disabled={!index} onClick={()=>setPage(index-1)}>{uiText('ui.Previous')}</button>
              {index+1} / {last+1} · {filtered.length}{' ' + uiText('ui.rows')}<button disabled={index===last} onClick={()=>setPage(index+1)}>{uiText('ui.Next_2')}</button>
            </div>}
          </>}
        </section>
      </>}
  </div>;
}
