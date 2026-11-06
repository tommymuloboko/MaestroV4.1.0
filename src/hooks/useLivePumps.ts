import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { pollingIntervals } from '@/config/ui';
import { getPumpStatus } from '@/features/pumps/api/pumps.api';
import { useWebSocket } from '@/context/WebSocketContext';

const WS_CONNECTED_POLL_MS = 60_000;

export function useLivePumps() {
  const { wsStatus } = useWebSocket();
  const interval = wsStatus === 'connected' ? WS_CONNECTED_POLL_MS : pollingIntervals.pumps;

  return useQuery({
    queryKey: queryKeys.pumps.status(),
    queryFn: getPumpStatus,
    refetchInterval: interval,
    staleTime: interval / 2,
  });
}
