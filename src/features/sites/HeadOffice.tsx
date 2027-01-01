import {useEffect,useState} from 'react';
import {Alert,Badge,Button,Group,Paper,PasswordInput,Stack,Table,Text,TextInput} from '@mantine/core';
import type {SiteSettings,SiteProfile} from '@/types/electron';
import {getStoredUser,getStoredTokens} from '@/lib/storage/secureStore';
import {buildApiUrl,getServerIp} from '@/lib/storage/serverConfig';
import {combined,connect,overview,type Connection,type Overview} from './overview';

const fmt=(n?:number)=>n!=null&&Number.isFinite(Number(n))?Number(n).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
function SignIn({site,onLogin}:{site:SiteProfile;onLogin:(c:Connection)=>void}){
  const [status,set]=useState('');
  return <form onSubmit={async e=>{
    e.preventDefault();
    const form=e.currentTarget,fields=new FormData(form);
    set('Connecting');
    try{
      const result=await connect(site,String(fields.get('username')).trim(),String(fields.get('password')));
      form.reset();onLogin(result);
    }catch{set('Check the server and credentials.')}
  }}>
    <Group align="end" gap="xs">
      <TextInput label={site.name} description={buildApiUrl(site.address)} name="username" placeholder="Username" required autoComplete="off"/>
      <PasswordInput label="Password" name="password" autoComplete="off" required/>
      <Button type="submit" loading={status==='Connecting'}>Connect</Button>
      {status&&<Text size="xs">{status}</Text>}
    </Group>
  </form>
}
function Details({row:r}:{row:Overview}){
  return <details><summary style={{cursor:'pointer'}}>Equipment and cash-up</summary>
    <Stack gap={4} mt="xs">
      <Text size="xs">Shift opened {r.started?new Date(r.started).toLocaleString():'—'} · {r.count??'—'} tickets · Outstanding {fmt(r.outstanding)}</Text>
      {r.pumps?.map(p=><Text size="xs" key={p.number}>Pump {p.number} · {p.status}</Text>)}
      {r.tanks?.map(t=><Text size="xs" key={t.number}>Tank {t.number} · {t.fuelType} · {['offline','sensor_fault'].includes(t.status)?'—':fmt(t.currentVolume)+' L'} · {t.status}</Text>)}
      <Text size="xs" fw={600}>Last closed shift {r.last?new Date(r.last.end_datetime).toLocaleString():'—'}</Text>
      <Text size="xs">Deposit {fmt(r.last?.deposit?.amount)} {r.last?.deposit?.status} · Reconciliation variance {fmt(r.last?.reconciliation?.variance)}</Text>
      <Text size="xs">Attendant cash-ups · {r.cashups?.length??'—'}</Text>
      {r.cashups?.map((a,i)=><Text key={i} size="xs">{a.attendant_name||'Unidentified'} · Pump {a.pump_id} · Declared {fmt(a.declared_total)} · Variance {fmt(a.variance)}</Text>)}
    </Stack>
  </details>
}
function active(sites:SiteSettings){
  const site=sites.list.find(s=>s.id===sites.active),token=getStoredTokens()?.accessToken,user=getStoredUser();
  if(!site||!token||!user?.companyId||!user.stationId||site.address!==getServerIp())return [];
  return [{site,token,station:user.stationId,company:user.companyId}];
}
export default function HeadOffice({sites}:{sites:SiteSettings}){
  const [connections,set]=useState<Connection[]>(()=>active(sites));
  const [data,put]=useState<Record<string,Overview|string>>({});
  const [tick,refresh]=useState(0);
  const [busy,loading]=useState(false);
  useEffect(()=>{
    let stopped=false,timer:ReturnType<typeof setTimeout>;
    loading(true);
    Promise.all(connections.map(async c=>{
      try{return [c.site.id,await overview(c)] as const}
      catch(e){return [c.site.id,e instanceof Error?e.message:'Unavailable'] as const}
    })).then(results=>{
      if(stopped)return;
      put(Object.fromEntries(results));loading(false);
      timer=setTimeout(()=>refresh(n=>n+1),60000);
    });
    return ()=>{stopped=true;clearTimeout(timer)};
  },[connections,tick]);
  const rows=Object.values(data).filter((r):r is Overview=>typeof r!=='string');
  const totals=combined(rows);
  return <Stack>
    <Group justify="space-between">
      <Text size="sm">Open shifts · {rows.length} of {sites.list.length} sites reporting · Refreshes every minute</Text>
      <Button loading={busy} onClick={()=>refresh(n=>n+1)}>Refresh</Button>
    </Group>
    <Group>
      {[...totals.amounts].map(([code,n])=><Paper withBorder p="sm" key={code}><Text size="xs">Open shift sales</Text><Text fw={700}>{code} {fmt(n)}</Text></Paper>)}
      <Paper withBorder p="sm"><Text size="xs">Matched sales volume · {totals.volumeSites} sites</Text><Text fw={700}>{totals.volumeSites?fmt(totals.litres)+' L':'—'}</Text></Paper>
    </Group>
    {totals.duplicates>0&&<Alert color="orange">Repeated company and station IDs counted once.</Alert>}
    <Table.ScrollContainer minWidth={860}><Table verticalSpacing="sm">
      <Table.Thead><Table.Tr>{['Site','Sales','Litres','Unpaid','Pumps','Tank stock','Details'].map(h=><Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
      <Table.Tbody>{sites.list.map(site=>{
        const r=data[site.id],linked=connections.some(c=>c.site.id===site.id);
        const disconnect=<Button size="compact-xs" variant="subtle" onClick={()=>{set(old=>old.filter(c=>c.site.id!==site.id));put(old=>{const copy={...old};delete copy[site.id];return copy})}}>Disconnect</Button>;
        if(!linked||!r||typeof r==='string')return <Table.Tr key={site.id}><Table.Td colSpan={7}>
          {linked?<Group><Text fw={600}>{site.name}</Text><Text c="orange">{typeof r==='string'?r:'Checking…'}</Text>{disconnect}</Group>:
            <SignIn site={site} onLogin={c=>set(old=>[...old,c])}/>}
        </Table.Td></Table.Tr>;
        const down=r.pumps?.filter(p=>p.status==='offline'||p.status==='error');
        const good=r.tanks?.filter(t=>!['offline','sensor_fault'].includes(t.status));
        return <Table.Tr key={site.id}>
          <Table.Td><Text fw={600}>{site.name}</Text><Text size="xs">{r.name} · {r.at}</Text>{disconnect}</Table.Td>
          <Table.Td>{r.currency??'Local'} {fmt(r.sales)}</Table.Td><Table.Td>{fmt(r.litres)}</Table.Td><Table.Td>{r.unpaid??'—'}</Table.Td>
          <Table.Td>{r.pumps?.length??'—'}{!!down?.length&&<Badge color="red">{down.length} offline / fault</Badge>}</Table.Td>
          <Table.Td>{good?.length?fmt(good.reduce((n,t)=>n+t.currentVolume,0))+' L':'—'}
            {r.tanks?.filter(t=>t.status!=='normal').map(t=><div key={t.number}><Badge color="orange">T{t.number} {t.status}</Badge></div>)}</Table.Td>
          <Table.Td><Details row={r}/></Table.Td>
        </Table.Tr>
      })}</Table.Tbody>
    </Table></Table.ScrollContainer>
    <Text size="xs" c="dimmed">Each connection uses the station assigned at sign-in. Closing this view clears additional connections. Dashes indicate unavailable or restricted data. Totals exclude unknown currencies and unmatched volumes. Tank totals exclude offline and faulty gauges.</Text>
  </Stack>
}
