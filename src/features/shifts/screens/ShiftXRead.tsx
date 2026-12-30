import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useShiftOpeners} from '../model/useShiftOpeners';
import {useShiftLabels} from '../model/useShiftLabels';
import {ThermalPreview} from '../components/ThermalPreview';
import {shiftSlip} from '../model/shiftSlip';
import {getTanks} from '@/features/tanks/api/tanks.api';

import {operationSections} from '../model/shiftOperations';
import {operationStation,useLiveOperations} from '../model/useOperations';
import {useState} from 'react';
import {useParams,Link} from 'react-router-dom';
import {paths} from '@/routes/paths';
import {useStationConfig} from '@/hooks/useStationConfig';
import {usePrint} from '@/hooks/usePrint';
import {useAccess} from '@/features/access/useAccess';
import {getStoredUser} from '@/lib/storage/secureStore';
import {getLocalDayKey} from '@/lib/utils/dayKey';
import {useStationShift,useShiftPtsSales} from '../api/stationShifts.hooks';
import {useHandovers} from '../components/Handover';
import {tankComparison} from '../components/Reconciliation';
import {reconcilePumps} from '../model/reconciliation';
import {methods,cashSheet,groupSales,faceLabel,cents,sum,type Sheet} from '../model/cashSheet';
import {readSlips,validateSlips,slipTotal} from '../model/paymentSlips';
import {output,type Section} from '../model/reconciliationExport';
import type {XReadReport} from './ShiftCashupScreen';

const css=`
.xr,.xr *{color:#000!important;background:#fff!important;border-color:#000!important;box-shadow:none!important;font-family:Arial,sans-serif}
.xr{max-width:970px;margin:auto;padding:18px 24px;font-size:14px;line-height:1.35;font-variant-numeric:tabular-nums;overflow:auto}
.xr nav,.xr header{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.xr nav{margin-bottom:22px}
.xr button,.xr a{border:1px solid;padding:5px 12px;border-radius:4px;cursor:pointer;text-decoration:none}
.xr button:hover,.xr a:hover{text-decoration:underline}
.xr header{justify-content:space-between;border-bottom:2px solid;padding-bottom:7px;text-align:right}
.xr h1{font-size:26px;margin:0;letter-spacing:.05em;text-align:left}
.xr h2{font-size:1em;letter-spacing:.08em;text-transform:uppercase;margin:1.2em 0 .25em;break-after:avoid}
.xr table{width:100%;border-collapse:collapse;font-size:inherit}
.xr th,.xr td{padding:.25em .4em;text-align:right;overflow-wrap:anywhere}
.xr tr{break-inside:avoid}
.xr th{border-bottom:1px solid}
.xr th:first-child,.xr td:first-child{text-align:left}
.xr .total td{border-top:1px solid;font-weight:bold}
@media print{@page{size:A4;margin:12mm}.xr{padding:0;font-size:9pt;overflow:visible}.xr section{break-inside:avoid}.xr td,.xr th{padding:1pt 3pt}}
`;
function saved<T>(key:string):T|undefined{
  try{return JSON.parse(localStorage.getItem(key)||'null')??undefined}catch{return undefined}
}
const f=(n?:number|null)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const stamp=(s:string)=>new Date(s).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});

