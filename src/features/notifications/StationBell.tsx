import { dayEndNotices,useDayEnd } from '../dayEnd/api';
import { pumpAlertData } from '@/features/pumps/api/pumps.normalizers';
import { useStationAlerts } from './useStationAlerts';
import { usePumpOfflineAlert } from './usePumpOfflineAlert';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActionIcon, Badge, Button, Group, Indicator, Modal, Paper, Stack, Text, TextInput } from '@mantine/core';
import { IconBell, IconChevronRight, IconClock, IconAlertTriangle, IconTrash } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@tanstack/react-query';
import { paths } from '@/routes/paths';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useLivePumps } from '@/hooks/useLivePumps';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { queryKeys } from '@/lib/query/keys';
import { getTanks,getTankAlerts } from '../tanks/api/tanks.api';
import { useEnrollmentReader } from '../enrollment/api/enrollment.hooks';
import { getPtsLiveTransactions } from '../reports/api/ptsLiveReports.api';
import { bounds,shiftDay } from '../reports/fuelData';
import { loadTankHistory } from '../reports/loadTankHistory';
import { forecastNotices,discrepancies,equipment,reminders,shortages,type Schedule,type Notice } from './alerts';

const defaults:Schedule=[{start:'06:00',end:'18:00'},{start:'18:00',end:'06:00'}];

function useStationNotices(station:string,schedule:Schedule){
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{
    const tick=()=>setNow(new Date());
    const timer=window.setInterval(tick,15000);
    window.addEventListener('focus',tick);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',tick);};
  },[]);
  const day=getLocalDayKey(now);
  const pumps=useLivePumps();
  const alertPumps=pumpAlertData(pumps.isError?undefined:pumps.data);
  usePumpOfflineAlert(alertPumps,station);
  const reader=useEnrollmentReader();
  const tanks=useQuery({queryKey:queryKeys.tanks.list(),queryFn:getTanks,refetchInterval:30000});
  const alarms=useQuery({queryKey:queryKeys.tanks.alerts(),queryFn:getTankAlerts,refetchInterval:60000,retry:false});
  const range=bounds({from:day,to:day});
  const sales=useQuery({queryKey:['reports','pump-transactions',station,day],refetchInterval:120000,
    queryFn:async()=>{
      const data=await getPtsLiveTransactions(range);
      if(!data.success) throw new Error('Sales unavailable');
      return data.transactions;
    },retry:false});
  const stock=useQuery({queryKey:['notifications','tank-history',station,day],refetchInterval:120000,
    queryFn:()=>loadTankHistory(range,true,true),retry:false});
  const from=shiftDay(day,-6);
  const projection=useQuery({
    queryKey:['reports','wet-stock',station,'stock-forecast',from,day],
    refetchInterval:900000,staleTime:60000,retry:false,
    queryFn:async()=>{
      const period=bounds({from,to:day});
      const [histories,transactions]=await Promise.all([loadTankHistory(period,false,false),getPtsLiveTransactions(period)]);
      if(!transactions.success) throw new Error('Forecast sales unavailable');
      return {histories,sales:transactions.transactions,records:[]};
    },
  });
  const forecasts=useMemo(()=>projection.data && !projection.isError?
    forecastNotices(projection.data.histories,projection.data.sales,now.getTime()):[],[projection.data,projection.isError,now]);
  const deliveries=useQuery({queryKey:['notifications','offloading',station],queryFn:()=>
    shortages(JSON.parse(localStorage.getItem('maestro_offloading_'+station)??'{}')),retry:false});
  const refresh=deliveries.refetch;
  useEffect(()=>{
    const update=()=>void refresh();
    window.addEventListener('maestro-offloading',update);
    window.addEventListener('storage',update);
    return ()=>{window.removeEventListener('maestro-offloading',update);window.removeEventListener('storage',update);};
  },[refresh]);
  const variances=useMemo(()=>sales.data?discrepancies(day,sales.data,stock.data??[]):[],[sales.data,stock.data,day]);
  const feeds:Notice[]=[];
  if(tanks.isError) feeds.push({id:'atg-feed',title:'ATG readings unavailable',message:'Cannot verify tank levels or gauge status. Check the connection.',to:paths.monitoringTanks});
  if(pumps.isError) feeds.push({id:'pump-feed',title:'Pump status unavailable',message:'Cannot verify pump connections.',to:paths.monitoringPumps});
  else if(pumps.data && !alertPumps) feeds.push({id:'pump-configuration',title:'Pump configuration unavailable',message:'Offline alerts need the PTS-2 pump list. Check Settings → Pumps Configuration.',to:paths.settings});
  if(reader.isError && reader.data?.reader?.is_active) feeds.push({id:'tag-feed',title:'Tag reader status unavailable',message:'Cannot verify the registered reader connection.',to:paths.tagEnrollment});
  const closing=useDayEnd(station);
  const items=[...dayEndNotices(station,now,closing.data),...reminders(now,schedule),...feeds,...equipment(tanks.data??[],alertPumps?.reported??[],reader.data?.reader,alarms.data??[]),
    ...forecasts,...variances,...(deliveries.data??[])];
  const unavailable=[['Pumps',pumps],['ATG',tanks],['Tag reader',reader],['Exceptions',alarms],['Sales',sales],['Wet stock',stock],['Stock forecast',projection],['Offloading',deliveries]] as const;
  return {items,errors:unavailable.filter(([,q])=>q.isError).map(([name])=>name),loading:unavailable.some(([,q])=>q.isLoading)};
}

