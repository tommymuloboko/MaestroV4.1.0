import { ServerConnectionPanel } from '@/features/settings/components/ServerConnectionPanel';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Modal, Stack } from '@mantine/core';
import { IconBuildingStore,IconChevronDown,IconEye,IconEyeOff,IconFingerprint,IconLock,IconLogin,IconQrcode,IconUser } from '@tabler/icons-react';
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
      <div className="login-brand"><img src={lion} alt=""/><div><strong>Maestro <span>Station</span></strong>Fuel Station Management</div></div>
      <div className="login-welcome"><h1>Welcome Back</h1><p>Sign in to access your station operations</p></div>
      <div className="login-fields">
        <div><label htmlFor="station-user">Username <em>*</em></label>
          <div className="login-field"><IconUser/><input id="station-user" name="username" required autoComplete="username" value={username}
            onChange={e=>setUsername(e.target.value)} placeholder="Enter your username"/></div></div>
        <div><label htmlFor="station-password">Password <em>*</em></label>
          <div className="login-field"><IconLock/><input key={address} id="station-password" name="password" type={visible?'text':'password'}
            required autoComplete="current-password" placeholder="Enter your password"/>
            <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<IconEye/>:<IconEyeOff/>}</button>
          </div></div>
      </div>
      <div className="login-options">
        <label title="Remember my username on this device"><input type="checkbox" checked={remember} onChange={e=>{
          setRemember(e.target.checked);
          if(!e.target.checked)localStorage.removeItem(rememberedKey(address));
        }}/>Remember me</label>
        <button type="button" onClick={()=>setDialog('Forgot password?')}>Forgot password?</button>
      </div>
      <button type="submit" className="login-submit" disabled={loading}><IconLogin/>{loading?'Signing in…':'Sign In'}</button>
      <div className="login-divider">or</div>
      <div className="login-alternatives">
        <button type="button" onClick={()=>setDialog('Login with QR')}><IconQrcode/>Login with QR</button>
        <button type="button" onClick={()=>setDialog('Biometric Login')}><IconFingerprint/>Biometric Login</button>
      </div>
      <button type="button" className="login-station" disabled={loading} onClick={configure} title="Configure station server">
        {/* The server address and station name stay hidden on the sign-in screen. */}
        <IconBuildingStore/><span>{station||getServerIp()?'Station server: ••••••••••':'Configure station'}</span><IconChevronDown/>
      </button>
    </form>
    <Modal opened={dialog!==null} onClose={()=>{window.electronAPI?.lockStation?.();setDialog(null);}} title={dialog} centered radius="lg">
      {dialog==='Station connection'?<Stack>
        <ServerConnectionPanel onSaved={save}/>
        <Link to={paths.demo}>Explore local demo</Link>
      </Stack>:dialog&&<Stack><p>{help[dialog]}</p><Button color="pink" onClick={()=>setDialog(null)}>Back to sign in</Button></Stack>}
    </Modal>
  </>;
}
