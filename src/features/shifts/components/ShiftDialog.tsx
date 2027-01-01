import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useShiftLabels} from '../model/useShiftLabels';
import {buildOperations} from '../model/shiftOperations';
import {operationStation,useShiftDeliveries} from '../model/useOperations';
import {ThermalPreview} from './ThermalPreview';
import {closingSlip,useZRead} from '../model/zRead';
import {PaymentSlips} from './PaymentSlips';
import {readSlips,slipTotal,slipTypes,validateSlips,type Slip} from '../model/paymentSlips';
import {AttendantCount} from './AttendantCount';
import {shiftFaces,faceLabel} from '../model/cashSheet';
import {useState,type ReactNode} from 'react';
import {Modal,Table,Tabs} from '@mantine/core';
import {notifications} from '@mantine/notifications';
import {useLocation,useNavigate} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';
import {IconClipboardList,IconGasStation,IconDatabase,IconUser,IconCash,IconCircleCheck,IconClock,IconPrinter,IconFileSpreadsheet,IconFileTypePdf,IconDeviceFloppy,IconCheck,IconChartBar,IconCoins,IconDroplet,IconX,IconAlertTriangle} from '@tabler/icons-react';
import {useAccess} from '@/features/access/useAccess';
import {getStoredUser} from '@/lib/storage/secureStore';
import {api} from '@/lib/api/client';
import {usePrint} from '@/hooks/usePrint';
import {paths} from '@/routes/paths';
import {CustomerSettlements,type Item} from './Handover';
import type {ShiftPtsSaleDto} from '../api/stationShifts.api';
import type {reconcilePumps} from '../model/reconciliation';
import {methods,groupSales,cashSheet,cents,sum,type Sheet} from '../model/cashSheet';
import {output,type Section} from '../model/reconciliationExport';
import {number as fmt,Readings,tankComparison} from './Reconciliation';
import './shift-dialog.css';

