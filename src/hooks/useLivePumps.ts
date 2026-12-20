import { useStationConfig } from './useStationConfig';
import { useAuth } from './useAuth';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { applyPumpConfiguration,stationPumpIds } from '@/features/pumps/api/pumps.normalizers';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { pollingIntervals } from '@/config/ui';
import { getPumpStatus } from '@/features/pumps/api/pumps.api';
import { useWebSocket } from '@/context/WebSocketContext';

const WS_CONNECTED_POLL_MS = 60_000;

export function usePumpConfiguration(){
  const {user}=useAuth();
  const config=useStationConfig();
  const station=user?.stationId || getStoredStationId() || config.stationId;
  const key='pts-pump-configuration-'+station;
  const query=useQuery<number[]|null>({
    queryKey:[key],
    enabled:!!station,
    initialData:()=>{
      try{return JSON.parse(localStorage.getItem(key)??'null');}catch{return null;}
    },
    queryFn:()=>JSON.parse(localStorage.getItem(key)??'null'),
    staleTime:Infinity,
  });
  const name=station===config.stationId?config.stationName||'':'';
  return {station,key,ids:stationPumpIds(name,query.data??null),hasSavedIds:!!query.data};
}

export function useLivePumps() {
  const {ids}=usePumpConfiguration();
  const { wsStatus } = useWebSocket();
  const interval = wsStatus === 'connected' ? WS_CONNECTED_POLL_MS : pollingIntervals.pumps;

  const result=useQuery({
    queryKey: queryKeys.pumps.status(),
    queryFn: getPumpStatus,
    select:pumps=>({list:applyPumpConfiguration(pumps,ids),missing:pumps.length>0&&!ids&&!pumps.some(p=>p.configurationConfirmed)}),
    refetchInterval: interval,
    staleTime: interval / 2,
  });
  return {...result,data:result.data?.list,configurationMissing:result.data?.missing??false};
}