function ShiftTimes({schedule,save}:{schedule:Schedule;save:(value:Schedule)=>void}){
  const [draft,setDraft]=useState(schedule);
  return <form onSubmit={e=>{e.preventDefault();save(draft);}}>
    <Stack gap="sm">
      <Text size="sm">Daily in device local time. Cash-up reminders appear 10 minutes before each opening. Remove all rows to disable reminders.</Text>
      {draft.map((shift,i)=><Group key={i} align="end" grow wrap="nowrap">
        {(['start','end'] as const).map(kind=><TextInput key={kind} type="time" required label={kind==='start'?'Shift starts':'End Shift reminder'}
          value={shift[kind]} onChange={e=>setDraft(draft.map((s,n)=>n===i?{...s,[kind]:e.target.value}:s))}/>)}
        <ActionIcon variant="light" color="red" aria-label={'Remove shift '+(i+1)} onClick={()=>setDraft(draft.filter((_,n)=>n!==i))}><IconTrash size={18}/></ActionIcon>
      </Group>)}
      <Group justify="space-between"><Button variant="light" color="pink" onClick={()=>setDraft([...draft,{start:'',end:''}])}>Add shift</Button>
        <Button type="submit" color="pink">Save times</Button></Group>
    </Stack>
  </form>;
}

export function StationBell({dashboard}:{dashboard?:boolean}){
  const {user}=useAuth();
  const station=user?.stationId || getStoredStationId() || '';
  if(!station) return <ActionIcon variant="subtle" aria-label="Notifications" onClick={()=>notifications.show({message:'Select a station to receive alerts.'})}><IconBell/></ActionIcon>;
  return <Bell key={station} station={station} dashboard={dashboard}/>;
}