const tabs=[['Summary',IconClipboardList],['Pump Readings',IconGasStation],['Tank Readings',IconDatabase],['Attendant Cash-Up',IconUser],['Cashier Cash-Up',IconCash],['Approval',IconCircleCheck]] as const;
const time=(v:string)=>new Date(v).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});
const date=(v:string)=>new Date(v).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
const money=(v:number|null)=>v==null?'—':(v<0?`-${stationCurrency.symbol}`:stationCurrency.symbol)+fmt(Math.abs(v));
const label=(v:number|null)=>v==null?'Pending':v<0?'Shortage':v>0?'Overage':'Balanced';
const state=(v:number|null)=>v==null?'pending':v===0?'ok':'warn';
const warn=(error:unknown)=>notifications.show({color:'red',message:error instanceof Error?error.message:uiText('ui.Unable_to_complete_action')});
function Grid({head,rows,foot}:{head:string[];rows:ReactNode[][];foot?:ReactNode[]}){
  return <table><thead><tr>{head.map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody>
    {foot&&<tfoot><tr>{foot.map((v,i)=><td key={i}>{v}</td>)}</tr></tfoot>}</table>;
}

export function ShiftDialog({openedBy,accounts,item,report,sales,station,onDetails}:{openedBy:string;accounts:string[];item:Item;report:ReturnType<typeof reconcilePumps>;sales?:ShiftPtsSaleDto[];station:string;onDetails:()=>void}){
  useUiLanguage();
  const {printZ,isPrinting}=useZRead();
  const navigate=useNavigate(),qc=useQueryClient(),{can}=useAccess(),{printContent}=usePrint();
  const s=item.snapshot,r=item.reconciliation;
  const key=['reconciliation',getStoredUser()?.id,item.id].join(':');
  const location=useLocation();
  const [tab,setTab]=useState(!r&&location.state?.closedShift===item.id?3:0);
  const [busy,setBusy]=useState(false);
  const [payment,setPayment]=useState<number|null>(null);
  const [countId,setCountId]=useState<string|null>(null);
  const [ticketOwner,setTicketOwner]=useState<string|null>(null);
  const [dirty,setDirty]=useState(false);
  const [sheet,setSheet]=useState<Sheet>(()=>{
    if(r)return {...r.sheet,c0:String(r.cash),c1:String(r.card),c2:String(r.mobile),c3:String(r.account),notes:r.notes};
    try{return JSON.parse(localStorage.getItem(key)||'{}')??{}}catch{return {}}
  });
  const entries=slipTypes.map((_,i)=>readSlips(sheet['slips'+(i+1)]));
  const calculation={...sheet};
  if(!r)entries.forEach((rows,i)=>{
    const key='c'+(i+1);
    if(rows&&!validateSlips(rows,i))calculation[key]=slipTotal(rows).toFixed(2);
    else delete calculation[key];
  });
  function applyEntries(rows:Slip[]){
    if(payment==null||r||tab!==4)return;
    const n=payment+1;
    setSheet(prev=>({...prev,['slips'+n]:JSON.stringify(rows),['c'+n]:slipTotal(rows).toFixed(2)}));
    setDirty(true);
    setPayment(null);
  }
  const deliveries=useShiftDeliveries(item.start_datetime,item.end_datetime);
  const {sections:operations,ranked}=buildOperations({station:operationStation(),id:item.id,start:item.start_datetime,end:item.end_datetime,
    sales:sales?.length===s.transactions?sales:undefined,attendants:s.attendants,tanks:s.tanks,sheet:calculation,offload:deliveries.data});
  const ranks=new Map(ranked.map(p=>[p.id,p]));
  const team=groupSales(sales??[],s.attendants).sort((a,b)=>(ranks.get(b.id)?.sales??0)-(ranks.get(a.id)?.sales??0));
  const {people,system,cashCount,banking,counted,declared,variance}=cashSheet(team,calculation,s.total,r?.cash);
  const selected=people.find(p=>p.id===countId);
  const owner=people.find(p=>p.id===ticketOwner);
  function applyCount(quantities:string[]){
    if(!selected||r||tab!==3)return;
    const next={...sheet};
    quantities.forEach((q,i)=>{
      const key='n:'+selected.id+':'+i;
      if(q==='')delete next[key];
      else next[key]=q;
    });
    setSheet(next);
    setDirty(true);
    setCountId(null);
  }
  const tallied=sales!=null&&report.amount!=null&&cents(report.amount)===cents(s.total);
  const notes=sheet.notes??'';
  const problem=!tallied&&s.transactions?'Waiting for complete system sales.':
    people.some(p=>p.variance==null)?'Complete attendant collections.':
    declared==null?'Enter card slips, mobile receipts and account invoices. Choose No payments for a method with no sales.':
    sum(counted.slice(1) as number[])>s.total?'Non-cash receipts exceed system sales.':
    (variance||people.some(p=>p.variance))&&!notes.trim()?'Explain the variance before confirming.':'';
  const attendantIssue=people.some(p=>p.values[0]==null)?'Count each attendant’s cash or enter the amount, including zero.':!tallied&&s.transactions?'Waiting for complete system sales.':
    people.some(p=>p.variance==null)?'Complete attendant collections.':
    people.some(p=>p.variance)&&!notes.trim()?'Explain attendant variances before continuing.':'';
  const issue=tab===3?attendantIssue:tab>=4?problem:'';
  const shiftLabel=useShiftLabels();
  const id=shiftLabel(item.id);
  const mins=Math.floor((Date.parse(item.end_datetime)-Date.parse(item.start_datetime))/60000);
  const duration=Math.floor(mins/60)+'h '+String(mins%60).padStart(2,'0')+'m';
  const update=(k:string,v:string)=>{setSheet(prev=>({...prev,[k]:v}));setDirty(true)};
  const field=(name:string,k:string,v:string,integer=false,locked=false)=>r||locked||tab===5?fmt(v===''?null:Number(v)):
    <input aria-label={name} className="sr-num" inputMode={integer?'numeric':'decimal'} placeholder="—" value={v}
      onChange={e=>{const x=e.target.value;if(x!=='.'&&(integer?/^\d{0,7}$/:/^\d{0,9}(\.\d{0,2})?$/).test(x))update(k,x)}}
      onFocus={e=>e.target.select()} onBlur={()=>{if(v&&Number.isFinite(+v)&&!integer&&v!==(Number(v)).toFixed(2))update(k,Number(v).toFixed(2))}}/>;
  function save(){
    try{localStorage.setItem(key,JSON.stringify(sheet));setDirty(false);notifications.show({color:'green',message:uiText('ui.Draft_saved_on_this_device')})}catch(e){warn(e)}
  }
  async function confirm(){
    if(busy||r||problem||!can('shifts.reconcile'))return;
    if(tab!==5)return;
    if(!window.confirm('Confirm '+id+' with '+money(declared)+' counted and '+money(variance)+' variance?'))return;
    setBusy(true);
    try{
      const [cash,card,mobile,account]=counted;
      await api.post('/handover/reconcile',{id:item.id,cash,card,mobile,account,notes,sheet:{...calculation,c0:String(cash)}});
      setDirty(false);
      try{localStorage.removeItem(key)}catch{/* A confirmed receipt always overrides drafts. */}
      await qc.invalidateQueries();
      notifications.show({color:'green',message:uiText('ui.Shift_reconciled')});
    }catch(e){warn(e)}finally{setBusy(false)}
  }
  const leaving=()=>!busy&&(!dirty||window.confirm('Discard unsaved reconciliation changes?'));
  const close=()=>{if(leaving())navigate(paths.stationShifts,{replace:true})};
  const tanks=s.tanks;
  const tankSum=(k:'stock'|'litres')=>tanks.length&&tanks.every(t=>Number.isFinite(t[k]))?sum(tanks.map(t=>t[k])):null;
  const initial=tankSum('stock'),final=tankSum('litres');
  const last=tanks.map(t=>t.time).filter(Boolean).sort().at(-1);
  const atg=tanks.length&&tanks.every(t=>t.source==='ATG');
  const pumps={name:'Pump Readings',head:['Pump','Opening (L)','Closing (L)','Sold (L)'],rows:report.rows.map(p=>['Pump '+p.id,fmt(p.opening),fmt(p.closing),fmt(p.sold)])};
  const stocks={name:'Tank Readings',head:['Tank','Product','ATG (mm)','Manual (mm)','Diff. (mm)','Opening (L)','Closing (L)','Drawdown (L)'],rows:tanks.map(t=>{
    const c=tankComparison(t);
    return ['Tank '+t.number,t.grade,fmt(c.atg),fmt(c.manual),fmt(c.diff),fmt(t.stock),fmt(t.litres),fmt(t.stock==null||t.litres==null?null:t.stock-t.litres)];
  })};
  const crew=['Attendant','Pumps','Trans.','Fuel sold (L)',`Sales (${stationCurrency.code})`,'Cash','Card','Mobile','Account','Expenses','Cash drop','Variance','Status'];
  const who=people.map(p=>[p.name,[...p.pumps].map(n=>'P'+n).join(', '),String(p.count),fmt(p.volume),fmt(p.sales)]);
  const personSum=(i:number)=>people.length&&people.every(p=>p.values[i]!=null)?sum(people.map(p=>p.values[i]!)):null;
  const crewFoot=['Total','',String(s.transactions),fmt(report.system),fmt(s.total),...Array.from({length:6},(_,i)=>fmt(personSum(i))),fmt(people.length&&people.every(p=>p.variance!=null)?sum(people.map(p=>p.variance!)):null),''];
  const cashier=['Payment method',`System (${stationCurrency.code})`,`Counted (${stationCurrency.code})`,'Variance'];
  const cashierRows=methods.map((m,i)=>[m,fmt(system[i]),fmt(counted[i]),fmt(counted[i]!=null&&system[i]!=null?cents(counted[i]-system[i]):null)]);
  const cashFoot=['Total',fmt(s.total),fmt(declared),fmt(variance)];
  const bills=['Denomination','Quantity',`Amount (${stationCurrency.code})`];
  const billRows=banking.rows.map(row=>[faceLabel(row.face),String(row.quantity),fmt(row.amount)]);
  const faces=shiftFaces();
  const remainder=cents(cashCount-banking.total);
  const bankingSection:Section={name:'Banking denominations',head:bills,rows:[...billRows,
    ['Banknotes','',fmt(banking.notes)],['Coins','',fmt(banking.coins)],['Counted by denomination','',fmt(banking.total)],
    ['Cash without breakdown','',fmt(remainder)],['Total cash','',fmt(cashCount)]]};
  const summary=[['Total Sales',money(s.total)],['Total Fuel Sold',fmt(report.metered)+' L'],['Closing Stock',fmt(final)+' L'],['Total Variance',money(variance)]];
  const meta=[['Shift ID',id],['Date',date(item.start_datetime)],['Start',time(item.start_datetime)],['End',time(item.end_datetime)],['Duration',duration]];
  function printBanking(){
    const info:Section={name:'Banking cash count',head:['Shift','Details'],rows:[
      ['Station',station],...meta,['Status',r?'Reconciled':'Draft'],['Total cash',money(cashCount)]]};
    void output('print',[info,{name:'Shift '+id,head:['Date','Start','End','Total cash'],rows:[[date(item.start_datetime),time(item.start_datetime),time(item.end_datetime),money(cashCount)]]},bankingSection],printContent,id).catch(warn);
  }
  const customerSummary:Section[]=s.customerSettlements?[{name:'Customer settlements',head:['Category',stationCurrency.code],rows:Object.entries(s.customerSettlements).map(([k,v])=>[k,fmt(v/100)])}]:[];
  function exportReport(kind:'xlsx'|'pdf'|'print'){
    const sections:Section[]=[
      {name:'Shift Reconciliation',head:['Field','Value'],rows:[...meta,['Station',station],['Opened by',(s.shift.cashier||openedBy)],['Status',r?'Reconciled':'In Reconciliation'],...summary,['Explanation',notes]]},
      ...customerSummary,
      {...pumps,rows:[...pumps.rows,['Total','','',fmt(report.metered)]]},
      {...stocks,head:[...stocks.head,'Manual (L)','Manual minus ATG (L)','Source'],rows:stocks.rows.map((row,i)=>{
        const c=tankComparison(tanks[i]);
        return [...row,fmt(c.litres),fmt(c.delta),tanks[i].source];
      })},
      {name:'Attendant Cash-Up',head:crew,rows:[...people.map((p,i)=>[...who[i],...p.values.map(fmt),fmt(p.variance),label(p.variance)]),crewFoot]},
      {name:'Attendant Counts',head:['Attendant','Denomination','Quantity',`Amount (${stationCurrency.symbol})`],
        rows:people.flatMap(p=>p.countSheet.total==null?[]:[
          ...faces.map((face,i)=>[p.name,faceLabel(face),p.countSheet.quantities[i]||'0',fmt(Number(p.countSheet.quantities[i])*face/100)]),
          [p.name,'Total','',fmt(p.countSheet.total)]])},
      {name:'Cashier Cash-Up',head:cashier,rows:[...cashierRows,cashFoot]},
      ...slipTypes.flatMap((spec,i)=>{
        const rows=entries[i];
        return rows?.length?[{name:spec.title,head:[spec.reference,spec.party,spec.detail,`Amount (${stationCurrency.code})`],
          rows:rows.map(row=>[row.reference,row.party,row.detail,fmt(Number(row.amount))])}]:[];
      }),
      bankingSection];
    if(kind==='xlsx'){void output(kind,[...sections,...operations],printContent,id).catch(warn);return}
    const pendingCash=!r&&(!tallied||people.some(p=>p.values[0]==null));
    const paymentRows=cashierRows.map((row,i)=>pendingCash&&i===0?[row[0],row[1],'—','—']:row);
    const stockRows=stocks.rows.map((row,i)=>[...row,tanks[i].source]);
    const printSections:Section[]=[
      sections[0],
      {name:'Shift '+id+'   /   '+date(item.start_datetime),head:['System sales','Metered fuel','Transactions','Closing stock','Variance'],
        rows:[[money(s.total),fmt(report.metered)+' L',String(s.transactions),fmt(final)+' L',pendingCash?'—':money(variance)]]},
      {name:'Shift details',head:['Opened by','Start','End','Duration','Reconciled by'],
        rows:[[(s.shift.cashier||openedBy),time(item.start_datetime),(date(item.start_datetime)===date(item.end_datetime)?'':date(item.end_datetime)+' ')+time(item.end_datetime),duration,r?.by||'—']]},
      {name:`Cashier cash-up   /   ${stationCurrency.code}`,head:['Payment method','System','Counted','Variance'],
        rows:[...paymentRows,pendingCash?['Total',fmt(s.total),'—','—']:cashFoot]},
      ...customerSummary,
      {name:'Pump readings   /   litres',head:['Pump','Opening','Closing','Metered','System','Variance'],
        rows:[...pumps.rows.map((row,i)=>[...row,fmt(report.rows[i].system),fmt(report.rows[i].variance)]),
          ['Total','','',fmt(report.metered),fmt(report.system),fmt(report.variance)]]},
      {name:'Tank stock   /   manual minus ATG',head:['Tank','Product','ATG mm','Manual mm','Diff. mm','Open L','Close L','Drawdown L','Source'],
        rows:[...stockRows,['Total','','','','',fmt(initial),fmt(final),fmt(initial==null||final==null?null:cents(initial-final)),'']]},
      {name:`Attendant cash-up   /   ${stationCurrency.code}`,head:['Attendant','Pump','Txns','Litres','Sales','Cash','Card','Mobile','Account','Expenses','Drops','Variance'],
        rows:sections[3].rows.map(row=>row.slice(0,-1))},
      {name:`Cash breakdown   /   ${stationCurrency.code}`,head:['Banknotes','Coins','Cash without breakdown','Total cash'],
        rows:[[fmt(banking.notes),fmt(banking.coins),pendingCash?'—':fmt(remainder),pendingCash?'—':fmt(cashCount)]]},
      ...(notes?[{name:'Remarks',head:['Variance explanation or notes'],rows:[[notes]]}]:[]),
      {name:'Sign-off',head:['Cashier signature','Manager signature','Date'],rows:[['________________________','________________________','________________']]},
      ...operations,
      ...sections.slice(4,-1).filter(part=>part.name!=='Cashier Cash-Up'&&part.rows.length),
      ...(banking.total?[bankingSection]:[]),
      ...(tanks.some(t=>t.manualLitres!=null)?[sections[2]]:[])
    ];
    void output(kind,printSections,printContent,id).catch(warn);
  }
  function select(i:number){
    setTab(i);
    requestAnimationFrame(()=>{
      const main=document.querySelector('.sr-main');
      if(main)main.scrollTop=0;
      if(i===3||i===4)document.querySelector<HTMLElement>(i===3?'.sr-team input':'.sr-receipts button')?.focus();
    });
  }
  return <Modal opened onClose={close} withCloseButton={false} centered size="min(96vw, 1660px)" padding={0}
    classNames={{content:'sr-modal'}} overlayProps={{backgroundOpacity:.48}} closeOnClickOutside={false}>
    {owner&&<Modal opened onClose={()=>setTicketOwner(null)} size="xl" centered
      title={owner.name+' · '+owner.count+' transactions · '+money(owner.sales)}>
      <Table.ScrollContainer minWidth={620} maxHeight="65vh">
        <Table stickyHeader striped>
          <Table.Thead><Table.Tr>{['Ticket','Completed','Pump','Fuel','Litres','Amount'].map(h=><Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{owner.tickets.map((t,i)=>{
            const at=t.DateTime??t.date_time;
            return <Table.Tr key={t.id??i}>
              <Table.Td>{t.Transaction??t.transaction_no??t.id}</Table.Td>
              <Table.Td>{at?date(at)+' '+time(at):'—'}</Table.Td>
              <Table.Td>{t.Pump??t.pump}</Table.Td><Table.Td>{t.FuelGradeName??t.fuel_grade}</Table.Td>
              <Table.Td>{fmt(t.Volume??t.volume)}</Table.Td><Table.Td>{fmt(t.Amount??t.amount)}</Table.Td>
            </Table.Tr>
          })}</Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Modal>}
    {payment!=null&&<PaymentSlips key={payment} index={payment} initial={entries[payment]} accounts={accounts}
      system={system[payment+1]} readOnly={!!r||tab!==4} onClose={()=>setPayment(null)} onApply={applyEntries}/>}
    {selected&&<AttendantCount key={selected.id} name={selected.name} sales={selected.sales} values={selected.values} quantities={selected.countSheet.quantities}
      readOnly={!!r||tab!==3} onClose={()=>setCountId(null)} onApply={applyCount}/>}
    <div className="sr" data-step={tab} role="region" aria-label={uiText('ui.Shift_reconciliation')}>
      <header><h1><IconClipboardList/>{uiText('ui.Shift_Reconciliation')}</h1>
        <div className="sr-meta">{meta.map(([key,v])=><div key={key}><small>{key}</small><strong title={v}>{v}</strong></div>)}
          <span className={'sr-pill '+(r?'ok':'')}><IconClock/>{r?uiText('ui.Reconciled'):uiText('ui.In_Reconciliation')}</span></div>
        <button className="sr-close" onClick={close} aria-label={uiText('ui.Close_reconciliation')}><IconX/></button>
      </header>
      <nav aria-label={uiText('ui.Reconciliation_sections')}>{tabs.map(([text,Icon],i)=><button key={text} disabled={busy||(!r&&i>tab)} aria-pressed={tab===i} onClick={()=>select(i)}><Icon/>{text}</button>)}</nav>
      <main className="sr-main">
        {(tab===0||tab===4||tab===5)&&<CustomerSettlements snapshot={s}/>}
        {(tab===1||tab===2)?<section><h2>{tabs[tab][0]}</h2><Tabs value={tab===1?'pumps':'tanks'}><Readings report={report} item={item}/></Tabs></section>:<>
        {(tab===0||tab===5)&&<section className="sr-review">
          <strong>{station}</strong><span>{uiText('ui.Opened_by') + ' '}{(s.shift.cashier||openedBy)}</span><span>{s.transactions}{' ' + uiText('ui.transactions')}</span>
          <span>{uiText('ui.Meter_variance') + ' '}{fmt(report.variance)} L</span>
          <b>{r?'Reconciled by '+r.by:tab===5?problem||uiText('ui.Ready_for_confirmation'):uiText('ui.Shift_summary')}</b>
        </section>}
        {(tab===0||tab===5)&&<section className="sr-ops">
          {operations.map(part=><div key={part.name}><h2>{part.name}</h2><Grid {...part}/></div>)}
        </section>}
        {(tab===0||tab===5)&&<div className="sr-top">
          <section><h2><IconGasStation/>{uiText('ui.Pump_Readings_Totalizers')}</h2>
            <Grid {...pumps} foot={['Total','','',fmt(report.metered)+' L']}/>
          </section>
          <section><h2><IconDatabase/>{uiText('ui.Tank_Readings_Closing')}</h2>
            <div className="sr-tanks">
              <Grid head={stocks.head} rows={stocks.rows.map(([tank,grade,...rest])=>[tank,<span className={'sr-grade '+grade.toLowerCase()}>{grade}</span>,...rest])}
                foot={['Total','','','','',fmt(initial),fmt(final),fmt(initial==null||final==null?null:initial-final)]}/>
              <aside><b className="sr-pill ok">{atg?uiText('ui.ATG_recorded'):uiText('ui.Tank_readings')}</b>
                <span>{uiText('ui.Last_reading')}<br/>{last?date(last)+', '+time(last):'—'}</span>
                <span><IconDroplet/>{' ' + uiText('ui.Water_mm')}<br/>{tanks.map(t=>t.water??'—').join(' / ')}</span>
              </aside>
            </div>
          </section>
        </div>}
        {(tab===3||tab===5)&&<section className="sr-team"><h2><IconUser/>{uiText('ui.Fuel_Attendant_Cash_Up')}</h2>
          <Grid head={crew} rows={people.map((p,i)=>[<span><button type="button" className="sr-ticket-owner" title="View transactions" onClick={()=>setTicketOwner(p.id)}>{p.name}</button>
            {ranks.has(p.id)&&<small className="sr-medal" data-medal={ranks.get(p.id)?.medal}> {ranks.get(p.id)?.medal}</small>}</span>,...who[i].slice(1),...p.fields.map((v,j)=>{
              const hasCount=p.countSheet.total!=null;
              const cell=field(p.name+' '+crew[j+5],'a:'+p.id+':'+j,v,false,j===0&&hasCount);
              if(j!==0||(!hasCount&&(r||tab!==3)))return cell;
              return <span className="sr-qty">{cell}
                <button aria-label={'Count cash for '+p.name} title={'Denominations for '+p.name} onClick={()=>setCountId(p.id)}>
                  <IconCoins/>{hasCount?uiText('ui.View'):uiText('ui.Count')}
                </button>
              </span>;
            }),fmt(p.variance),
            <span className={'sr-pill '+state(p.variance)}>{p.variance===0?<IconCircleCheck/>:<IconAlertTriangle/>}{label(p.variance)}</span>])} foot={crewFoot}/>
          {!tallied&&s.transactions>0&&<p>{uiText('ui.Transaction_breakdown_incomplete_Review_System_Sales_before_appr')}</p>}
          <label>{uiText('ui.Variance_explanation')}<input readOnly={!!r||tab===5} placeholder={uiText('ui.Explain_shortages_or_overages')} value={notes} maxLength={500} onChange={e=>update('notes',e.target.value)}/></label>
        </section>}
        {(tab===4||tab===5)&&<div className="sr-bottom">
          <section className="sr-cashier"><h2><IconCash/>{uiText('ui.Cashier_Cash_Up_2')}</h2>
            <Grid head={cashier} rows={cashierRows.map(([m,sys,value,diff],i)=>[m,sys,i===0?<strong>{fmt(cashCount)}</strong>:
              <span className="sr-receipts"><strong>{value}</strong>
                {(!r||entries[i-1])&&<button aria-label={slipTypes[i-1].title} onClick={()=>setPayment(i-1)}>
                  {slipTypes[i-1].button}{entries[i-1]?' ('+entries[i-1]!.length+')':''}
                </button>}
              </span>,diff])} foot={cashFoot}/>
            <small>{r?uiText('ui.Confirmed_cash'):uiText('ui.Cash_from_attendant_counts_and_manual_entries')}</small>
            {remainder!==0&&<small className="sr-red">{money(remainder)}{' ' + uiText('ui.without_a_denomination_breakdown')}</small>}
            {can('reports.print')&&<button className="sr-bank-print" onClick={printBanking}><IconPrinter/>{uiText('ui.Print_cash_count')}</button>}
          </section>
          <section className="sr-bank"><h2><IconCoins/>{uiText('ui.Banking_denominations')}</h2>
            <Grid head={bills} rows={billRows} foot={['Notes + coins','',fmt(banking.total)]}/>
          </section>
          <section className="sr-totals"><h2><IconChartBar/>{uiText('nav.shiftSummary')}</h2>
            {summary.map(([k,v],i)=><div key={k}><span>{[<IconCoins/>,<IconDroplet/>,<IconDatabase/>,<IconAlertTriangle/>][i]}{k}</span><strong className={i===3&&variance?'sr-red':''}>{v}</strong></div>)}
          </section>
        </div>}
        {tab===4&&!r&&<section className="sr-reason"><label>{uiText('ui.Variance_explanation')}<input maxLength={500} value={notes} onChange={e=>update('notes',e.target.value)} placeholder={uiText('ui.Explain_any_difference_before_approval')}/></label></section>}
        </>}
        {!r&&issue&&tab!==5&&<div className="sr-help" role="status">{issue}</div>}
      </main>
      <footer>
        {can('reports.print')&&<button onClick={()=>exportReport('print')}><IconPrinter/>{uiText('common.print')}</button>}
        {can('reports.export')&&<><button onClick={()=>exportReport('xlsx')}><IconFileSpreadsheet color="green"/>{uiText('ui.Export_to_Excel')}</button><button onClick={()=>exportReport('pdf')}><IconFileTypePdf color="red"/>PDF</button></>}
        <ThermalPreview build={()=>closingSlip(station,item,true)}/>
        <button onClick={()=>{if(leaving())onDetails()}}>{uiText('ui.Full_details')}</button>
        <span className="sr-space"/>
        {tab>0&&<button disabled={busy} onClick={()=>select(tab-1)}>{uiText('common.back')}</button>}
        {!r&&<><button onClick={save} disabled={busy}><IconDeviceFloppy/>{uiText('shiftCashup.saveDraft')}</button>
          <button className="sr-primary" disabled={busy||!!issue} onClick={()=>tab===5?void confirm():select(tab+1)}>
            {tab===5?<><IconCheck/>{uiText('ui.Confirm_Reconciliation')}</>:'Next: '+tabs[tab+1][0]}
          </button></>}
        {r&&can('reports.print')&&<button disabled={isPrinting} onClick={()=>void printZ(item)}><IconPrinter/>{uiText('ui.Reconciled_Z_Read')}</button>}
        {r&&<button className="sr-primary" onClick={close}>{uiText('ui.Done')}</button>}
      </footer>
    </div>
  </Modal>
}
