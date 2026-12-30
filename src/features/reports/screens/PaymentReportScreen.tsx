import { reportNote } from '../reportLanguage';
﻿import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { amountRows,rowTotals } from '../gradeTotals';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, inPeriod, periodLabel } from '../fuelData';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link,useSearchParams } from 'react-router-dom';
import { Alert,Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getApiService } from '@/lib/api/apiAdapter';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { getDebtorFuelTransactions } from '../../debtors/api/debtors.api';
import { stationShifts } from '../stationShifts';
import { ReportActions,ReportTable } from '../components/FuelReportParts';
import { PaymentEntry } from '../components/PaymentEntry';
import { valid,type Sheet } from '../fuelData';
import { invoicePayments,otpSheet,paymentKey,paymentSheet,readJournal,type Journal } from '../paymentData';
import type { PaymentReport } from '../paymentLibrary';
import './fuelReports.css';

const sources={
  verified:'Verified station totals',credit:'Station credit sales',otp:'Device OTP orders',
  local:'Local payment records',invoice:'Device invoice payments',simulation:'Simulated POS checkouts',
};
type Source=keyof typeof sources;
async function creditSheet(station:string,period:Range):Promise<Sheet>{
  const {from,to}=period;
  const shifts=new Set((await stationShifts(station)).map(s=>s.id));
  const seen=new Set<string>();
  const rows:Sheet['rows']=[];
  for(let offset=0;;){
    const batch=await getDebtorFuelTransactions({start_date:from,end_date:to,limit:100,offset});
    const size=seen.size;
    for(const tx of batch){
      if(seen.has(tx.id))continue;
      seen.add(tx.id);
      if(shifts.has(tx.shift_id)&&inPeriod(tx.transaction_time,period))
        rows.push([new Date(tx.transaction_time).toLocaleString('en-GB'),tx.pts_transaction_id,tx.account_no??tx.debtor_id,tx.customer_name??null,tx.pump_id,tx.fuel_grade,tx.volume,tx.amount]);
    }
    if(batch.length<100 || seen.size===size)break;
    offset+=batch.length;
  }
  return {headers:['Time','Reference','Account','Customer','Pump','Fuel','Litres',`Amount (${stationCurrency.code})`],rows};
}

