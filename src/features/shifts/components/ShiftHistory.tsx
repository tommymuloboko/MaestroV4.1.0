import { uiText, useUiLanguage } from '@/lib/i18n';
import {shiftLabels} from '../model/shiftLabels';
import {ApiError} from '@/lib/api/errors';
import type {StationShiftDto} from '../api/stationShifts.api';
import {useState} from 'react';
import {Modal,Loader} from '@mantine/core';
import {IconArrowRight,IconChevronLeft,IconChevronRight,IconClipboardCheck,IconDatabase,IconGasStation,IconSearch,IconClock,IconCircleCheck,IconUser,IconReceipt,IconDroplet,IconCoins} from '@tabler/icons-react';
import {useNavigate} from 'react-router-dom';
import {paths} from '@/routes/paths';
import {formatMoney} from '@/lib/utils/money';
import {useHandovers,type Item} from './Handover';
import {reconcilePumps} from '../model/reconciliation';
import {number as fmt,tankComparison} from './Reconciliation';
import './shift-history.css';

const date=(v:string)=>new Date(v).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
const time=(v:string)=>new Date(v).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});

const pageSize=5;

function Preview({item,label}:{item:Item;label:string}){
  useUiLanguage();
  const navigate=useNavigate();
  const [tanks,setTanks]=useState(false);
  const {snapshot:s,reconciliation:r}=item;
  const pumps=reconcilePumps(s.pumps,undefined,[]);
  const start=date(item.start_datetime),end=date(item.end_datetime);
  const duration=Math.floor((Date.parse(item.end_datetime)-Date.parse(item.start_datetime))/60000);
  const headings=tanks?['Tank','Product','Opening (L)','ATG (mm)','Manual (mm)','Diff. (mm)','Closing (L)','Water (mm)']:['Pump','Opening (L)','Closing (L)','Sold (L)','Source'];
  return <div className="sh-preview">
    <div className="sh-details">
      <div className="sh-id"><h3 title={item.id}>{label}</h3>
        <span className={r?'sh-ok':'sh-wait'}>{r?<IconCircleCheck/>:<IconClock/>}{r?uiText('ui.Reconciled'):uiText('ui.Pending_reconciliation')}</span>
      </div>
      <div className="sh-meta">
        <span><IconClock/>{start} · {time(item.start_datetime)} – {start!==end?end+' ':''}{time(item.end_datetime)}</span>
        <span>· {Math.floor(duration/60)}h {String(duration%60).padStart(2,'0')}m</span>
        <span title={'Readings by '+s.reader}><IconUser/>{s.shift.cashier||s.reader}</span>
      </div>
      <div className="sh-metrics">
        <div><IconCoins/><span>{uiText('ui.Total_sales')}<strong>{formatMoney(s.total)}</strong></span></div>
        <div><IconDroplet/><span>{uiText('ui.Metered_fuel')}<strong>{pumps.metered==null?'—':fmt(pumps.metered)+' L'}</strong></span></div>
        <div><IconReceipt/><span>{uiText('nav.transactions')}<strong>{s.transactions}</strong></span></div>
      </div>
      <div className="sh-switch">
        <button aria-pressed={!tanks} onClick={()=>setTanks(false)}><IconGasStation/>{uiText('ui.Pump_readings')}{s.pumps.length})</button>
        <button aria-pressed={tanks} onClick={()=>setTanks(true)}><IconDatabase/>{uiText('ui.Tank_readings_2')}{s.tanks.length})</button>
      </div>
      <div className="sh-table" key={String(tanks)}>
        <table aria-label={tanks?uiText('ui.Tank_readings'):uiText('ui.Pump_readings_2')}>
          <thead><tr>{headings.map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{tanks?s.tanks.map(t=>{
            const c=tankComparison(t);
            return <tr key={t.id} title={t.source+' · '+date(t.time)+' '+time(t.time)+' · '+(t.remarks||'')}>
              <th>{uiText('common.tank') + ' '}{t.number}</th><td>{t.grade}</td><td>{fmt(t.stock)}</td><td>{fmt(c.atg)}</td><td>{fmt(c.manual)}</td>
              <td>{fmt(c.diff)}</td><td><b>{fmt(t.litres)}</b></td><td>{fmt(t.water)}</td>
            </tr>;
          }):pumps.rows.map(p=><tr key={p.id}><th>{uiText('common.pump') + ' '}{p.id}</th><td>{fmt(p.opening)}</td><td>{fmt(p.closing)}</td><td><b>{fmt(p.sold)}</b></td><td>{p.source||'—'}</td></tr>)}</tbody>
          {!tanks&&pumps.rows.length>0&&<tfoot><tr><th colSpan={3}>{uiText('ui.Total_metered_fuel')}</th><td>{fmt(pumps.metered)} L</td><td/></tr></tfoot>}
        </table>
        {!(tanks?s.tanks:pumps.rows).length&&<p>{uiText('ui.No_readings_recorded')}</p>}
        {tanks&&s.tanks.map(t=><div className="sh-gauge" key={t.id}>
          <b>{uiText('common.tank') + ' '}{t.number} · {t.source}</b> · {date(t.time)} {time(t.time)}{' ' + uiText('ui.Opening_dip') + ' '}{fmt(t.opening)}{' ' + uiText('ui.mm_Capacity') + ' '}{fmt(t.capacity)} L
          {t.remarks&&<div>{t.remarks}</div>}
        </div>)}
        {r?.notes&&<p><b>{uiText('ui.Variance_explanation')}</b> · {r.notes}</p>}
        {tanks&&<p>{uiText('ui.Difference_manual_dip_ATG_dip_A_dash_means_no_reading_was_record')}</p>}
      </div>
    </div>
    <footer>
      <div>{r?<><b>{uiText('ui.Reconciled_by') + ' '}{r.by}</b><small>{uiText('common.cash') + ' '}{formatMoney(r.cash)}{' ' + uiText('ui.Variance_2') + ' '}{formatMoney(r.variance)}</small></>:
        <><b>{uiText('ui.Ready_for_review')}</b><small>{uiText('ui.Readings_by') + ' '}{s.reader}</small></>}</div>
      <button onClick={()=>navigate(paths.stationShiftDetails(item.id))}>{r?uiText('ui.View_reconciliation'):uiText('ui.Start_reconciliation')}<IconArrowRight/></button>
    </footer>
  </div>;
}

