import { uiText, useUiLanguage } from '@/lib/i18n';
import { uiLabel } from '@/lib/i18n'
import {useMemo} from 'react';
import {IconGasStation,IconDroplet,IconReceipt,IconCoins,IconInfoCircle} from '@tabler/icons-react';
import type {EChartsOption} from 'echarts';
import {EChart} from '@/components/charts/EChart';
import {formatMoney,formatVolume} from '@/lib/utils/money';
import {defaultCurrency} from '@/config/stationDefaults';
import type {BusinessSales} from './businessSales';

const palette=['#ce004c','#657389','#14857d','#d48014','#7354af','#478ac1','#a44669'];
const percent=(revenue:number,total:number)=>total?100*revenue/total:0;

export function StationMetrics({data,unavailable}:{data:BusinessSales;unavailable:boolean}){
  useUiLanguage();
  const {revenue,sales,volume}=data;
  const metrics=[
    {label:'Total Fuel Sales',value:formatMoney(revenue),icon:IconGasStation},
    {label:'Fuel Sold',value:formatVolume(volume),icon:IconDroplet},
    {label:'Transactions',value:sales.length.toLocaleString(),icon:IconReceipt},
    {label:'Average Sale',value:sales.length?formatMoney(revenue/sales.length):'—',icon:IconCoins},
  ];
  return <div className="bo-panel bo-totals">
    {metrics.map(({label,value,icon:Icon})=><div key={label}>
      <Icon/><div><span>{uiLabel(label)}</span><strong dir="ltr" title={unavailable?undefined:value}>{unavailable?'—':value}</strong></div>
    </div>)}
  </div>;
}

export function SalesOverview({data,empty}:{data:BusinessSales;empty:string}){
  const language=useUiLanguage();
  const option=useMemo<EChartsOption>(()=>({
    color:palette,
    grid:{left:5,right:12,top:16,bottom:40,containLabel:true},
    tooltip:{trigger:'axis',confine:true,renderMode:'richText',valueFormatter:value=>formatMoney(Number(value))},
    legend:{type:'scroll',bottom:0,left:0,itemWidth:13,itemHeight:13,itemGap:24,icon:'roundRect',
      textStyle:{color:'#192234',fontFamily:'Segoe UI',fontSize:13,fontWeight:500}},
    xAxis:{type:'category',data:data.labels,axisTick:{show:false},axisLine:{lineStyle:{color:'#9daabe'}},
      axisLabel:{color:'#222939',fontFamily:'Segoe UI',hideOverlap:true}},
    yAxis:{type:'value',splitNumber:4,splitLine:{lineStyle:{color:'#ccd3df'}},
      axisLabel:{color:'#232b3a',fontFamily:'Segoe UI',hideOverlap:true,
        formatter:(v:number)=>defaultCurrency.symbol+v.toLocaleString(language)}},
    series:data.series.map(group=>({...group,name:uiLabel(group.name),type:'bar',barMaxWidth:32,barGap:'12%',itemStyle:{borderRadius:[2,2,0,0]}})),
  }),[data,language]);
  return <section className="bo-panel bo-trend">
    <div className="bo-caption"><h2>{uiText('ui.Sales_overview')}</h2>
      <span className="bo-info" tabIndex={0} title={uiText('ui.Fuel_revenue_by_grade_for_the_selected_dates_Select_a_legend_ite')}><IconInfoCircle/></span>
      {!empty&&<strong>{formatMoney(data.revenue)}</strong>}
    </div>
    {empty?<div className="bo-empty">{empty}</div>:<div className="bo-plot"><EChart notMerge height="100%" option={option}/></div>}
  </section>;
}

export function GradeSales({data,empty}:{data:BusinessSales;empty:string}){
  useUiLanguage();
  const {products,revenue}=data;
  let offset=0;
  const stops=[...products].reverse().map(({revenue:amount},i)=>{
    const start=offset;
    offset+=percent(amount,revenue);
    return palette[(products.length-i-1)%palette.length]+' '+start+'% '+offset+'%';
  });
  return <section className="bo-panel">
    <h2>{uiText('ui.Sales_by_fuel_grade')}</h2>
    {empty?<div className="bo-empty">{empty}</div>:<div className="bo-grades">
      <div className="bo-ring" style={{background:revenue?'conic-gradient('+stops.join(',')+')':'#e4e8ef'}}>
        <div><b>{formatMoney(revenue)}</b>{uiText('ui.Total_sales')}</div>
      </div>
      <div className="bo-legend">{products.map((item,i)=><div key={item.name}>
        <i style={{background:palette[i%palette.length]}}/><span title={uiLabel(item.name)}>{uiLabel(item.name)}</span>
        <b>{percent(item.revenue,revenue).toFixed(1)}%</b><small>{formatMoney(item.revenue)}</small>
      </div>)}</div>
    </div>}
  </section>;
}

export function PumpSales({data,empty}:{data:BusinessSales;empty:string}){
  useUiLanguage();
  return <section className="bo-panel">
    <h2>{uiText('ui.Sales_by_pump')}</h2>
    {empty?<div className="bo-empty">{empty}</div>:<div className="bo-pumps">{data.pumps.map(item=>{
      const share=percent(item.revenue,data.revenue);
      const pump=item.name.replace(/^Pump(?= \d+$)/,uiLabel)
      return <div key={item.name} title={pump+' · '+formatMoney(item.revenue)+' · '+formatVolume(item.volume)}>
        <span>{pump}</span><div><i style={{width:share+'%'}}/></div><span>{share.toFixed(1)}%</span>
      </div>;
    })}</div>}
  </section>;
}

export function ProductList({data,empty}:{data:BusinessSales;empty:string}){
  useUiLanguage();
  return empty?<div className="bo-empty">{empty}</div>:<div className="bo-products">
    <table className="plain-table" aria-label={uiText('ui.Top_selling_products')}><thead>
      <tr><th>{uiText('common.product')}</th><th>{uiText('common.volume')}</th><th>{uiText('reports.dailySalesSummary.revenue')}</th><th>{uiText('nav.transactions')}</th></tr>
    </thead><tbody>
      {data.products.map(item=><tr key={item.name}><th scope="row"><span><IconGasStation/>{uiLabel(item.name)}</span></th>
        <td>{formatVolume(item.volume)}</td><td>{formatMoney(item.revenue)}</td><td>{item.count.toLocaleString()}</td></tr>)}
    </tbody></table>
  </div>;
}
