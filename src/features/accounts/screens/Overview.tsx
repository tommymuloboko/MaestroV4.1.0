import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react';
import {addDays, differenceInCalendarDays, format} from 'date-fns';
import {Tooltip} from '@mantine/core';
import {
  IconArrowDown, IconArrowUp, IconBuildingBank, IconCalculator, IconCash, IconChartBar,
  IconChevronRight, IconDatabase, IconInfoCircle, IconTruckDelivery, IconUsers,
} from '@tabler/icons-react';
import {labels, type Account, type Period, type Summary} from '../ledger';

type Money = (value:number)=>string;
type Props = {
  data:Summary; period:Period; money:Money; currency:string; unavailable:boolean;
  view:(tab:string, account?:Account, salesOnly?:boolean)=>void;
};
const decimal = (value:number) => (value/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const date = (day:string)=>new Date(day+'T12:00:00');
const countDays = ({from,to}:Period)=>differenceInCalendarDays(date(to),date(from))+1;
const palette = ['#d30050','#67329b','#fc8dc2','#b481d3','#4f75b7','#2b9585','#b97423'];

function Comparison({value,previous,days}: {value:number;previous:number;days:number}) {
  useUiLanguage();
  if (!previous) return <small>{value?uiText('ui.No_prior_activity'):uiText('ui.No_change')} · {days} {days===1?uiText('ui.day'):uiText('ui.days')}</small>;
  const change=100*(value-previous)/Math.abs(previous);
  const Arrow=change<0?IconArrowDown:IconArrowUp;
  return <small><b className={change<0?'acc-red':'acc-green'}>{change!==0&&<Arrow size={14} stroke={2.5}/>}{Math.abs(change).toFixed(1)}%</b>
    {days===1?' ' + uiText('ui.vs_previous_day'):' vs. previous '+days+' days'}</small>;
}

function IncomeChart({period,data,money}:Pick<Props,'period'|'data'|'money'>) {
  useUiLanguage();
  const [profit,setProfit]=useState(false);
  const from=date(period.from);
  const days=countDays(period);
  const step=days<=14?1:Math.ceil(days/10);
  const series=Array.from({length:Math.ceil(days/step)},(_,i)=>{
    const first=addDays(from,i*step);
    const last=addDays(from,Math.min(days-1,(i+1)*step-1));
    return {label:format(first,days>365?'MMM yy':'d MMM'),range:format(first,'d MMM yyyy')+(step>1?' – '+format(last,'d MMM yyyy'):''),
      sales:0,expenses:0};
  });
  for (const row of data.rows) {
    const point=series[Math.floor(differenceInCalendarDays(date(row.date),from)/step)];
    const debit=data.directory[row.debit][2],credit=data.directory[row.credit][2];
    if(credit==='Income') point.sales+=row.value;
    if(debit==='Income') point.sales-=row.value;
    if(debit==='Expense') point.expenses+=row.value;
    if(credit==='Expense') point.expenses-=row.value;
  }
  const values=series.map(p=>profit?[p.sales-p.expenses]:[p.sales,p.expenses]);
  const high=Math.max(0,...values.flat()), low=Math.min(0,...values.flat());
  const rough=(high-low||500)/5;
  const scale=10**Math.floor(Math.log10(rough));
  const tick=([1,2,2.5,5,10].find(x=>x*scale>=rough)??10)*scale;
  const floor=Math.floor(low/tick)*tick;
  const ceiling=Math.ceil(high/tick)*tick || (low?0:5*tick);
  const span=ceiling-floor;
  const ticks=Array.from({length:Math.round(span/tick)+1},(_,i)=>ceiling-tick*i);
  const axis=(amount:number)=>(amount/100).toLocaleString('en-GB',{maximumFractionDigits:2,notation:Math.abs(amount)>=1e8?'compact':'standard'});
  return <section className="acc-panel acc-chart">
    <div className="acc-panel-title">
      <h2>{profit?uiText('ui.Profit_Loss'):uiText('ui.Income_and_Expenses')}
        <Tooltip multiline w={290} label={uiText('ui.Sales_after_refunds_and_credit_notes_less_recorded_operating_exp')}>
          <button type="button" aria-label={uiText('ui.How_profit_is_calculated')} className="acc-info"><IconInfoCircle size={18}/></button>
        </Tooltip>
      </h2>
      <div className="acc-switch">
        <button aria-pressed={!profit} onClick={()=>setProfit(false)}>{uiText('ui.Income_Expenses')}</button>
        <button aria-pressed={profit} onClick={()=>setProfit(true)}>{uiText('ui.Profit_Loss')}</button>
      </div>
    </div>
    <div className="acc-plot" role="group" aria-label={profit?uiText('ui.Daily_profit_and_loss'):uiText('ui.Sales_and_expenses')}>
      <div className="acc-gridlines">{ticks.map(n=><div key={n} data-zero={!n}><span>{axis(n)}</span></div>)}</div>
      {series.map((item,index)=>{
        const detail=item.range+' · '+(profit?'Net '+money(item.sales-item.expenses):'Sales '+money(item.sales)+' · Expenses '+money(item.expenses));
        return <Tooltip key={index} label={detail} withArrow>
          <div className="acc-column" tabIndex={0} aria-label={detail}>
            {values[index].map((value,i)=><i key={i} className={value<0?'loss':i?'cost':''}
              style={{bottom:(Math.min(0,value)-floor)/span*100+'%',height:Math.abs(value)/span*100+'%'}}/>)}
            <span>{item.label}</span>
          </div>
        </Tooltip>;
      })}
    </div>
    <div className="acc-key"><span>{profit?uiText('ui.Profit'):data.income===data.sales?uiText('ui.Income_Sales'):uiText('ui.Income')}</span><span className={profit?'loss':'cost'}>{profit?uiText('ui.Loss'):uiText('nav.expenses')}</span></div>
  </section>;
}

function PaymentChart({data,currency,view}:Pick<Props,'data'|'currency'|'view'>) {
  useUiLanguage();
  const order:Account[]=['till','card','mobile','customers','wallet','bank','other','prepaid'];
  order.push(...data.keys.filter(k=>!order.includes(k)));
  const slices=order.filter(k=>data.methodSales[k]>0);
  const total=data.keys.reduce((n,k)=>n+data.methodSales[k],0);
  let angle=0;
  const stops=slices.map(k=>{
    const start=angle;
    angle+=data.methodSales[k]/total*360;
    return (palette[order.indexOf(k)]??'#28747c')+' '+start+'deg '+angle+'deg';
  });
  return <section className="acc-panel acc-chart">
    <h2>{uiText('ui.Sales_by_Payment_Method')}</h2>
    <div className="acc-donut-body">
      <div className="acc-donut" style={{background:total?'conic-gradient('+stops.join(',')+')':'#e9ebf3'}}>
        <div><b>{currency}</b><strong>{decimal(total)}</strong><span>{total===data.sales?uiText('monitoring.totalSales'):uiText('ui.Gross_Sales')}</span></div>
      </div>
      <div className="acc-methods">
        {slices.map(key=><button key={key} onClick={()=>view('transactions',key,true)}>
          <i style={{background:palette[order.indexOf(key)]??'#28747c'}}/><span>{labels[key]||data.directory[key][1]}</span>
          <b>{(data.methodSales[key]*100/total).toFixed(1)}%</b><strong>{currency} {decimal(data.methodSales[key])}</strong>
        </button>)}
        {!total&&<p>{uiText('ui.No_completed_sales_in_this_period')}</p>}
      </div>
    </div>
  </section>;
}

export function Overview(props:Props) {
  useUiLanguage();
  const {data,period,money,view,unavailable}=props;
  const {sales,expenses,profit,bank,prior,opening,closing,cash:channels,directory:chart}=data;
  const days=countDays(period);
  const metrics=[
    {name:'Total Sales',icon:IconChartBar,value:sales,previous:-prior.sales,account:'sales'},
    {name:'Total Expenses',icon:IconDatabase,value:expenses,previous:data.priorExpenses,account:data.keys.some(k=>k!=='expenses'&&chart[k][2]==='Expense'&&data.movement[k])?undefined:'expenses'},
    {name:'Net Profit',icon:IconCalculator,value:profit,previous:data.priorIncome-data.priorExpenses},
    {name:'Cash & Bank Balance',icon:IconCash,value:bank},
  ] as const;
  const banks=channels.filter(k=>closing[k]!==0);
  const shown=banks.length?banks:['bank','card','mobile','till'] as const;
  return <>
    <div className="acc-metrics">
      {metrics.map(({name,icon:Icon,value,...rest},i)=><button className="acc-panel acc-metric" key={name}
        onClick={()=>i===3?view('banking'):i===2?view('reports'):view('transactions','account' in rest?rest.account:undefined)}>
        <span className="acc-icon"><Icon stroke={2.2}/></span>
        <span className="acc-value"><span>{name}</span><strong>{money(value)}</strong>
          {'previous' in rest&&<Comparison value={value} previous={rest.previous} days={days}/>}
        </span>
        {i===3&&<IconChevronRight size={21}/>}
      </button>)}
    </div>
    <div className="acc-charts"><IncomeChart {...props}/><PaymentChart {...props}/></div>
    <div className="acc-balances">
      <section className="acc-panel">
        <div className="acc-panel-title"><h2><IconBuildingBank/>{uiText('ui.Bank_Accounts')}</h2>
          <button onClick={()=>view('banking')}>{uiText('ui.View_register')}</button></div>
        <div className="acc-lines">
          {shown.map(key=><button key={key} onClick={()=>view('transactions',key)}><span>{chart[key][1]}</span><b>{money(closing[key])}</b></button>)}
        </div>
        <div className="acc-total"><span>{uiText('ui.Total_Cash_Bank')}</span><strong>{money(bank)}</strong></div>
      </section>
      {(['customers','suppliers'] as const).map(key=>{
        const customer=key==='customers';
        const multiplier=customer?1:-1;
        const start=multiplier*opening[key], end=multiplier*closing[key];
        const charges=customer?data.invoiced:data.purchased;
        const paid=start+charges-end;
        return <section key={key} className="acc-panel">
          <div className="acc-panel-title"><h2>{customer?<IconUsers/>:<IconTruckDelivery/>}{chart[key][1]}</h2>
            <button onClick={()=>view('transactions',key)}>{uiText('ui.View_all')}</button></div>
          {!customer&&unavailable?<p>{uiText('ui.Supplier_balances_unavailable')}</p>:<>
            <div className="acc-lines">
              <div><span>{uiText('debtors.enquiry.openingBalance')}</span><b>{money(start)}</b></div>
              <div><span>{customer?uiText('pos.invoices.tabInvoices'):uiText('ui.Purchases')}{' ' + uiText('ui.This_Period')}</span><b>{money(charges)}</b></div>
              <div><span>{customer?uiText('ui.Payments_Received'):uiText('ui.Payments_Made')}{' ' + uiText('ui.Credits')}</span><b className="acc-green">{paid?'('+money(paid)+')':money(0)}</b></div>
            </div>
            <div className="acc-total"><span>{uiText('ui.Closing_Balance')}</span><strong>{money(end)}</strong></div>
          </>}
        </section>;
      })}
    </div>
  </>;
}