export function ShiftHistory({onClose,shifts}:{onClose:()=>void;shifts:StationShiftDto[]}){
  useUiLanguage();
  const navigate=useNavigate();
  const {data,error,refetch,isFetching}=useHandovers();
  const [filter,setFilter]=useState('All');
  const [query,setQuery]=useState('');
  const [selection,select]=useState('');
  const name=shiftLabels(shifts);
  const items=data?.items??[];
  const previous=shifts.filter(s=>s.end_datetime&&!items.some(i=>i.id===s.id));
  const [earlierQuery,setEarlierQuery]=useState('');
  const earlier=previous.filter(s=>[name(s.id),s.id,date(s.start_datetime),time(s.start_datetime),s.status].join(' ').toLowerCase().includes(earlierQuery.trim().toLowerCase()));
  const original=<div style={{display:'grid',padding:20,gap:10}}>
    <input type="search" aria-label={uiText('ui.Search_earlier_shifts')} placeholder={uiText('ui.Search_by_date_time_status_or_shift_ID')} value={earlierQuery} onChange={e=>setEarlierQuery(e.target.value)} style={{padding:10}}/>
    <p>{uiText('ui.These_shifts_have_no_automatic_handover_Open_a_shift_to_view_its')}</p>
    <div style={{display:'grid',gap:6,maxHeight:'50vh',overflowY:'auto'}}>
    {!earlier.length&&(previous.length?uiText('ui.No_matching_shifts'):uiText('ui.No_earlier_shifts'))}
    {earlier.map(s=><button style={{padding:12,textAlign:'left',cursor:'pointer'}} key={s.id} onClick={()=>{onClose();navigate(paths.stationShiftDetails(s.id))}}>
      {name(s.id)} ? {date(s.start_datetime)} {time(s.start_datetime)} - {s.status}
    </button>)}
    </div>
  </div>;
  const pending=items.filter(i=>!i.reconciliation);
  const done=items.filter(i=>i.reconciliation);
  const source=filter==='Pending'?pending:filter==='Reconciled'?done:[...pending,...done];
  const rows=source.filter(i=>[name(i.id),i.id,date(i.end_datetime),i.snapshot.reader,i.snapshot.shift.cashier,i.reconciliation?.by].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const index=Math.max(0,rows.findIndex(i=>i.id===selection));
  const start=Math.floor(index/pageSize)*pageSize;
  const current=rows[index];
  return <Modal opened onClose={onClose} centered size="min(95vw, 1230px)" radius="lg" padding={0}
    classNames={{content:'sh-modal',header:'sh-header'}}
    title={<span className="sh-title"><IconClipboardCheck/>{uiText('ui.Shift_reconciliation')}</span>}>
    {ApiError.isNotFound(error)?original:error?<div className="sh-empty">{uiText('ui.Could_not_load_shift_history') + ' '}<button disabled={isFetching} onClick={()=>refetch()}>{uiText('common.retry')}</button></div>:
      !data?<div className="sh-empty"><Loader/></div>:
      <div className="sh-layout">
        <div className="sh-list">
          <label><IconSearch/><input type="search" placeholder={uiText('ui.Search_shift_date_or_staff')} aria-label={uiText('ui.Search_shift_history')} value={query} onChange={e=>{setQuery(e.target.value);select('')}}/></label>
          <div className="sh-filters">{['All','Pending','Reconciled'].map((f,i)=>
            <button key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);select('')}}>{f} {[items,pending,done][i].length}</button>)}</div>
          <div className="sh-rows">{rows.slice(start,start+pageSize).map(item=>
            <button key={item.id} className="sh-row" aria-pressed={item===current} onClick={()=>select(item.id)}>
              <span><b title={item.id}>{name(item.id)}</b><strong>{formatMoney(item.snapshot.total)}</strong></span>
              <span><small>{date(item.end_datetime)} · {time(item.end_datetime)}</small>
                <em className={item.reconciliation?'sh-ok':'sh-wait'}>{item.reconciliation?uiText('ui.Reconciled'):uiText('common.pending')}</em></span>
            </button>)}</div>
          {rows.length>pageSize&&<div className="sh-pages">
            <button disabled={!start} aria-label={uiText('ui.Previous_shifts')} onClick={()=>select(rows[start-pageSize].id)}><IconChevronLeft/></button>
            {start+1}–{Math.min(start+pageSize,rows.length)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{rows.length}
            <button disabled={start+pageSize>=rows.length} aria-label={uiText('ui.Next_shifts')} onClick={()=>select(rows[start+pageSize].id)}><IconChevronRight/></button>
          </div>}
        </div>
        {current?<Preview key={current.id} item={current} label={name(current.id)}/>:<div className="sh-empty">{items.length?uiText('ui.No_shifts_match_your_search_or_filter'):uiText('ui.No_closed_shifts_yet')}</div>}
      </div>}
    {!error&&data&&previous.length>0&&<details><summary>{uiText('ui.Earlier_shifts')}{previous.length})</summary>{original}</details>}
  </Modal>;
}
