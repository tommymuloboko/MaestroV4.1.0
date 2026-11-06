/**
 * React Query hooks for Pumps.
 */

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { getPumps, getPump, getPumpTransactions } from '../api/pumps.api';
import { useLivePumps } from '@/hooks/useLivePumps';

export function usePumps() {
  return useQuery({
    queryKey: queryKeys.pumps.list(),
    queryFn: getPumps,
  });
}

export function usePump(id: string) {
  return useQuery({
    queryKey: queryKeys.pumps.detail(id),
    queryFn: () => getPump(id),
    enabled: !!id,
  });
}

export const usePumpStatus = useLivePumps;

export function usePumpTransactions(pumpId: string) {
  return useQuery({
    queryKey: queryKeys.pumps.transactions(pumpId),
    queryFn: () => getPumpTransactions(pumpId),
    enabled: !!pumpId,
  });
}
