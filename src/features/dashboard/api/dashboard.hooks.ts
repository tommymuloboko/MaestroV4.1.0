/**
 * React Query hooks for Dashboard.
 */

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { getDashboardAlerts, getDashboardSummary, getPumpTransactionsReport } from '../api/dashboard.api';

import { getLocalDayKey } from '@/lib/utils/dayKey';
export { getLocalDayKey };

export function useDashboardSummary() {
  return useQuery({
    queryKey: queryKeys.dashboard.summary(),
    queryFn: getDashboardSummary,
    refetchInterval: 30_000, // refresh every 30 s
  });
}

function reportRange(day: string, days: number) {
  const start = new Date(day + 'T00:00:00');
  start.setDate(start.getDate() - days + 1);
  const end = new Date(Math.min(Date.now(), new Date(day + 'T23:59:59').getTime()));
  return { pump: 0, start, end };
}

export function useDashboardPumpPerformance(day = getLocalDayKey(new Date())) {
  return useQuery({
    queryKey: queryKeys.dashboard.pumpPerformance(day),
    queryFn: () => getPumpTransactionsReport(reportRange(day, 1)),
    refetchInterval: 30_000,
  });
}

export function useDashboardFuelSalesTrend(day = getLocalDayKey(new Date()), days = 7) {
  return useQuery({
    queryKey: ['dashboard', 'fuel-sales-trend', day, days],
    queryFn: () => getPumpTransactionsReport(reportRange(day, days)),
    refetchInterval: 60_000,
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
