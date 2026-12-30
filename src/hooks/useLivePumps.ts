import { useStationConfig } from './useStationConfig';
import { useAuth } from './useAuth';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { applyPumpConfiguration, reconcilePumpReadings } from '@/features/pumps/api/pumps.normalizers';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { pollingIntervals } from '@/config/ui';
import { getPumpStatus } from '@/features/pumps/api/pumps.api';
import { useWebSocket } from '@/context/WebSocketContext';
import { useDataSource } from '@/context/DataSourceContext';
import { createInitialSimPumps, tickSimPumps } from '@/features/monitoring/simulators/pumpSimulator';
import type { Pump } from '@/types/pumps';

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
  return {station,key,ids:query.data??null,hasSavedIds:!!query.data};
}

export function useLivePumps() {
  const {ids}=usePumpConfiguration();
  const { wsStatus } = useWebSocket();
  const { useSimulator } = useDataSource();
  const queryClient = useQueryClient();
  const interval = wsStatus === 'connected' ? WS_CONNECTED_POLL_MS : pollingIntervals.pumps;
  const simulatorKey = [...queryKeys.pumps.status(), 'simulator'] as const;

  const result=useQuery({
    queryKey: useSimulator ? simulatorKey : queryKeys.pumps.status(),
    queryFn: async () => {
      if(useSimulator)return tickSimPumps(queryClient.getQueryData<Pump[]>(simulatorKey) ?? createInitialSimPumps())
      const updates=await getPumpStatus()
      return reconcilePumpReadings(queryClient.getQueryData<Pump[]>(queryKeys.pumps.status()),updates,'snapshot')
    },
    initialData: useSimulator ? createInitialSimPumps : undefined,
    select: pumps => useSimulator ? pumps : applyPumpConfiguration(pumps,ids),
    refetchInterval: useSimulator ? 1000 : interval,
    staleTime: useSimulator ? 0 : interval / 2,
  });
  return result;
}
