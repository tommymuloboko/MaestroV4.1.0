import { useState } from 'react';
import { Alert, Button, Group, PasswordInput, Stack, TextInput } from '@mantine/core';
import { IconLock } from '@tabler/icons-react';
import { getServerIp, setServerIp, buildApiUrl } from '@/lib/storage/serverConfig';
import { clearAllStorage } from '@/lib/storage/secureStore';

export function ServerConnectionPanel({onSaved}:{onSaved?:(address:string)=>void}) {
  const [address,setAddress]=useState(()=>getServerIp()??'');
  const [password,setPassword]=useState('');
  const [key,setKey]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [tested,setTested]=useState<boolean|null>(null);
  const desktop=window.electronAPI;

  async function unlock(){
    if(!desktop?.unlockStation||busy||!password)return;
    setBusy(true);
    setError('');
    try{
      const result=await desktop.unlockStation(password);
      if(result.key)setKey(result.key);
      else setError(result.error||'Unable to unlock server settings.');
    }catch{setError('Support verification is unavailable.');}
    finally{setPassword('');setBusy(false);}
  }

  async function test(){
    setBusy(true);
    try{
      const response=await fetch(buildApiUrl(address.trim())+'/health',{signal:AbortSignal.timeout(5000),credentials:'omit'});
      setTested(response.ok);
    }catch{setTested(false);}
    finally{setBusy(false);}
  }

  async function save(){
    const next=address.trim();
    if(!next||busy||!key)return;
    setBusy(true);
    try{
      if(!await setServerIp(next,key)){
        setError('Unlock expired. Enter the support password again.');
        return;
      }
      clearAllStorage();
      if(onSaved)onSaved(next);
      else window.location.reload();
    }catch{setError('Could not save server settings. Unlock and retry.');}
    finally{setKey('');setBusy(false);}
  }

  if(!desktop?.unlockStation)return <Alert color="orange">Open the Maestro desktop app to change the station server.</Alert>;
  return <form onSubmit={e=>{e.preventDefault();void (key?save():unlock());}}>
    <Stack>
      {error&&<Alert color="red">{error}</Alert>}
      {!key?<>
        <PasswordInput label="Support password" description="Required to change the station server."
          leftSection={<IconLock size={17}/>} autoComplete="off" required data-autofocus
          value={password} onChange={e=>setPassword(e.currentTarget.value)} maxLength={256}/>
        <Button type="submit" color="pink" loading={busy} disabled={!password}>Unlock server settings</Button>
      </>:<>
        <TextInput label="Station server" description="Enter the IP address or hostname of your Maestro server."
          value={address} required disabled={busy} onChange={e=>{setAddress(e.currentTarget.value);setTested(null);}}/>
        {tested!==null&&<Alert color={tested?'green':'red'}>{tested?'Server connected. Save to use this station.':'Cannot reach the server. Check the address and network.'}</Alert>}
        <Group justify="space-between">
          <Button type="button" variant="light" color="pink" disabled={busy||!address.trim()} onClick={test}>Test connection</Button>
          <Button type="submit" color="pink" loading={busy} disabled={!address.trim()}>Save station</Button>
        </Group>
      </>}
    </Stack>
  </form>;
}
