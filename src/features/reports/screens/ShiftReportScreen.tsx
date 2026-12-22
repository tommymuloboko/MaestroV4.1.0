import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Alert, Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { getShiftSummary, getShiftPtsSales } from '@/features/shifts/api/stationShifts.api';
import type { XReadReport } from '@/features/shifts/screens/ShiftCashupScreen';
import { paths } from '@/routes/paths';
import { isUnclosed, shiftSheet, stamp, type CashBook, type ShiftData } from '../shiftData';
import type { ShiftReport } from '../shiftLibrary';
import { ReportActions, ReportTable } from '../components/FuelReportParts';
import { ShiftCashRecords } from '../components/ShiftCashRecords';
import { stationShifts } from '../stationShifts';
import './fuelReports.css';

function read<T>(key:string):T|undefined {
  const value=localStorage.getItem(key);
  return value?JSON.parse(value):undefined;
}

export function ShiftReportScreen({report}:{report:ShiftReport}) {
  const {slug,title,description}=report;
  const {user}=useAuth();
  const {stationName}=useStationConfig();
  const station=user?.stationId || getStoredStationId() || '';
  const [params]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const [day,setDay]=useState(chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today);
  const [shiftId,setShiftId]=useState('');
  const [revision,setRevision]=useState(0);
  const [saveError,setSaveError]=useState('');
  const current=slug==='x-read';
  const unclosed=slug==='unclosed-shifts';
  const daily=slug==='day-end';
  const local=['cash-denominations','safe-drops','cash-movements'].includes(slug);
  const shifts=useQuery({queryKey:['reports','station-shifts',station],queryFn:()=>stationShifts(station),
    enabled:!!station,refetchInterval:current||unclosed?30000:false});
  const eligible=(shifts.data??[]).filter(s=>{
    if(unclosed) return isUnclosed(s);
    if(current) return s.status==='open' && !s.end_datetime;
    return getLocalDayKey(new Date(s.start_datetime))===day && (slug!=='z-read' || !isUnclosed(s));
  });
  const selectedId=eligible.some(s=>s.id===shiftId)?shiftId:eligible[0]?.id;
  const selected=unclosed || daily?eligible:eligible.filter(s=>s.id===selectedId);
  const bookKey=(id:string)=>'maestro_report_cash_'+station+'_'+id;
  const results=useQueries({queries:selected.map(shift=>({
    queryKey:['reports','shift-detail',station,shift.id,shift.status,slug,revision],
    enabled:!unclosed,
    refetchInterval:current?30000:false as const,
    queryFn:async():Promise<ShiftData>=>{
      if(current) return {shift,book:{movements:[]},livePumps:(await getShiftPtsSales(shift.id)).pump_totals};
      const book=read<CashBook>(bookKey(shift.id))??{movements:[]};
      const bank=read<{counts:Record<string,number>}>('maestro_banking_count_'+shift.id);
      if(!book.counts && bank?.counts) book.counts=bank.counts;
      const saved=read<XReadReport>('maestro_xread_'+shift.id);
      const closing=saved?.shiftId===shift.id && saved.cashup?.status==='submitted' && !isUnclosed(shift)?saved:undefined;
      if(local) return {shift,book,closing};

      const summary=await getShiftSummary(shift.id);
      if(!summary.success || summary.shift.id!==shift.id) throw new Error('Shift summary unavailable');
      return {shift,book,closing,summary};
    },
  }))});
  const details:ShiftData[]=unclosed ? selected.map(shift=>({shift,book:{movements:[]}})):
    results.flatMap(result=>result.data?[result.data]:[]);
  const loading=shifts.isLoading || results.some(r=>r.isLoading);
  const failed=shifts.isError || results.some(r=>r.isError);
  const sheet=shiftSheet(slug,details);
  const ready=!!station && !failed && !loading && !!sheet.rows.length;
  const scope=unclosed?'All open or incomplete shifts':current?'Current shift':'Shift start date · '+day;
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
      <div><Link className="no-print" to={'/reports?library=shifts&day='+day}>← Shift &amp; Cashier Reports</Link>
        <h1>{title}</h1>{daily&&<Link className="no-print" to={'/run-day-end?day='+day}>Run Day End → </Link>}<span>{description}</span></div>
      <div className="fr-tools no-print"><ReportActions disabled={!ready} file={slug+'_'+(current||unclosed?today:day)}
        sheet={{headers:['Station','Scope',...sheet.headers],rows:sheet.rows.map(row=>[stationName,scope,...row])}}/></div>
    </div>
    <div className="fr-tools fr-box no-print">
      {!current && !unclosed && <label>Shift start date <input type="date" max={today} value={day}
        onChange={e=>{if(e.target.value && e.target.validity.valid){setDay(e.target.value);setShiftId('');setSaveError('');}}}/></label>}
      {!daily && !unclosed && !!eligible.length && <select aria-label="Shift" value={selectedId} onChange={e=>{setShiftId(e.target.value);setSaveError('');}}>
        {eligible.map(s=><option key={s.id} value={s.id}>{stamp(s.start_datetime)} · {s.status} · {s.id}</option>)}
      </select>}
      <button onClick={()=>{void shifts.refetch();setRevision(n=>n+1);}}>Refresh</button>
      {selected.length===1 && <Link to={paths.stationShiftDetails(selectedShift.id)}>Shift details</Link>}
    </div>
    {!station?<Alert color="orange">No station selected.</Alert>:loading?<Loader color="pink"/>:failed?
      <Alert color="red">Could not load all shift records. Refresh to retry.</Alert>:<>
      {local && details[0] && <ShiftCashRecords key={details[0].shift.id} book={details[0].book} save={save}
        cashier={user?.name||user?.username||''} denominations={slug==='cash-denominations'} safeOnly={slug==='safe-drops'}/>}
      {saveError && <Alert color="red">{saveError}</Alert>}
      <section className="fr-box">
        <h2>{stationName} · {scope}</h2>
        {selected.length===1 && <p>{stamp(selectedShift.start_datetime)} - {selectedShift.end_datetime?stamp(selectedShift.end_datetime):'Open'}</p>}
        {sheet.note && <p>{sheet.note}</p>}
        {sheet.rows.length ? <><p>Amounts in ZMW · Volumes in litres</p><ReportTable sheet={sheet}/></> :
          <p>{!eligible.length?(current?'No open shift.':unclosed?'No unclosed shifts.':slug==='z-read'?'No closed shifts started on this date.':'No shifts started on this date.'):'No records for this shift.'}</p>}
      </section>
    </>}
  </div>;
}
