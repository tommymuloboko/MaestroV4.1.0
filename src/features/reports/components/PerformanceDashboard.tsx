import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { IconUsers, IconGasStation, IconCoins, IconDroplet, IconTrophy, IconChartBar } from '@tabler/icons-react';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import type { AttendantGroup } from '../api/ptsLiveReports.api';

const colors = ['#e90069','#5270bb','#ff9000','#263a86','#719883','#b6b9cb'];
const label = (a: AttendantGroup) => a.attendant_name?.trim() || a.tag || 'Untagged';


interface Props {
  actions: ReactNode;
  rows: AttendantGroup[];
  totals: {totalSales:number; totalVolume:number; totalTxns:number};
}

export function isRanked(a:AttendantGroup) {
  return !!a.attendant_id || (!!a.attendant_name?.trim() && !/^(untagged|unknown|unassigned)$/i.test(a.attendant_name.trim()));
}

function Trophy({rank}:{rank:number}) {
  const id='ap-metal-'+rank;
  const metal='url(#'+id+')';
  return <svg viewBox="0 0 180 142" className="ap-cup" role="img" aria-label={['Gold','Silver','Bronze'][rank-1]+' trophy, rank '+rank}>
    <defs><linearGradient id={id}>
      {['var(--edge)','var(--metal)','var(--light)','#fff','var(--metal)','var(--edge)','var(--light)'].map((c,i)=>
        <stop key={i} offset={i/6} stopColor={c}/>)}
    </linearGradient></defs>
    <path d="M50 21 Q4 3 23 46 Q31 65 63 74 M130 21 Q176 3 157 46 Q149 65 117 74" fill="none" stroke={metal} strokeWidth="9"/>
    <g fill={metal} stroke="var(--edge)" strokeWidth="1.3">
      <path d="M45 10 Q90 1 135 10 Q136 72 102 87 L100 114 L121 125 H59 L80 114 L78 87 Q44 72 45 10"/>
      <ellipse cx="90" cy="10" rx="45" ry="5"/>
      <path d="M90 22 L97 36 L113 38 L101 50 L104 66 L90 58 L76 66 L79 50 L67 38 L83 36Z"/>
      <rect x="54" y="122" width="72" height="13" rx="4"/>
      <rect x="47" y="134" width="86" height="7" rx="2"/>
      <circle cx="90" cy="103" r="24" strokeWidth="3"/>
    </g>
    <text x="90" y="115" textAnchor="middle" fontWeight="900" fontSize="34">{rank}</text>
  </svg>;
}

const decimal=(n:number)=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
function Details({rows,total,actions}:{actions:ReactNode;rows:AttendantGroup[];total:number}) {
  useUiLanguage();
  const [all,setAll]=useState(false);
  const shown=all?rows:rows.slice(0,5);
  const pct=(v:number)=>(total?100*v/total:0).toFixed(1)+'%';
  const sum=(value:(a:AttendantGroup)=>number)=>shown.reduce((n,r)=>n+value(r),0);
  const sales=sum(r=>r.total_amount);
  return <section className="ap-panel ap-details">
    <header><h3><IconUsers/>{uiText('ui.Attendant_Performance_Detailed')}</h3>
      <div>{actions}
      {rows.length>5 && <button onClick={()=>setAll(!all)}>{all?uiText('ui.Top_5'):uiText('ui.View_all')}</button>}
      </div>
    </header>
    <div><table>
      <thead><tr>{['#','Attendant','Tag','Txns',`Sales (${stationCurrency.symbol})`,'Volume (L)','Petrol (L)','Diesel (L)','% of Total'].map(t=><th key={t}>{t}</th>)}</tr></thead>
      <tbody>{shown.map((r,i)=><tr key={i}><td>{isRanked(r)?i+1:'-'}</td><td>{label(r)}</td><td>{r.tag?<span className="ap-tag">{r.tag}</span>:'-'}</td><td>{r.transaction_count}</td>
        <td>{decimal(r.total_amount)}</td><td>{decimal(r.total_volume)}</td><td>{decimal(r.petrol.volume)}</td>
        <td>{decimal(r.diesel.volume)}</td><td><span className="ap-percent">{pct(r.total_amount)}</span></td></tr>)}</tbody>
      <tfoot><tr><td colSpan={3}>{all||rows.length<=5?uiText('common.total'):uiText('ui.Total_Top_5')}</td>
        <td>{sum(r=>r.transaction_count)}</td><td>{formatMoney(sales)}</td><td>{decimal(sum(r=>r.total_volume))}</td>
        <td>{decimal(sum(r=>r.petrol.volume))}</td><td>{decimal(sum(r=>r.diesel.volume))}</td><td>{pct(sales)}</td></tr></tfoot>
    </table></div>
  </section>;
}

