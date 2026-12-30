import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {useMemo, useState} from 'react';
import {Alert, Loader} from '@mantine/core';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useCustomers} from '../../customers/CustomerForm';
import {addDays, differenceInCalendarDays, format} from 'date-fns';
import {Link, useSearchParams} from 'react-router-dom';
import {
  IconArrowsExchange, IconBuildingBank, IconCalendar, IconChartBar, IconChevronDown,
  IconClipboardCheck, IconDatabase, IconHome, IconListDetails, IconSearch,
} from '@tabler/icons-react';
import {env} from '@/config/env';
import {useAuth} from '@/hooks/useAuth';
import {useStationConfig} from '@/hooks/useStationConfig';
import {getStoredStationId} from '@/lib/storage/secureStore';
import {getLocalDayKey} from '@/lib/utils/dayKey';
import {paths} from '@/routes/paths';
import {useAccess} from '@/features/access/useAccess';
import {stockActions} from '@/features/access/policy';
import {loadStockroom,deviceKey} from '@/features/inventory/stockroomData';
import {readEntries} from '@/features/reports/financeData';
import {paymentKey,readJournal} from '@/features/reports/paymentData';
import {AccountingReports} from './AccountingReports';
import {TransactionRange} from '@/features/reports/components/TransactionRange';
import {presetDates} from '@/features/reports/liveRows';
import {reportStart} from '@/features/reports/smartReportSearch';
import {readExpenses} from '../expenses';
import {ChartOfAccounts} from './ChartOfAccounts';
import {cashKeys,directory,loadBook,saveBook,storageKey,type AccountBook} from '../chartBook';
import {cashMovements,overview,postings,type Account,type Posting,type Summary} from '../ledger';
import {Overview} from './Overview';
import './accounting.css';

const tabs=[
  ['overview','Overview',IconHome],['transactions','Transactions',IconArrowsExchange],
  ['chart','Chart of Accounts',IconListDetails],['banking','Banking',IconBuildingBank],
  ['reconcile','Reconcile',IconClipboardCheck],['reports','Reports',IconChartBar],
] as const;
type Details = {
  data:Summary; money:(n:number)=>string; view:(tab:string,account?:Account)=>void;
  account?:Account; unavailable:boolean;
};
const parseDay=(day:string)=>new Date(day+'T12:00:00');
const dateText=(day:string)=>format(parseDay(day),'d MMM yyyy');

function Transactions({data,money,account,view,salesOnly}:Details & {salesOnly:boolean}) {
  useUiLanguage();
  const {directory:chart,keys:accounts}=data;
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const term=search.trim().toLowerCase();
  const rows=data.rows.filter(r=>(!salesOnly||r.credit==='sales')&&(!account||r.debit===account||r.credit===account)&&
    [r.date,r.ref,r.memo,chart[r.debit][1],chart[r.credit][1]].join(' ').toLowerCase().includes(term));
  const pages=Math.max(1,Math.ceil(rows.length/12));
  const current=Math.min(pages,page);
  return <section className="acc-panel acc-detail">
    <div className="acc-panel-title"><h2>{uiText('nav.transactions')}</h2><Link to={paths.accountExpenses}>{uiText('nav.expenses')}</Link></div>
    <div className="acc-filters">
      <label><IconSearch size={18}/><input type="search" aria-label={uiText('ui.Search_transactions')} placeholder={uiText('ui.Search_reference_account_or_description')} value={search}
        onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label>
      <select aria-label={uiText('ui.Filter_account')} value={account??''}
        onChange={e=>{view('transactions',e.target.value as Account||undefined);setPage(1);}}>
        <option value="">{uiText('ui.All_accounts')}</option>
        {accounts.map(k=><option key={k} value={k}>{chart[k][1]}</option>)}
      </select>
      {salesOnly&&<button onClick={()=>view('transactions',account)}>{uiText('ui.Sales_only')}</button>}
    </div>
    <div className="acc-scroll"><table className="plain-table">
      <thead><tr>{['Date','Reference','Description','Debit','Credit','Amount'].map(t=><th key={t}>{t}</th>)}</tr></thead>
      <tbody>{rows.slice((current-1)*12,current*12).map((row,i)=><tr key={i}>
        <td>{dateText(row.date)}</td><td>{row.ref}</td><td>{row.memo}</td>
        <td>{chart[row.debit][1]}</td><td>{chart[row.credit][1]}</td><td>{money(row.value)}</td>
      </tr>)}</tbody>
    </table></div>
    {!rows.length&&<p>{uiText('ui.No_transactions_match_this_period_and_filter')}</p>}
    <div className="acc-pager"><span>{rows.length}{' ' + uiText('ui.entries')}</span>
      <button disabled={current<=1} onClick={()=>setPage(current-1)}>{uiText('ui.Previous')}</button>
      {current} / {pages}
      <button disabled={current>=pages} onClick={()=>setPage(current+1)}>{uiText('ui.Next_2')}</button>
    </div>
  </section>;
}

