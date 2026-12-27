import {saleTeam} from '../model/saleAttendants';
import './end-shift.css';
import {pumpKey} from '../model/shiftOperations';
import {useZRead} from '../model/zRead';
import {paths} from '@/routes/paths';
﻿import {electronicMeters,latestGauge} from '../model/closingReadings';
import {useState} from 'react';
import {stationShiftKeys,useShiftPtsSales} from '../api/stationShifts.hooks';
import {getStationShifts,type StationShiftDto} from '../api/stationShifts.api';
import {ApiError} from '@/lib/api/errors';
import {Alert,Badge,Button,Group,Modal,NumberInput,Paper,SimpleGrid,Stack,Text,Textarea,TextInput} from '@mantine/core';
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

type Tank={id:string;number:number;capacity:number;grade:string;curve:number[][];opening:number;stock:number};
type Reading={manualDip?:number;manualLitres?:number;dip?:number;water?:number;source:string;remarks:string;time:string};
type Snapshot={
  shift:{id:string;start_datetime:string;cashier:string};version:string;reader:string;
  attendants:{full_name:string;pump_id:number}[];unpaid?:number;held?:number;carts?:number;pending:number;transactions:number;total:number;
  tanks:Tank[];pumps:{id:string;number:number;opening:number|null;total?:number;source?:string}[];
};
export type Item={deposit:null|{id:string;shift_number:string;shift_date:string;reference:string;bank:string;amount:number;depositedBy:string;status:'pending';recorded_at:string};id:string;start_datetime:string;end_datetime:string;status:string;
  snapshot:Omit<Snapshot,'tanks'> & {tanks:Array<Tank & Reading & {litres:number}>};
  reconciliation:null|{sheet?:Record<string,string>;cash:number;card:number;mobile:number;account:number;expected:number;variance:number;by:string;notes:string}};
const station=()=>getStoredUser()?.stationId||getStoredStationId();
const stamp=(time:string)=>new Date(time).toLocaleString();
const message=(e:unknown)=>e instanceof Error?e.message:'Station unavailable';
const number=(v:string|number)=>v===''?undefined:Number(v);
function difference(manual?:number,atg?:number){
  if(manual==null||atg==null)return '—';
  const delta=Number((manual-atg).toFixed(3));
  return (delta>0?'+':'')+delta;
}
function volume(t:Tank,dip?:number){
  if(dip==null||!t.curve||dip<t.curve[0][0])return;
  const i=t.curve.findIndex(([x])=>x>=dip);
  if(i<0)return;
  if(!i)return t.curve[0][1];
  const [x,y]=t.curve[i-1], [end,v]=t.curve[i];
  return Math.round((y+(dip-x)*(v-y)/(end-x))*1000)/1000;
}

function Chart({tank,reload}:{tank:Tank;reload:()=>void}){
  const [curve,setCurve]=useState(tank.curve?.map(pair=>pair.join(',')).join('\n')??'');
  const [initial,setInitial]=useState<number|undefined>(tank.opening??undefined);
  return <details><summary>Configure calibration</summary>
    <Textarea label="Certified chart · one mm,litres pair per line" value={curve} onChange={e=>setCurve(e.target.value)}/>
    <NumberInput label="Initial opening dip (mm)" min={0} value={initial??''} onChange={v=>setInitial(number(v))}/>
    <Button mt="xs" onClick={async()=>{
      try{
        const points=curve.trim().split('\n').map(line=>line.split(',').map(n=>n.trim()?Number(n):NaN));
        await api.post('/handover/chart',{id:tank.id,curve:points,initial});
        reload();
      }catch(e){notifications.show({color:'red',message:message(e)})}
    }}>Save chart</Button>
  </details>;
}

