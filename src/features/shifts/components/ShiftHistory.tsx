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
const name=(id:string)=>id.startsWith('demo-')?id.toUpperCase():id;
const pageSize=5;

function Preview({item}:{item:Item}){
  const navigate=useNavigate();
  const [tanks,setTanks]=useState(false);
  const {snapshot:s,reconciliation:r}=item;
  const pumps=reconcilePumps(s.pumps,undefined,[]);
  const start=date(item.start_datetime),end=date(item.end_datetime);
  const duration=Math.floor((Date.parse(item.end_datetime)-Date.parse(item.start_datetime))/60000);
  const headings=tanks?['Tank','Product','Opening (L)','ATG (mm)','Manual (mm)','Diff. (mm)','Closing (L)','Water (mm)']:['Pump','Opening (L)','Closing (L)','Sold (L)','Source'];
  return <div className="sh-preview">
    <div className="sh-details">
      <div className="sh-id"><h3 title={item.id}>{name(item.id)}</h3>
        <span className={r?'sh-ok':'sh-wait'}>{r?<IconCircleCheck/>:<IconClock/>}{r?'Reconciled':'Pending reconciliation'}</span>
      </div>
      <div className="sh-meta">
        <span><IconClock/>{start} · {time(item.start_datetime)} – {start!==end?end+' ':''}{time(item.end_datetime)}</span>
        <span>· {Math.floor(duration/60)}h {String(duration%60).padStart(2,'0')}m</span>
        <span title={'Readings by '+s.reader}><IconUser/>{s.shift.cashier||s.reader}</span>
      </div>
      <div className="sh-metrics">
        <div><IconCoins/><span>Total sales<strong>{formatMoney(s.total)}</strong></span></div>
        <div><IconDroplet/><span>Metered fuel<strong>{pumps.metered==null?'—':fmt(pumps.metered)+' L'}</strong></span></div>
        <div><IconReceipt/><span>Transactions<strong>{s.transactions}</strong></span></div>
      </div>
      <div className="sh-switch">
        <button aria-pressed={!tanks} onClick={()=>setTanks(false)}><IconGasStation/>Pump readings ({s.pumps.length})</button>
        <button aria-pressed={tanks} onClick={()=>setTanks(true)}><IconDatabase/>Tank readings ({s.tanks.length})</button>
      </div>
      <div className="sh-table" key={String(tanks)}>
        <table aria-label={tanks?'Tank readings':'Pump readings'}>
          <thead><tr>{headings.map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{tanks?s.tanks.map(t=>{
            const c=tankComparison(t);
            return <tr key={t.id} title={t.source+' · '+date(t.time)+' '+time(t.time)+' · '+(t.remarks||'')}>
              <th>Tank {t.number}</th><td>{t.grade}</td><td>{fmt(t.stock)}</td><td>{fmt(c.atg)}</td><td>{fmt(c.manual)}</td>
              <td>{fmt(c.diff)}</td><td><b>{fmt(t.litres)}</b></td><td>{fmt(t.water)}</td>
            </tr>;
          }):pumps.rows.map(p=><tr key={p.id}><th>Pump {p.id}</th><td>{fmt(p.opening)}</td><td>{fmt(p.closing)}</td><td><b>{fmt(p.sold)}</b></td><td>{p.source||'—'}</td></tr>)}</tbody>
          {!tanks&&pumps.rows.length>0&&<tfoot><tr><th colSpan={3}>Total metered fuel</th><td>{fmt(pumps.metered)} L</td><td/></tr></tfoot>}
        </table>
        {!(tanks?s.tanks:pumps.rows).length&&<p>No readings recorded.</p>}
        {tanks&&s.tanks.map(t=><div className="sh-gauge" key={t.id}>
          <b>Tank {t.number} · {t.source}</b> · {date(t.time)} {time(t.time)} · Opening dip {fmt(t.opening)} mm · Capacity {fmt(t.capacity)} L
          {t.remarks&&<div>{t.remarks}</div>}
        </div>)}
        {r?.notes&&<p><b>Variance explanation</b> · {r.notes}</p>}
        {tanks&&<p>Difference = manual dip − ATG dip. A dash means no reading was recorded.</p>}
      </div>
    </div>
    <footer>
      <div>{r?<><b>Reconciled by {r.by}</b><small>Cash {formatMoney(r.cash)} · Variance {formatMoney(r.variance)}</small></>:
        <><b>Ready for review</b><small>Readings by {s.reader}</small></>}</div>
      <button onClick={()=>navigate(paths.stationShiftDetails(item.id))}>{r?'View reconciliation':'Start reconciliation'}<IconArrowRight/></button>
    </footer>
  </div>;
}

export function ShiftHistory({onClose,shifts}:{onClose:()=>void;shifts:StationShiftDto[]}){
  const navigate=useNavigate();
  const {data,error,refetch,isFetching}=useHandovers();
  const [filter,setFilter]=useState('All');
  const [query,setQuery]=useState('');
  const [selection,select]=useState('');
  const items=data?.items??[];
  const previous=shifts.filter(s=>s.end_datetime&&!items.some(i=>i.id===s.id));
  const [earlierQuery,setEarlierQuery]=useState('');
  const earlier=previous.filter(s=>[s.id,date(s.start_datetime),time(s.start_datetime),s.status].join(' ').toLowerCase().includes(earlierQuery.trim().toLowerCase()));
  const original=<div style={{display:'grid',padding:20,gap:10}}>
    <input type="search" aria-label="Search earlier shifts" placeholder="Search by date, time, status or shift ID" value={earlierQuery} onChange={e=>setEarlierQuery(e.target.value)} style={{padding:10}}/>
    <p>These shifts have no automatic handover. Open a shift to view its details and recorded cash-ups.</p>
    <div style={{display:'grid',gap:6,maxHeight:'50vh',overflowY:'auto'}}>
    {!earlier.length&&(previous.length?'No matching shifts.':'No earlier shifts.')}
    {earlier.map(s=><button style={{padding:12,textAlign:'left',cursor:'pointer'}} key={s.id} onClick={()=>{onClose();navigate(paths.stationShiftDetails(s.id))}}>
      {date(s.start_datetime)} {time(s.start_datetime)} - {s.status}
    </button>)}
    </div>
  </div>;
  const pending=items.filter(i=>!i.reconciliation);
  const done=items.filter(i=>i.reconciliation);
  const source=filter==='Pending'?pending:filter==='Reconciled'?done:[...pending,...done];
  const rows=source.filter(i=>[i.id,date(i.end_datetime),i.snapshot.reader,i.snapshot.shift.cashier,i.reconciliation?.by].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const index=Math.max(0,rows.findIndex(i=>i.id===selection));
  const start=Math.floor(index/pageSize)*pageSize;
  const current=rows[index];
  return <Modal opened onClose={onClose} centered size="min(95vw, 1230px)" radius="lg" padding={0}
    classNames={{content:'sh-modal',header:'sh-header'}}
    title={<span className="sh-title"><IconClipboardCheck/>Shift reconciliation</span>}>
    {ApiError.isNotFound(error)?original:error?<div className="sh-empty">Could not load shift history. <button disabled={isFetching} onClick={()=>refetch()}>Retry</button></div>:
      !data?<div className="sh-empty"><Loader/></div>:
      <div className="sh-layout">
        <div className="sh-list">
          <label><IconSearch/><input type="search" placeholder="Search shift, date or staff" aria-label="Search shift history" value={query} onChange={e=>{setQuery(e.target.value);select('')}}/></label>
          <div className="sh-filters">{['All','Pending','Reconciled'].map((f,i)=>
            <button key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);select('')}}>{f} {[items,pending,done][i].length}</button>)}</div>
          <div className="sh-rows">{rows.slice(start,start+pageSize).map(item=>
            <button key={item.id} className="sh-row" aria-pressed={item===current} onClick={()=>select(item.id)}>
              <span><b title={item.id}>{name(item.id)}</b><strong>{formatMoney(item.snapshot.total)}</strong></span>
              <span><small>{date(item.end_datetime)} · {time(item.end_datetime)}</small>
                <em className={item.reconciliation?'sh-ok':'sh-wait'}>{item.reconciliation?'Reconciled':'Pending'}</em></span>
            </button>)}</div>
          {rows.length>pageSize&&<div className="sh-pages">
            <button disabled={!start} aria-label="Previous shifts" onClick={()=>select(rows[start-pageSize].id)}><IconChevronLeft/></button>
            {start+1}–{Math.min(start+pageSize,rows.length)} of {rows.length}
            <button disabled={start+pageSize>=rows.length} aria-label="Next shifts" onClick={()=>select(rows[start+pageSize].id)}><IconChevronRight/></button>
          </div>}
        </div>
        {current?<Preview key={current.id} item={current}/>:<div className="sh-empty">{items.length?'No shifts match your search or filter.':'No closed shifts yet.'}</div>}
      </div>}
    {!error&&data&&previous.length>0&&<details><summary>Earlier shifts ({previous.length})</summary>{original}</details>}
  </Modal>;
}