export function PaymentReportScreen({report}:{report:PaymentReport}){
  useUiLanguage();
  const {slug,title,description,icon:Icon}=report;
  const {user}=useAuth();
  const {stationName}=useStationConfig();
  const station=user?.stationId || getStoredStationId() || '';
  const [params]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [period,setPeriod]=useState<Range>({from:reportStart(params,day),to:day});
  const {from,to}=period;
  const [revision,setRevision]=useState(0);
  const [query,setQuery]=useState('');
  const options:Source[]=[];
  if(slug==='otp-transactions') options.push('otp');
  else{
    if(slug==='payment-summary') options.push('verified');
    if(slug==='account-sales') options.push('credit');
    options.push('local');
    if(['cash-payments','card-payments','mobile-money'].includes(slug)) options.push('invoice');
    if(!['failed-payments','refunds','maestropay','payment-reconciliation'].includes(slug)) options.push('simulation');
  }
  const [source,setSource]=useState<Source>(params.get('source')==='local'&&options.includes('local')?'local':options[0]);
  const verified=source==='verified';
  const device=source==='invoice'||source==='otp';
  const datesOnly=source!=='credit'&&source!=='otp';
  const scope=verified?'All dates':datesOnly?from+' - '+to:periodLabel(period);
  const ready=(!!station||device)&&(verified||valid({from,to})&&to<=today);
  const storageKey=paymentKey(station,source==='simulation');
  const result=useQuery({
    queryKey:['reports','payments',station,slug,source,period,revision],
    enabled:ready,retry:false,
    queryFn:async():Promise<{sheet:Sheet;journal?:Journal}>=>{
      if(verified){
        const summary=await (await getApiService()).getVerifiedTransactionsSummary(station);
        return {sheet:{headers:['Method','Currency','Transactions','Amount'],rows:summary.byPaymentType.map(m=>[m.paymentType,m.currency,m.count,m.totalAmount]),
          note:'Verified station totals across all dates. The station summary does not provide individual payment records.'}};
      }
      if(source==='credit') return {sheet:await creditSheet(station,period)};
      if(source==='otp')return {sheet:otpSheet(JSON.parse(localStorage.getItem('fuelpos_otp_orders')??'[]').filter((o:{fulfilled_at:string})=>inPeriod(o.fulfilled_at,period)),from,to)};
      const journal=source==='invoice'?invoicePayments(JSON.parse(localStorage.getItem('fuelpos_payments')??'[]')):readJournal(storageKey);
      return {journal,sheet:paymentSheet(slug,journal,from,to)};
    },
  });
  const data=result.data;
  const sheet=data?.sheet;
  const search=query.trim().toLowerCase();
  const matching=sheet?.rows.filter(row=>!search||row.some(v=>String(v??'').toLowerCase().includes(search)))??[];
  const rows=sheet?amountRows(sheet.headers,matching):matching;
  const gradeSummary=source==='credit'?rowTotals(rows,5,6,7):
    source==='otp'?rowTotals(rows,4,5,6,'Requested fuel by grade'):undefined;
  const name=device?'This device · all accounts':stationName;
  const refresh=()=>{setQuery('');setRevision(n=>n+1);};
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=payments&day='+day}>{uiText('ui.Payment_Reports')}</Link>
        <h1>{uiLabel(title)}</h1><span>{uiLabel(description)}</span></div>
      <div className="fr-tools no-print">
        <ReportActions title={title} totals={[gradeSummary]} file={slug+'_'+source+'_'+(verified?'all':from+'_'+to)} disabled={!ready||result.isError||!rows.length}
          sheet={{headers:['Scope','Source','Period',...(sheet?.headers??[])],rows:rows.map(r=>[name,sources[source],scope,...r])}}/>
      </div>
    </div>
    <div className="fr-tools fr-box no-print">
      <select aria-label={uiText('ui.Payment_source')} value={source} onChange={e=>{setSource(e.target.value as Source);setQuery('');}}>
        {options.map(s=><option key={s} value={s}>{sources[s]}</option>)}
      </select>
      {!verified&&<>
        <ReportPeriod value={period} datesOnly={datesOnly} change={setPeriod}/>
      </>}
      {slug!=='payment-summary'&&<input type="search" aria-label={uiText('ui.Search_payments')} placeholder={uiText('ui.Search_payments_2')} value={query} onChange={e=>setQuery(e.target.value)}/>}
      <button disabled={!ready||result.isFetching} onClick={()=>void result.refetch()}>{uiText('common.refresh')}</button>
    </div>
    {!ready?<Alert>{uiText('ui.Select_a_station_and_a_valid_date_range')}</Alert>:result.isLoading?<Loader color="pink"/>:result.isError||!sheet?
      <Alert color="red">{uiText('ui.Could_not_load_these_payment_records_Refresh_to_retry')}</Alert>:<>
      {source==='local'&&data?.journal&&<PaymentEntry station={station} key={storageKey+revision+to} storageKey={storageKey} slug={slug} journal={data.journal} day={to}
        operator={user?.name||user?.username||'Unknown'} refresh={refresh}/>}
      <section className="fr-box">
        <h2><Icon/>{sources[source]} · {scope}</h2>
        <p>{name}{source==='simulation'?' ' + uiText('ui.Training_data_only_No_funds_were_collected'):source==='local'?' ' + uiText('ui.Manually_recorded_on_this_device'):device?' ' + uiText('ui.Device_wide_records_exclude_seeded_examples'):''}</p>
        {sheet.note&&<p>{reportNote(sheet.note??"")}</p>}
        <GradeTotals summary={gradeSummary}/>
        {rows.length?<ReportTable sheet={{...sheet,rows}}/>:<p>{uiText('ui.No_matching_records_for_this_source_and_period')}</p>}
        {source==='local'&&['payment-reconciliation','refunds'].includes(slug)&&<Link className="no-print" to={'/reports/payment-summary?day='+to+'&source=local'}>{uiText('ui.Open_Payment_Summary_to_record_the_original_sale')}</Link>}
      </section>
    </>}
  </div>;
}
