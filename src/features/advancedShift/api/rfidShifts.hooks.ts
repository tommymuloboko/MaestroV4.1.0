/**
 * React Query hooks for RFID Advanced Shifts (backend /api/rfid-shifts).
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getRfidShifts,
  getRfidShift,
  openRfidShift,
  closeRfidShift,
  getShiftTransactions,
  submitCashup,
  getShiftCashups,
  getShiftSummary,
  type CashupPayload,
} from './rfidShifts.api';

// ─── Query Keys ─────────────────────────────────────────────────

export const rfidShiftKeys = {
  all: ['rfidShifts'] as const,
  lists: () => [...rfidShiftKeys.all, 'list'] as const,
  detail: (id: string) => [...rfidShiftKeys.all, 'detail', id] as const,
  transactions: (id: string) => [...rfidShiftKeys.all, 'transactions', id] as const,
  cashups: (id: string) => [...rfidShiftKeys.all, 'cashups', id] as const,
  summary: (id: string) => [...rfidShiftKeys.all, 'summary', id] as const,
} as const;

// ─── Queries ────────────────────────────────────────────────────

export function useRfidShifts(params?: { station_id?: string; status?: string }) {
  return useQuery({
    queryKey: [...rfidShiftKeys.lists(), params],
    queryFn: () => getRfidShifts(params),
  });
}

export function useRfidShift(id: string | undefined) {
  return useQuery({
    queryKey: rfidShiftKeys.detail(id ?? ''),
    queryFn: () => getRfidShift(id!),
    enabled: !!id,
  });
}

export function useShiftTransactions(id: string | undefined) {
  return useQuery({
    queryKey: rfidShiftKeys.transactions(id ?? ''),
    queryFn: () => getShiftTransactions(id!),
    enabled: !!id,
    refetchInterval: 30_000, // Auto-refresh every 30s for live data
  });
}

export function useShiftCashups(id: string | undefined) {
  return useQuery({
    queryKey: rfidShiftKeys.cashups(id ?? ''),
    queryFn: () => getShiftCashups(id!),
    enabled: !!id,
  });
}

export function useShiftSummary(id: string | undefined) {
  return useQuery({
    queryKey: rfidShiftKeys.summary(id ?? ''),
    queryFn: () => getShiftSummary(id!),
    enabled: !!id,
  });
}

// ─── Mutations ──────────────────────────────────────────────────

export function useOpenRfidShift() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { company_id: string; station_id: string }) => openRfidShift(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.lists() });
    },
  });
}

export function useCloseRfidShift() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => closeRfidShift(id),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.lists() });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.detail(id) });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.transactions(id) });
    },
  });
}

export function useSubmitCashup(shiftId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CashupPayload) => submitCashup(shiftId, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.cashups(shiftId) });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.summary(shiftId) });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.detail(shiftId) });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.lists() });
    },
  });
}