export function XReadReportScreen({selected,options=[]}:{selected?:string;options?:string[]}={}){
  useUiLanguage();
  const {id}=useParams();
  const [choice,setChoice]=useState('');
  const label=useShiftLabels();
  const shiftId=selected?(options.includes(choice)?choice:selected):id||'';
  const {stationName,stationId}=useStationConfig();
  const {can}=useAccess();



  const detail=useStationShift(shiftId);
  const selectedShift=detail.data?.shift;
  const pts=useShiftPtsSales(selectedShift?.id,selectedShift?.station_id===stationId&&selectedShift?.status==='open'?selectedShift.start_datetime:undefined);
  const history=useHandovers(!selected);
  const item=history.data?.items.find(x=>x.id===shiftId);
  const s=item?.snapshot,r=item?.reconciliation;
  const shift=detail.data?.shift;
  const openedBy=useShiftOpeners(shift?[shift]:[]);
  const live=useLiveOperations(item?.start_datetime||shift?.start_datetime,item?.end_datetime||shift?.end_datetime);
  const old=saved<XReadReport>('maestro_xread_'+shiftId);
  const legacy=!s&&old?.shiftId===shiftId&&old.cashup?.status==='submitted'?old:undefined;
  const back=<Link to={selected?'/reports?library=shifts':paths.stationShifts}>{selected?uiText('ui.Shift_reports'):uiText('ui.Station_shifts')}</Link>;
  if(detail.isLoading||pts.isLoading||history.isLoading||(!item&&!legacy&&!shift))
    return <div className="xr"><style>{css}</style>{back} {detail.isLoading||pts.isLoading||history.isLoading?uiText('ui.Loading_X_Read'):uiText('ui.Shift_unavailable')}</div>;
  const station=legacy?.stationName||stationName;
  const sections:Section[]=[];
  const add=(name:string,head:string[],rows:string[][])=>sections.push({name,head,rows});
  const start=item?.start_datetime||shift?.start_datetime;
  const end=item?.end_datetime||shift?.end_datetime;
  const date=end||legacy?.generatedAt||start;
  const draft=!r&&item&&can('shifts.reconcile')?saved<Sheet>('reconciliation:'+getStoredUser()?.id+':'+shiftId):undefined;
  const status=legacy?'Submitted':r?'Reconciled':draft?'Draft • pending approval':item?'Pending reconciliation':shift?.status==='open'?'Live shift':shift?.status||'';
  if(legacy){
    const c=legacy.cashup;
    add('Sales',['Shift','Generated','Cash','Card','Mobile','Credit','Lubricants','Shop','Total'],[
      [legacy.shiftType,stamp(legacy.generatedAt),...[c.cashSales,c.cardSales,c.mobileMoney,c.creditSales,c.lubricantSales,c.shopSales,legacy.totalSales].map(f)]]);
    add('Cash',['Float','Paid out','Expected','Counted','Variance'],[[c.openingCashFloat,c.cashPaidOuts,legacy.expectedCash,c.actualCashCounted,legacy.cashVariance].map(f)]);
    add('Tank readings',['Product','Opening','Closing','Used'],['petrol','diesel'].map((name,i)=>{
      const t=c.tankDip[i?'diesel':'petrol'];
      return [name,f(t.opening),f(t.closing),f(i?legacy.dieselUsed:legacy.petrolUsed)];
    }));
    if(c.notes)add('Remarks',['Notes'],[[c.notes]]);
  }else{
    const tx=pts.data?.transactions;
    const pumps=reconcilePumps(s?.pumps??[],tx,[]);
    const complete=tx!=null&&(!s||(tx.length===s.transactions&&pumps.amount!=null&&cents(pumps.amount)===cents(s.total)));
    const report=complete?pumps:reconcilePumps(s?.pumps??[],undefined,[]);
    const total=s?.total??report.amount??(tx?.length===0?0:null);
    const team=groupSales(complete?tx:[],s?.attendants??detail.data?.attendants??[]);
    const sheet={...(r?r.sheet:draft)};
    if(draft)for(let i=1;i<=3;i++){
      const slips=readSlips(sheet['slips'+i]);
      sheet['c'+i]=slips&&!validateSlips(slips,i-1)?slipTotal(slips).toFixed(2):'';
    }
    const operations=operationSections({station:operationStation(),id:shiftId,start:start||'',end,sales:complete?tx:undefined,
      attendants:s?.attendants??detail.data?.attendants,tanks:s?.tanks,sheet,...live});
    const {people,system,banking,counted}=cashSheet(team,sheet,total??0,r?.cash);
    if(!people.length||people.some(p=>p.values[0]==null)||!draft)counted[0]=null;
    const amounts=r?[r.cash,r.card,r.mobile,r.account]:counted;
    const declared=amounts.includes(null)?null:sum(amounts as number[]);
    const diff=(a:number|null,b:number|null)=>a==null||b==null?'—':f(cents(a-b));
    add('Shift summary',['Cashier','Opened','Closed','Transactions',`Sales (${stationCurrency.code})`,s?'Metered (L)':'System (L)'],[
      [s?.shift.cashier||shift?.cashier||'—',start?stamp(start):'—',end?stamp(end):'Open',String(s?.transactions??tx?.length??'—'),f(total),f(s?report.metered:report.system)]]);
    if(!complete)add('Data check',['Transaction details'],[['Unavailable or incomplete. Only saved shift figures are shown.']]);
    add(`Payments • ${stationCurrency.code}`,['Method','System','Counted','Over / (short)'],[
      ...methods.map((m,i)=>[m,f(system[i]),f(amounts[i]),diff(amounts[i],system[i])]),
      ['Total',f(total),f(declared),diff(declared,total)]]);
    if(r?.notes||sheet.notes||r?.by)add('Review',['Reconciled by','Variance explanation'],[[r?.by||'—',r?.notes||sheet.notes||'—']]);
    if(report.rows.length)add('Pump readings • litres',['Pump','Product','Opening','Closing','Metered','System','Variance',`Sales (${stationCurrency.symbol})`],[
      ...report.rows.map(p=>[String(p.id),p.product,...[p.opening,p.closing,p.sold,p.system,p.variance,p.amount].map(f)]),
      ['Total','','','',...[report.metered,report.system,report.variance,report.amount].map(f)]]);
    if(s?.tanks.length)add('Tank stock',['Tank','Product','Opening L','Closing L','ATG mm','Manual mm','Diff. mm','Water mm'],s.tanks.map(t=>{
      const {atg,manual,diff}=tankComparison(t);
      return [String(t.number),t.grade,...[t.stock,t.litres,atg,manual,diff,t.water].map(f)];
    }));
    sections.push(...operations);
    if(people.length&&operations[2].rows[0][1])add('Attendant totals incl. tests',['Attendant','Pumps','Transactions','Litres',`Sales (${stationCurrency.symbol})`],people.sort((a,b)=>b.sales-a.sales).map(p=>[p.name,[...p.pumps].join(', '),String(p.count),f(p.volume),f(p.sales)]));
    if(Object.keys(sheet).some(k=>k.startsWith('n:'))){
      const bills=banking.rows.map(b=>[faceLabel(b.face),String(b.quantity),f(b.amount)]);
      if(stationCurrency.code!=='ZMW')add('Banking denominations',['Denomination','Qty',stationCurrency.code],[...bills,['Total','',f(banking.total)]]);
      else add('Banking denominations',['Notes','Qty',stationCurrency.code,'Coins','Qty',stationCurrency.code],[
        ...bills.slice(0,6).map((row,i)=>[...row,...bills[i+6]]),['Total','Notes',f(banking.notes),'Coins',f(banking.coins),f(banking.total)]]);
    }
  }
  async function thermal(){
    const tx=pts.data?.transactions;
    const sales=tx&&(!s||tx.length===s.transactions)?tx:undefined;
    const meters=reconcilePumps(s?.pumps??[],sales,[]);
    const total=s?.total??legacy?.totalSales??meters.amount??(tx?.length===0?0:null);
    if(!start||total==null)throw Error('Incomplete shift');
    const tanks=end?[]:await getTanks().catch(()=>[]);
    return shiftSlip({station,id:label(shiftId),start,end,title:'X-READ',status:end?status:'Open',sample:false,
      cashier:s?.shift.cashier||(shift?openedBy(shift):undefined),transactions:s?.transactions??tx?.length??0,total,tx:sales,
      metered:meters.metered,payments:r?[r.cash,r.card,r.mobile,r.account]:undefined,
      operations:operationSections({station:operationStation(),id:shiftId,start,end,sales,attendants:s?.attendants??detail.data?.attendants,
        tanks:s?.tanks,sheet:r?.sheet??draft,...live}),
      stock:end?(s?.tanks??[]).map(t=>['T'+t.number+' '+t.grade,t.source==='ATG'?t.atgLitres??t.litres:undefined]):
        tanks.map(t=>['T'+t.number+' '+t.fuelType,['offline','sensor_fault'].includes(t.status)?undefined:t.currentVolume])});
  }
  return <XReadView station={station} shiftId={label(shiftId)} status={status} sections={sections}>{back}
    {options.length>1&&<select aria-label={uiText('ui.Shift')} value={shiftId} onChange={e=>setChoice(e.target.value)}>{options.map(o=><option key={o} value={o}>{label(o)}</option>)}</select>}
    {start&&<ThermalPreview build={thermal}/>}
    {date&&<Link to={paths.dayEndReport(getLocalDayKey(new Date(date)))}>{uiText('ui.Day_end')}</Link>}
  </XReadView>;
}

