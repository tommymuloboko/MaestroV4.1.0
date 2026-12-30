import { uiText, useUiLanguage } from '@/lib/i18n';
import {useEffect,useMemo,useState} from 'react'
import {Alert,Badge,Button,Group,Pagination,Select,Stack,Table,Text,TextInput} from '@mantine/core'
import {IconDownload,IconPrinter,IconRefresh,IconSearch} from '@tabler/icons-react'
import {useQuery} from '@tanstack/react-query'
import {api} from '@/lib/api/client'
import {useAuth} from '@/hooks/useAuth'
import {useAccess} from './useAccess'
import {auditCsv,deviceHistory,record,scopeOf} from './activity'
import type {Audit,Station} from './policy'

type Batch={rows:Audit[],before:string|null}
async function history(){
  const result:Audit[]=[]
  let before:string|null=null
  do{
    const page:Batch=await api.get('/access/audit',{cache:'no-store',params:before?{before}:{}})
    if(!Array.isArray(page.rows)||page.before&&page.before===before)throw Error('Cannot read the next audit page.')
    result.push(...page.rows)
    before=page.before
  }while(before)
  return result
}
export function AuditLog({logs,stations}:{logs:Audit[],stations:Station[]}){
  useUiLanguage();
  const {user}=useAuth()
  const {session,can}=useAccess()
  const [term,setTerm]=useState(''),[actor,who]=useState(''),[source,where]=useState('')
  const [day,when]=useState(''),[page,go]=useState(1),[tick,refresh]=useState(0)
  const [warning,warn]=useState(false)
  const full=!!user&&!session.data?.legacy&&!!session.data?.granular&&can('settings.audit')
  const remote=useQuery({queryKey:['activity',user&&scopeOf(user),user?.id],queryFn:history,enabled:full,retry:false,staleTime:30000,refetchInterval:30000})
  useEffect(()=>{
    const update=()=>refresh(x=>x+1),error=()=>warn(true)
    window.addEventListener('maestro:audit',update)
    window.addEventListener('maestro:audit-error',error)
    window.addEventListener('storage',update)
    return ()=>{
      window.removeEventListener('maestro:audit',update)
      window.removeEventListener('maestro:audit-error',error)
      window.removeEventListener('storage',update)
    }
  },[])
  const device=useMemo(()=>{void tick;return user?deviceHistory(user):{rows:[],errors:[]}},[user,tick])
  const stationRows=full&&remote.data?remote.data:logs
  const all=useMemo(()=>[...stationRows.map(r=>({...r,source:'Station'})),...device.rows]
    .map(r=>({...r,station:stations.find(s=>s.id===r.station)?.name??r.station}))
    .sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)),[stationRows,device,stations])
  const search=term.trim().toLowerCase()
  const shown=all.filter(r=>(!actor||actor===r.actor)&&(!source||r.source===source)&&
    (!day||(r.time.length===10?r.time:new Date(r.time).toLocaleDateString('sv-SE'))===day)&&(!search||[r.action,r.actor,r.station,r.target,r.result].join(' ').toLowerCase().includes(search)))
  const users=[...new Set(all.map(e=>e.actor).filter(Boolean))].sort()
  const sources=[...new Set(all.map(e=>e.source??'Station'))].sort()
  const pages=Math.max(1,Math.ceil(shown.length/40)),current=Math.min(page,pages)
  function download(){
    const url=URL.createObjectURL(new Blob([auditCsv(shown)],{type:'text/csv;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=url; link.download='maestro-audit-'+(day||new Date().toISOString().slice(0,10))+'.csv'
    link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
    record('Export audit log',shown.length+' entries')
  }
  return <Stack className="maestro-audit" gap="sm">
    <Group justify="space-between">
      <Group gap="xs"><Badge variant="light" color="pink">{shown.length}{' ' + uiText('ui.results')}</Badge><Text c="dimmed" size="sm">{device.rows.length}{' ' + uiText('ui.on_device') + ' '}{stationRows.length}{' ' + uiText('ui.station')}</Text></Group>
      <Group gap="xs">
        <Button variant="light" loading={remote.isFetching} leftSection={<IconRefresh size={16}/>} onClick={()=>{refresh(x=>x+1);if(full)void remote.refetch()}}>{uiText('common.refresh')}</Button>
        {can('reports.print')&&<Button variant="default" disabled={!shown.length} leftSection={<IconPrinter size={16}/>} onClick={()=>{record('Print audit log','Page '+current);window.print()}}>{uiText('ui.Print_page')}</Button>}
        {can('reports.export')&&<Button disabled={!shown.length||remote.isFetching} leftSection={<IconDownload size={16}/>} onClick={download}>{uiText('reports.exportCsv')}</Button>}
      </Group>
    </Group>
    {(warning||device.errors.length>0||remote.isError)&&<Alert color="orange">{warning?uiText('ui.Device_logging_failed_Check_available_storage') + ' ':''}{device.errors[0]} {remote.isError?uiText('ui.Station_history_is_incomplete_Retry_to_load_all_records'):''}</Alert>}
    <Group grow gap="sm">
      <TextInput aria-label={uiText('ui.Search_activity')} placeholder={uiText('ui.Find_an_action_or_detail')} leftSection={<IconSearch size={16}/>} value={term} onChange={e=>{setTerm(e.currentTarget.value);go(1)}}/>
      <Select searchable clearable aria-label={uiText('ui.Employee')} placeholder={uiText('ui.All_employees')} data={users} value={actor||null} onChange={v=>{who(v??'');go(1)}}/>
      <Select clearable aria-label={uiText('ui.Log_source')} placeholder={uiText('ui.All_sources')} data={sources} value={source||null} onChange={v=>{where(v??'');go(1)}}/>
      <TextInput type="date" aria-label={uiText('common.date')} value={day} onChange={e=>{when(e.currentTarget.value);go(1)}}/>
    </Group>
    <Table.ScrollContainer minWidth={800}><Table verticalSpacing="sm" highlightOnHover>
      <Table.Thead><Table.Tr>{['Date & time','Employee','Station','Source','Action','Detail','Outcome'].map(h=><Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
      <Table.Tbody>{shown.slice((current-1)*40,current*40).map((r,i)=><Table.Tr key={i}>
        <Table.Td>{r.time.length===10?r.time:new Date(r.time).toLocaleString()}</Table.Td><Table.Td>{r.actor}</Table.Td>
        <Table.Td>{r.station}</Table.Td><Table.Td>{r.source}</Table.Td><Table.Td>{r.action}</Table.Td><Table.Td>{r.target}</Table.Td>
        <Table.Td><Badge variant="light" color={/denied|fail|HTTP/i.test(r.result)?'red':/requested|incomplete|cancelled/i.test(r.result)?'orange':'teal'}>{r.result}</Badge></Table.Td>
      </Table.Tr>)}</Table.Tbody>
    </Table></Table.ScrollContainer>
    {!shown.length&&<Text ta="center" py="md">{uiText('ui.No_matching_events')}</Text>}
    <Group justify="space-between"><Text c="dimmed" size="xs">{uiText('ui.CSV_includes_all_matching_loaded_entries_Device_activity_retains')}</Text>
      {pages>1&&<Pagination color="pink" size="sm" total={pages} value={current} onChange={go}/>}
    </Group>
  </Stack>
}
