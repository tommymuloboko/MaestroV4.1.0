/**
 * React Query hooks for PTS Live Reports.
 * These fetch data from the backend /api/reports/* endpoints which
 * query the PTS controller directly and resolve RFID tags to attendant names.
 */

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import {
  getPtsLiveTransactions,
  getPtsByAttendant,
  getPtsByFuelGrade,
  getPtsByPump,
  getPtsSummary,
} from './ptsLiveReports.api';
import type { PtsReportDateParams } from './ptsLiveReports.api';

export function usePtsLiveTransactions(params: PtsReportDateParams | null) {
  return useQuery({
    queryKey: queryKeys.ptsLiveReports.transactions(params),
    queryFn: () => getPtsLiveTransactions(params!),
    enabled: !!params?.from && !!params?.to,
  });
}

export function usePtsByAttendant(params: PtsReportDateParams | null) {
  return useQuery({
    queryKey: queryKeys.ptsLiveReports.byAttendant(params),
    queryFn: () => getPtsByAttendant(params!),
    enabled: !!params?.from && !!params?.to,
  });
}

export function usePtsByFuelGrade(params: PtsReportDateParams | null) {
  return useQuery({
    queryKey: queryKeys.ptsLiveReports.byFuelGrade(params),
    queryFn: () => getPtsByFuelGrade(params!),
    enabled: !!params?.from && !!params?.to,
  });
}

export function usePtsByPump(params: PtsReportDateParams | null) {
  return useQuery({
    queryKey: queryKeys.ptsLiveReports.byPump(params),
    queryFn: () => getPtsByPump(params!),
    enabled: !!params?.from && !!params?.to,
  });
}

export function usePtsSummary(params: PtsReportDateParams | null) {
  return useQuery({
    queryKey: queryKeys.ptsLiveReports.summary(params),
    queryFn: () => getPtsSummary(params!),
    enabled: !!params?.from && !!params?.to,
  });
}
