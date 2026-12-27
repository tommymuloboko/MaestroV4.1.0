import {GridActions} from '@/components/common/GridActions';
import { appendTotals,type GradeSummary } from '../gradeTotals';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { EChart } from '@/components/charts/EChart';
import { downloadCsv, generateCsv } from '@/lib/utils/csv';
import type { Sheet } from '../fuelData';

export function ReportActions({title,file,sheet,totals=[],disabled=false}:{title:string;file:string;sheet:Sheet;totals?:(GradeSummary|undefined)[];disabled?:boolean}) {
  function exportTable() {
    const csv=generateCsv(sheet.rows,sheet.headers.map((header,i)=>({
      header,accessor:(row:Sheet['rows'][number])=>{
        const value=row[i];
        return typeof value==='string' && /^[=+@-]/.test(value) ? "'"+value : value ?? '';
      },
    })));
    downloadCsv(appendTotals(csv,...totals),file+'.csv');
  }
  const sections=totals.flatMap(t=>t?[{name:t.title,headers:['Fuel grade','Total litres (L)','Total amount (ZMW)'],
    rows:[...t.grades,t.total].map(g=>[g.grade,g.litres,g.amount])}]:[]);
  // Move repeated station and filter columns into the report heading.
  const scope:string[]=[];
  let offset=0;
  while(offset<sheet.headers.length-1 && sheet.rows.length &&
    /^(Station|Date|Scope|Period|Source|From|To|Customer filter|Category filter)$/.test(sheet.headers[offset])){
    const first=sheet.rows[0][offset];
    if(!sheet.rows.every(row=>row[offset]===first))break;
    if(first)scope.push(sheet.headers[offset]+': '+first);
    offset++;
  }
  return <GridActions title={title} file={file} disabled={disabled} csv={exportTable}
    scope={scope.join('  |  ')||'Filtered report'} data={{sections,headers:sheet.headers.slice(offset),rows:sheet.rows.map(r=>r.slice(offset))}}/>;
}

export function SalesPlot({values,height=215}:{values:[string,number][];height?:number|string}) {
  return <EChart notMerge height={height} option={{
    animation:false,
    tooltip:{trigger:'axis',renderMode:'richText',valueFormatter:v=>Number(v).toLocaleString()+' L'},
    grid:{top:16,left:7,right:14,bottom:8,containLabel:true},
    xAxis:{type:'category',data:values.map(v=>v[0]),axisTick:{show:false},axisLabel:{hideOverlap:true,color:'#354266'}},
    yAxis:{type:'value',splitNumber:4,axisLabel:{hideOverlap:true},splitLine:{lineStyle:{color:'#e9eff7'}}},
    series:[{type:'line',smooth:.3,symbol:'circle',symbolSize:9,showSymbol:values.length<35,
      itemStyle:{color:'#f60063',borderColor:'#fff',borderWidth:1.5},lineStyle:{width:3},
      areaStyle:{color:{type:'linear',x:0,y:0,x2:0,y2:1,colorStops:[{offset:0,color:'#ff007666'},{offset:1,color:'#ff007604'}]}},
      data:values.map(v=>v[1])}],
  }}/>;
}

export function ReportTable({sheet}:{sheet:Sheet}) {
  return <div className="fr-table"><table>
    <thead><tr>{sheet.headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
    <tbody>{sheet.rows.map((row,i)=><tr key={i} style={row[0]==='Total amount'?{fontWeight:700}:undefined}>{row.map((v,j)=><td key={j} data-rating={sheet.headers[j]==="Status" && typeof v==="string"?v:undefined}>
      {typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:4}):v??'-'}
    </td>)}</tr>)}</tbody>
  </table></div>;
}

export function SplitChart({items,money=false}:{items:{name:string;value:number}[];money?:boolean}) {
  const colors=money?['#32bb19','#0092f8','#a000ac','#ff8200','#9ba5b7']:['#09b82d','#a00071','#ff8200','#0092f8'];
  const format=money?formatMoney:formatVolume;
  const total=items.reduce((sum,item)=>sum+item.value,0);
  const parts=items.map(({name,value},index)=>{
    const start=total?items.slice(0,index).reduce((sum,item)=>sum+item.value,0)*100/total:0;
    const percent=total?value/total*100:0;
    return {name,value,start,end:start+percent,percent,color:colors[index%colors.length]};
  });
  return <div className="fr-split">
    <div className="fr-donut" style={{background:total?'conic-gradient('+parts.map(p=>p.color+' '+p.start+'% '+p.end+'%').join(',')+')':'#edf0f5'}}>
      <div><strong>{format(total)}</strong>{money?"Total Sales":"Total Sold"}</div>
    </div>
    <div className="fr-key">{parts.map((p,i)=><div key={i}><i style={{background:p.color}}/>
      <span><b>{p.name}</b>{format(p.value)} <small>({p.percent.toFixed(1)}%)</small></span>
    </div>)}</div>
  </div>;
}

