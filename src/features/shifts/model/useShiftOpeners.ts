import {useQueries} from '@tanstack/react-query';
import {env} from '@/config/env';
import {api} from '@/lib/api/client';
import {getStoredUser} from '@/lib/storage/secureStore';
import type {StationShiftDto} from '../api/stationShifts.api';
import {openerName} from './shiftOpener';

export function useShiftOpeners(rows:StationShiftDto[]){
  const viewer=getStoredUser();
  const names=new Map(rows.map(s=>[s.id,openerName(env.apiUrl,s,viewer)]));
  const ids=[...new Set(rows.flatMap(s=>s.created_by&&!names.get(s.id)?[s.created_by]:[]))];
  const users=useQueries({queries:ids.map(id=>({
    queryKey:['shift-opener',env.apiUrl,viewer?.companyId,viewer?.stationId,viewer?.id,id],
    retry:false,staleTime:300000,
    queryFn:async()=>{
      const result=await api.get<{data:{user:{id:string;full_name?:string;username:string}}}>('/roles/users/'+encodeURIComponent(id)+'/roles');
      const user=result.data.user;
      if(user.id!==id)throw Error('Unexpected shift opener');
      return user.full_name?.trim()||user.username;
    }
  }))});
  return (shift:StationShiftDto)=>{
    const known=names.get(shift.id);
    if(known)return known;
    if(!shift.created_by)return 'Not recorded';
    const account=users[ids.indexOf(shift.created_by)];
    return account?.data||(account?.isLoading?'Loading...':'Name unavailable');
  };
}
