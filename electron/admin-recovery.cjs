'use strict';

// Resolve the destination only from the desktop's saved station configuration.
function stationUrl(address){
  if(!address)return null;
  const local=/^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(address);
  const base=new URL(/^https?:\/\//i.test(address)?address:(local?'http://':'https://')+address);
  if(base.username||base.password||base.search||base.hash||
    (base.protocol!=='https:'&&!(base.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(base.hostname))))return null;
  const root=base.href.replace(/\/+$/,'');
  return root.endsWith('/api')?root:root+'/api';
}
function adminRole(roles){
  return Array.isArray(roles)&&roles.some(role=>['admin','administrator','superadmin','systemadministrator']
    .includes(String(role?.name??role).toLowerCase().replace(/[-_ ]/g,'')));
}
async function verifyAdmin(address,session,username,password,request=fetch){
  const base=stationUrl(address);
  if(!base||!session?.token||!session.station||!username||!password)return null;
  const signal=AbortSignal.timeout(15000);
  const send=(path,init)=>request(base+path,{...init,redirect:'error',cache:'no-store',signal});
  const get=(path,token)=>send(path,{headers:{Authorization:'Bearer '+token}});
  const current=await get('/auth/me',session.token);
  if(!current.ok)return null;
  const {user}=await current.json();
  if(!user?.id||!user.company_id||!user.is_active||user.username!==username)return null;
  async function allowed(token,roles){
    const policy=await get('/access/me',token);
    if(policy.status===404&&session.legacy===true)
      return user.station_id===session.station&&adminRole(roles);
    if(!policy.ok)return false;
    const access=await policy.json();
    return access.administrator===true&&access.grants?.includes('settings.stations')&&
      access.stations?.some(s=>s.id===session.station);
  }
  if(!await allowed(session.token,user.roles))return null;
  const login=await send('/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({username,password})});
  if(!login.ok)return null;
  const fresh=await login.json();
  if(!fresh.token||fresh.user?.id!==user.id||fresh.user.company_id!==user.company_id||
     !await allowed(fresh.token,fresh.user.roles))return null;
  return {id:user.id,actor:user.username,station:session.station};
}
module.exports={verifyAdmin};
