import { Select } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { notifications } from '@mantine/notifications';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api/client';
import { storeStationId, storeTokens, storeUser } from '@/lib/storage/secureStore';
import type { User, AuthTokens } from '@/types/auth';
import { useAccess } from './useAccess';

export function StationSelector(){
  const {user}=useAuth();
  const {session}=useAccess();
  const change=useMutation({
    mutationFn: async(id:string)=>{
      const next=await api.post<{user:User;tokens:AuthTokens}>('/access/station',{id});
      if(next.user.id!==user?.id||next.user.companyId!==user.companyId||next.user.stationId!==id||!next.tokens.accessToken)
        throw Error('Invalid station session');
      storeTokens(next.tokens);
      storeUser(next.user);
      storeStationId(id);
      window.location.reload();
    },
    onError:error=>notifications.show({color:'red',message:error.message})
  });
  return <Select aria-label="Active station" w={180} allowDeselect={false} value={user?.stationId}
    data={session.data?.stations.map(s=>({value:s.id,label:s.name}))}
    disabled={change.isPending} onChange={v=>v&&v!==user?.stationId&&change.mutate(v)}/>;
}
