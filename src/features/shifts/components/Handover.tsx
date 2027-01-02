import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {useShiftLabels} from '../model/useShiftLabels';
import {saleTeam} from '../model/saleAttendants';
import {IconArrowLeft,IconArrowRight,IconCheck,IconGasStation,IconRefresh} from '@tabler/icons-react';
import {PumpReadings,ShiftReview,ShiftSummary,TankDips} from './EndShiftSteps';
import './end-shift.css';
import {pumpKey} from '../model/shiftOperations';
import {useZRead} from '../model/zRead';
import {paths} from '@/routes/paths';
import {closable,electronicMeters,latestGauge,pumpReading} from '../model/closingReadings';
import {applyPumpConfiguration} from '@/features/pumps/api/pumps.normalizers';
import {useState} from 'react';
import {stationShiftKeys,useShiftPtsSales} from '../api/stationShifts.hooks';
import {getStationShifts,type StationShiftDto} from '../api/stationShifts.api';
import {ApiError} from '@/lib/api/errors';
import {Alert,Badge,Button,Group,Modal,NumberInput,Paper,SimpleGrid,Stack,Text,TextInput} from '@mantine/core';
import {notifications} from '@mantine/notifications';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useNavigate,useParams} from 'react-router-dom';
import {getLocalDayKey} from '@/lib/utils/dayKey';
const filterStamp=(date:Date)=>getLocalDayKey(date)+'T'+date.toTimeString().slice(0,8);
import {useLivePumps} from '@/hooks/useLivePumps';
import {useAccess} from '@/features/access/useAccess';
import {api} from '@/lib/api/client';
import {getStoredStationId,getStoredUser} from '@/lib/storage/secureStore';
import {formatMoney} from '@/lib/utils/money';

import {lookup,closing,type Calibrated} from '../../calibration/engine'
export type Tank=Calibrated & {openingVersion?:number;id:string;number:number;capacity:number;grade:string;curve:number[][];opening:number;stock:number};
export type Reading={initial?:number;atgLitres?:number;manualDip?:number;manualLitres?:number;dip?:number;water?:number;source:string;remarks:string;time:string};
export function CustomerSettlements({snapshot}:{snapshot:Snapshot}){
  useUiLanguage();
  if(!snapshot.customerSettlements)return null;
  return <Paper withBorder p="sm" mt="sm">
    <Text fw={700}>{uiText('ui.Customer_settlements')}</Text>
    <Group gap="md">{Object.entries(snapshot.customerSettlements).map(([label,n])=><Text size="sm" key={label}>{label} · {formatMoney(n/100)}</Text>)}</Group>
    <Text size="xs">{uiText('ui.Account_payments_and_prepaid_deposits_are_separate_from_sales')}</Text>
  </Paper>
}
export type Snapshot={
  customerSettlements?:Record<string,number>;
  shift:{id:string;start_datetime:string;cashier:string};version:string;reader:string;
  attendants:{full_name:string;pump_id:number}[];unpaid?:number;held?:number;carts?:number;pending:number;transactions:number;total:number;
  ticketSales?:{transactions:number;total:number;outstanding:number};attendantCashup?:boolean;inferredPumps?:boolean;
  manualPumpTotals?:boolean;
  tanks:Tank[];pumps:{id:string;number:number;opening:number|null;total?:number;source?:string;
    meter?:number|null;nozzles?:{number:number;total:number|null}[]}[];
};
export type Item={deposit:null|{id:string;shift_number:string;shift_date:string;reference:string;bank:string;amount:number;depositedBy:string;status:'pending';recorded_at:string};id:string;start_datetime:string;end_datetime:string;status:string;
  snapshot:Omit<Snapshot,'tanks'> & {tanks:Array<Tank & Reading & {litres:number}>};
  reconciliation:null|{sheet?:Record<string,string>;cash:number;card:number;mobile:number;account:number;expected:number;variance:number;by:string;notes:string}};