function Register({data,money,view}:Details) {
  useUiLanguage();
  const {directory:chart}=data;
  return <section className="acc-panel acc-detail">
    <div className="acc-panel-title">
      <h2>{uiText('ui.Cash_bank_register')}</h2>
      <div className="acc-links"><Link to={paths.banking}>{uiText('ui.Bank_deposits')}</Link>
        <button onClick={()=>view('reconcile')}>{uiText('ui.Reconcile')}</button></div>
    </div>
    <div className="acc-scroll"><table className="plain-table">
      <thead><tr>{['Code','Account','Type','Opening','Debits','Credits','Closing'].map(t=><th key={t}>{t}</th>)}</tr></thead>
      <tbody>{data.cash.map(key=>{
        const [code,name,type]=chart[key];
        const debit=data.rows.reduce((sum,r)=>sum+(r.debit===key?r.value:0),0);
        const credit=debit-data.movement[key];
        return <tr key={key}><td>{code}</td>
          <td><button onClick={()=>view('transactions',key)}>{name}</button></td><td>{type}</td>
          <td>{money(data.opening[key])}</td><td>{money(debit)}</td><td>{money(credit)}</td>
          <td>{money(data.closing[key])}</td>
        </tr>;
      })}</tbody>
    </table></div>
    <div className="acc-total"><span>{uiText('ui.Total_Cash_Bank')}</span><strong>{money(data.bank)}</strong></div>
      <p>{uiText('ui.These_are_recorded_movements_by_payment_channel_Unallocated_fund')}</p>
  </section>;
}

function Reconcile({data,money}:Details) {
  useUiLanguage();
  const {directory:chart,cash:channels}=data;
  const [figures,change]=useState<Partial<Record<Account,string>>>({});
  const {allows}=useAccess();
  return <section className="acc-panel acc-detail">
    <div className="acc-panel-title"><h2>{uiText('ui.Reconcile_cash_bank')}</h2>
      {allows('/reports/cash-variance')&&<Link to="/reports/cash-variance">{uiText('ui.Cash_variance_report')}</Link>}
    </div>
    <p>{uiText('ui.Enter_statement_or_counted_balances_as_of_the_end_date_This_work')}</p>
    <div className="acc-scroll"><table className="plain-table">
      <thead><tr><th>{uiText('banking.colAccount')}</th><th>{uiText('ui.Recorded_balance')}</th><th>{uiText('ui.Actual_balance')}</th><th>{uiText('reports.zRead.difference')}</th></tr></thead>
      <tbody>{channels.map(key=>{
        const raw=figures[key]??'';
        const variance=Math.round(Number(raw)*100)-data.closing[key];
        return <tr key={key}><td>{chart[key][1]}</td><td>{money(data.closing[key])}</td>
          <td><input type="number" aria-label={chart[key][1]+' actual balance'} step=".01" placeholder="0.00"
            value={raw} onChange={e=>change({...figures,[key]:e.target.value})}/></td>
          <td className={!raw?'':variance?'acc-red':'acc-green'}>{!raw?'—':variance?money(variance):uiText('ui.Matched')}</td></tr>;
      })}</tbody>
    </table></div>
    <button className="acc-outline" onClick={()=>change({})}>{uiText('ui.Clear_amounts')}</button>
  </section>;
}

