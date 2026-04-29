/**
 * React Query hooks for Station Shifts (backend /api/shifts).
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getStationShifts,
  getStationShift,
  openShift,
  closeShift,
  assignAttendants,
  getShiftAttendants,
  getShiftPtsSales,
  submitCashup,
  updateCashup,
  getShiftCashups,
  getShiftSummary,
  type CashupSubmitPayload,
  type AttendantAssignment,
} from './stationShifts.api';

// ─── Query Keys ─────────────────────────────────────────────────

export const stationShiftKeys = {
  all: ['stationShifts'] as const,
  lists: () => [...stationShiftKeys.all, 'list'] as const,
  detail: (id: string) => [...stationShiftKeys.all, 'detail', id] as const,
  attendants: (id: string) => [...stationShiftKeys.all, 'attendants', id] as const,
  ptsSales: (id: string) => [...stationShiftKeys.all, 'ptsSales', id] as const,
  cashups: (id: string) => [...stationShiftKeys.all, 'cashups', id] as const,
  summary: (id: string) => [...stationShiftKeys.all, 'summary', id] as const,
} as const;

// ─── Queries ────────────────────────────────────────────────────

export function useStationShifts(params?: { station_id?: string; status?: 'open' | 'closed' | 'reconciled' }) {
  return useQuery({
    queryKey: [...stationShiftKeys.lists(), params],
    queryFn: () => getStationShifts(params),
  });
}

export function useStationShift(id: string | undefined) {
  return useQuery({
    queryKey: stationShiftKeys.detail(id ?? ''),
    queryFn: () => getStationShift(id!),
    enabled: !!id,
  });
}

export function useShiftAttendants(shiftId: string | undefined) {
  return useQuery({
    queryKey: stationShiftKeys.attendants(shiftId ?? ''),
    queryFn: () => getShiftAttendants(shiftId!),
    enabled: !!shiftId,
  });
}

export function useShiftPtsSales(shiftId: string | undefined) {
  return useQuery({
    queryKey: stationShiftKeys.ptsSales(shiftId ?? ''),
    queryFn: () => getShiftPtsSales(shiftId!),
    enabled: !!shiftId,
    refetchInterval: 30_000, // Auto-refresh every 30s for live PTS data
  });
}

export function useShiftCashups(shiftId: string | undefined) {
  return useQuery({
    queryKey: stationShiftKeys.cashups(shiftId ?? ''),
    queryFn: () => getShiftCashups(shiftId!),
    enabled: !!shiftId,
  });
}

export function useShiftSummary(shiftId: string | undefined) {
  return useQuery({
    queryKey: stationShiftKeys.summary(shiftId ?? ''),
    queryFn: () => getShiftSummary(shiftId!),
    enabled: !!shiftId,
  });
}

// ─── Mutations ──────────────────────────────────────────────────

export function useOpenShift() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { company_id: string; station_id: string }) => openShift(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: stationShiftKeys.lists() });
    },
  });
}

export function useCloseShift() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => closeShift(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: stationShiftKeys.lists() });
    },
  });
}

export function useAssignAttendants() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shiftId, assignments }: { shiftId: string; assignments: AttendantAssignment[] }) =>
      assignAttendants(shiftId, assignments),
    onSuccess: (_result, { shiftId }) => {
      void qc.invalidateQueries({ queryKey: stationShiftKeys.attendants(shiftId) });
      void qc.invalidateQueries({ queryKey: stationShiftKeys.detail(shiftId) });
    },
  });
}

export function useSubmitCashup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shiftId, data }: { shiftId: string; data: CashupSubmitPayload }) =>
      submitCashup(shiftId, data),
    onSuccess: (_result, { shiftId }) => {
      void qc.invalidateQueries({ queryKey: stationShiftKeys.cashups(shiftId) });
      void qc.invalidateQueries({ queryKey: stationShiftKeys.summary(shiftId) });
    },
  });
}

export function useUpdateCashup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ shiftId, pumpId, data }: { shiftId: string; pumpId: number; data: Omit<CashupSubmitPayload, 'pump_id'> }) =>
      updateCashup(shiftId, pumpId, data),
    onSuccess: (_result, { shiftId }) => {
      void qc.invalidateQueries({ queryKey: stationShiftKeys.cashups(shiftId) });
      void qc.invalidateQueries({ queryKey: stationShiftKeys.summary(shiftId) });
      void qc.invalidateQueries({ queryKey: stationShiftKeys.detail(shiftId) });
    },
  });
}