const station=()=>getStoredUser()?.stationId||getStoredStationId();
const stamp=(time:string)=>new Date(time).toLocaleString();
const message=(e:unknown)=>e instanceof Error?e.message:'Station unavailable';
const number=(v:string|number)=>v===''?undefined:Number(v);
function ShiftPreview({id,onClose}:{id?:string;onClose:()=>void}){
  useUiLanguage();
  const label=useShiftLabels();
  const navigate=useNavigate();
  const stationId=station()??'';
  const {data,error,isLoading}=useQuery({
    queryKey:['shift-preview',stationId,id,getStoredUser()?.id],
    enabled:!!stationId,retry:false,gcTime:0,
    queryFn:async()=>{
      const rows=await getStationShifts({station_id:stationId,status:'open'});
      const open=rows.filter(row=>row.station_id===stationId&&row.status==='open');
      if(open.length!==1)return {problem:open.length?'Multiple shifts are open. Check Station Shifts.':'No active shift found.'};
      const shift=open[0];
      if(id&&shift.id!==id)return {problem:'The active shift changed. Reopen End Shift.'};
      return {shift};
    },
  });
  const shift=data?.shift;
  const team=useShiftPtsSales(shift?.id,shift?.start_datetime);
  return <>
    <Alert color="orange" title={uiText('ui.Automatic_handover_unavailable')}>{uiText('ui.This_station_does_not_offer_automatic_handover_Use_the_original')}</Alert>
    {isLoading&&<Text>{uiText('ui.Checking_the_active_shift')}</Text>}
    {error&&<Text>{uiText('ui.Shift_details_unavailable') + ' '}{message(error)}</Text>}
    {data?.problem&&<Text>{data.problem}</Text>}
    {shift&&<Paper withBorder p="md">
      <Group justify="space-between"><Text fw={700}>{uiText('ui.Opened') + ' '}{stamp(shift.start_datetime)}</Text><Badge>{uiText('ui.Read_only')}</Badge></Group>
      <Text size="xs">{label(shift.id)}</Text>
      <Button onClick={()=>{onClose();navigate(paths.shiftCashup(shift.id))}}>{uiText('ui.Open_original_cash_up')}</Button>
      <Text>{uiText('ui.Attendants_2') + ' '}{team.isError?uiText('ui.Unavailable'):team.isLoading?uiText('ui.Loading'):[...new Set(saleTeam(team.data?.transactions??[],shift.id).map(a=>a.full_name))].join(', ')||uiText('ui.None_identified')}</Text>
    </Paper>}
  </>;
}

async function readMeters(){
  return electronicMeters(await api.get<unknown>('/pts/pumps',{signal:AbortSignal.timeout(10000)}));
}
async function readTank(tank:number,opened:string){
  const now=new Date();
  const res=await api.get<{data:unknown[]}>('/pts/reports/tank-measurements',{
    params:{tank,start:filterStamp(new Date(+now-900000)),end:filterStamp(now)},signal:AbortSignal.timeout(10000),
  });
  return latestGauge(res.data,tank,opened);
}

