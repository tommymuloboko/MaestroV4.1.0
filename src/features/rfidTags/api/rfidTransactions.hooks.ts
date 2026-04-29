/**
 * React Query hooks for RFID Transactions.
 */

import { useQuery } from '@tanstack/react-query';
import { getRfidTransactions } from './rfidTransactions.api';

export const rfidTransactionKeys = {
  all: ['rfidTransactions'] as const,
  lists: () => [...rfidTransactionKeys.all, 'list'] as const,
} as const;

export function useRfidTransactions(params?: {
  limit?: number;
  from?: string;
  to?: string;
  attendant_id?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: [...rfidTransactionKeys.lists(), params],
    queryFn: () => getRfidTransactions(params),
    refetchInterval: 10_000, // auto-refresh every 10s for live feel
  });
}
