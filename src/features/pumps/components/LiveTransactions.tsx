import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useMediaQuery } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import { IconBroadcast, IconCircleCheck, IconDroplet, IconGasStation, IconSearch } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import type { PumpTransactionRecord } from '@/features/dashboard/api/dashboard.types';
import type { FuelGrade } from '@/features/forecourt/api/forecourt.types';
import type { Pump } from '@/types/pumps';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { paths } from '@/routes/paths';
import './transactions.css';

interface Props {
  day: string;
  today: string;
  onDate: (value: string) => void;
  rows?: PumpTransactionRecord[];
  pumps: Pump[];
  prices: FuelGrade[];
  loading: boolean;
  pumpError: boolean;
}

const colors = ['#cb0056','#a5afbe','#744ac9','#00897b','#eb904c'];
const pumpName = (n: number) => 'Pump ' + String(n).padStart(2,'0');
const decimal = (n: number) => n.toLocaleString('en-US',{ minimumFractionDigits:2, maximumFractionDigits:2 });
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB');

function Elapsed({ start }: { start: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()),1000);
    return () => clearInterval(timer);
  },[]);
  const seconds = Math.max(0, Math.floor((now - Date.parse(start))/1000));
  if (!Number.isFinite(seconds)) return <>-</>;
  return <>{[Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60].map(n => String(n).padStart(2,'0')).join(':')}</>;
}

