import { reportNote } from '../reportLanguage';
﻿import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals,rowTotals } from '../gradeTotals';
import { tankSales } from '../tankData';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, inPeriod, periodLabel } from '../fuelData';
import { VarianceLimits } from '../components/VarianceLimits';
import { useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import {api} from '@/lib/api/client'
import {compare,type Register as DeliveryRegister} from '../../fuelDeliveries/delivery'
import { useQuery } from '@tanstack/react-query';
import { Alert,Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { loadTankHistory } from '../loadTankHistory';
import { getLocalDayKey } from '@/lib/utils/dayKey';

import { STORAGE_KEY, type ClosingStockRecord } from '../../advancedShift/closingStock';
import { getPtsLiveTransactions } from '../api/ptsLiveReports.api';
import { bounds,shiftDay,valid } from '../fuelData';
import { ReportActions,ReportTable } from '../components/FuelReportParts';
import { readLimits,tankSheet,dipSheet,deliveryKey,type Receipt } from '../tankData';
import type { TankReport } from '../tankLibrary';
import './fuelReports.css';

export function TankReportScreen({report}:{report:TankReport}){
  useUiLanguage();
  const {slug,title,description,icon:Icon}=report;
  const {user}=useAuth();
  const station=user?.stationId || getStoredStationId() || '';
  const {stationName}=useStationConfig();
  const [params]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [period,setPeriod]=useState<Range>({from:reportStart(params,day,slug==='stock-forecast'?shiftDay(day,-6):day),to:day});
  const {from,to}=period;
  const [tank,setTank]=useState('');
  const [legacy,setLegacy]=useState(false);
  const [selected,setSelected]=useState('');
  const [error,setError]=useState('');
  const dips=slug==='manual-dips'||slug==='atg-vs-dip';
  const offload=slug==='offloading-reconciliation';
  const completed=useQuery({queryKey:['delivery-dips',station,user?.id],enabled:offload&&!!station,retry:false,
    queryFn:()=>api.get<DeliveryRegister>('/handover/deliveries')})
  const rated=slug==='fuel-loss-gain'||slug==='tank-pump-sales';
  const storageKey='maestro_variance_limits_'+station;
  const [savedLimits,setLimits]=useState(()=>({key:storageKey,values:readLimits(storageKey)}));
  const limits=savedLimits.key===storageKey?savedLimits.values:readLimits(storageKey);
  const balance=['tank-stock-summary','wet-stock-reconciliation','fuel-loss-gain','tank-pump-sales'].includes(slug);
  const needsDelivery=balance||offload||slug==='fuel-deliveries';
  const needsSales=balance||slug==='stock-forecast';
  const ready=valid({from,to}) && to<=today;
  const range=bounds(period);
  const receiptKey='maestro_offloading_'+station;
  const result=useQuery({
    queryKey:['reports','wet-stock',station,slug,period],
    enabled:ready && !!station,
    queryFn:async()=>{
      if(dips){
        const records:ClosingStockRecord[]=JSON.parse(localStorage.getItem(STORAGE_KEY)??'[]');
        return {records:records.filter(d=>{
          return (!d.station_id||d.station_id===station) && inPeriod(d.recorded_at,period);
        }),histories:[],sales:[]};
      }
      const [histories,transactions]=await Promise.all([
        loadTankHistory(range,needsDelivery,balance),
        needsSales?getPtsLiveTransactions(range):undefined,
      ]);
      if(transactions && !transactions.success) throw new Error('Sales unavailable');
      return {histories,sales:transactions?.transactions??[],records:[]};
    },
  });
  const receipts=useQuery({queryKey:['reports',receiptKey],enabled:offload && !!station,
    queryFn:():Record<string,Receipt>=>JSON.parse(localStorage.getItem(receiptKey)??'{}')});
  const histories=result.data?.histories??[];
  const visible=histories.filter(h=>!tank||String(h.tank.number)===tank);
  const records=result.data?.records??[];
  const sheet=dips?dipSheet(slug==='atg-vs-dip',records.filter(r=>legacy||r.station_id===station)):
    tankSheet(slug,visible,result.data?.sales??[],receipts.data??{},limits);
  const deliveries=visible.flatMap(h=>h.deliveries);
  const gradeSummary=needsSales?gradeTotals(tankSales(visible,result.data?.sales??[]),'Pump sales between tank readings by grade'):
    offload||slug==='fuel-deliveries'?gradeTotals(deliveries.map(d=>({fuel_grade:d.fuelGrade,volume:d.volumeDelivered})),'Delivered litres by grade'):
    slug==='atg-readings'?rowTotals([...new Map(sheet.rows.map(r=>[r[0],r])).values()],1,4,-1,'Latest stock by grade'):
    slug==='tank-stock-movement'?rowTotals(sheet.rows.filter(r=>r[4]!=null),1,4,-1,'Stock change by grade'):undefined;
  const active=deliveries.find(d=>deliveryKey(d)===selected);
  const saved=receipts.data?.[selected];
  const matches=completed.data?.history.flatMap(d=>d.receipts.filter(r=>r.tank.number===Number(active?.tank)&&r.manualAfter&&r.manualBefore)
    .map(r=>({id:d.id,label:d.form.reference+' · '+new Date(d.started).toLocaleString(),value:compare(r)?.dip,version:r.tank.version})))??[]
  const failed=result.isError||receipts.isError;
  const loading=result.isLoading||receipts.isLoading;
  const scope=periodLabel(period);
  return <div id="report-content" className="fuel-reports">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=tanks&day='+day}>{uiText('ui.Tank_Wet_Stock_Reports')}</Link>
        <h1>{uiLabel(title)}</h1><span>{uiLabel(description)}</span></div>
      <div className="fr-tools no-print"><ReportActions title={title} totals={[gradeSummary]} file={slug+'_'+from+'_'+to}
        disabled={!ready||failed||loading||!sheet.rows.length}
        sheet={{headers:['Station','Period',...sheet.headers],rows:sheet.rows.map(row=>[legacy?'Device records':stationName,scope,...row])}}/></div>
    </div>
    <div className="fr-box fr-tools no-print">
      <ReportPeriod value={period} datesOnly={false} change={v=>{setPeriod(v);setTank('');setSelected('');}}/>
      {!dips && <select value={tank} aria-label={uiText('common.tank')} onChange={e=>{setTank(e.target.value);setSelected('');}}>
        <option value="">{uiText('ui.All_tanks')}</option>{histories.map(({tank:t})=><option key={t.number} value={t.number}>{t.name} · {t.fuelType}</option>)}
      </select>}
      {dips && records.some(r=>!r.station_id) && <label><input type="checkbox" checked={legacy} onChange={e=>setLegacy(e.target.checked)}/>{' ' + uiText('ui.Include_older_device_entries_without_a_station_ID')}</label>}
      <button disabled={!ready||!station||result.isFetching} onClick={()=>{void result.refetch();if(offload) void receipts.refetch();}}>{uiText('common.refresh')}</button>
    </div>
    {rated && station && <VarianceLimits key={storageKey} limits={limits} storageKey={storageKey} onSave={values=>setLimits({key:storageKey,values})}/>}
    {!station?<Alert>{uiText('ui.Select_a_station')}</Alert>:!ready?<Alert>{uiText('ui.Choose_a_valid_date_range_ending_today_or_earlier')}</Alert>:loading?<Loader color="pink"/>:
      failed?<Alert color="red">{uiText('ui.Could_not_load_all_required_records_Refresh_to_try_again')}</Alert>:<>
      {offload && !!deliveries.length && <section className="fr-box no-print">
        <h2>{uiText('ui.Offloaded_volumes')}</h2>
        <p>{uiText('ui.Select_the_matching_offload_to_use_its_recorded_dip_volume_This')}</p>
        <select aria-label={uiText('ui.Delivery')} value={selected} onChange={e=>{setSelected(e.target.value);setError('');}}>
          <option value="">{uiText('ui.Choose_delivery')}</option>
          {deliveries.map(d=><option key={deliveryKey(d)} value={deliveryKey(d)}>{uiText('common.tank') + ' '}{d.tank} · {d.startTime} · {d.volumeDelivered} L</option>)}
        </select>
        {active && <form className="fr-tools" key={selected} onSubmit={e=>{
          e.preventDefault();
          const fields=new FormData(e.currentTarget);
          try{
            const previous=JSON.parse(localStorage.getItem(receiptKey)??'{}');
            const receipt=matches.find(r=>r.id===fields.get('delivery'))
            if(receipt?.value==null){setError('Select a completed delivery.');return}
            previous[selected]={atg:active.volumeDelivered,tank:active.tank,time:active.startTime,estimated:active.source==="pts-scan",note:Number(fields.get('note')),meter:Number(fields.get('meter')),dip:receipt.value,version:receipt.version,delivery:receipt.id};
            localStorage.setItem(receiptKey,JSON.stringify(previous));
            window.dispatchEvent(new Event('maestro-offloading'));
            setError('');setSelected('');void receipts.refetch();
          }catch{setError('Unable to save this record.');}
        }}>
          {(['note','meter'] as const).map((field,i)=><label key={field}>{['Delivery note','Meter'][i]} <input name={field} type="number" required min="0" step=".001" defaultValue={saved?.[field]}/></label>)}
          <label>{uiText('ui.Calibrated_receipt')}<select name="delivery" required><option value="">{uiText('ui.Choose_completed_delivery')}</option>
            {matches.map(r=><option key={r.id} value={r.id}>{r.label} · {r.value} L · V{r.version??'—'}</option>)}</select></label>
          {completed.isError&&<Alert>{uiText('ui.Delivery_register_unavailable')}</Alert>}
          <button className="fr-primary">{uiText('ui.Save_volumes')}</button>
        </form>}
        {error && <Alert color="red">{uiLabel(error)}</Alert>}
      </section>}
      <section className="fr-box">
        <h2><Icon/>{legacy?uiText('ui.Device_records'):stationName} · {scope}</h2>
        {sheet.note && <p>{reportNote(sheet.note??"")}</p>}
        <GradeTotals summary={gradeSummary}/>
        {sheet.rows.length?<><p>{sheet.rows.length}{' ' + uiText('ui.records')}</p><ReportTable sheet={sheet}/></>:<p>{uiText('ui.No_matching_records_for_this_period')}</p>}
      </section>
    </>}
  </div>;
}
