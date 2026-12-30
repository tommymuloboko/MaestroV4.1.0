import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import { IconChartBar } from '@tabler/icons-react';
import { productColor } from '../productColor';
import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { EChartsOption } from 'echarts';
import { EChart } from '@/components/charts/EChart';
import { getApiService } from '@/lib/api/apiAdapter';
import { buildSimTankTrend } from '@/features/monitoring/simulators/tankSimulator';
import type { Tank } from '@/types/tanks';

function localTimestamp(date: Date) {
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,19);
}

export function VolumeTrend({ tanks, simulator, expanded }: {
  tanks: Tank[]; simulator: boolean; expanded: boolean;
}) {
  const language=useUiLanguage();
  const rangeLabel=(n:number)=>{
    const value=n>24?n/24:n;
    if(language==='sw')return (n>24?'Siku ':'Saa ')+value+' zilizopita';
    if(language==='pt')return n>24?'Últimos '+value+' dias':'Últimas '+value+' horas';
    return uiText('ui.Last')+' '+value+' '+uiLabel(n>24?'days':'hours');
  };
  const [hours,setHours] = useState(24);

  const history = useQueries({
    queries:tanks.map(tank => ({
      queryKey:['tank-monitor','measurements',simulator,tank.number,hours],
      queryFn:async () => {
        if (simulator) return buildSimTankTrend(tank,hours+1);
        const api = await getApiService();
        const now = Date.now();
        const rows = await api.getTankMeasurements(tank.number,localTimestamp(new Date(now-hours*3600000)),localTimestamp(new Date(now)));
        return rows.map(row => ({timestamp:row.DateTime,volume:Number(row.ProductVolume),temperature:Number(row.Temperature)}));
      },
      staleTime:60000, refetchInterval:simulator ? false as const : 60000, retry:1,
    })),
  });
  const end = Math.max(...history.map(result=>result.dataUpdatedAt),0);
  const start = end-hours*3600000;
  const series = tanks.map((tank,index) => {
    const data = (history[index].data ?? []).map(row => [Date.parse(row.timestamp),row.volume])
      .filter(([time,value])=>Number.isFinite(time) && time>=start && time<=end && Number.isFinite(value))
      .sort((a,b)=>a[0]-b[0]);
    return {name:uiLabel(tank.fuelType)+' ('+uiLabel('Tank')+' '+tank.number+')',data};
  });
  const palette = tanks.map(t=>productColor(t.fuelType));
  const option: EChartsOption = {
    tooltip:{trigger:'axis',renderMode:'richText',valueFormatter:value=>Number(value).toLocaleString()+' L'},
    legend:{type:'scroll',bottom:0,icon:'circle',itemWidth:12,itemHeight:12,textStyle:{fontWeight:600,color:'#1e293b'}},
    grid:{top:28,left:20,right:23,bottom:40,containLabel:true},
    xAxis:{type:'time',min:start,max:end,splitNumber:expanded?10:5,axisLabel:{hideOverlap:true,
      formatter:hours>24?'{dd} {MMM}':'{HH}:{mm}'},axisLine:{lineStyle:{color:'#bfc9db'}}},
    yAxis:{type:'value',name:uiLabel('Volume')+' (L)',nameLocation:'middle',nameGap:48,splitNumber:5,
      splitLine:{lineStyle:{color:'#e8edf5'}},axisLabel:{hideOverlap:true}},
    color:palette,
    series:series.map((s,i)=>({...s,type:'line',smooth:.25,showSymbol:s.data.length===1,
      markPoint:expanded||!s.data.length?undefined:{symbol:'circle',symbolSize:8,data:[{name:s.name,coord:s.data[s.data.length-1]}],
        label:{show:true,position:'top',offset:[i===0?-27:-105,-2],color:'#fff',fontWeight:700,backgroundColor:palette[i],padding:[4,6],borderRadius:8,
          formatter:Math.round(s.data[s.data.length-1][1]).toLocaleString('en-US')+' L'}},
      lineStyle:{width:3.5},areaStyle:{color:{type:'linear',x:0,y:0,x2:0,y2:1,colorStops:[
        {offset:0,color:palette[i%palette.length]+'44'},
        {offset:1,color:'rgba(255,255,255,0)'},
      ]}}})),
  };
  const loading = history.some(q=>q.isLoading);
  const failures = history.filter(q=>q.isError).length;
  return <section className="tm-panel tm-trends">
    <div className="tm-row"><h2><IconChartBar/>{language==='sw'?'Ujazo · saa '+hours:language==='pt'?'Volume · '+hours+' h':hours+uiText('ui.h_Volume_Trend')}</h2>
      <select aria-label={uiText('ui.Volume_trend_time_range')} value={hours} onChange={e=>setHours(Number(e.target.value))}>
        {[6,12,24,72,168].map(n=><option key={n} value={n}>{rangeLabel(n)}</option>)}
      </select>
    </div>
    {failures>0 && <small role="alert">{uiText('ui.History_unavailable_for') + ' '}{failures}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{tanks.length}{' ' + uiText('ui.tanks')}</small>}
    <div className="tm-chart">
      {series.some(s=>s.data.length) ? <EChart option={option} notMerge height="100%"/> :
        <p>{loading?uiText('ui.Loading_measurements'):uiText('ui.No_measurements_in_this_period')}</p>}
    </div>
  </section>;
}