export function AccountingScreen() {
  useUiLanguage();
  const {user}=useAuth();
  const station=user?.stationId||getStoredStationId()||'';
  const {regional:{region:{currency}}}=useStationConfig();
  const {can,session}=useAccess();
  const [params,setParams]=useSearchParams();
  const [picker,open]=useState(false);
  const today=getLocalDayKey(new Date());
  const end=params.get('day')||'';
  const to=/^\d{4}-\d{2}-\d{2}$/.test(end)&&end<=today&&getLocalDayKey(parseDay(end))===end?end:today;
  const reports=params.get('tab')==='reports';
  const period={to,from:reportStart(params,to,presetDates(reports?'Last 30 Days':'Last 7 Days',to).from)};
  const {from}=period;
  const first=parseDay(from),last=parseDay(to);
  const days=differenceInCalendarDays(last,first)+1;
  const prev=getLocalDayKey(addDays(first,-days));
  const active=tabs.find(([key])=>params.get('tab')===key)?.[0]??'overview';
  const client=useQueryClient();
  const store=storageKey(env.apiUrl,user?.companyId,station);
  const chartKey=['chart-of-accounts',store];
  const book=useQuery({queryKey:chartKey,queryFn:()=>loadBook(store),enabled:!!station,retry:false,refetchInterval:30000});
  function commit(next:AccountBook){
    if(!can('accounts.post'))throw Error('Posting access required.');
    client.setQueryData(chartKey,saveBook(store,next));
  }
  const account=book.data?.lines.find(a=>a.id===params.get('account'))?.id;
  const training=document.documentElement.dataset.training==='true';
  const legacy=!!session.data?.legacy&&(can('inventory.view')||can('inventory.manage')||stockActions.some(can));
  const procurement=useQuery({
    queryKey:['stockroom',env.apiUrl,user?.companyId,station,user?.id,legacy],
    enabled:!!station&&(legacy||can('inventory.view')||can('inventory.manage')||can('accounts.post')||stockActions.some(can)),
    queryFn:()=>loadStockroom(station,deviceKey(env.apiUrl,user?.companyId,station),legacy),
    retry:false,refetchInterval:30000,
  });
  const readCustomers=can('customers.balance')&&(can('customers.reports')||can('customers.statement'));
  const customerQuery=useCustomers(readCustomers);
  const financial=useQuery({
    queryKey:['accounts-journal',station,user?.id],enabled:!!station,retry:false,staleTime:0,refetchInterval:30000,
    queryFn:()=>({
      journal:readJournal(paymentKey(station)),entries:readEntries(station),expenses:readExpenses(station),movements:cashMovements(station),
      history:training?JSON.parse(localStorage.getItem('practice-accounting')??'[]') as Posting[]:[],
    }),
  });
  const data=useMemo(()=>{
    if(!financial.data||!book.data) return;
    try {
      const records=postings({...financial.data,events:procurement.data?.book.events??[],customerEvents:readCustomers?customerQuery.data?.events.filter(e=>e.station===station):[]});
      return overview([...book.data.entries,...financial.data.history,...records],{from,to},prev,directory(book.data),cashKeys(book.data));
    } catch {return undefined;}
  },[book.data,financial.data,procurement.data,from,to,prev,customerQuery.data,readCustomers,station]);
  const money=(value:number)=>currency.code+' '+((value || 0)/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
  const salesOnly=params.get('sales')==='1';
  const view=(tab:string,key?:Account,onlySales=false)=>setParams({tab,from,day:to,...(key?{account:key}:{}),...(onlySales?{sales:'1'}:{})});
  const unavailable=!procurement.data||procurement.isError;
  const options={money,view,account,unavailable};
  const caption=days===1?dateText(from):format(first,first.getFullYear()===last.getFullYear()?'d MMM':'d MMM yyyy')+' – '+dateText(to);
  const inChart=active==='chart';
  return <div className={inChart?'coa-shell':reports?'ar-shell':'accounting'}>
    {readCustomers&&customerQuery.isError&&<Alert color="orange">{uiText('ui.Customer_ledger_unavailable_Account_payments_prepaid_balances_an')}</Alert>}
    {!inChart&&!reports&&<><div className="acc-head">
      <IconDatabase stroke={2.6}/>
      <div><h1>{uiText('ui.Accounting')}</h1><p>{uiText('ui.Manage_station_finances_cash_bank_suppliers_customers_and_financ')}</p></div>
      <TransactionRange opened={picker} datesOnly today={today} initial={{from:from+'T00:00',to:to+'T23:59'}}
        onClose={()=>open(false)} onApply={range=>{
          setParams({tab:active,from:range.from.slice(0,10),day:range.to.slice(0,10),...(account?{account}:{}),...(salesOnly?{sales:'1'}:{})});
          open(false);
        }}>
        <button className="acc-date" onClick={()=>open(!picker)}><IconCalendar/>
          {days===7&&to===today?'Last 7 days ('+caption+')':caption}<IconChevronDown/></button>
      </TransactionRange>
    </div>
    <nav className="acc-tabs" aria-label={uiText('ui.Accounting')}>
      {tabs.map(([key,title,Icon])=><button key={key} aria-current={active===key?'page':undefined}
        onClick={()=>key==='reports'&&!params.has('from')?setParams({tab:key,day:to}):view(key)}><Icon/>{uiLabel(title)}</button>)}
    </nav></>}
    {!station?<Alert>{uiText('ui.Select_a_station_to_view_accounts')}</Alert>:financial.isLoading||procurement.isLoading||book.isLoading?<Loader color="pink" size="sm"/>:
      !data||financial.isError||!book.data||book.isError?<Alert color="red">{uiText('ui.Could_not_read_financial_records_for_this_station') + ' '}<button onClick={()=>{void book.refetch();void financial.refetch()}}>{uiText('common.retry')}</button></Alert>:
      <>
        {unavailable&&<Alert color="yellow">{uiText('ui.Supplier_records_unavailable_Cash_and_bank_estimates_exclude_sup')}{procurement.isError&&<button onClick={()=>procurement.refetch()}>{uiText('common.retry')}</button>}</Alert>}
        {active==='overview'&&<Overview {...options} data={data} period={period} currency={currency.code}/>}
        {active==='transactions'&&<Transactions key={from+to} {...options} data={data} salesOnly={salesOnly}/>}
        {inChart&&<ChartOfAccounts key={store} book={book.data} save={commit} data={data} currency={currency.code}
          unavailable={unavailable} today={today} period={period} author={user?.name||user?.username||''}
          back={()=>view('overview')} onPeriod={(from,to)=>setParams({tab:'chart',from,day:to})}/>}
        {active==='banking'&&<Register {...options} data={data}/>}
        {active==='reconcile'&&<Reconcile key={station+from+to} {...options} data={data}/>}
        {reports&&financial.data&&<AccountingReports key={store} data={data} period={period} today={today} currency={currency.code}
          book={book.data} journal={financial.data.journal} entries={financial.data.entries} view={view}
          training={training} unavailable={unavailable}/>}
        {!inChart&&!reports&&<p className="acc-source">{training?uiText('ui.Demo_includes_simulated_opening_balances_and_trading_history') + ' ':''}{uiText('ui.Profit_and_cash_are_estimates_from_this_device_s_records_and_ava')}</p>}
      </>}
  </div>;
}
