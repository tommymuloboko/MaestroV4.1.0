import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { rowTotals } from '../gradeTotals';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, periodLabel, periodDays, inPeriod } from '../fuelData';
import { useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert,Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { getPriceLog } from '../../forecourt/api/forecourt.api';
import { ReportActions,ReportTable } from '../components/FuelReportParts';
import { getPtsLiveTransactions } from '../api/ptsLiveReports.api';
import { bounds,priceSheet,type Sheet } from '../fuelData';
import { loadTankHistory } from '../loadTankHistory';
import { readLimits,tankSheet } from '../tankData';
import { paymentKey,readJournal } from '../paymentData';
import { logKey } from '../usePumpLog';
import type { FraudReport } from '../fraudLibrary';
import { defaults,validRules,reviewSales,duplicatePayments,offlineSheet,abnormalLoss,importEvents,type Rules } from '../fraudData';
import './fuelReports.css';

type Change={day:string;time:string;user:string;details:string};
type Settings={rules:Rules;changes:Change[]};
function settings(key:string):Settings{
  const raw=localStorage.getItem(key);
  if(!raw) return {rules:defaults,changes:[]};
  const data=JSON.parse(raw);
  if(!validRules(data.rules)||!Array.isArray(data.changes)) throw new Error('Invalid local settings');
  return data;
}
async function build(slug:string,station:string,period:Range,rules:Rules,changes:Change[]):Promise<Sheet>{
  const day=period.to;
  const range=bounds(period);
  if(slug==='duplicate-payments') {
    const payments=readJournal(paymentKey(station)).payments;
    return {...duplicatePayments(payments,day),rows:periodDays(period).flatMap(date=>
      duplicatePayments(payments,date).rows.map(row=>[date,...row])),
      headers:['Date',...duplicatePayments(payments,day).headers]};
  }
  if(slug==='system-offline') return offlineSheet(periodDays(period).flatMap(date=>JSON.parse(localStorage.getItem(logKey(station,date))??'[]'))
    .map(e=>({...e,start:Math.max(e.start,Date.parse(range.from)),end:Math.min(e.end,Date.parse(range.to)+999)})).filter(e=>e.end>=e.start));
  if(slug==='user-activity-audit'){
    const {payments,refunds}=readJournal(paymentKey(station));
    return {headers:['Time','User','Action','Details'],note:'Payments and refunds have dates only and include full days. Device records only · Rule changes, payments and refunds. Import an audit export for additional actions.',
      rows:[
        ...changes.filter(c=>inPeriod(c.day+'T'+c.time,period)).map(c=>[c.day+' '+c.time,c.user,'Review rules updated',c.details]),
        ...payments.filter(p=>p.date>=period.from&&p.date<=period.to).map(p=>[p.date,p.operator,'Payment '+p.status,p.ref]),
        ...refunds.filter(p=>p.date>=period.from&&p.date<=period.to).map(p=>[p.date,p.operator,'Refund',p.reference+' · Approved by '+p.approvedBy]),
      ]};
  }
  if(slug==='deleted-transactions') return {headers:[],rows:[],note:'A deletion audit export is required. Include the approving user and deletion reason in the event details.'};
  if(slug==='price-override'){
    const prices=await getPriceLog(500);
    if(!prices.success) throw new Error();
    const sheet=priceSheet(prices.log,period);
    return {...sheet,headers:[...sheet.headers,'Review reason'],rows:sheet.rows.flatMap(row=>{
      const previous=Number(row[1]);
      const reasons=[];
      if(!row[4]) reasons.push('Missing user');
      if(previous>0 && Math.abs(Number(row[2])-previous)*100>=rules.price*previous) reasons.push('Price change ≥ '+rules.price+'%');
      return reasons.length?[[...row,reasons.join(', ')]]:[];
    }),note:'Latest 500 price records · Potential exceptions only. '+sheet.note};
  }
  const result=await getPtsLiveTransactions(range);
  if(!result.success) throw new Error();
  if(slug==='abnormal-fuel-loss'){
    const history=await loadTankHistory(range,true,true);
    return abnormalLoss(tankSheet('fuel-loss-gain',history,result.transactions,{},readLimits('maestro_variance_limits_'+station)));
  }
  return reviewSales(slug,result.transactions,rules);
}

export function FraudReportScreen({report}:{report:FraudReport}){
  const {user}=useAuth();
  const station=user?.stationId||getStoredStationId()||'';
  return <StationReport key={station} station={station} operator={user?.username??'Unknown'} report={report}/>;
}
function StationReport({station,operator,report}:{station:string;operator:string;report:FraudReport}){
  const {slug,title,description,icon:Icon}=report;
  const {stationName}=useStationConfig();
  const [params,setParams]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [period,setPeriod]=useState<Range>({from:reportStart(params,day),to:day});
  const scope=periodLabel(period);
  const key='maestro_fraud_rules_'+station;
  const [saved,setSaved]=useState(()=>{try{return settings(key);}catch{return null;}});
  const [error,setError]=useState('');
  const [file,setFile]=useState<{day:string;sheet:Sheet}|null>(null);
  const imported=file?.day===day?file.sheet:null;
  const rules=saved?.rules??defaults;
  const query=useQuery({
    queryKey:['reports','fraud',slug,station,period,rules],
    enabled:!!station && !!saved && !imported,
    queryFn:()=>build(slug,station,period,rules,settings(key).changes),
    refetchInterval:day===today && !['deleted-transactions','abnormal-fuel-loss'].includes(slug)?60000:false,
  });
  const sheet=imported?{...imported,rows:imported.rows.filter(row=>inPeriod(day+'T'+row[0],period))}:query.data;
  const gradeSummary=sheet?.headers[7]==='Fuel grade'?rowTotals(sheet.rows,7,4,5,'Flagged transactions by grade'):undefined;
  const configurable=['suspicious-transactions','after-hours-transactions','price-override'].includes(slug);
  const template=JSON.stringify({station,day,report:slug,events:[{time:'12:30',user:'Operator',reference:'TX123',details:'Event and reason'}]},null,2);
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=fraud&day='+day}>← Fraud &amp; Exception Reports</Link>
        <h1>{title}</h1><span>{description}</span></div>
      {sheet && <div className="fr-tools no-print"><ReportActions title={title} totals={[gradeSummary]} disabled={!sheet.rows.length||(!imported&&query.isError)}
        file={slug+'_'+day+(imported?'_imported':'')} sheet={{headers:['Station','Date','Source',...sheet.headers],
          rows:sheet.rows.map(row=>[stationName,scope,imported?'Imported file':'App records',...row])}}/></div>}
    </div>
    <div className="fr-box fr-tools no-print">
      <ReportPeriod datesOnly={!imported&&slug==='duplicate-payments'} value={period} change={v=>{setPeriod(v);setParams({day:v.to});if(v.to!==day)setFile(null);setError('');}}/>
      {imported?<button onClick={()=>setFile(null)}>Return to app records</button>:
        <button disabled={!station||query.isFetching} onClick={()=>void query.refetch()}>Refresh</button>}
      {slug==='abnormal-fuel-loss'&&<Link to={'/reports/fuel-loss-gain?day='+day}>Review loss tolerances</Link>}
    </div>
    {configurable&&!imported&&<details className="fr-box no-print">
      <summary>Review rules · {rules.volume} L · K{rules.amount} · {rules.open} - {rules.close} · {rules.price}% price change</summary>
      <p>These settings apply to this station on this device. Equal opening and closing times mean 24-hour trading.</p>
      <form className="fr-tools" onSubmit={e=>{
        e.preventDefault();
        const form=new FormData(e.currentTarget);
        const next={amount:Number(form.get('amount')),volume:Number(form.get('volume')),price:Number(form.get('price')),open:String(form.get('open')),close:String(form.get('close'))};
        if(!validRules(next)) return setError('Enter positive thresholds and valid times.');
        try{
          const current=settings(key);
          const change={day:today,time:new Date().toLocaleTimeString('en-GB'),user:operator,details:JSON.stringify(next)};
          const value={rules:next,changes:[change,...current.changes]};
          localStorage.setItem(key,JSON.stringify(value));
          setSaved(value);setError('');
        }catch{setError('Unable to save local rules.');}
      }}>
        {(['volume','amount','open','close','price'] as const).map((field,i)=><label key={field}>
          {['Litres','Amount (K)','Opens','Closes','Price change (%)'][i]}
          <input name={field} required type={typeof rules[field]==='number'?'number':'time'} step={typeof rules[field]==='number'?'0.01':60} defaultValue={rules[field]}/>
        </label>)}
        <button disabled={!station||!saved}>Save rules</button>
      </form>
    </details>}
    <details className="fr-box no-print" open={slug==='deleted-transactions'&&!imported}>
      <summary>Load event file</summary>
      <p>View a JSON export separately for this date and station. Files stay in memory until you leave this report.</p>
      <pre style={{overflow:'auto'}}>{template}</pre>
      <input aria-label="Event file" type="file" accept=".json" disabled={!station} key={day} onChange={async e=>{
        const input=e.currentTarget;
        const upload=input.files?.[0];
        if(!upload)return;
        input.value='';
        try{
          if(upload.size>2000000)throw new Error();
          const data=importEvents(await upload.text(),station,day,slug);
          if(input.isConnected){setFile({day,sheet:data});setError('');}
        }catch{setError('Check the JSON format, station, report and date. Maximum file size is 2 MB.');}
      }}/>
    </details>
    {error&&<Alert color="orange">{error}</Alert>}
    {!station||!saved?<Alert color="red">Station or local rule settings unavailable.</Alert>:
      !imported&&query.isError?<Alert color="red">Report unavailable. Refresh to retry or load an event file.</Alert>:
      !sheet?<Loader color="pink"/>:<section className="fr-box">
        <h2><Icon/>{stationName} · {scope}</h2><p>{sheet.note}</p>
        <GradeTotals summary={gradeSummary}/>
        {sheet.rows.length?<><p>{sheet.rows.length} records</p><ReportTable sheet={sheet}/></>:
          !!sheet.headers.length&&<p>No matches in the available records.</p>}
      </section>}
  </div>;
}
