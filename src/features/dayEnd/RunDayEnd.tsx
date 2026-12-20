import { rememberOpenDay } from './lock';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Alert,Button,Checkbox,Group,Modal,Paper,SimpleGrid,Stack,Text,TextInput } from '@mantine/core';
import { IconCalendarCheck,IconLock,IconPrinter } from '@tabler/icons-react';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { usePrint } from '@/hooks/usePrint';
import { ApiError } from '@/lib/api/errors';
import { api } from '@/lib/api/client';
import { formatMoney,formatVolume } from '@/lib/utils/money';
import { catStamp } from '../reports/liveRows';
import { ReportTable } from '../reports/components/FuelReportParts';
import { localKey,schedule,useDayEnd,type Status,type Review } from './api';
import { preview } from './preview';
import '../reports/screens/fuelReports.css';

export function RunDayEnd(){
  const {user}=useAuth();
  const {stationId,stationName}=useStationConfig();
  const station=user?.stationId||stationId||'';
  const [params,setParams]=useSearchParams();
  const today=catStamp(new Date().getTime()).slice(0,10);
  const selected=params.get('day')||'';
  const current=useDayEnd(station);
  if(!station)return <Alert>Select a station to run Day End.</Alert>;
  const day=/^\d{4}-\d\d-\d\d$/.test(selected)&&selected<=today?selected:current.data?.day||schedule(station).day;
  return <ClosingPage key={[station,day,user?.id].join('/')} station={station} name={stationName||station} day={day}
    today={today} select={next=>setParams({day:next})}/>;
}