function Bell({station,dashboard}:{station:string;dashboard?:boolean}){
  const key='maestro_shift_reminders_'+station;
  const navigate=useNavigate();
  const [opened,setOpened]=useState(false);
  const [editing,setEditing]=useState(false);
  const {schedule,save}=useShiftSchedule(key);
  const {items,errors,loading}=useStationNotices(station,schedule);
  const [read,setRead]=useState<Set<string>>(new Set());
  useStationAlerts(items,station);
  const active=useRef(new Set<string>());
  const unread=items.filter(n=>!read.has(n.id)).length;
  useEffect(()=>{
    const incoming=items.filter(n=>!active.current.has(n.id));
    active.current=new Set(items.map(n=>n.id));
    if(!incoming.length) return;
    if(incoming.some(n=>read.has(n.id))){
      setRead(prev=>{const next=new Set(prev);for(const n of incoming)next.delete(n.id);return next;});
    }
  },[items,read]);
  function visit(n:Notice){
    setRead(new Set([...read,n.id]));
    setOpened(false);
    navigate(n.to);
  }
  return <>
    <Indicator disabled={!unread} label={unread} size={19} offset={3} color="pink">
      <ActionIcon variant="subtle" color="dark" radius="md" size={36} title="Notifications" aria-label={'Notifications, '+unread+' unread'}
        onClick={()=>{setEditing(false);setOpened(true);}}><IconBell size={dashboard?26:20}/></ActionIcon>
    </Indicator>
    <Modal opened={opened} onClose={()=>setOpened(false)} size="lg" radius="lg" centered
      title={<Group gap="xs"><IconBell color="#df005c"/><Text fw={800} size="xl">Notifications</Text><Badge color="pink" variant="light">{unread} new</Badge></Group>}>
      <Stack gap="sm">
        <Group justify="space-between">
          <Button variant="light" color="pink" size="xs" leftSection={<IconClock size={16}/>} onClick={()=>setEditing(!editing)}>{editing?'Back to alerts':'Shift reminders'}</Button>
          {!editing && <Button size="xs" variant="subtle" disabled={!unread} onClick={()=>setRead(new Set(items.map(n=>n.id)))}>Mark all read</Button>}
        </Group>
        {editing?<ShiftTimes schedule={schedule} save={value=>{
          if(save(value))setEditing(false);
        }}/>:<>
          <Text size="xs" c="dimmed">Active alerts · {schedule.length?'Shift times '+schedule.map(s=>s.start+'-'+s.end).join(', '):'Shift reminders off'}</Text>
          {!!errors.length && <Text size="sm" c="orange.9">Updates unavailable for {errors.join(', ')}. Earlier readings may still appear.</Text>}
          {!items.length && <Text ta="center" py="xl" c="dimmed">{loading?'Checking station…':'No active notifications'}</Text>}
          {items.map(n=><Paper key={n.id} withBorder radius="md" p="sm" bg={read.has(n.id)?undefined:'pink.0'}>
            <Group wrap="nowrap" gap="sm">
              {n.reminder?<IconClock color="#d50059"/>:<IconAlertTriangle color="#e67800"/>}
              <div style={{flex:1,minWidth:0}}><Text fw={700} size="sm">{n.title}</Text><Text size="sm">{n.message}</Text></div>
              <ActionIcon aria-label={'View '+n.title} color="pink" variant="light" onClick={()=>visit(n)}><IconChevronRight size={18}/></ActionIcon>
            </Group>
          </Paper>)}
        </>}
      </Stack>
    </Modal>
  </>;
}

function useShiftSchedule(key:string){
  const [schedule,setSchedule]=useState<Schedule>(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(key)??'null');
      return Array.isArray(saved)?saved:defaults;
    }catch{return defaults;}
  });
  useEffect(()=>{
    function refresh(){
      try{const saved=JSON.parse(localStorage.getItem(key)??'null');setSchedule(Array.isArray(saved)?saved:defaults)}catch{setSchedule(defaults)}
    }
    window.addEventListener('maestro:reminders-restored',refresh);
    return ()=>window.removeEventListener('maestro:reminders-restored',refresh);
  },[key]);
  function save(value:Schedule){
    try{
      localStorage.setItem(key,JSON.stringify(value));
      window.dispatchEvent(new Event('maestro:reminders-restored'));
      notifications.show({color:'teal',message:value.length?'End Shift reminders saved for '+value.map(s=>s.end).join(', '):'Shift reminders off'});
      return true;
    }catch{
      notifications.show({color:'red',message:'Could not save reminder times on this device.'});
      return false;
    }
  }
  return {schedule,save};
}

export function ShiftReminderButton({hasBell=false,dark=false}:{hasBell?:boolean;dark?:boolean}){
  const {user}=useAuth();
  const station=user?.stationId||getStoredStationId()||'';
  return <ReminderControl key={station} station={station} hasBell={hasBell} dark={dark}/>;
}

function ReminderControl({station,hasBell,dark}:{station:string;hasBell:boolean;dark:boolean}){
  const {schedule,save}=useShiftSchedule('maestro_shift_reminders_'+station);
  const [open,setOpen]=useState(false);
  return <>
    {station&&!hasBell&&<EndReminders schedule={schedule} station={station}/>}
    <Button variant="light" color={dark?'cyan.2':'teal.9'} radius="xl" size="sm"
      leftSection={<IconClock size={16}/>} title="Set End Shift reminder times"
      onClick={()=>station?setOpen(true):notifications.show({message:'Select a station first.'})}>
      Reminder
    </Button>
    <Modal opened={open} onClose={()=>setOpen(false)} title="End Shift reminders" centered radius="lg">
      {open&&<ShiftTimes schedule={schedule} save={value=>{if(save(value))setOpen(false)}}/>}
    </Modal>
  </>;
}

function EndReminders({schedule,station}:{schedule:Schedule;station:string}){
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{
    const tick=()=>setNow(new Date());
    const timer=window.setInterval(tick,15000);
    window.addEventListener('focus',tick);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',tick);};
  },[]);
  useStationAlerts(reminders(now,schedule).filter(item=>item.id.startsWith('end')),station);
  return null;
}
