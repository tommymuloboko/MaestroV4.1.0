/**
 * React Query hooks for Dashboard.
 */

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { getDashboardAlerts, getDashboardSummary, getPumpTransactionsReport } from '../api/dashboard.api';

function getLocalDayKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: queryKeys.dashboard.summary(),
    queryFn: getDashboardSummary,
    refetchInterval: 30_000, // refresh every 30 s
  });
}

export function useDashboardPumpPerformance() {
  const dayKey = getLocalDayKey(new Date());

  return useQuery({
    queryKey: queryKeys.dashboard.pumpPerformance(dayKey),
    queryFn: () => {
      const end = new Date();
      const start = new Date(end);
      start.setHours(0, 0, 0, 0);
      return getPumpTransactionsReport({ pump: 0, start, end });
    },
    refetchInterval: 30_000, // refresh every 30 s
  });
}

export function useDashboardAlerts() {
  return useQuery({
    queryKey: queryKeys.dashboard.alerts(),
    queryFn: getDashboardAlerts,
    refetchInterval: 30_000, // refresh every 30 s
  });
}

/** Stub - kept so LatestUnverifiedTable compiles; returns empty array. */
export function useRecentUnverifiedShifts() {
  return useQuery({
    queryKey: [...queryKeys.shifts.all, 'unverified'] as const,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    queryFn: async () => [] as any[],
    enabled: false,
  });
}