export function LiveTransactions({day,today,onDate,rows,pumps,prices,loading,pumpError}: Props) {
  useUiLanguage();
  const [query,setQuery] = useState('');
  const [fuel,setFuel] = useState('');
  const [pump,setPump] = useState('');
  const [page,setPage] = useState(0);
  const live = day === today;
  const active = live && !pumpError ? pumps.flatMap(p => {
    const tx = p.currentTransaction;
    if (p.status !== 'fueling' || !tx) return [];
    return [{
      id:'live-'+p.id, number:'-', pump:p.number, date:tx.startTime, name:'-', grade:tx.fuelType || 'Unknown',
      volume:tx.volume, amount:tx.amount, price:prices.find(g => g.Name === tx.fuelType)?.Price,
      payment:'-', fueling:true,
    }];
  }) : [];
  const completed = (rows ?? []).map(row => ({
    id:[row.Pump,row.Transaction,row.DateTime].join('-'), number:String(row.Transaction).padStart(3,'0'),
    pump:row.Pump, date:row.DateTime,
    name:row.AttendantName || (row.UserId ? 'User '+row.UserId : '-'),
    grade:row.FuelGradeName || 'Unknown', volume:Number(row.Volume), amount:Number(row.Amount),
    price:row.Price, payment:row.PaymentMethod || (row.IsPaid === true ? 'Paid' : row.IsPaid === false ? 'Unpaid' : '-'),
    fueling:false,
  })).sort((a,b) => Date.parse(b.date)-Date.parse(a.date));
  const all = [...active,...completed];
  const volumes = new Map<string,number>();
  let total = 0;
  for (const item of completed) {
    total += item.volume;
    volumes.set(item.grade,(volumes.get(item.grade) ?? 0)+item.volume);
  }
  let angle = 0;
  const slices = [...volumes].map(([grade,volume],i) => {
    const start = angle;
    const share = total ? volume*100/total : 0;
    angle += share;
    return {grade,volume,share,color:colors[i%colors.length],start,end:angle};
  });
  const counts = new Map<string,number>();
  for (const row of all) counts.set(row.grade,(counts.get(row.grade) ?? 0)+1);
  const search = query.trim().toLowerCase();
  const filtered = all.filter(row => (!pump || String(row.pump) === pump) && (!fuel || row.grade === fuel) &&
    (!search || [row.number, pumpName(row.pump), row.name, row.grade, row.payment, row.amount,
      time(row.date), row.fueling ? 'fueling' : 'completed'].join(' ').toLowerCase().includes(search)));
  const compact = useMediaQuery('(max-width: 1280px) and (max-height: 800px)');
  const size = compact ? 4 : 8;
  const pages = Math.max(1,Math.ceil(filtered.length/size));
  const index = Math.min(page,pages-1);
  const pumpNumbers = [...new Set([...pumps.map(p => p.number),...all.map(r => r.pump)])].sort((a,b)=>a-b);
  return <>
    <div className="tx-toolbar">
      <div className="tx-grades">
        {['',...new Set([...counts.keys(),...(fuel ? [fuel] : [])])].map(name =>
          <button key={name} aria-pressed={fuel === name} onClick={() => {setFuel(name);setPage(0);}}>
            {name || uiText('manageShifts.allTransactions')} ({name ? counts.get(name) ?? 0 : all.length})
          </button>)}
      </div>
      <input aria-label={uiText('ui.Transaction_date')} type="date" max={today} value={day} onChange={e => {
        if (e.target.validity.valid) {onDate(e.target.value); setPage(0); setFuel(''); setPump('');}
      }}/>
      <label><IconSearch size={18}/><input type="search" aria-label={uiText('ui.Search_transactions')} placeholder={uiText('ui.Search_transaction')}
        value={query} onChange={e => {setQuery(e.target.value);setPage(0);}}/></label>
      <select aria-label={uiText('ui.Filter_by_pump')} value={pump} onChange={e => {setPump(e.target.value);setPage(0);}}>
        <option value="">{uiText('reports.pumpTotals.allPumps')}</option>
        {pumpNumbers.map(n => <option key={n} value={n}>{pumpName(n)}</option>)}
      </select>
    </div>
    <div className="tx-content">
      <section className="tx-sales">
        <div className="tx-scroll">
          <table>
            <thead><tr>{['#','Time','Pump','Attendant','Fuel Grade','Volume (L)','Unit Price',`Amount (${stationCurrency.code})`,'Payment','Status'].map(title =>
              <th key={title}>{title}</th>)}</tr></thead>
            <tbody>{filtered.slice(index*size,index*size+size).map(row =>
              <tr key={row.id} data-live={row.fueling}>
                <td>{row.number}</td><td>{time(row.date)}</td>
                <td><Link to={paths.pumpTransactions(pumps.find(p=>p.number===row.pump)?.id ?? String(row.pump))}>{pumpName(row.pump)}</Link></td>
                <td title={row.name}>{row.name}</td><td><IconDroplet size={15}/>{row.grade}</td>
                <td><b>{decimal(row.volume)}</b></td><td>{row.price == null ? '-' : decimal(Number(row.price))}</td>
                <td><b>{decimal(row.amount)}</b></td><td>{row.payment}</td>
                <td><span>{row.fueling ? uiText('pumps.status.fueling') : uiText('ui.Completed')}</span></td>
              </tr>)}</tbody>
          </table>
          {!filtered.length && <p>{loading ? uiText('ui.Loading_transactions') : !rows ? uiText('ui.Transaction_report_unavailable') : uiText('ui.No_matching_transactions')}</p>}
        </div>
        {pages > 1 && <div className="tx-pagination">
          <button disabled={index===0} onClick={()=>setPage(index-1)}>{uiText('ui.Previous')}</button>
          {index*size+1}-{Math.min(filtered.length,(index+1)*size)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{filtered.length}
          <button disabled={index+1===pages} onClick={()=>setPage(index+1)}>{uiText('ui.Next_2')}</button>
        </div>}
      </section>
      <section className="tx-sold">
        <h2>{uiText('ui.Fuel_Sold') + ' '}{live ? uiText('ui.Today') : day}</h2>
        <div>
          <div className="tx-ring" style={{background:total ? 'conic-gradient('+slices.map(s => s.color+' '+s.start+'% '+s.end+'%').join(',')+')' : '#e8ebf1'}}>
            <div><b>{rows ? formatVolume(total) : '-'}</b>{uiText('ui.Total_Sold')}</div>
          </div>
          <ul>{slices.map(s => <li key={s.grade}><i style={{background:s.color}}/>{s.grade}
            <strong>{formatVolume(s.volume)}</strong>({s.share.toFixed(1)}%)</li>)}</ul>
        </div>
      </section>
      <section className="tx-activity">
        <h2><IconBroadcast/>{live ? uiText('ui.Live_Activity') : uiText('ui.Recent_Activity')}</h2>
        {pumpError && live && <p>{uiText('ui.Live_pump_readings_unavailable')}</p>}
        {!all.length && <p>{loading ? uiText('ui.Loading') : uiText('ui.No_activity_available')}</p>}
        {all.slice(0,3).map(row => <div key={row.id} data-live={row.fueling}>
          {row.fueling ? <IconGasStation/> : <IconCircleCheck/>}
          <div><strong>{pumpName(row.pump)} - <em>{row.fueling ? uiText('pumps.status.fueling') : uiText('ui.Completed')}</em></strong>
            {row.grade} · {formatVolume(row.volume)} · {formatMoney(row.amount)}</div>
          <time>{row.fueling ? <Elapsed start={row.date}/> : time(row.date)}</time>
        </div>)}
      </section>
    </div>
  </>;
}