export function XReadView({station,shiftId,status,sections,children,daily=false}:{
  station:string;shiftId:string;status:string;sections:Section[];children?:React.ReactNode;daily?:boolean
}){
  useUiLanguage();
  const {can}=useAccess();
  const {printContent,isPrinting}=usePrint();
  const [error,setError]=useState('');
  async function exportFile(kind:'print'|'pdf'|'xlsx'){
    setError('');
    try{
      await output(kind,[{name:'X-Read',head:['Field','Value'],rows:[['Station',station],[daily?'Business day':'Shift',shiftId],['Status',status]]},...sections],printContent,shiftId,'X-Read');
    }catch{setError('Unable to prepare the report. Please retry.')}
  }
  return <div className="xr"><style>{css}</style><nav>{children}
    {can('reports.print')&&<button disabled={isPrinting} onClick={()=>exportFile('print')}>{uiText('common.print')}</button>}
    {can('reports.export')&&<><button onClick={()=>exportFile('pdf')}>PDF</button><button onClick={()=>exportFile('xlsx')}>Excel</button></>}
  </nav>{error&&<p role="alert">{error}</p>}
  <article className="xr"><header><div><h1>{uiText('ui.X_READ')}</h1>{daily?uiText('ui.Business_day'):uiText('ui.Shift')} {shiftId}</div><div><strong>{station}</strong><br/>{status}</div></header>
    {sections.map(part=><section key={part.name}><h2>{part.name}</h2><table>
      <thead><tr>{part.head.map((v,i)=><th key={i}>{v}</th>)}</tr></thead>
      <tbody>{part.rows.map((row,i)=><tr key={i} className={row[0]==='Total'?'total':''}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody>
    </table></section>)}
  </article></div>;
}
