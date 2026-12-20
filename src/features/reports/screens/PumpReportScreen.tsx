import { useEffect,useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert,Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { getPtsLiveTransactions } from '../api/ptsLiveReports.api';
import { bounds } from '../fuelData';
import { ReportActions,ReportTable } from '../components/FuelReportParts';
import { pumpSheet,transactionKey,type Observation } from '../pumpData';
import type { PumpReport } from '../pumpLibrary';
import { logKey } from '../usePumpLog';
import './fuelReports.css';

export function PumpReportScreen({report}:{report:PumpReport}){
  const {slug,title,description,icon:Icon}=report;
  const {user}=useAuth();
  const station=user?.stationId || getStoredStationId() || '';
  const {stationName}=useStationConfig();
  const [params,setParams]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [pump,setPump]=useState('');
  const [selected,setSelected]=useState('');
  const [error,setError]=useState('');
  const monitoring=slug==='pump-communication'||slug==='pump-downtime';
  const tagging=slug==='pump-tests'||slug==='manual-transactions';
  const live=day===today && slug==='live-transactions';
  const storageKey=monitoring?logKey(station,day):['maestro',slug,station,day].join('_');
  const local=useQuery({
    queryKey:['reports',storageKey],
    enabled:monitoring||tagging,
    queryFn:():{log:Observation[];labels:string[]}=>{
      const rows=JSON.parse(localStorage.getItem(storageKey)??'[]');
      if(!Array.isArray(rows)) throw new Error('Invalid records');
      return monitoring?{log:rows,labels:[]}:{log:[],labels:rows};
    },
  });
  const reload=local.refetch;
  useEffect(()=>{
    if(!monitoring) return;
    function update(){setError('');void reload();}
    function failed(){setError('Could not save the latest observations on this device.');}
    window.addEventListener('pump-log-update',update);
    window.addEventListener('pump-log-error',failed);
    return ()=>{
      window.removeEventListener('pump-log-update',update);
      window.removeEventListener('pump-log-error',failed);
    };
  },[monitoring,reload]);
  const sales=useQuery({
    queryKey:['reports','pump-transactions',station,day],
    enabled:!monitoring,
    queryFn:async()=>{
      const response=await getPtsLiveTransactions(bounds({from:day,to:day}));
      if(!response.success) throw new Error('Transactions unavailable');
      return response.transactions;
    },
    refetchInterval:live?10000:false,
  });
  const transactions=sales.data??[];
  const log=local.data?.log??[];
  const labels=local.data?.labels??[];
  const pumps=[...new Set(monitoring?log.flatMap(e=>e.pump===null?[]:[e.pump]):transactions.map(t=>t.pump))].sort((a,b)=>a-b);
  const rows=transactions.filter(t=>!pump || t.pump===Number(pump));
  const sheet=pumpSheet(slug,rows,day,log.filter(e=>!pump || e.pump===Number(pump)),labels);
  const loading=sales.isLoading || local.isLoading;
  const failed=sales.isError || local.isError;
  function toggleLabel(){
    if(!selected || !station) return;
    try {
      const previous:string[]=JSON.parse(localStorage.getItem(storageKey)??'[]');
      const next=previous.includes(selected)?previous.filter(k=>k!==selected):[...previous,selected];
      localStorage.setItem(storageKey,JSON.stringify(next));
      void reload();
      setSelected('');
      setError('');
    }catch{setError('Could not save this label on this device.');}
  }
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=pumps&day='+day}>← Forecourt &amp; Pump Reports</Link>
        <h1>{title}</h1><span>{description}</span></div>
      <div className="fr-tools no-print">
        <ReportActions file={slug+'_'+day} disabled={loading || failed || !sheet.rows.length}
          sheet={{headers:['Station','Date',...sheet.headers],rows:sheet.rows.map(row=>[stationName,day,...row])}}/>
      </div>
    </div>
    <div className="fr-tools fr-box no-print">
      <label>Report date <input type="date" max={today} value={day} onChange={e=>{
        if(e.target.value && e.target.validity.valid){setParams({day:e.target.value});setPump('');setSelected('');setError('');}
      }}/></label>
      <select aria-label="Pump" value={pump} onChange={e=>{setPump(e.target.value);setSelected('');}}>
        <option value="">All pumps</option>
        {pumps.map(n=><option key={n} value={n}>Pump {n}</option>)}
      </select>
      <button onClick={()=>{if(!monitoring) void sales.refetch();if(tagging||monitoring) void reload();}}>Refresh</button>
      {live && <span>Updates every 10 seconds</span>}
      {monitoring && <span>Local history · Up to 7 days and 3,000 records per day</span>}
    </div>
    {error && <Alert color="orange">{error}</Alert>}
    {loading?<Loader color="pink"/>:failed?<Alert color="red">Report unavailable. Refresh to retry.</Alert>:<>
      {tagging && <section className="fr-box no-print">
        <p>Label an existing transaction as {slug==='pump-tests'?'a pump test':'a manual POS entry'}. Labels stay on this device and do not change recorded sales.</p>
        <div className="fr-tools"><select className="pump-choice" aria-label="Select transaction" value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">Select transaction</option>
          {rows.map(t=><option key={transactionKey(t)} value={transactionKey(t)}>{t.date_time} · Pump {t.pump} · #{t.transaction_no} · {t.volume} L {labels.includes(transactionKey(t))?'✓':''}</option>)}
        </select>
        <button disabled={!selected || !station} onClick={toggleLabel}>{labels.includes(selected)?'Remove label':'Add label'}</button></div>
      </section>}
      <section className="fr-box">
        <h2><Icon/>{stationName} · {day}{pump?' · Pump '+pump:''}</h2>
        {sheet.note && <p>{sheet.note}</p>}
        {tagging && <p>Locally labeled transactions only.</p>}
        {sheet.rows.length?<><p>{sheet.rows.length} records</p><ReportTable sheet={sheet}/></>:<p>{monitoring?'No observations recorded on this device for this selection.':'No matching transactions.'}</p>}
      </section>
    </>}
  </div>;
}
