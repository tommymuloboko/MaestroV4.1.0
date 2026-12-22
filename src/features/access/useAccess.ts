import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { financeLibrary } from '@/features/reports/financeLibrary';
import { routeAllowed, type Session } from './policy';
import { stationRoleFor } from './localRoles';

const finance = financeLibrary.map(r=>r.slug);
export function useAccess(poll=false) {
  const {user}=useAuth();
  const session=useQuery({
    queryKey:['access',user?.companyId,user?.id,user?.stationId],
    enabled:!!user, staleTime:15000, refetchInterval:poll?30000:false, retry:false,
    queryFn:async ():Promise<Session>=>{
      if (!user) throw Error('Sign in required');
      const marker='maestro.access.enabled:'+user.companyId+':'+user.id;
      try {
        const policy=await api.get<Session>('/access/me');
        if(!Array.isArray(policy.grants)||!policy.stations.some(s=>s.id===user.stationId)) throw Error('Station access unavailable');
        localStorage.setItem(marker,'1');
        return policy;
      } catch(error) {
        if (!ApiError.isNotFound(error) || localStorage.getItem(marker)) throw error;
      }
      // Legacy server: permissions come from the roles saved on this PC.
      const role=stationRoleFor(user.role);
      return {administrator:role?.id==='admin',role:role?.name??user.role,grants:role?.grants??[],rules:[],legacy:true,
        stations:user.stationId?[{id:user.stationId,name:user.stationId}]:[]};
    }
  });
  const can=(key:string)=>!session.isError && !!session.data?.grants.includes(key);
  const allows=(path:string)=>routeAllowed(path,can,finance);
  return {session,can,allows};
}