export function PerformanceDashboard({rows,totals,actions}:Props) {
  useUiLanguage();
  const ranked = useMemo(()=>rows.filter(isRanked),[rows]);
  const top = ranked.slice(0,3);
  const cards = [
    {title:'Total Attendants',value:ranked.length,Icon:IconUsers},
    {title:'Total Transactions',value:totals.totalTxns.toLocaleString(),Icon:IconGasStation},
    {title:'Total Sales Value',value:formatMoney(totals.totalSales),Icon:IconCoins},
    {title:'Total Volume',value:formatVolume(totals.totalVolume),Icon:IconDroplet}
  ];
  const shares = ranked.slice(0,5).map(a=>({name:label(a),value:a.total_amount}));
  const leaders = new Set(ranked.slice(0,5));
  const rest = rows.filter(a=>!leaders.has(a));
  if(rest.length===1) shares.push({name:label(rest[0]),value:rest[0].total_amount});
  else if(rest.length>1) shares.push({name:'Others ('+rest.length+')',value:rest.reduce((s,a)=>s+a.total_amount,0)});
  let offset=0;
  const stops=shares.map(({value},i)=>{
    const start=offset;
    offset+=totals.totalSales ? value/totals.totalSales*100 : 0;
    return colors[i]+' '+start+'% '+offset+'%';
  });

  return <>
    <div className="ap-cards">
      {cards.map(({title,value,Icon})=><div className="ap-panel" key={title}><Icon size={34}/><div>{title}<strong>{value}</strong></div></div>)}
    </div>
    {!!rows.length && <div className="ap-leaders">
      <section className="ap-panel ap-stage">
        <h3><IconTrophy color="#ed9200"/>{uiText('ui.Top_3_Attendants')}</h3>
        {!top.length && <p>{uiText('ui.No_identified_attendants_in_this_period')}</p>}
        <div className="ap-podium">{top.map((a,i)=><div key={i} data-place={i+1}>
          <Trophy rank={i+1}/>
          <div className="ap-plaque" title={label(a)}><strong>{label(a)}</strong>{formatMoney(a.total_amount)}</div>
        </div>)}</div>
      </section>

      <section className="ap-panel"><h3><IconChartBar/>{uiText('ui.Sales_by_Attendant')}</h3>
        <div className="ap-share">
          <div className="ap-ring" style={{background:totals.totalSales>0?'conic-gradient('+stops.join(',')+')':'#ddd'}}><div>{formatMoney(totals.totalSales)}<small>{uiText('monitoring.totalSales')}</small></div></div>
          <div>{shares.map(({name,value},i)=><div className="ap-key" key={i}><i style={{background:colors[i]}}/><span title={name}>{name}</span><span>{(totals.totalSales?100*value/totals.totalSales:0).toFixed(1)}%</span><b>{formatMoney(value)}</b></div>)}</div>
        </div>
      </section>
    </div>}
    {!!rows.length && <Details actions={actions} rows={rows} total={totals.totalSales}/>}
  </>;
}
