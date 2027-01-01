import { uiText, useUiLanguage } from '@/lib/i18n';
import { useEffect,useState } from 'react';
import { Alert, Button, Group, PasswordInput, Stack, TextInput } from '@mantine/core';
import { IconLock } from '@tabler/icons-react';
import { getServerIp, setServerIp, buildApiUrl } from '@/lib/storage/serverConfig';
import { clearAllStorage } from '@/lib/storage/secureStore';

export function ServerConnectionPanel({onSaved}:{onSaved?:(address:string)=>void}) {
  useUiLanguage();
  const [address,setAddress]=useState(()=>getServerIp()??'');
  const [password,setPassword]=useState('');
  const [key,setKey]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [tested,setTested]=useState<boolean|null>(null);
  const typo=/^(?:https?:\/\/)?mumbward@suryaenergyzm\.uk\/?$/i.test(address.trim());
  const invalid=address.includes('@');
  const desktop=window.electronAPI;
  const [managed,setManaged]=useState(false);
  useEffect(()=>{void desktop?.listSites?.().then(s=>setManaged(s?.list.length>1))},[desktop]);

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

  async function resetSupport(){
    if(busy)return;
    setBusy(true);
    setError('');
    setPassword('');
    try{
      const opened=await desktop?.openSupportSetup?.();
      if(!opened)setError('Check that a support password is configured and restart the updated desktop app.');
    }catch{setError('Could not open administrator verification.');}
    finally{setBusy(false);}
  }

  async function test(){
    if(invalid)return;
    setBusy(true);
    try{
      const response=await fetch(buildApiUrl(address.trim())+'/health',{signal:AbortSignal.timeout(5000),credentials:'omit'});
      setTested(response.ok);
    }catch{setTested(false);}
    finally{setBusy(false);}
  }

  async function save(){
    const next=address.trim();
    if(invalid||!next||busy||!key)return;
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

  if(!desktop?.unlockStation)return <Alert color="orange">{uiText('ui.Open_the_Maestro_desktop_app_to_change_the_station_server')}</Alert>;
  if(managed)return <Alert>Use the Site button above your username to switch servers. Administrators can manage connections in Settings → Site Management.</Alert>;
  return <form onSubmit={e=>{e.preventDefault();void (key?save():unlock());}}>
    <Stack>
      {error&&<Alert color="red">{error}</Alert>}
      {!key?<>
        <PasswordInput label={uiText('ui.Support_password')} description={uiText('ui.Required_to_change_the_station_server')}
          leftSection={<IconLock size={17}/>} autoComplete="off" required data-autofocus
          value={password} onChange={e=>setPassword(e.currentTarget.value)} maxLength={256}/>
        <Button type="submit" color="pink" loading={busy} disabled={!password}>{uiText('ui.Unlock_server_settings')}</Button>
        {address&&desktop.openSupportSetup&&<Button type="button" variant="subtle" color="pink"
          disabled={busy} onClick={resetSupport}>{uiText('ui.Reset_with_administrator_password')}</Button>}
      </>:<>
        <TextInput label={uiText('ui.Station_server_2')} description={uiText('ui.Enter_the_IP_address_or_hostname_of_your_Maestro_server')}
          error={invalid?uiText('ui.Use_a_hostname_without_or_embedded_credentials'):undefined}
          value={address} required disabled={busy} onChange={e=>{setAddress(e.currentTarget.value);setTested(null);}}/>
        {typo&&<Button type="button" variant="light" disabled={busy} onClick={()=>{
          setAddress('https://mumbward.suryaenergyzm.uk');
          setTested(null);
        }}>{uiText('ui.Use_mumbward_suryaenergyzm_uk')}</Button>}
        {tested!==null&&<Alert color={tested?'green':'red'}>{tested?uiText('ui.Server_connected_Save_to_use_this_station'):uiText('ui.Cannot_reach_the_server_Check_the_address_and_network')}</Alert>}
        <Group justify="space-between">
          <Button type="button" variant="light" color="pink" disabled={busy||invalid||!address.trim()} onClick={test}>{uiText('ui.Test_connection')}</Button>
          <Button type="submit" color="pink" loading={busy} disabled={!address.trim()}>{uiText('ui.Save_station')}</Button>
        </Group>
      </>}
    </Stack>
  </form>;
}
