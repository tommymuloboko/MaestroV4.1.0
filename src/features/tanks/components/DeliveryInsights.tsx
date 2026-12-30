import { uiText, useUiLanguage } from '@/lib/i18n';
import { useAccess } from '@/features/access/useAccess';
import { useMemo, useState } from 'react';
import { IconChartBar, IconDatabase } from '@tabler/icons-react';
import { EChart } from '@/components/charts/EChart';
import type { Tank } from '@/types/tanks';
import type { DateRange } from '@/types/common';
import type { DetectedDelivery } from '../deliveryData';
import './deliveries.css';

const number = (n: number) => n.toLocaleString('en-US');
const dayKey = (date: Date) => date.toLocaleDateString('en-CA');

export function DeliveryInsights({ tanks, range, deliveries }: {
  tanks: Tank[];
  range: DateRange;
  deliveries: DetectedDelivery[];
}) {
  useUiLanguage();
  const {can}=useAccess();
  const [table, setTable] = useState(false);
  const days = useMemo(() => {
    const totals = new Map<string, number>();
    for (const delivery of deliveries) {
      const key = dayKey(new Date(delivery.startTime));
      totals.set(key, (totals.get(key) ?? 0) + delivery.volumeDelivered);
    }
    const rows = [];
    if (range.start && range.end) {
      const day = new Date(range.start);
      day.setHours(0,0,0,0);
      while (day <= range.end) {
        const key = dayKey(day);
        rows.push({ key, label: day.toLocaleDateString('en-US', {month:'short',day:'numeric'}), volume: totals.get(key) ?? 0 });
        day.setDate(day.getDate()+1);
      }
    }
    return rows;
  }, [range, deliveries]);
  const latest = days.map(day => day.volume > 0).lastIndexOf(true);

  return <div className="delivery-insights" style={can('tanks.levels')?undefined:{gridTemplateColumns:'100%'}}>
    {can('tanks.levels')&&<section className="tm-panel">
      <h2><IconDatabase/>{uiText('ui.Tank_Level_Overview')}</h2>
      <div className="delivery-gauges">
        {tanks.map((tank, i) => {
          const missing = ['offline','sensor_fault'].includes(tank.status);
          const level = missing ? 0 : Math.max(0, Math.min(100, tank.currentLevel));
          const gradient = 'delivery-level-' + tank.number;
          return <div key={tank.id}>
            <svg viewBox="0 0 120 105" aria-hidden="true">
              <linearGradient id={gradient} x2="1" y2="1">
                <stop stopColor={i%2 ? '#dd80ff' : '#89f567'}/>
                <stop offset="1" stopColor={i%2 ? '#5923fd' : '#00af35'}/>
              </linearGradient>
              {['#e1e5f4','url(#'+gradient+')'].map((stroke,j) =>
                <circle key={stroke} cx="60" cy="60" r="54" fill="none" stroke={stroke} strokeWidth="7"
                  transform="rotate(144 60 60)" strokeLinecap="round" pathLength="100"
                  strokeDasharray={(j ? level*.7 : 70)+' 100'} opacity={j && !level ? 0 : 1}/>)}
            </svg>
            <div>{uiText('common.tank') + ' '}{tank.number}<strong>{missing ? uiText('pumps.status.offline') : level.toFixed(1)+'%'}</strong>
              <small>{missing ? uiText('ui.Reading_unavailable') : number(Math.round(tank.currentVolume))+' / '+number(tank.capacity)+' L'}</small>
            </div>
          </div>;
        })}
      </div>
    </section>}
    <section className="tm-panel">
      <div className="tm-row">
        <h2><IconChartBar/>{uiText('ui.Delivery_Volume_Trend')}</h2>
        <div className="delivery-switch">{['Chart','Table'].map((label,i) =>
          <button key={label} aria-pressed={table === Boolean(i)} onClick={()=>setTable(Boolean(i))}>{label}</button>)}</div>
      </div>
      {table ? <div className="delivery-days tm-table"><table>
        <thead><tr><th>{uiText('common.date')}</th><th>{uiText('tankTrend.colDelivered')}</th></tr></thead>
        <tbody>{days.map(day=><tr key={day.key}><td>{day.key}</td><td>{number(day.volume)}</td></tr>)}</tbody>
      </table></div> : <EChart height="clamp(155px, 21vh, 310px)" option={{
        grid:{top:32,left:8,right:24,bottom:6,containLabel:true},
        tooltip:{trigger:'axis'},
        xAxis:{type:'category',data:days.map(d=>d.label),axisTick:{show:false}},
        yAxis:{type:'value',min:0,splitNumber:5},
        series:[{type:'bar',name:'Delivered (L)',barMaxWidth:50,labelLayout:{hideOverlap:true},
          data:days.map(({volume},i)=>{
            const color = i === latest ? '#db0066' : '#803aff';
            return {value:volume,itemStyle:{borderRadius:[5,5,0,0],color:{
              type:'linear' as const,x:0,y:0,x2:0,y2:1,
              colorStops:[{offset:0,color:i===latest?'#ff4296':'#c373ff'},{offset:1,color}]
            }},label:{show:volume>0,position:'top' as const,formatter:'+'+number(volume)+' L',
              color,backgroundColor:'#fff',borderColor:color,borderWidth:1,borderRadius:7,padding:4}};
          })}]
      }}/>}
    </section>
  </div>;
}
