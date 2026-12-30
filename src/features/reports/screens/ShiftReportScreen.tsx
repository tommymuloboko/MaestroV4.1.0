import { reportNote } from '../reportLanguage';
﻿import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, inPeriod, periodLabel } from '../fuelData';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Alert, Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import {readSales} from '@/features/shifts/api/stationShifts.hooks';
import { getShiftSummary, getShiftPtsSales } from '@/features/shifts/api/stationShifts.api';
import type { XReadReport } from '@/features/shifts/screens/ShiftCashupScreen';
import { isUnclosed, xReadData, shiftSheet, stamp, type CashBook, type ShiftData } from '../shiftData';
import type { ShiftReport } from '../shiftLibrary';
import { ReportActions, ReportTable } from '../components/FuelReportParts';
import { ShiftCashRecords } from '../components/ShiftCashRecords';
import {useShiftOpeners} from '@/features/shifts/model/useShiftOpeners';
import {shiftLabels} from '@/features/shifts/model/shiftLabels';
import { stationShifts } from '../stationShifts';
import './fuelReports.css';

function read<T>(key:string):T|undefined {
  const value=localStorage.getItem(key);
  return value?JSON.parse(value):undefined;
}

export function ShiftReportScreen({report}:{report:ShiftReport}) {
  useUiLanguage();
  const {slug,title,description}=report;
  const {user}=useAuth();
  const {stationName}=useStationConfig();
  const station=user?.stationId || getStoredStationId() || '';
  const [params]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const initialDay=(chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today);
  const [shiftId,setShiftId]=useState('');
  const [revision,setRevision]=useState(0);
  const [saveError,setSaveError]=useState('');
  const current=slug==='x-read';
  const unclosed=slug==='unclosed-shifts';
  const [filterStarts,setFilterStarts]=useState(false);
  const [period,setPeriod]=useState<Range>({from:reportStart(params,initialDay),to:initialDay});
  const day=period.to;
  const daily=slug==='day-end';
  const local=['cash-denominations','safe-drops','cash-movements'].includes(slug);
  const shifts=useQuery({queryKey:['reports','station-shifts',station],queryFn:()=>stationShifts(station),
    enabled:!!station,refetchInterval:current||unclosed?30000:false});
  const eligible=(shifts.data??[]).filter(s=>{
    if(filterStarts&&!inPeriod(s.start_datetime,period))return false;
    if(unclosed) return isUnclosed(s);
    if(current) return s.status==='open' && !s.end_datetime;
    return inPeriod(s.start_datetime,period) && (slug!=='z-read' || !isUnclosed(s));
  });
  const selectedId=eligible.some(s=>s.id===shiftId)?shiftId:eligible[0]?.id;
  const selected=unclosed || daily?eligible:eligible.filter(s=>s.id===selectedId);
  const bookKey=(id:string)=>'maestro_report_cash_'+station+'_'+id;
  const results=useQueries({queries:selected.map(shift=>({
    queryKey:['reports','shift-detail',station,shift.id,shift.status,slug,revision],
    enabled:!unclosed,
    refetchInterval:current?30000:false as const,
    queryFn:async():Promise<ShiftData>=>{
      if(current)return xReadData(shift,readSales);
      const book=read<CashBook>(bookKey(shift.id))??{movements:[]};
      const bank=read<{counts:Record<string,number>}>('maestro_banking_count_'+shift.id);
      if(!book.counts && bank?.counts) book.counts=bank.counts;
      const saved=read<XReadReport>('maestro_xread_'+shift.id);
      const closing=saved?.shiftId===shift.id && saved.cashup?.status==='submitted' && !isUnclosed(shift)?saved:undefined;
      if(local) return {shift,book,closing};

      const summary=await getShiftSummary(shift.id);
      if(!summary.success || summary.shift.id!==shift.id) throw new Error('Shift summary unavailable');
      const sales=await getShiftPtsSales(shift.id).catch(()=>undefined);
      return {shift,book,closing,summary,sales:sales?.transactions};
    },
  }))});
  const details:ShiftData[]=unclosed ? selected.map(shift=>({shift,book:{movements:[]}})):
    results.flatMap(result=>result.data?[result.data]:[]);
  const loading=shifts.isLoading || results.some(r=>r.isLoading);
  const failed=shifts.isError || results.some(r=>r.isError);
  const openedBy=useShiftOpeners(unclosed?selected:[]);
  const label=shiftLabels(shifts.data??[]);
  const sheet=shiftSheet(slug,details,label,openedBy);
  const gradeSummary=gradeTotals(details.flatMap(d=>{
    const pumps=d.livePumps??d.summary?.pts_totals_per_pump??[];
    const count=pumps.reduce((n,p)=>n+Number(p.txn_count),0);
    if(d.sales?.length&&(!count||count===d.sales.length)){
      return d.sales.map(t=>({fuel_grade:t.fuel_grade??t.FuelGradeName,
        volume:t.volume??t.Volume,amount:t.amount??t.Amount}));
    }
    return pumps.map(p=>({fuel_grade:'Unspecified',volume:p.total_volume,amount:p.total_amount}));
  }),'Shift fuel sales by grade');
  const ready=!!station && !failed && !loading && !!sheet.rows.length;
  const scope=filterStarts?'Shift starts · '+periodLabel(period):unclosed?'All open or incomplete shifts':current?'Current shift':'Shift starts · '+periodLabel(period);
  const selectedShift=selected[0];
  const save=(book:CashBook)=>{
    try {
      localStorage.setItem(bookKey(selectedShift.id),JSON.stringify(book));
      setRevision(n=>n+1);
      setSaveError('');
      return true;
    } catch {
      setSaveError('The record could not be saved on this device.');
      return false;
    }
  };
  return <div id="report-content" className="fuel-reports">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=shifts&day='+day}>{uiText('ui.Shift_Cashier_Reports')}</Link>
        <h1>{uiLabel(title)}</h1>{daily&&<Link className="no-print" to={'/run-day-end?day='+day}>{uiText('ui.Run_Day_End_2') + ' '}</Link>}<span>{uiLabel(description)}</span></div>
      <div className="fr-tools no-print"><ReportActions title={title} totals={[gradeSummary]} disabled={!ready} file={slug+'_'+(current||unclosed?today:day)}
        sheet={{headers:['Station','Scope',...sheet.headers],rows:sheet.rows.map(row=>[stationName,scope,...row])}}/></div>
    </div>
    <div className="fr-tools fr-box no-print">
      <ReportPeriod empty={(current||unclosed)&&!filterStarts} label={slug==='cash-variance'?uiText('ui.Date_Time_Range'):uiText('ui.Shift_start')} value={period} change={v=>{setPeriod(v);setFilterStarts(true);setShiftId('');setSaveError('');}}/>
      {(current||unclosed)&&filterStarts&&<button onClick={()=>setFilterStarts(false)}>{uiText('ui.All_dates')}</button>}
      {!daily && !unclosed && !!eligible.length && <select aria-label={uiText('ui.Shift')} value={selectedId} onChange={e=>{setShiftId(e.target.value);setSaveError('');}}>
        {eligible.map(s=><option key={s.id} value={s.id}>{stamp(s.start_datetime)} · {s.status} · {label(s.id)}</option>)}
      </select>}
      <button onClick={()=>{void shifts.refetch();setRevision(n=>n+1);}}>{uiText('common.refresh')}</button>
    </div>
    {!station?<Alert color="orange">{uiText('ui.No_station_selected')}</Alert>:loading?<Loader color="pink"/>:failed?
      <Alert color="red">{current&&!shifts.isError?uiText('ui.Could_not_load_complete_pump_sales_for_this_shift_Refresh_to_ret'):uiText('ui.Could_not_load_all_shift_records_Refresh_to_retry')}</Alert>:<>
      {local && details[0] && <ShiftCashRecords key={details[0].shift.id} book={details[0].book} save={save}
        cashier={user?.name||user?.username||''} denominations={slug==='cash-denominations'} safeOnly={slug==='safe-drops'}/>}
      {saveError && <Alert color="red">{saveError}</Alert>}
      <section className="fr-box">
        <h2>{stationName} · {scope}</h2>
        {selected.length===1 && <p>{stamp(selectedShift.start_datetime)} - {selectedShift.end_datetime?stamp(selectedShift.end_datetime):uiText('ui.Open')}</p>}
        {sheet.note && <p>{reportNote(sheet.note??"")}</p>}
        <GradeTotals summary={gradeSummary}/>
        {sheet.rows.length ? <><p>{uiText('ui.Amounts_in') + ' '}{stationCurrency.code}{' ' + uiText('ui.Volumes_in_litres')}</p><ReportTable sheet={sheet}/></> :
          <p>{!eligible.length?(current?uiText('ui.No_open_shift'):unclosed?uiText('ui.No_unclosed_shifts'):slug==='z-read'?uiText('ui.No_closed_shifts_started_in_this_range'):uiText('ui.No_shifts_started_in_this_range')):uiText('ui.No_records_for_this_shift')}</p>}
      </section>
    </>}
  </div>;
}
