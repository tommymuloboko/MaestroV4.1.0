import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import { ServerConnectionPanel } from '@/features/settings/components/ServerConnectionPanel';
import {SiteMenu} from '@/features/sites/Sites';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, Stack } from '@mantine/core';
import { IconBuildingStore,IconChevronDown,IconEye,IconEyeOff,IconFingerprint,IconLock,IconLogin,IconPlayerPlay,IconQrcode,IconUser } from '@tabler/icons-react';
import { getServerIp,buildApiUrl } from '@/lib/storage/serverConfig';
import { paths } from '@/routes/paths';
import lion from '@/assets/logo/station-lion.png';

type Props={
  onSubmit:(values:{username:string;password:string})=>Promise<boolean>;
  loading:boolean;
};
const help={
  'Forgot password?':'Contact your station administrator to reset your password. Then sign in with your new password.',
  'Login with QR':'QR sign-in is unavailable on this station. Use your username and password to sign in.',
  'Biometric Login':'Biometric sign-in is unavailable on this station. Use your username and password to sign in.',
};
const rememberedKey=(address:string)=>'maestro-login-user:'+buildApiUrl(address);
export default function LoginForm({onSubmit,loading}:Props){
  useUiLanguage();
  const navigate=useNavigate();
  const [address,setAddress]=useState(()=>getServerIp()||'localhost');
  const [dialog,setDialog]=useState<keyof typeof help|'Station connection'|null>(null);
  const [visible,setVisible]=useState(false);
  const [username,setUsername]=useState(()=>localStorage.getItem(rememberedKey(address))||'');
  const [remember,setRemember]=useState(!!username);
  const station=localStorage.getItem('maestro-station-label:'+buildApiUrl(address));
  function configure(){
    setDialog('Station connection');
  }
  function save(next:string){
    if(next!==address){
      const account=localStorage.getItem(rememberedKey(next))||'';
      setUsername(account);
      setRemember(!!account);
      setVisible(false);
    }
    setAddress(next);
    setDialog(null);
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(loading)return;
    const fields=new FormData(e.currentTarget);
    const name=String(fields.get('username')||'').trim();
    if(!getServerIp()){configure();return;}
    const ok=await onSubmit({username:name,password:String(fields.get('password')||'')});
    if(ok&&remember)localStorage.setItem(rememberedKey(address),name);
    if(!ok&&!getServerIp())configure();
  }
  return <>
    <form className="login-card" onSubmit={submit}>
      <div className="login-brand"><img src={lion} alt=""/><div><strong>Maestro <span>Station</span></strong>{uiText('ui.Fuel_Station_Management')}</div></div>
      <div className="login-welcome"><h1>{uiText('ui.Welcome_Back')}</h1><p>{uiText('ui.Sign_in_to_access_your_station_operations')}</p></div>
      <div className="login-fields">
        {!loading&&<SiteMenu login/>}
        <div><label htmlFor="station-user">{uiText('login.username') + ' '}<em>*</em></label>
          <div className="login-field"><IconUser/><input id="station-user" name="username" required autoComplete="username" value={username}
            onChange={e=>setUsername(e.target.value)} placeholder={uiText('ui.Enter_your_username')}/></div></div>
        <div><label htmlFor="station-password">{uiText('login.password') + ' '}<em>*</em></label>
          <div className="login-field"><IconLock/><input key={address} id="station-password" name="password" type={visible?'text':'password'}
            required autoComplete="current-password" placeholder={uiText('ui.Enter_your_password')}/>
            <button type="button" aria-label={visible?uiText('ui.Hide_password'):uiText('ui.Show_password')} onClick={()=>setVisible(!visible)}>{visible?<IconEye/>:<IconEyeOff/>}</button>
          </div></div>
      </div>
      <div className="login-options">
        <label title={uiText('ui.Remember_my_username_on_this_device')}><input type="checkbox" checked={remember} onChange={e=>{
          setRemember(e.target.checked);
          if(!e.target.checked)localStorage.removeItem(rememberedKey(address));
        }}/>{uiText('ui.Remember_me')}</label>
        <button type="button" onClick={()=>setDialog('Forgot password?')}>{uiText('ui.Forgot_password')}</button>
      </div>
      <button type="submit" className="login-submit" disabled={loading}><IconLogin/>{loading?uiText('ui.Signing_in'):uiText('login.signIn')}</button>
      <button type="button" className="login-demo" disabled={loading} onClick={()=>navigate(paths.demo)}>
        <IconPlayerPlay aria-hidden="true"/>{uiText('ui.Open_Demo') + ' '}<span>{uiText('ui.Training_station')}</span>
      </button>
      <div className="login-divider">{uiText('ui.or')}</div>
      <div className="login-alternatives">
        <button type="button" onClick={()=>setDialog('Login with QR')}><IconQrcode/>{uiText('ui.Login_with_QR')}</button>
        <button type="button" onClick={()=>setDialog('Biometric Login')}><IconFingerprint/>{uiText('ui.Biometric_Login')}</button>
      </div>
      <button type="button" className="login-station" disabled={loading} onClick={configure} title={uiText('ui.Configure_station_server')}>
        {/* The server address and station name stay hidden on the sign-in screen. */}
        <IconBuildingStore/><span>{station||getServerIp()?uiText('ui.Station_server'):uiText('ui.Configure_station')}</span><IconChevronDown/>
      </button>
    </form>
    <Modal opened={dialog!==null} onClose={()=>{window.electronAPI?.lockStation?.();setDialog(null);}} title={dialog} centered radius="lg">
      {dialog==='Station connection'?<ServerConnectionPanel onSaved={save}/>:
        dialog&&<Stack><p>{uiLabel(help[dialog])}</p><Button color="pink" onClick={()=>setDialog(null)}>{uiText('ui.Back_to_sign_in')}</Button></Stack>}
    </Modal>
  </>;
}