function ShiftPreview({id,onClose}:{id?:string;onClose:()=>void}){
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
    <Alert color="orange" title="Automatic handover unavailable">
      This station does not offer automatic handover. Use the original cash-up screen to close the shift without opening the next one automatically.
    </Alert>
    {isLoading&&<Text>Checking the active shift…</Text>}
    {error&&<Text>Shift details unavailable · {message(error)}</Text>}
    {data?.problem&&<Text>{data.problem}</Text>}
    {shift&&<Paper withBorder p="md">
      <Group justify="space-between"><Text fw={700}>Opened {stamp(shift.start_datetime)}</Text><Badge>Read only</Badge></Group>
      <Text size="xs">{shift.id}</Text>
      <Button onClick={()=>{onClose();navigate(paths.shiftCashup(shift.id))}}>Open original cash-up</Button>
      <Text>Attendants · {team.isError?'Unavailable':team.isLoading?'Loading…':[...new Set(saleTeam(team.data?.transactions??[],shift.id).map(a=>a.full_name))].join(', ')||'None identified'}</Text>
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
  const {can}=useAccess();
  const {printZ}=useZRead();
  const pumps=useLivePumps();
  const active=pumps.data?.filter(p=>['fueling','authorized'].includes(p.status))??[];
  const qc=useQueryClient();
  const {data:s,error,refetch,isFetching}=useQuery({queryKey:['handover',station(),getStoredUser()?.id],queryFn:()=>api.get<Snapshot>('/handover'),retry:false,refetchOnWindowFocus:false,gcTime:0});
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
        totals:Object.fromEntries(shift.pumps.map(p=>[p.id,meters?.values.get(p.number)])) as Record<string,number|undefined>,
        readings:Object.fromEntries(shift.tanks.map((t,i)=>[t.id,gauges[i]])) as Record<string,Reading|undefined>,
      };
    },
  });
  const totals=automatic.data?.totals??{};
  const readings:Record<string,Reading>={};
  for(const t of s?.tanks??[]){
    const atg=automatic.data?.readings[t.id],input=manual[t.id];
    if(atg)readings[t.id]={...atg,manualDip:input?.dip,remarks:input?.remarks??''};
    else if(input)readings[t.id]=input;
  }
  function refresh(){
    setStep(0);setIssue('');
    void refetch().then(result=>{
      if(result.data?.version===s?.version&&s)void automatic.refetch();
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
      if(!live.status.length||live.status.some(p=>['fueling','authorized'].includes(p.status))||
        s.pumps.some(p=>!live.status.some(row=>row.number===p.number&&row.status==='idle')))
        throw Error('Check the live pump connection and finish active transactions.');
      const sources:Record<string,string>={};
      for(const p of s.pumps){
        sources[p.id]='Electronic';
        if(live.values.get(p.number)!==totals[p.id]){
          void automatic.refetch();
          throw Error('Pump '+p.number+' changed. Check the refreshed totalizers before closing.');
        }
      }
      const result=await api.post<{next:string;opened?:StationShiftDto}>('/handover/close',{
        id:s.shift.id,version:s.version,totals,readings,sources,reviewLater:!continueCashup,
      });
      const opened=result.opened;
      try{
        localStorage.setItem(pumpKey(station()||'',s.shift.id,s.shift.start_datetime),
          JSON.stringify(live.status.map(({number,status})=>({number,status}))));
      }catch{notifications.show({message:'Shift closed. Pump connection status could not be stored.'})}
      if(can('reports.print')){
        void printZ({id:s.shift.id,start_datetime:s.shift.start_datetime,end_datetime:opened?.start_datetime??new Date().toISOString(),reconciliation:null,
          snapshot:{...s,pumps:s.pumps.map(p=>({...p,total:totals[p.id]})),
            tanks:s.tanks.map(t=>({...t,...readings[t.id],litres:volume(t,readings[t.id].dip!)}))}},true);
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
      notifications.show({color:'green',title:'Shift closed',message:opened
        ? 'Next shift opened automatically at '+stamp(opened.start_datetime)+'.'
        : 'New shift '+result.next+' is open.'});
      void qc.invalidateQueries();
      onClose();
      if(continueCashup)navigate(paths.stationShiftDetails(s.shift.id),{state:{closedShift:s.shift.id}});
    }catch(e){setIssue(message(e));setStep(1)}finally{setBusy(false)}
  }
  const pumpOK=!!s?.pumps.length&&s.pumps.every(p=>Number.isFinite(totals[p.id])&&totals[p.id]!>=(p.opening??0));
  function tankOK(t:Tank){
    const r=readings[t.id];
    if(!s||!r||!t.grade||!t.capacity||t.stock==null||r.dip==null||r.water==null)return false;
    const at=Date.parse(r.time);
    return at>=Date.parse(s.shift.start_datetime)&&at<=Date.now()&&(r.source!=='ATG'||Date.now()-at<=900000)
      &&(r.manualDip==null||r.manualDip>=0&&volume(t,r.manualDip)!=null)
      &&r.dip>=0&&volume(t,r.dip)!=null&&r.water>=0&&r.water<=r.dip;
  }
  const tank=s?.tanks[step-2];
  const r=tank?readings[tank.id]:undefined;
  const atg=tank?automatic.data?.readings[tank.id]:undefined;
  const dip=tank?manual[tank.id]?.dip:undefined;
  const manualStock=tank?volume(tank,dip):undefined;
  const atgStock=tank?volume(tank,atg?.dip):undefined;
  const reviewAt=2+(s?.tanks.length??0);
  const review=step===reviewAt;
  const blocked=!s||!!error||isFetching||automatic.isFetching||!!active.length||!!s.unpaid||!!s.carts||!!s.held||!!s.pending||
    !s.pumps.length||!s.tanks.length||!!bound&&s.shift.id!==bound;
  const ready=!blocked&&pumpOK&&s.tanks.every(tankOK);
  const valid=!blocked&&(step===0||step===1&&pumpOK||!!tank&&tankOK(tank)||review&&ready);
  const stage=step<2?step:review?3:2;
  const names=['Shift summary','Pump readings','Tank readings','Review & close'];
  function move(next:number){
    if(busy)return;
    setIssue('');
    setBound(bound??s?.shift.id);
    setStep(next);
  }
  function advance(){
    if(!valid||busy)return;
    if(review){void confirm();return}
    move(step+1);
  }
  const missing=s?.tanks.findIndex(t=>!tankOK(t))??-1;
  const nextLabel=step===0?'Next: Pump readings':step===1?'Next: Tank readings':
    review?'Confirm & open next shift':step+1===reviewAt?'Next: Review closure':'Next: Tank '+s?.tanks[step-1]?.number;
  return <Modal opened onClose={()=>{if(!busy)onClose()}} closeOnClickOutside={false} centered size="xl"
    title={<Text fw={800} size="lg">End Shift</Text>}>
    <Stack gap={8}>
      <SimpleGrid cols={4} spacing="xs" aria-label="Shift closing progress">
        {names.map((name,i)=><Text key={name} size="sm" fw={700} py={6} ta="center"
          aria-current={stage===i?'step':undefined}
          style={{borderBottom:'3px solid currentColor',color:stage===i?'#c50048':stage>i?'#087873':'#69738a'}}>
          {i+1}. {name}
        </Text>)}
      </SimpleGrid>
      {ApiError.isNotFound(error)?<ShiftPreview id={bound} onClose={onClose}/>:error&&<Alert color="red">{message(error)}</Alert>}
      {isFetching&&<Text>Checking shift and transactions…</Text>}
      {s&&bound&&bound!==s.shift.id?<Alert color="orange">The active shift changed. Reopen End Shift.</Alert>:s&&<>
        {step===0&&<>
          <Paper withBorder p="md">
            <Group justify="space-between"><Text fw={700}>Opened {stamp(s.shift.start_datetime)}</Text>
            {!!s.unpaid&&<Badge color="red">{s.unpaid} unpaid</Badge>}<Badge color={s.pending?'red':'teal'}>{s.pending} pending</Badge></Group>
            <Text size="xs">{s.shift.id}</Text>
            <Text>Cashier · {s.shift.cashier||'Unassigned'} · Reading by {s.reader}</Text>
            <Text>Attendants · {shiftSales.isError?'Unavailable':shiftSales.isLoading?'Loading...':[...new Set(saleTeam(shiftSales.data?.transactions??[],s.shift.id).map(a=>a.full_name))].join(', ')||'None identified'}</Text>
            <Text fw={600}>{s.transactions} PTS transactions · {formatMoney(s.total)}</Text>
          </Paper>
          <Text size="sm">Check pump totals and tank readings before closing. The next shift opens only after you confirm.</Text>
        </>}
        {!!active.length&&<Alert color="orange">Active pumps · {active.map(p=>p.number).join(', ')}</Alert>}
        {!!s.unpaid&&<Alert color="red">Shift change blocked. Settle all {s.unpaid} unpaid fuel tickets in Cashier POS, then refresh.</Alert>}
        {!!s.carts&&<Alert color="orange">Open cashier carts ({s.carts}). Complete or clear each cart before ending the shift.</Alert>}
        {!!s.held&&<Alert color="orange">Held sales ({s.held}). Use Recall Sale in Cashier POS and complete or void each sale before ending the shift.</Alert>}
        {s.pending>0&&<Alert color="orange">Finish incomplete transactions and refresh.</Alert>}
        {(!s.tanks.length||!s.pumps.length)&&<Alert color="red">Configure operational pumps and tanks first.</Alert>}
        {automatic.isFetching&&<Text>Reading electronic totalizers and tank gauges…</Text>}
        {step===1&&<>
          <Text fw={700}>Closing totalizers</Text>
          <SimpleGrid cols={{base:1,sm:3}}>{s.pumps.map(p=>
            <TextInput key={p.id} readOnly label={'Pump '+p.number+' (L)'}
              description={'Electronic · Opening '+(p.opening??'—')}
              value={totals[p.id]??'Unavailable'}
              error={totals[p.id]==null?'Refresh controller readings':totals[p.id]!<(p.opening??0)?'Below opening':undefined}/>
          )}</SimpleGrid>
        </>}
        {tank&&<>

          <Paper key={tank.id} withBorder p="sm"><Stack gap={6}>
            <Group justify="space-between"><Text fw={700}>Tank {tank.number} · {tank.grade} · {tank.capacity} L</Text>
            <Button variant="light" disabled={busy} onClick={()=>gauge(tank)}>Read ATG</Button></Group>
            <Text size="sm">Reading {step-1} of {s.tanks.length} · Opening · {tank.opening??'—'} mm / {tank.stock??'—'} L</Text>
            {tank.stock==null&&<Alert color="orange">Calibration chart and initial opening dip required.</Alert>}
            {(can('settings.stations')||can('pumps.configure'))&&<Chart tank={tank} reload={refresh}/>}
            <SimpleGrid cols={3} spacing="sm" verticalSpacing="xs">
              <TextInput label="ATG dip (mm)" readOnly value={atg?.dip??'Unavailable'}/>
              <NumberInput disabled={busy} label="Manual closing dip (mm)" placeholder={atg?'Optional':'Required'} hideControls
                value={dip??''} min={0} onChange={v=>edit(tank,{dip:number(v)})} error={dip!=null&&manualStock==null?'Outside chart':undefined}/>
              <TextInput label="Difference (mm)" readOnly value={difference(dip,atg?.dip)}/>
              <TextInput label="ATG stock (L)" readOnly value={atgStock??'—'}/>
              <TextInput label="Manual stock (L)" readOnly value={manualStock??'—'}/>
              <TextInput label="Difference (L)" readOnly value={difference(manualStock,atgStock)}/>
            </SimpleGrid>
            <Text size="xs" c="dimmed">Difference = manual − ATG. {atg?'ATG sets closing stock.':'No ATG data. Manual dip and water are required.'}</Text>
            <SimpleGrid cols={2} spacing="sm">
            {atg?<TextInput label="ATG water (mm)" readOnly value={atg.water??'—'}/>:
              <NumberInput disabled={busy} label="Manual water (mm)" min={0} value={r?.water??''} onChange={v=>edit(tank,{water:number(v)})} error={r?.water!=null&&r.water>(r.dip??Infinity)?'Above dip':undefined}/>}
            <TextInput label="Remarks" disabled={busy} maxLength={500} value={r?.remarks??''} onChange={e=>edit(tank,{remarks:e.target.value})}/>
            </SimpleGrid>
            {r&&r.source==='Manual'&&<TextInput type="datetime-local" step={1} label="Reading time" value={filterStamp(new Date(r.time))} onChange={e=>{const time=new Date(e.target.value);if(Number.isFinite(+time))edit(tank,{time:time.toISOString()})}}/>}
            {r&&<Text size="xs">{r.source} · {stamp(r.time)} · {s.reader}</Text>}
          </Stack></Paper>


          {!tankOK(tank)&&<Text size="sm" c="orange">Check calibration, dip, water and reading time. Refresh any ATG reading older than 15 minutes.</Text>}
        </>}
        {review&&<>
          <Group justify="space-between"><Text fw={700}>{s.shift.id} · {s.transactions} transactions</Text><Text fw={700}>{formatMoney(s.total)}</Text></Group>
          <SimpleGrid cols={2} spacing="sm">
            <Paper withBorder p="sm"><Text fw={700}>Pump closing totals</Text>{s.pumps.map(p=>
              <Text size="sm" key={p.id}>Pump {p.number} · {totals[p.id]??'—'} L · Electronic</Text>)}</Paper>
            <Paper withBorder p="sm"><Text fw={700}>Tank closing stock</Text>{s.tanks.map(t=>
              <Text size="sm" key={t.id}>Tank {t.number} · {volume(t,readings[t.id]?.dip)??'—'} L · {readings[t.id]?.source}
                {readings[t.id]?.manualDip!=null&&<span> · Manual − ATG {difference(readings[t.id].manualDip,readings[t.id].dip)} mm</span>}</Text>)}</Paper>
          </SimpleGrid>
          {!pumpOK?<Button variant="light" onClick={()=>move(1)}>Correct pump readings</Button>:
            missing>=0&&<Button variant="light" onClick={()=>move(missing+2)}>Correct tank {s.tanks[missing].number}</Button>}
          <Alert>Closing starts the next shift immediately with you as cashier, these opening readings and automatic attendant tracking.
            {continueCashup?' You will then continue to attendant cash-up.':' A reconciler can complete cash-up in Shift Management.'}</Alert>
        </>}
      </>}
      {issue&&<Alert color="red">{issue}</Alert>}
      <Group justify="space-between">
        <Group gap="xs">
          <Button variant="default" disabled={busy} onClick={()=>step?move(step-1):onClose()}>{step?'Back':'Cancel'}</Button>
          <Button variant="subtle" disabled={busy||isFetching||automatic.isFetching} onClick={refresh}>Refresh checks</Button>
        </Group>
        <Button color="#c50048" loading={busy&&review} disabled={busy||!valid} onClick={advance}>{nextLabel}</Button>
      </Group>
    </Stack>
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
      notifications.show({message:'Reconciled. Available in Banking.',color:'green'});
    }catch(e){notifications.show({message:message(e),color:'red'})}finally{setBusy(false)}
  }
  const complete=fields.every(key=>values[key]!=null);
  const declaration=<Stack gap="sm">
    <SimpleGrid cols={{base:2,md:4}}>{fields.map(key=><NumberInput key={key} label={key.toUpperCase()} min={0} decimalScale={2} value={values[key]??''} onChange={v=>setValues({...values,[key]:number(v)})}/>)}</SimpleGrid>
    {complete&&<Text>Expected cash {formatMoney(expected)} · Variance {formatMoney(variance)}</Text>}
    <TextInput label="Variance explanation" required={complete&&!!variance} maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)}/>
  </Stack>;
  const confirm=<Button loading={busy} disabled={expected<0||!complete||!!variance&&!notes.trim()} onClick={submit}>Confirm reconciliation</Button>;
  return <Stack mt="sm">{declaration}{confirm}</Stack>;
}
export function Ledger({id}:{id?:string}){
  const navigate=useNavigate();
  const {can}=useAccess();
  const {data,error}=useHandovers();
  if(ApiError.isNotFound(error))return <Alert color="orange">Automatic handover history requires a station server update.</Alert>;
  if(error)return <Alert color="orange">{message(error)} · Handover history unavailable</Alert>;
  if(!data)return <Text>Loading handovers…</Text>;
  const items=data.items.filter(item=>!id||id===item.id);
  if(!items.length)return null;
  return <Stack mb="md" mt="md"><Text fw={700}>Shift reconciliation</Text>{items.map(item=>{
    const s=item.snapshot,r=item.reconciliation;
    return <Paper key={item.id} withBorder p="sm"><details open={!!id}>
      <summary style={{cursor:'pointer'}}>{r?'Reconciled':'Review & reconcile'} · {stamp(item.end_datetime)} · {s.reader} · {formatMoney(s.total)} · {item.id.slice(0,8)}</summary>
      <Text mt="sm">Opened {stamp(item.start_datetime)} · {s.transactions} sales</Text>
      {s.pumps.map(p=><Text key={p.id}>Pump {p.number} · {p.opening??'—'} → {p.total} L {p.source}</Text>)}
      {s.tanks.map(t=><Text key={t.id}>Tank {t.number} · {t.grade} · {t.capacity} L · {t.opening} → {t.dip} mm · {t.stock} → {t.litres} L · Water {t.water} mm · {t.source} {stamp(t.time)} · {t.remarks}</Text>)}
      {r?<Text>Reconciled by {r.by} · Cash {formatMoney(r.cash)} · Variance {formatMoney(r.variance)} · {r.notes}</Text>:can('shifts.view')?<Button mt="sm" onClick={()=>navigate(paths.stationShiftDetails(item.id))}>Start reconciliation</Button>:<Reconcile item={item}/>}
    </details></Paper>;
  })}</Stack>;
}
