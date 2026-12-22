import type { User } from '@/types/auth';
import type { api } from '@/lib/api/client';
import { presets, roleFor, type Directory, type Employee, type Role } from './policy';

type Client = Pick<typeof api, 'get' | 'post' | 'put'>;
type StationRole = {id:string;name:string};
type Account = {id:string;username:string;full_name?:string;is_active:boolean;company_id:string;station_id:string};
type Profile = Account & {roles:StationRole[];station_name?:string};

// The original station API only exposes a global membership list. Read individual
// accounts created on this device instead of displaying users from other stations.
// `roles` lets the desktop include roles edited on this PC; it defaults to the built-in presets.
type RoleSource={list:()=>Role[];find:(name:string)=>Role|undefined};
export function stationUsers(client:Client, user:User, server:string, storage:Storage,
  roles:RoleSource={list:()=>presets,find:roleFor}){
  const key=JSON.stringify(['maestro-station-user-ids',server,user.companyId,user.stationId]);
  function knownIds():string[]{
    const raw=storage.getItem(key);
    if(!raw)return [];
    const values:unknown=JSON.parse(raw);
    if(!Array.isArray(values))return [];
    return values.filter((v):v is string=>typeof v==='string'&&/^[a-z0-9_-]+$/i.test(v));
  }

  async function administrator(){
    const {user:current}=await client.get<{user:Profile}>('/auth/me',{cache:'no-store'});
    if(!current?.is_active||current.id!==user.id||!current.company_id||current.company_id!==user.companyId||
      !current.station_id||current.station_id!==user.stationId||
      !current.roles.some(r=>roleFor(r.name)?.id==='admin')){
      throw Error('Sign in as an administrator at this station to manage users.');
    }
    return current;
  }

  async function directory():Promise<Directory>{
    const current=await administrator();
    const stations=[current.station_id];
    const employees:Employee[]=[{id:current.id,username:current.username,name:current.full_name||current.username,
      role:'admin',active:true,stations}];
    const ids=knownIds().filter(id=>id!==current.id);
    const accounts=await Promise.all(ids.map(async id=>{
      const {data}=await client.get<{data:{user:Account;roles:StationRole[]}}>('/roles/users/'+encodeURIComponent(id)+'/roles',{cache:'no-store'});
      const role=data.roles.map(r=>roles.find(r.name)).find(Boolean);
      return {id,username:data.user.username,name:data.user.full_name||data.user.username,role:role?.id??'unassigned',stations,active:true};
    }));
    return {roles:roles.list(),employees:[...employees,...accounts],stations:[{id:current.station_id,name:current.station_name||current.station_id}],rules:[],logs:[]};
  }

  async function create(employee:Employee,password:string){
    const current=await administrator();
    const preset=roles.list().find(r=>r.id===employee.role&&r.id!=='admin');
    if(!preset||employee.id||!employee.active||employee.stations.length!==1||employee.stations[0]!==current.station_id)
      throw Error('Choose an employee role at your current station.');
    const {roles:serverRoles}=await client.get<{roles:StationRole[]}>('/auth/roles',{cache:'no-store'});
    let role=serverRoles.find(r=>roles.find(r.name)?.id===preset.id);
    if(!role){
      const created=await client.post<{data:StationRole}>('/roles',{name:preset.id});
      role=created.data;
    }
    if(!role?.id||roles.find(role.name)?.id!==preset.id)throw Error('Station role unavailable. No user was created.');
    const result=await client.post<{success:boolean;user:Account & {roles:string[]}}>('/auth/register',{
      company_id:current.company_id,station_id:current.station_id,username:employee.username.trim(),
      full_name:employee.name.trim(),password,role_ids:[role.id]
    },{redirect:'error'});
    const saved=result?.user;
    if(!result?.success||!saved?.id||saved.username!==employee.username.trim()||
      saved.company_id!==current.company_id||saved.station_id!==current.station_id)
      throw Error('The station did not confirm registration. Check the account before retrying.');
    let warning='';
    try{
      storage.setItem(key,JSON.stringify([...new Set([...knownIds(),saved.id])]));
    }catch{warning='Account saved. This device could not remember the user ID.';}
    const assigned=saved.roles?.some(name=>roles.find(name)?.id===preset.id);
    if(!assigned)warning='Account saved, but role assignment failed. Ask the station administrator to assign the role before sign-in.';
    const record:Employee={id:saved.id,username:saved.username,name:saved.full_name||saved.username,
      role:assigned?preset.id:'unassigned',active:saved.is_active,stations:[saved.station_id]};
    return {record,warning};
  }
  // The original station API cannot delete accounts. Removing every role leaves the
  // account without permissions in this app, and it is no longer listed on this device.
  async function remove(id:string){
    const current=await administrator();
    if(id===current.id||!knownIds().includes(id))throw Error('This employee cannot be deleted from this device.');
    await client.put('/roles/users/'+encodeURIComponent(id)+'/roles',{role_ids:[]});
    storage.setItem(key,JSON.stringify(knownIds().filter(known=>known!==id)));
  }
  return {directory,create,remove};
}