export function EndShift({onClose,id}:{onClose:()=>void;id?:string}){
  useUiLanguage();
  const label=useShiftLabels();
  const {can}=useAccess();
  const {printZ}=useZRead();
  const pumps=useLivePumps();
  const active=pumps.data?.filter(p=>['fueling','authorized'].includes(p.status))??[];
  const qc=useQueryClient();
  const {data:raw,error,refetch,isFetching}=useQuery({queryKey:['handover',station(),getStoredUser()?.id],queryFn:()=>api.get<Snapshot>('/handover'),retry:false,refetchOnWindowFocus:false,gcTime:0});
  const attendantCashup=!!raw?.ticketSales&&raw.attendantCashup===true;
  const s=attendantCashup&&raw?.ticketSales?{...raw,attendantCashup,total:raw.ticketSales.total,transactions:raw.ticketSales.transactions}:raw;
  const shiftSales=useShiftPtsSales(s?.shift.id,s?.shift.start_datetime);
  const navigate=useNavigate();
  const continueCashup=can('shifts.view')&&can('shifts.reconcile');
  const [step,setStep]=useState(0);
  const [manual,setReadings]=useState<Record<string,Reading>>({});
  const readingKey=['closing-readings',station(),s?.shift.id,s?.version];

  const [busy,setBusy]=useState(false);
  const [issue,setIssue]=useState('');
  const [bound,setBound]=useState(id);
  const automatic=useQuery({
    queryKey:readingKey,
    enabled:!!s&&!error,refetchOnWindowFocus:false,refetchOnReconnect:false,gcTime:0,retry:false,
    queryFn:async()=>{
      const shift=s!;
      const [meters,...gauges]=await Promise.all([
        readMeters().catch(()=>null),
        ...shift.tanks.map(t=>readTank(t.number,shift.shift.start_datetime).catch(()=>undefined)),
      ] as const);
      return {
        pumps:Object.fromEntries(shift.pumps.map(p=>[p.id,pumpReading(p,meters?.status??[],meters?.values??new Map())])),
        readings:Object.fromEntries(shift.tanks.map((t,i)=>[t.id,gauges[i]])) as Record<string,Reading|undefined>,
      };
    },
  });
  const [entries,setEntries]=useState<Record<string,string>>({});
  const totals:Record<string,number|undefined>={};
  const sources:Record<string,string>={};
  for(const p of s?.pumps??[]){
    const auto=automatic.data?.pumps[p.id];
    // A reading below the opening cannot close the shift. Let the user enter the meter instead.
    const electronic=auto?.total!=null&&auto.total>=(p.opening??0)?auto.total:undefined;
    const input=entries[p.id]??'';
    const manualTotal=s?.manualPumpTotals&&/^\d{1,12}([.,]\d{1,3})?$/.test(input)
      ?Number(input.replace(',','.')):undefined;
    totals[p.id]=electronic??manualTotal;
    sources[p.id]=electronic==null?'Manual':auto!.source;
  }
  const reviewedPumps=s?.pumps.map(p=>({...p,total:totals[p.id],source:sources[p.id]}))??[];
  const readings:Record<string,Reading>={};
  for(const t of s?.tanks??[]){
    const atg=automatic.data?.readings[t.id],input=manual[t.id];
    if(atg)readings[t.id]={...atg,initial:input?.initial,manualDip:input?.dip,remarks:input?.remarks??''};
    else if(input)readings[t.id]=input;
  }
  function refresh(){
    setIssue('');
    void pumps.refetch();
    void refetch().then(result=>{
      if(s&&result.data?.shift.id===s.shift.id)void shiftSales.refetch();
      if(!s||result.data?.version!==s.version){setEntries({});setStep(0);return}
      void automatic.refetch();
    });
  }
  function edit(t:Tank,change:Partial<Reading>){
    setBound(s?.shift.id);
    const prior=manual[t.id];
    const value={...prior,remarks:prior?.remarks??'',source:'Manual',time:prior?.source==='Manual'?prior.time:new Date().toISOString(),...change};
    setReadings(old=>({...old,[t.id]:value}));
  }
  async function gauge(t:Tank){
    if(!s)return;
    setBusy(true);setIssue('');
    try{
      const row=await readTank(t.number,s.shift.start_datetime);
      if(!row)throw Error('No fresh ATG reading. Check the gauge connection.');
      qc.setQueryData<typeof automatic.data>(readingKey,old=>old&&{
        ...old,readings:{...old.readings,[t.id]:row},
      });
    }catch(e){setIssue(message(e))}finally{setBusy(false)}
  }
  async function confirm(){
    if(!s||busy||!ready)return;
    setBusy(true);
    try{
      const live=await readMeters();
      // The controller also reports empty slots. Only real pumps count.
      const unlisted=s.inferredPumps?applyPumpConfiguration(live.status,null).filter(row=>!s.pumps.some(p=>p.number===row.number)):[];
      if(unlisted.length)
        throw Error('Missing from this shift: pump '+unlisted.map(p=>p.number).join(', ')+'. Check the pump controller connection, then refresh.');
      if(!live.status.length||live.status.some(p=>['fueling','authorized'].includes(p.status))||
        s.pumps.some(p=>!closable(p,live.status)))
        throw Error('Check the live pump connection and finish active transactions.');
      for(const p of s.pumps){
        // The server rejects the close if its own meter has moved. Only the source may differ since the last check.
        if(p.meter!=null&&sources[p.id]!=='Manual'){
          sources[p.id]=pumpReading(p,live.status,live.values).source;
          continue;
        }
        if(p.meter!=null)continue;
        const expected=sources[p.id]==='Manual'?undefined:totals[p.id];
        if(live.values.get(p.number)!==expected){
          void automatic.refetch();
          throw Error('Pump '+p.number+' changed. Check the refreshed totalizers before closing.');
        }
      }
      const result=await api.post<{next:string;opened?:StationShiftDto}>('/handover/close',{
        id:s.shift.id,version:s.version,totals,readings,sources,attendantCashup,reviewLater:!continueCashup,
      });
      const opened=result.opened;
      try{
        localStorage.setItem(pumpKey(station()||'',s.shift.id,s.shift.start_datetime),
          JSON.stringify(live.status.map(({number,status})=>({number,status}))));
      }catch{notifications.show({message:uiText('ui.Shift_closed_Pump_connection_status_could_not_be_stored')})}
      if(can('reports.print')){
        void printZ({id:s.shift.id,start_datetime:s.shift.start_datetime,end_datetime:opened?.start_datetime??new Date().toISOString(),reconciliation:null,
          snapshot:{...s,pumps:reviewedPumps,
            tanks:s.tanks.map(t=>({...t,...readings[t.id],...closing(t,readings[t.id])}))}},true);
      }
      if(opened){
        const key=[...stationShiftKeys.lists(),opened.station_id,'management'];
        qc.setQueryData<StationShiftDto[]>(key,rows=>rows&&[
          opened,
          ...rows.filter(row=>row.id!==opened.id).map(row=>row.id===s.shift.id
            ? {...row,status:'closed' as const,end_datetime:opened.start_datetime}
            : row),
        ]);
      }
      notifications.show({color:'green',title:uiText('ui.Shift_closed_2'),message:opened
        ? 'Next shift opened automatically at '+stamp(opened.start_datetime)+'.'
        : 'New shift '+result.next+' is open.'});
      void qc.invalidateQueries();
      onClose();
      if(continueCashup)navigate(paths.stationShiftDetails(s.shift.id),{state:{closedShift:s.shift.id}});
    }catch(e){setIssue(message(e));setStep(1)}finally{setBusy(false)}
  }
  const pumpOK=!!s?.pumps.length&&s.pumps.every(p=>Number.isFinite(totals[p.id])&&totals[p.id]!>=(p.opening??0));
  function tankIssue(t:Tank){
    const r=readings[t.id];
    if(!s||!t.grade||!t.capacity)return 'Check the product and tank capacity.';
    if(!t.version)return 'Activate a strapping table for this tank.';
    if(t.stock==null&&lookup(t,r?.initial)==null)return 'Enter the opening dip from the strapping table.';
    if(manual[t.id]?.dip==null||!r||r.dip==null)return 'Enter the closing dip in mm.';
    if(r.water==null)return 'Enter the water height in mm.';
    if(r.dip<0||r.water<0||r.water>r.dip)return 'Water height must be between zero and the product height.';
    const at=Date.parse(r.time);
    if(!(at>=Date.parse(s.shift.start_datetime)&&at<=Date.now())||(r.source==='ATG'&&Date.now()-at>900000))
      return 'Check the reading time and refresh the gauge.';
    try{closing(t,r)}catch(e){return message(e)}
  }
  const review=step===3;
  const blocked=!s||!!error||isFetching||automatic.isFetching||!!active.length||(!!s.unpaid&&!attendantCashup)||!!s.carts||!!s.held||!!s.pending||
    !s.pumps.length||!s.tanks.length||!!bound&&s.shift.id!==bound;
  const missing=s?.tanks.find(t=>tankIssue(t));
  const ready=!blocked&&pumpOK&&!missing;
  const valid=!blocked&&(step===0||step===1&&pumpOK||step>=2&&ready);
  const names=['Shift Summary','Pump Readings','Tank Readings','Review & Close'];
  function move(next:number){
    if(busy||next>step+1||(next>step&&!valid))return;
    setIssue('');
    setBound(bound??s?.shift.id);
    setStep(next);
  }
  function advance(){
    if(!valid||busy)return;
    if(review){void confirm();return}
    move(step+1);
  }
  const nextLabel=review?uiLabel('Confirm & Open Next Shift'):uiLabel('Next')+': '+uiLabel(names[step+1]);
  const checking=isFetching||automatic.isFetching;
  const sales=shiftSales.isError?undefined:shiftSales.data?.transactions;
  const attendants=shiftSales.isError?uiLabel('Unavailable'):shiftSales.isLoading?uiLabel('Loading…'):
    [...new Set(saleTeam(sales??[],s?.shift.id??'').map(a=>a.full_name))].join(', ')||uiLabel('None identified');
  return <Modal opened onClose={()=>{if(!busy)onClose()}} closeOnClickOutside={false} centered
    size={step===2?'clamp(1140px, 76vw, 1320px)':1020}
    yOffset={12} xOffset={12} padding={0} radius="lg" closeButtonProps={{'aria-label':'Dismiss End Shift',disabled:busy}}
    classNames={{content:step===2?'es-shell es-tank-step':'es-shell',header:'es-header',body:'es-body'}}
    title={<span className="es-title"><IconGasStation/><span>{uiText('shifts.endShift')}<small>{uiText('ui.Close_the_current_shift_capture_readings_and_reconcile_sales')}</small></span></span>}>
    <nav className="es-steps" aria-label={uiText('ui.Shift_closing_progress')}>
      {names.map((name,i)=><button type="button" key={name} aria-current={step===i?'step':undefined}
        disabled={busy||i===step||i>step+1||(i>step&&!valid)} onClick={()=>move(i)}>
        {i+1}. {uiLabel(name)}
      </button>)}
    </nav>
    <div className="es-main" key={step}>
      {ApiError.isNotFound(error)?<ShiftPreview id={bound} onClose={onClose}/>:error&&<Alert color="red">{message(error)}</Alert>}
      {checking&&<Text role="status" size="sm">{isFetching?uiText('ui.Checking_shift_and_transactions'):uiText('ui.Reading_electronic_totalizers_and_tank_gauges')}</Text>}
      {issue&&<Alert color="red">{issue}</Alert>}
      {s&&bound&&bound!==s.shift.id?<Alert color="orange">{uiText('ui.The_active_shift_changed_Reopen_End_Shift')}</Alert>:s&&<>
        {!!active.length&&<Alert color="orange">Finish dispensing or clear authorisation on pump(s) {active.map(p=>p.number).join(', ')}</Alert>}
        {!!s.unpaid&&(attendantCashup&&s.ticketSales?<Alert color="blue">
          {s.unpaid} unpaid tickets ({formatMoney(s.ticketSales.outstanding)}) will go to Attendant Cash-Up, grouped by attendant name.
          <Text size="xs">All pump tickets total {formatMoney(s.ticketSales.total)} including paid sales. No payment will be recorded.</Text>
          {s.inferredPumps&&<Text size="xs">Pump numbers come from shift records and must match the live controller.</Text>}
        </Alert>:<Alert color="red">This station server needs the Attendant Cash-Up update to close with {s.unpaid} unpaid tickets. Refresh Checks after updating.</Alert>)}
        {!!s.carts&&<Alert color="orange">{uiText('ui.Open_cashier_carts')}{s.carts}{uiText('ui.Complete_or_clear_each_cart_before_ending_the_shift')}</Alert>}
        {!!s.held&&<Alert color="orange">{uiText('ui.Held_sales')}{s.held}{uiText('ui.Use_Recall_Sale_in_Cashier_POS_and_complete_or_void_each_sale_b')}</Alert>}
        {s.pending>0&&<Alert color="orange">{uiText('ui.Finish_incomplete_transactions_and_refresh')}</Alert>}
        {(!s.tanks.length||!s.pumps.length)&&<Alert color="red">{uiText('ui.Configure_operational_pumps_and_tanks_first')}</Alert>}
        {step===0&&<ShiftSummary snapshot={s} label={label(s.shift.id)} attendants={attendants}/>}
        {step===1&&<PumpReadings pumps={reviewedPumps} totals={totals} entries={entries} enabled={!!s.manualPumpTotals} busy={busy||checking}
          edit={(key,value)=>setEntries(old=>({...old,[key]:value}))}/>}
        {step===2&&<TankDips tanks={s.tanks} readings={readings} manual={manual} atg={automatic.data?.readings??{}}
          busy={busy||checking} edit={edit} gauge={gauge}
          problem={missing?'Tank '+missing.number+' · '+tankIssue(missing):undefined}
          openCharts={can('tanks.charts')?()=>{onClose();navigate('/tank-stock/charts')}:undefined}/>}
        {review&&<>
          {!pumpOK?<Button variant="light" onClick={()=>move(1)}>{uiText('ui.Correct_pump_readings')}</Button>:
            missing&&<Button variant="light" onClick={()=>move(2)}>{uiText('ui.Correct_tank') + ' '}{missing.number}</Button>}
          <ShiftReview snapshot={{...s,pumps:reviewedPumps}} label={label(s.shift.id)} totals={totals} readings={readings} manual={manual}
            sales={sales} continueCashup={continueCashup}/>
          <CustomerSettlements snapshot={s}/>
        </>}
      </>}
    </div>
    <footer className="es-footer">
      <button type="button" className="es-back" disabled={busy} onClick={()=>step?move(step-1):onClose()}>
        {step?<><IconArrowLeft/>{uiText('common.back')}</>:uiText('common.cancel')}
      </button>
      <button type="button" className="es-refresh" disabled={busy||checking} onClick={refresh}>
        <IconRefresh/>{checking?uiText('ui.Checking_2'):uiText('ui.Refresh_Checks')}
      </button>
      <button type="button" className="es-next" disabled={busy||!valid} onClick={advance}>
        {review&&<IconCheck/>}{busy&&review?uiText('ui.Closing_shift'):nextLabel}{!review&&<IconArrowRight/>}
      </button>
    </footer>
  </Modal>;
}
export function EndShiftPage(){
  const {id}=useParams();
  const navigate=useNavigate();
  return <EndShift id={id} onClose={()=>navigate('/station-shifts')}/>;
}
export function useHandovers(enabled=true){
  return useQuery({enabled,queryKey:['handover-history',station(),getStoredUser()?.id],queryFn:()=>api.get<{items:Item[]}>('/handover/history'),retry:false,refetchInterval:30000});
}
function Reconcile({item}:{item:Item}){
  useUiLanguage();
  const qc=useQueryClient();
  const [values,setValues]=useState<Record<string,number|undefined>>({});
  const [notes,setNotes]=useState('');
  const [busy,setBusy]=useState(false);
  const fields=['cash','card','mobile','account'];
  const expected=item.snapshot.total-(values.card??0)-(values.mobile??0)-(values.account??0);
  const variance=Number(((values.cash??0)-expected).toFixed(2));
  async function submit(){
    setBusy(true);
    try{
      await api.post('/handover/reconcile',{id:item.id,...values,notes});
      await qc.invalidateQueries();
      notifications.show({message:uiText('ui.Reconciled_Available_in_Banking'),color:'green'});
    }catch(e){notifications.show({message:message(e),color:'red'})}finally{setBusy(false)}
  }
  const complete=fields.every(key=>values[key]!=null);
  const declaration=<Stack gap="sm">
    <SimpleGrid cols={{base:2,md:4}}>{fields.map(key=><NumberInput key={key} label={key.toUpperCase()} min={0} decimalScale={2} value={values[key]??''} onChange={v=>setValues({...values,[key]:number(v)})}/>)}</SimpleGrid>
    {complete&&<Text>{uiText('ui.Expected_cash') + ' '}{formatMoney(expected)}{' ' + uiText('ui.Variance_2') + ' '}{formatMoney(variance)}</Text>}
    <TextInput label={uiText('ui.Variance_explanation')} required={complete&&!!variance} maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)}/>
  </Stack>;
  const confirm=<Button loading={busy} disabled={expected<0||!complete||!!variance&&!notes.trim()} onClick={submit}>{uiText('ui.Confirm_reconciliation')}</Button>;
  return <Stack mt="sm">{declaration}{confirm}</Stack>;
}
export function Ledger({id}:{id?:string}){
  useUiLanguage();
  const label=useShiftLabels();
  const navigate=useNavigate();
  const {can}=useAccess();
  const {data,error}=useHandovers();
  if(ApiError.isNotFound(error))return <Alert color="orange">{uiText('ui.Automatic_handover_history_requires_a_station_server_update')}</Alert>;
  if(error)return <Alert color="orange">{message(error)}{' ' + uiText('ui.Handover_history_unavailable')}</Alert>;
  if(!data)return <Text>{uiText('ui.Loading_handovers')}</Text>;
  const items=data.items.filter(item=>!id||id===item.id);
  if(!items.length)return null;
  return <Stack mb="md" mt="md"><Text fw={700}>{uiText('ui.Shift_reconciliation')}</Text>{items.map(item=>{
    const s=item.snapshot,r=item.reconciliation;
    return <Paper key={item.id} withBorder p="sm"><details open={!!id}>
      <summary style={{cursor:'pointer'}}>{r?uiText('ui.Reconciled'):uiText('ui.Review_reconcile')} · {stamp(item.end_datetime)} · {s.reader} · {formatMoney(s.total)} · {label(item.id)}</summary>
      <Text mt="sm">{uiText('ui.Opened') + ' '}{stamp(item.start_datetime)} · {s.transactions}{' ' + uiText('ui.sales_2')}</Text>
      <CustomerSettlements snapshot={s}/>
      {s.pumps.map(p=><Text key={p.id}>{uiText('common.pump') + ' '}{p.number} · {p.opening??'—'} → {p.total} L {p.source}</Text>)}
      {s.tanks.map(t=><Text key={t.id}>{uiText('common.tank') + ' '}{t.number} · {t.grade} · {t.capacity} L · {t.opening} → {t.manualDip??t.dip}{' ' + uiText('ui.mm_2') + ' '}{t.stock} → {t.litres}{' ' + uiText('ui.L_Water') + ' '}{t.water}{' ' + uiText('ui.mm_2') + ' '}{t.source} {stamp(t.time)} · {t.remarks}</Text>)}
      {r?<Text>{uiText('ui.Reconciled_by') + ' '}{r.by}{' ' + uiText('ui.Cash') + ' '}{formatMoney(r.cash)}{' ' + uiText('ui.Variance_2') + ' '}{formatMoney(r.variance)} · {r.notes}</Text>:can('shifts.view')?<Button mt="sm" onClick={()=>navigate(paths.stationShiftDetails(item.id))}>{uiText('ui.Start_reconciliation')}</Button>:<Reconcile item={item}/>}
    </details></Paper>;
  })}</Stack>;
}