function ClosingPage({station,name,day,today,select}:{station:string;name:string;day:string;today:string;select:(day:string)=>void}){
  const client=useQueryClient();
  const {user}=useAuth();
  const {printById}=usePrint();
  const state=useDayEnd(station,day);
  const server=state.data;
  const denied=ApiError.isApiError(state.error)&&[401,403].includes(state.error.statusCode??0);
  const report=server?.report;
  const [review,setReview]=useState<Review>();
  const [reasons,setReasons]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [ack,setAck]=useState(false);
  const [message,setMessage]=useState('');
  const [time,setTime]=useState('');
  const saved=schedule(station);
  const closing=server?.closing||saved.closing;
  const result=report?.result??review?.result;
  const blockers=result?.issues.filter(i=>i.blocking).length||0;
  const approved=result?.issues.every((_,i)=>reasons[i]?.trim());
  const authorized=server?.canClose&&review?.canClose&&!state.isError&&review.version&&server.day===day;
  const canClose=!!authorized&&!report&&!blockers&&approved&&!busy;
  const refresh=()=>client.invalidateQueries({queryKey:['day-end',station]});
  async function validate(){
    setBusy(true);setMessage('');setReview(undefined);setReasons([]);setAck(false);
    try{
      if(!server||state.isError){
        const result=await preview(station,day);
        setReview({station,day,result,canClose:false,version:''});
      }else{
        const checked=await api.post<Review>('/day-end/validate',{day});
        if(checked.station!==station||checked.day!==day||!checked.version||!checked.result)throw new Error('Invalid station response');
        setReview(checked);
      }
    }catch(e){setMessage(e instanceof Error?e.message:'Validation unavailable. Please retry.');}
    finally{setBusy(false);}
  }
  async function close(){
    if(!canClose||!ack||!review)return;
    setBusy(true);setMessage('');
    try{
      const response=await api.post<Status>('/day-end/close',{day,version:review.version,approvals:reasons,confirm:true});
      if(response.station!==station||response.report?.version!==review.version||response.report.day!==day)throw new Error('Closure unconfirmed. Check station status.');
      client.setQueryData(['day-end',station,day,user?.id,user?.role],response);
      rememberOpenDay(station,response.day);
      localStorage.setItem(localKey(station),response.day+'|'+response.closing);
      select(day);
    }catch(e){
      setMessage(e instanceof Error?e.message:'Closure unconfirmed. Check station status before retrying.');
      setReview(undefined);
    }finally{setBusy(false);setConfirm(false);setAck(false);void refresh();}
  }
  async function saveSchedule(){
    if(!time)return;
    setBusy(true);setMessage('');
    try{
      if(server){
        await api.post('/day-end/schedule',{closing:time});
        await refresh();
      }else localStorage.setItem(localKey(station),saved.day+'|'+time);
      setTime('');setReview(undefined);
    }catch{setMessage('Could not save the schedule.');}
    finally{setBusy(false);}
  }
  if(denied)return <Alert color="red">Your station account does not have Day End access.</Alert>;
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head"><div><h1>{result?'Daily Station Closing Report':'Run Day End'}</h1>
      <span>{name} · {day} · CAT</span></div>
      <Group className="no-print">
        {result&&<Button variant="default" leftSection={<IconPrinter/>} onClick={()=>void printById('report-content')}>Print report</Button>}
        {!report&&<Button color="pink" leftSection={<IconCalendarCheck/>} loading={busy}
          disabled={state.isLoading||day>today||!!server&&server.day!==day} onClick={()=>void validate()}>{result?'Validate again':'Run Day End'}</Button>}
      </Group>
    </div>
    <div className="fr-tools fr-box no-print">
      <label>Business day <input type="date" max={today} value={day} disabled={busy} onChange={e=>{if(e.target.value&&e.target.validity.valid)select(e.target.value);}}/></label>
      {server&&day!==server.day&&<button onClick={()=>select(server.day)}>Open day · {server.day}</button>}
      <label>{server?'Station closing time':'Device reminder'} <input type="time" value={time||closing} disabled={busy||state.isLoading||!!server&&!server.canClose} onChange={e=>setTime(e.target.value)}/></label>
      <button disabled={!time||busy||!!server&&!server.canClose} onClick={()=>void saveSchedule()}>Save time</button>
      <button onClick={()=>void refresh()}>Refresh status</button>
      <span>Reminder 10 minutes before close · CAT</span>
    </div>
    {(state.isError||review?.version==='')&&!report&&<Alert color="orange" title="Preview only · Station closing service unavailable">
      Local records and available station reports cover the calendar date. Device reminders run while Maestro is open. Closure, locking, management escalation and Central sync require the station service.
    </Alert>}
    {day>today&&<Alert color="green">The next business day is ready. Select a previous date to view its report.</Alert>}
    {server&&!report&&day!==server.day&&<Alert color="orange">Close the oldest open day first · {server.day}</Alert>}
    {server&&!report&&!server.canClose&&<Alert>Only an authorized station manager can approve exceptions and close a day.</Alert>}
    {server&&server.pending>0&&<Alert color="orange">{server.pending} closing report(s) awaiting Maestro Central acknowledgment.</Alert>}
    {message&&<Alert color="red">{message}</Alert>}
    {report&&<Alert color="green" title="Business day locked">
      Closed by {report.manager} · {catStamp(Date.parse(report.closedAt)).replace('T',' ')} CAT · Balances carried to {report.next} · {server?.syncedAt?'Central acknowledged':'Central sync pending'}
    </Alert>}
    {!result&&!report&&<Paper p="lg" withBorder radius="lg"><Stack gap="xs">
      <Text fw={800}>Station closing checks</Text>
      <Text>Review cashier shifts, outstanding fuel tickets, shop sales, payments, pump meters, tank movements, supplier deliveries and accounts.</Text>
      <Text size="sm" c="dimmed">Running checks keeps the day open. Final confirmation locks the records and prepares the next day.</Text>
    </Stack></Paper>}
    {result&&<>
      <SimpleGrid cols={{base:2,md:4}}>{[
        ['Fuel sold',formatVolume(result.litresSold)],['Net sales',formatMoney(result.net)],['Payments',formatMoney(result.payments)],
        ['Exceptions',result.issues.length+' · '+blockers+' blocking'],
      ].map(([label,value])=><Paper key={label} radius="md" p="md" withBorder><Text size="sm">{label}</Text><Text fw={800} size="xl">{value}</Text></Paper>)}</SimpleGrid>
      <section className="fr-box"><h2>Operational exceptions</h2>
        {!result.issues.length&&<Text c="green">All checks passed.</Text>}
        {result.issues.map((issue,i)=><Group key={i} justify="space-between" py={6}>
          <div><Text fw={700} c={issue.blocking?'red':'orange'}>{issue.area} · {issue.blocking?'Resolve before closing':report?'Approved':'Approval required'}</Text>
          <Text size="sm">{issue.message}</Text></div>
          {report?<Text>{report.approvals[i]}</Text>:!issue.blocking&&authorized&&<TextInput aria-label={'Approval reason '+(i+1)} placeholder="Manager approval reason" value={reasons[i]||''}
            onChange={e=>{const next=reasons.slice();next[i]=e.target.value;setReasons(next);}}/>}
        </Group>)}
      </section>
      {!report&&<Group justify="flex-end" className="no-print">
        <Button color="pink" disabled={!canClose} leftSection={<IconLock/>} onClick={()=>setConfirm(true)}>Review and confirm Day End</Button>
      </Group>}
      {result.sections.map(section=><section key={section.title} className="fr-box">
        <h2>{section.title}</h2>{section.rows.length?<ReportTable sheet={section}/>:<Text size="sm">No records available.</Text>}
      </section>)}
    </>}
    <Modal opened={confirm} onClose={()=>{if(!busy){setConfirm(false);setAck(false);}}} title="Confirm Run Day End" centered>
      <Stack><Text>{name} · {day} · {formatMoney(result?.net??0)} net sales</Text>
        <Checkbox label="I approve the recorded exceptions and confirm the closing balances. Lock this business day." checked={ack} onChange={e=>setAck(e.target.checked)}/>
        <Group justify="flex-end"><Button variant="default" disabled={busy} onClick={()=>{setConfirm(false);setAck(false);}}>Cancel</Button>
          <Button color="pink" loading={busy} disabled={!canClose||!ack} onClick={()=>void close()}>Close and lock day</Button></Group>
      </Stack>
    </Modal>
  </div>;
}
