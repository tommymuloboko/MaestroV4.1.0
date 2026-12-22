import { useMemo, useState } from 'react';
import { IconTag, IconGasStation, IconReceipt, IconWallet, IconDropletFilled } from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { EChart } from '@/components/charts/EChart';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { getLocalDayKey, useDashboardFuelSalesTrend } from '../api/dashboard.hooks';
import type { PumpTransactionRecord } from '../api/dashboard.types';

const purple = ['#6351ed', '#ac73fa', '#c5bbff', '#8062da', '#d972fa'];
const orange = ['#ff6854', '#ffa559', '#ffd2aa', '#ed885e', '#ff9893'];
const gradients = [['#eb83ff','#265aff'], ['#ffad51','#cc55fc'], ['#48e5dd','#2586ee'], ['#ffc776','#fa5175']];
const grade = (row: PumpTransactionRecord) => row.FuelGradeName || 'Unknown';

function summarize(rows: PumpTransactionRecord[], key: (row: PumpTransactionRecord) => string) {
  const groups = new Map<string, {name: string; volume: number; revenue: number; count: number}>();
  for (const row of rows) {
    const name = key(row);
    const group = groups.get(name) ?? { name, volume: 0, revenue: 0, count: 0 };
    group.volume += Number(row.Volume) || 0;
    group.revenue += Number(row.Amount) || 0;
    group.count++;
    groups.set(name, group);
  }
  return [...groups.values()].sort((a,b) => b.revenue - a.revenue);
}

function Breakdown({ title, groups, colors }: {
  title: string; groups: ReturnType<typeof summarize>; colors: string[];
}) {
  const total = groups.reduce((sum, item) => sum + item.revenue, 0);
  const items = groups.length <= 5 ? groups : [...groups.slice(0,4), {
    name: 'Other', revenue: groups.slice(4).reduce((sum, item) => sum + item.revenue, 0),
  }];
  return <section className="sales-breakdown">
    <h3>{title}</h3>
    <div>
      <div className="sales-ring">
        <EChart notMerge height="100%" option={{
          color: colors,
          tooltip: { trigger: 'item', renderMode: 'richText', formatter: '{b}: {d}%' },
          series: [{ type: 'pie', radius: ['74%', '93%'], label: {show: false},
            data: items.map(item => ({ name: item.name, value: item.revenue })) }],
        }} />
        <span>Total Sales<strong>{formatMoney(total)}</strong></span>
      </div>
      <ul>{items.map((item,i) => <li key={item.name}><i style={{background: colors[i]}}/>{item.name}
        <b>{total ? (100 * item.revenue / total).toFixed(1) : 0}%</b></li>)}</ul>
    </div>
  </section>;
}

interface Props {
  day: string;
  today: string;
  onDayChange: (value: string) => void;
  rows?: PumpTransactionRecord[];
  failed: boolean;
}

