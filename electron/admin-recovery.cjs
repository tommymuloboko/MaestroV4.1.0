'use strict';

// Only the desktop main process selects the verification server.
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
async function verifyAdmin(address,session,username,password,request=fetch,expectedStation){
  const base=stationUrl(address);
  if(!base||(!session?.fromLogin&&(!session?.token||!session.station))||!username||!password)return null;
  const signal=AbortSignal.timeout(15000);
  const send=(path,init)=>request(base+path,{...init,redirect:'error',cache:'no-store',signal});
  const get=(path,token)=>send(path,{headers:{Authorization:'Bearer '+token}});
  async function signIn(){
    const response=await send('/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({username,password})});
    return response.ok?response.json():null;
  }
  let expectedCompany;
  if(expectedStation){
    const health=await send('/health',{});
    if(!health.ok)return null;
    const info=await health.json();
    if(info.status!=='ok'||info.station?.configured!==true||
       info.station.station_id!==expectedStation||!info.station.company_id)return null;
    expectedCompany=info.station.company_id;
  }
  const login=session.fromLogin?await signIn():null;
  const token=session.fromLogin?login?.token:session.token;
  if(!token)return null;
  const current=await get('/auth/me',token);
  if(!current.ok)return null;
  const {user}=await current.json();
  if(!user?.id||!user.company_id||!user.is_active||user.username!==username)return null;
  const station=session.fromLogin?user.station_id:session.station;
  if(!station||(expectedStation&&(station!==expectedStation||user.company_id!==expectedCompany)))return null;
  async function allowed(token,roles){
    const policy=await get('/access/me',token);
    if(policy.status===404&&session.legacy===true)
      return user.station_id===station&&adminRole(roles);
    if(!policy.ok)return false;
    const access=await policy.json();
    return access.administrator===true&&access.grants?.includes('settings.stations')&&
      access.stations?.some(s=>s.id===station);
  }
  if(!await allowed(token,user.roles))return null;
  const fresh=login??await signIn();
  if(!fresh?.token||fresh.user?.id!==user.id||fresh.user.company_id!==user.company_id||
     (!session.fromLogin&&!await allowed(fresh.token,fresh.user.roles)))return null;
  return {id:user.id,actor:user.username,station};
}
module.exports={verifyAdmin};
