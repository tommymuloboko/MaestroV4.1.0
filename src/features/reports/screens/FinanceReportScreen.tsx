import { reportNote } from '../reportLanguage';
import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {reportStart} from '../smartReportSearch';
import { GradeTotals } from '../components/GradeTotals';
import { amountRows,gradeTotals } from '../gradeTotals';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, inPeriod, periodLabel } from '../fuelData';
import { useRef, useState } from 'react';
import { BusinessPaper, printPaper, StatementBody } from '../../inventory/screens/BusinessPaper';
import { Link,useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert,Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { paths } from '@/routes/paths';
import { inventoryKey,readInventory,type Inventory } from '../../inventory/inventoryData';
import { readExpenses } from '../../accounts/expenses';
import { getStationReceivables } from '../api/receivables.api';
import { getPtsSummary,type PtsSummaryResponse } from '../api/ptsLiveReports.api';
import { ReportActions,ReportTable } from '../components/FuelReportParts';
import { FinanceEntry } from '../components/FinanceEntry';
import { bounds,valid,type Sheet } from '../fuelData';
import { readEntries,registerSheet,invoiceSheet,salesFinance,type Entry,type DocumentType } from '../financeData';
import type { FinanceReport } from '../financeLibrary';
import './fuelReports.css';

const forms:Partial<Record<FinanceReport['slug'],DocumentType>>={
  'invoice-report':'Invoice','credit-notes':'Credit note','zra-smart-invoice':'Fiscal status',
  'customer-statement':'Receipt','discounts':'Discount','vat-report':'Invoice',
};
type Result={entries?:Entry[];sheet?:Sheet;income?:{fuel:PtsSummaryResponse;shop:Inventory}};

export function FinanceReportScreen({report}:{report:FinanceReport}){
  useUiLanguage();
  const {slug,title,description,icon:Icon}=report;
  const {user}=useAuth();
  const {stationName}=useStationConfig();
  const paper=useRef<HTMLElement>(null);
  const station=user?.stationId||getStoredStationId()||'';
  const [params]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [period,setPeriod]=useState<Range>({from:reportStart(params,day),to:day});
  const {from,to}=period;
  const [customer,setCustomer]=useState('');
  const [costs,setCosts]=useState<Record<string,string>>({});
  const [revision,setRevision]=useState(0);
  const ar=slug==='accounts-receivable';
  const profit=slug==='gross-profit';
  const combined=profit||slug==='revenue-summary';
  const [source,setSource]=useState(ar?'station':combined?'combined':slug==='expenses'?'expenses':'register');
  const current=source==='station'&&ar;
  const timed=combined||(slug==='discounts'&&source==='station');
  const scope=current?'Current balances':ar?'As of '+to:!timed?from+' - '+to:periodLabel(period);
  const ready=!!station&&(current||(ar?!!to:valid({from,to}))&&to<=today);
  const sourceName=source==='device'?'Fuel POS invoices · all accounts on this device':
    source==='station'?'Station records':combined?'Fuel and local inventory':source==='expenses'?'Local expenses':'Local finance register';
  const result=useQuery({
    queryKey:['finance',station,slug,source,period,revision],enabled:ready,retry:false,
    queryFn:async():Promise<Result>=>{
      if(source==='register')return {entries:readEntries(station)};
      if(source==='device')return {sheet:invoiceSheet(JSON.parse(localStorage.getItem('fuelpos_invoices')??'[]'),from,to)};
      if(current){
        const accounts=(await getStationReceivables(station)).filter(a=>Number(a.currentBalance)>0);
        const rows:Sheet['rows']=accounts.map(a=>[a.accountNumber,a.companyName,Number(a.currentBalance)]);
        if(rows.length)rows.push(['Total',null,accounts.reduce((n,a)=>n+Math.round(Number(a.currentBalance)*100),0)/100]);
        return {sheet:{headers:['Account','Customer',`Outstanding (${stationCurrency.code})`],rows}};
      }
      if(slug==='expenses'){
        const expenses=readExpenses(station).filter(e=>e.date>=from&&e.date<=to);
        const rows:Sheet['rows']=expenses.map(e=>[e.date,e.reference,e.category,e.description,e.amount]);
        if(rows.length)rows.push(['Total',null,null,null,expenses.reduce((n,e)=>n+Math.round(e.amount*100),0)/100]);
        return {sheet:{headers:['Date','Reference','Category','Description',`Amount (${stationCurrency.code})`],rows}};
      }
      const fuel=await getPtsSummary(bounds(period));
      if(!fuel.success)throw new Error('Fuel summary unavailable');
      if(slug==='discounts')return {sheet:{headers:['From','To',`Fuel discounts (${stationCurrency.code})`],rows:[[bounds(period).from,bounds(period).to,fuel.totals.total_discounts??null]],
        note:'Station totals only. A dash indicates no reported value. Approval details are available for manually registered discounts.'}};
      return {income:{fuel,shop:readInventory(inventoryKey(station))}};
    },
  });
  const {entries,income}=result.data??{};
  const customers=[...new Set(entries?.map(e=>e.customer))].sort();
  const selected=customers.includes(customer)?customer:'';
  const reportSheet=entries?registerSheet(slug,entries,from,to,selected):income?salesFinance(income.fuel,{...income.shop,movements:income.shop.movements.filter(m=>inPeriod(m.date,period))},from,to,profit,costs):result.data?.sheet;
  const sheet=reportSheet?{...reportSheet,rows:amountRows(reportSheet.headers,reportSheet.rows)}:undefined;
  const gradeSummary=gradeTotals(income?.fuel.by_fuel_grade??[],'Fuel sales by grade');
  const scopeLabel=source==='device'?sourceName:stationName+' · '+sourceName;
  const statement=slug==='customer-statement' && !!selected;
  const form=forms[slug];
  const gradeNames=[...new Set(income?.fuel.by_fuel_grade.map(g=>g.fuel_grade))];
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=finance&day='+day}>{uiText('ui.Financial_Tax_Reports_2')}</Link>
        <h1>{uiLabel(title)}</h1><span>{uiLabel(description)}</span></div>
      <div className="fr-tools no-print">
        <ReportActions title={title} totals={[gradeSummary]} file={slug+'_'+source+'_'+(current?today:to)} disabled={!ready||result.isFetching||result.isError||!sheet?.rows.length}
          print={statement?async()=>{if(paper.current)await printPaper(paper.current)}:undefined}
          sheet={{headers:['Source','Period','Customer filter',...(sheet?.headers??[])],
          rows:(sheet?.rows??[]).map(row=>[scopeLabel,scope,selected||'All',...row])}}/>
      </div>
    </div>
    <div className="fr-tools fr-box no-print">
      {(ar||slug==='discounts'||slug==='invoice-report')&&<select aria-label={uiText('ui.Data_source')} value={source} onChange={e=>{setSource(e.target.value);setCustomer('');}}>
        <option value="register">{uiText('ui.Local_finance_register')}</option>
        {slug==='invoice-report'?<option value="device">{uiText('ui.Fuel_POS_invoices')}</option>:<option value="station">{uiText('ui.Station_records')}</option>}
      </select>}
      {!ar&&<ReportPeriod value={period} datesOnly={!timed} change={v=>{setPeriod(v);setCosts({});}}/>}
      {ar&&!current&&<label>{uiText('ui.As_of') + ' '}<input type="date" max={today} value={to} onChange={e=>setPeriod({from:e.target.value,to:e.target.value})}/></label>}
      {entries&&<select aria-label={uiText('ui.Customer')} value={selected} onChange={e=>setCustomer(e.target.value)}>
        <option value="">{slug==='customer-statement'?uiText('ui.Select_customer'):uiText('ui.All_customers')}</option>
        {customers.map(c=><option key={c}>{c}</option>)}
      </select>}
      <button onClick={()=>void result.refetch()} disabled={!ready||result.isFetching}>{uiText('common.refresh')}</button>
      {slug==='expenses'&&<Link to={paths.accountExpenses}>{uiText('ui.Record_expense')}</Link>}
      {entries&&slug!=='invoice-report'&&<Link to={'/reports/invoice-report?day='+to}>{uiText('ui.Invoice_register')}</Link>}
    </div>
    {!ready?<Alert>{uiText('ui.Choose_a_station_and_valid_report_dates')}</Alert>:result.isLoading?<Loader color="pink"/>:
      result.isError||!sheet?<Alert color="red">{uiText('ui.Unable_to_load_the_required_financial_records_Refresh_to_retry')}</Alert>:<>
      {entries&&form&&<FinanceEntry key={[station,revision,selected,to].join('/')} type={form} entries={entries}
        station={station} day={to} customer={selected} operator={user?.name||user?.username||'Unknown'}
        refresh={()=>{setRevision(n=>n+1);setCustomer('');}}/>}
      {profit&&!!gradeNames.length&&<div className="fr-tools fr-box no-print"><b>{uiText('ui.Fuel_cost_per_litre')}{stationCurrency.code}{uiText('ui.this_report_only')}</b>
        {gradeNames.map(name=><label key={name}>{name} <input type="number" min="0" step=".001" placeholder={uiText('ui.Unit_cost')}
          value={costs[name]??''} onChange={e=>setCosts({...costs,[name]:e.target.value})}/></label>)}
      </div>}
      {statement?<BusinessPaper ref={paper} documentType="customerStatement" title={uiText('ui.Customer_Statement')}
        station={stationName||'Maestro Station'} number={from+' – '+to} audit={sourceName+' · '+(user?.name||user?.username||'Operator')}>
        <StatementBody party={selected} currency={stationCurrency.code} rows={sheet.rows} note={sheet.note && reportNote(sheet.note)}/>
      </BusinessPaper>:<section className="fr-box">
        <h2><Icon/>{scopeLabel}</h2>
        <p>{scope} · {stationCurrency.code} {selected&&' · '+selected}</p>
        {sheet.note&&<p>{reportNote(sheet.note??"")}</p>}
        <GradeTotals summary={gradeSummary}/>
        {sheet.rows.length?<ReportTable sheet={sheet}/>:<p>{uiText('ui.No_matching_records_for_this_selection')}</p>}
      </section>}
    </>}
  </div>;
}
