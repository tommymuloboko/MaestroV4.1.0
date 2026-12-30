import { reportNote } from '../reportLanguage';
﻿import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals,rowTotals } from '../gradeTotals';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, periodLabel, periodDays } from '../fuelData';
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
  useUiLanguage();
  const {slug,title,description,icon:Icon}=report;
  const {user}=useAuth();
  const station=user?.stationId || getStoredStationId() || '';
  const {stationName}=useStationConfig();
  const [params,setParams]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [period,setPeriod]=useState<Range>({from:reportStart(params,day),to:day});
  const scope=periodLabel(period);
  const [pump,setPump]=useState('');
  const [selected,setSelected]=useState('');
  const [error,setError]=useState('');
  const monitoring=slug==='pump-communication'||slug==='pump-downtime';
  const tagging=slug==='pump-tests'||slug==='manual-transactions';
  const live=day===today && slug==='live-transactions';
  const storageKey=monitoring?logKey(station,day):['maestro',slug,station,day].join('_');
  const local=useQuery({
    queryKey:['reports',storageKey,period],
    enabled:monitoring||tagging,
    queryFn:():{log:Observation[];labels:string[]}=>{
      const rows=periodDays(period).flatMap(date=>{
        const key=monitoring?logKey(station,date):['maestro',slug,station,date].join('_');
        const entries=JSON.parse(localStorage.getItem(key)??'[]');
        if(!Array.isArray(entries))throw new Error('Invalid records');
        return entries;
      });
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
    queryKey:['reports','pump-transactions',station,period],
    enabled:!monitoring,
    queryFn:async()=>{
      const response=await getPtsLiveTransactions(bounds(period));
      if(!response.success) throw new Error('Transactions unavailable');
      return response.transactions;
    },
    refetchInterval:live?10000:false,
  });
  const transactions=sales.data??[];
  const windowRange=bounds(period);
  const log=(local.data?.log??[]).map(e=>({...e,start:Math.max(e.start,Date.parse(windowRange.from)),
    end:Math.min(e.end,Date.parse(windowRange.to)+999)})).filter(e=>e.start<=e.end);
  const labels=local.data?.labels??[];
  const pumps=[...new Set(monitoring?log.flatMap(e=>e.pump===null?[]:[e.pump]):transactions.map(t=>t.pump))].sort((a,b)=>a-b);
  const rows=transactions.filter(t=>!pump || t.pump===Number(pump));
  const sheet=pumpSheet(slug,rows,day,log.filter(e=>!pump || e.pump===Number(pump)),labels,Date.now(),windowRange);
  const gradeSummary=monitoring?undefined:sheet.headers[1]==='Transaction'
    ?rowTotals(sheet.rows,4,6,8):gradeTotals(rows);
  const loading=sales.isLoading || local.isLoading;
  const failed=sales.isError || local.isError;
  function toggleLabel(){
    if(!selected || !station) return;
    try {
      const tx=transactions.find(t=>transactionKey(t)===selected);
      if(!tx)return;
      const key=['maestro',slug,station,getLocalDayKey(new Date(tx.date_time))].join('_');
      const previous:string[]=JSON.parse(localStorage.getItem(key)??'[]');
      const next=previous.includes(selected)?previous.filter(k=>k!==selected):[...previous,selected];
      localStorage.setItem(key,JSON.stringify(next));
      void reload();
      setSelected('');
      setError('');
    }catch{setError('Could not save this label on this device.');}
  }
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=pumps&day='+day}>{uiText('ui.Forecourt_Pump_Reports_2')}</Link>
        <h1>{uiLabel(title)}</h1><span>{uiLabel(description)}</span></div>
      <div className="fr-tools no-print">
        <ReportActions title={title} totals={[gradeSummary]} file={slug+'_'+day} disabled={loading || failed || !sheet.rows.length}
          sheet={{headers:['Station','Date',...sheet.headers],rows:sheet.rows.map(row=>[stationName,scope,...row])}}/>
      </div>
    </div>
    <div className="fr-tools fr-box no-print">
      <ReportPeriod value={period} change={v=>{setPeriod(v);setParams({day:v.to});setPump('');setSelected('');setError('');}}/>
      <select aria-label={uiText('common.pump')} value={pump} onChange={e=>{setPump(e.target.value);setSelected('');}}>
        <option value="">{uiText('ui.All_pumps')}</option>
        {pumps.map(n=><option key={n} value={n}>{uiText('common.pump') + ' '}{n}</option>)}
      </select>
      <button onClick={()=>{if(!monitoring) void sales.refetch();if(tagging||monitoring) void reload();}}>{uiText('common.refresh')}</button>
      {live && <span>{uiText('ui.Updates_every_10_seconds')}</span>}
      {monitoring && <span>{uiText('ui.Local_history_Up_to_7_days_and_3_000_records_per_day')}</span>}
    </div>
    {error && <Alert color="orange">{uiLabel(error)}</Alert>}
    {loading?<Loader color="pink"/>:failed?<Alert color="red">{uiText('ui.Report_unavailable_Refresh_to_retry')}</Alert>:<>
      {tagging && <section className="fr-box no-print">
        <p>{uiText('ui.Label_an_existing_transaction_as') + ' '}{slug==='pump-tests'?uiText('ui.a_pump_test'):uiText('ui.a_manual_POS_entry')}{uiText('ui.Labels_stay_on_this_device_and_do_not_change_recorded_sales')}</p>
        <div className="fr-tools"><select className="pump-choice" aria-label={uiText('shifts.cashUpModal.selectTransaction')} value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">{uiText('shifts.cashUpModal.selectTransaction')}</option>
          {rows.map(t=><option key={transactionKey(t)} value={transactionKey(t)}>{t.date_time}{' ' + uiText('ui.Pump') + ' '}{t.pump} · #{t.transaction_no} · {t.volume} L {labels.includes(transactionKey(t))?'✓':''}</option>)}
        </select>
        <button disabled={!selected || !station} onClick={toggleLabel}>{labels.includes(selected)?uiText('ui.Remove_label'):uiText('ui.Add_label')}</button></div>
      </section>}
      <section className="fr-box">
        <h2><Icon/>{stationName} · {scope}{pump?' · Pump '+pump:''}</h2>
        {sheet.note && <p>{reportNote(sheet.note??"")}</p>}
        {tagging && <p>{uiText('ui.Locally_labeled_transactions_only')}</p>}
        <GradeTotals summary={gradeSummary}/>
        {sheet.rows.length?<><p>{sheet.rows.length}{' ' + uiText('ui.records')}</p><ReportTable sheet={sheet}/></>:<p>{monitoring?uiText('ui.No_observations_recorded_on_this_device_for_this_selection'):uiText('ui.No_matching_transactions_2')}</p>}
      </section>
    </>}
  </div>;
}
