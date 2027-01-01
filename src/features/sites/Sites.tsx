import {useEffect,useState,lazy,Suspense} from 'react';
import {Alert,Badge,Button,Group,Modal,Paper,PasswordInput,Radio,Stack,Text,TextInput} from '@mantine/core';
import {IconBuildingCommunity} from '@tabler/icons-react';
import type {SiteSettings} from '@/types/electron';
import {buildApiUrl} from '@/lib/storage/serverConfig';
import {useAccess} from '@/features/access/useAccess';

const HeadOffice=lazy(()=>import('./HeadOffice'));
function useSites(){
  const [sites,set]=useState<SiteSettings>();
  const load=()=>window.electronAPI?.listSites?.().then(set);
  useEffect(()=>{void load()},[]);
  return {sites,set,load};
}
function Health({address}:{address:string}){
  const [status,set]=useState('Checking');
  useEffect(()=>{
    let live=true;
    async function check(){
      let value='Offline';
      try{
        const r=await fetch(buildApiUrl(address)+'/health',{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5000)});
        value=r.ok?'Online':'HTTP '+r.status;
      }catch{/* Network unavailable */}
      if(live)set(value);
    }
    void check();
    const timer=setInterval(check,60000);
    return ()=>{live=false;clearInterval(timer)};
  },[address]);
  return <Badge variant="light" color={status==='Online'?'teal':status==='Checking'?'gray':'orange'}>{status}</Badge>;
}

export function SiteMenu({login=false}:{login?:boolean}){
  const {sites,load}=useSites();
  const [open,show]=useState(false);
  const [error,setError]=useState('');
  const [office,view]=useState(false);
  const {can,session}=useAccess();
  if(!sites||sites.list.length<2)return null;
  const current=sites.list.find(s=>s.id===sites.active);
  async function change(id:string){
    if(!login&&!confirm('Switch sites and sign in again? Save unfinished work first.'))return;
    try{if(await window.electronAPI?.switchSite(id))return;}catch{/* unavailable */}
    setError('Could not switch. Close any support window and try again.');
  }
  return <>
    <Button type="button" size="xs" variant="light" color="pink" leftSection={<IconBuildingCommunity size={15}/>}
      onClick={()=>{void load();show(true)}}>{login?'Site: '+current?.name:'Sites'}</Button>
    <Modal opened={open} onClose={()=>{show(false);view(false)}} title={office?'Head Office · All sites':'Switch site'} size={office?'95%':'md'} centered>
      {open&&<Stack>
        {error&&<Alert color="red">{error}</Alert>}
        {!login&&(session.data?.administrator||can('reports.view')||can('reports.finance'))&&
          <Button variant="light" onClick={()=>view(!office)}>{office?'Back to sites':'Head Office · All sites'}</Button>}
        {office?<Suspense fallback="Loading sites…"><HeadOffice sites={sites}/></Suspense>:
          sites.list.map(s=><Group key={s.id} justify="space-between">
            <Text fw={600}>{s.name}{s.id===sites.defaultId?' · Default':''}</Text>
            <Group gap="xs"><Health address={s.address}/><Button size="xs" disabled={sites.active===s.id} onClick={()=>change(s.id)}>{sites.active===s.id?'Active':'Switch'}</Button></Group>
          </Group>)}
      </Stack>}
    </Modal>
  </>;
}

export function SiteManagement(){
  const {sites,set,load}=useSites();
  const [keyInput,password]=useState('');
  const [message,notify]=useState('');
  const [busy,working]=useState(false);
  const {session,can}=useAccess();
  if(!session.data?.administrator||!can('settings.stations'))return <Alert>Station administrator access required.</Alert>;
  if(!sites?.list.length)return <Alert>Configure the first server from the desktop sign-in screen.</Alert>;
  const update=(id:string,changes:{name?:string;address?:string})=>{
    notify('');
    set({...sites,list:sites.list.map(s=>s.id===id?{...s,...changes}:s)});
  };
  async function save(){
    if(!sites||!window.electronAPI)return;
    working(true);notify('');
    try{
      const result=await window.electronAPI.unlockStation(keyInput);
      if(!result.key){notify(result.error||'Unlock failed');return;}
      if(!await window.electronAPI.saveSites(sites,result.key)){notify('Check for empty or duplicate names, invalid URLs or duplicate servers.');return;}
      await load();
      window.location.reload();
    }catch{notify('Unable to save sites. Check the connection settings.')}
    finally{password('');working(false);window.electronAPI?.lockStation()}
  }
  return <Stack>
    <Text size="sm">The default site opens at startup. Switch from Sites in the header or at sign-in. Changing a server URL starts separate local storage. The original server is reserved for support recovery.</Text>
    {sites.list.map(s=><Paper key={s.id} withBorder p="md" radius="md">
      <Stack gap="xs">
        <Group grow align="start">
          <TextInput label="Site name" maxLength={64} value={s.name} onChange={e=>update(s.id,{name:e.currentTarget.value})}/>
          <TextInput label="Server URL" placeholder="https://station.example.com" value={s.address} disabled={s.id==='primary'||s.id===sites.active}
            onChange={e=>update(s.id,{address:e.currentTarget.value})}/>
        </Group>
        <Group justify="space-between">
          <Radio label="Default site" checked={sites.defaultId===s.id} onChange={()=>set({...sites,defaultId:s.id})}/>
          {s.id===sites.active&&<Badge>Active</Badge>}
          <Button size="xs" variant="subtle" disabled={!s.address||busy} onClick={async()=>{
            try{
              if(/[@?#\\\s]/.test(s.address))throw Error();
              const r=await fetch(buildApiUrl(s.address)+'/health',{signal:AbortSignal.timeout(5000),credentials:'omit',redirect:'error'});
              notify(s.name+(r.ok?' · Online':' · HTTP '+r.status));
            }catch{notify('Could not reach '+s.address)}
          }}>Test connection</Button>
          {s.id!=='primary'&&s.id!==sites.active&&<Button color="red" size="xs" variant="subtle" onClick={()=>set({...sites,
            defaultId:s.id===sites.defaultId?sites.active:sites.defaultId,list:sites.list.filter(row=>row.id!==s.id)})}>Remove</Button>}
        </Group>
      </Stack>
    </Paper>)}
    <Button variant="light" onClick={()=>set({...sites,list:[...sites.list,{id:crypto.randomUUID(),name:'',address:''}]})}>Add site</Button>
    <PasswordInput label="Support password" autoComplete="off" value={keyInput} onChange={e=>password(e.currentTarget.value)}/>
    {message&&<Alert>{message}</Alert>}
    <Button disabled={!keyInput} loading={busy} onClick={save}>Save sites and reload</Button>
  </Stack>;
}