export function StationMetrics({day, today, onDayChange, rows, failed}: Props) {
  const [page, setPage] = useState(0);
  const [days, setDays] = useState(7);
  const history = useDashboardFuelSalesTrend(day, days);
  const products = useMemo(() => summarize(rows ?? [], grade), [rows]);
  const lastPage = Math.max(0, Math.ceil(products.length / 3) - 1);
  const currentPage = Math.min(page, lastPage);
  const pumps = useMemo(() => summarize(rows ?? [], row => 'Pump ' + String(row.Pump).padStart(2,'0')), [rows]);
  const revenue = products.reduce((sum,g) => sum + g.revenue, 0);
  const volume = products.reduce((sum,g) => sum + g.volume, 0);
  const date = new Date(day + 'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  const metrics = [
    {label:'Total Fuel Sales', value:formatMoney(revenue), icon:IconTag},
    {label:'Fuel Sold', value:formatVolume(volume), icon:IconGasStation},
    {label:'Transactions', value:rows?.length.toLocaleString(), icon:IconReceipt},
    {label:'Average Sale', value:rows?.length ? formatMoney(revenue / rows.length) : '-', icon:IconWallet},
  ];
  const trend = useMemo(() => {
    const dates = Array.from({length:days}, (_,index) => {
      const d = new Date(day + 'T12:00:00');
      d.setDate(d.getDate() - days + index + 1);
      return d;
    });
    const keys = dates.map(getLocalDayKey);
    const series = new Map<string,number[]>();
    let total = 0;
    for (const sale of history.data?.data ?? []) {
      const index = keys.indexOf(getLocalDayKey(new Date(sale.DateTime)));
      if (index < 0) continue;
      const values = series.get(grade(sale)) ?? Array(days).fill(0);
      const amount = Number(sale.Amount) || 0;
      values[index] += amount;
      total += amount;
      series.set(grade(sale), values);
    }
    const option: EChartsOption = {
      grid: {left:8, right:6, top:14, bottom:45, containLabel:true},
      tooltip: {trigger:'axis', renderMode:'richText', valueFormatter: value => formatMoney(Number(value))},
      legend: {type:'scroll', bottom:0, left:5, itemWidth:11, itemHeight:11, textStyle:{color:'#393557'}},
      xAxis: {type:'category', data:dates.map(d => d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})),
        axisTick:{show:false}, axisLine:{show:false}, axisLabel:{color:'#807d9c',hideOverlap:true}},
      yAxis: {type:'value', splitNumber:4, splitLine:{lineStyle:{color:'#f1f0f7'}}, axisLabel:{color:'#807d9c',hideOverlap:true}},
      series: [...series].map(([name,data],i) => {
        const [top,bottom] = gradients[i % gradients.length];
        return { type:'bar', name, data, barMaxWidth:15, barGap:'15%', itemStyle:{
          borderRadius:[6,6,0,0], color:{type:'linear', x:0,y:0,x2:0,y2:1,
            colorStops:[{offset:0,color:top},{offset:1,color:bottom}]},
        }};
      }),
    };
    return { total, option };
  }, [day, days, history.data]);
  const empty = failed ? 'Sales unavailable' : !rows ? 'Loading sales…' : 'No sales for this date';
  return <div className="pos-grid">
    <section className="sales-panel sales-overview">
      <div className="sales-heading"><h2>Sales Overview</h2>
        <input aria-label="Sales date" type="date" max={today} value={day}
          onChange={event => { if (event.target.validity.valid) onDayChange(event.target.value); }} />
      </div>
      <div className="sales-heading">
        <strong>{history.data ? formatMoney(trend.total) : '-'}</strong>
        <div className="sales-period">{[30,14,7,1].map(n => <button key={n} aria-pressed={days === n}
          onClick={() => setDays(n)}>{n === 1 ? '1 day' : n + ' days'}</button>)}</div>
      </div>
      {history.isError ? <p role="alert">Sales history unavailable</p> :
        <div className="trend-canvas"><EChart notMerge option={trend.option} height="100%" loading={history.isLoading} /></div>}
    </section>
    <section className="pos-metrics" aria-label={'Sales for ' + date}>
      {metrics.map(({label,value,icon:Icon}) => <div key={label}><Icon/><span>{label}</span><strong>{rows ? value : '-'}</strong></div>)}
    </section>
    <section className="sales-products">
      <div className="sales-heading"><h2>Top Selling Products</h2>
        {day === today ? <span>Today · {date}</span> :
          <button onClick={() => onDayChange('')}>{date} · Reset to today</button>}
      </div>
      <div className="sales-table"><table>
        <thead><tr><th>Product Name</th><th>Total Sold</th><th>Revenue</th><th>Transactions</th></tr></thead>
        <tbody>{products.slice(currentPage * 3, currentPage * 3 + 3).map((item,i) => <tr key={item.name}>
          <td><IconDropletFilled color={purple[i % purple.length]}/>{item.name}</td>
          <td>{formatVolume(item.volume)}</td><td>{formatMoney(item.revenue)}</td><td>{item.count}</td>
        </tr>)}</tbody>
      </table></div>
      {lastPage > 0 && <div className="product-pages">
        <button disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Previous</button>
        {currentPage + 1} / {lastPage + 1}
        <button disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</button>
      </div>}
      {!products.length && <p>{empty}</p>}
    </section>
    <section className="sales-panel sales-split">
      <h2>Sales Breakdown · {day === today ? 'Today' : date}</h2>
      {products.length ? <>
        <Breakdown title="Sales by Fuel Grade" groups={products} colors={purple}/>
        <Breakdown title="Sales by Pump" groups={pumps} colors={orange}/>
      </> : <p>{empty}</p>}
    </section>
  </div>;
}
