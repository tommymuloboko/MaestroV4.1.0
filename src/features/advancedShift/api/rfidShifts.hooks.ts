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
import { demoStore } from './rfidShifts.mock';
import { useDataSource } from '@/context/DataSourceContext';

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
  const { useSimulator } = useDataSource();
  return useQuery({
    queryKey: [...rfidShiftKeys.lists(), params, useSimulator],
    queryFn: () => useSimulator ? Promise.resolve(demoStore.getShifts(params)) : getRfidShifts(params),
  });
}

export function useRfidShift(id: string | undefined) {
  const { useSimulator } = useDataSource();
  return useQuery({
    queryKey: [...rfidShiftKeys.detail(id ?? ''), useSimulator],
    queryFn: () => {
      if (useSimulator) {
        const s = demoStore.getShift(id!);
        if (!s) throw new Error('Shift not found');
        return Promise.resolve(s);
      }
      return getRfidShift(id!);
    },
    enabled: !!id,
  });
}

export function useShiftTransactions(id: string | undefined) {
  const { useSimulator } = useDataSource();
  return useQuery({
    queryKey: [...rfidShiftKeys.transactions(id ?? ''), useSimulator],
    queryFn: () => {
      if (useSimulator) {
        return Promise.resolve(demoStore.transactions[id!] ?? {
          shift_id: id!, shift_status: 'open', from: '', to: null,
          transaction_count: 0, attendants: [], transactions: [],
        });
      }
      return getShiftTransactions(id!);
    },
    enabled: !!id,
    refetchInterval: useSimulator ? false : 30_000,
  });
}

export function useShiftCashups(id: string | undefined) {
  const { useSimulator } = useDataSource();
  return useQuery({
    queryKey: [...rfidShiftKeys.cashups(id ?? ''), useSimulator],
    queryFn: () => useSimulator
      ? Promise.resolve(demoStore.cashups[id!] ?? [])
      : getShiftCashups(id!),
    enabled: !!id,
  });
}

export function useShiftSummary(id: string | undefined) {
  const { useSimulator } = useDataSource();
  return useQuery({
    queryKey: [...rfidShiftKeys.summary(id ?? ''), useSimulator],
    queryFn: () => useSimulator
      ? Promise.resolve(demoStore.getSummary(id!))
      : getShiftSummary(id!),
    enabled: !!id,
  });
}

// ─── Mutations ──────────────────────────────────────────────────

export function useOpenRfidShift() {
  const qc = useQueryClient();
  const { useSimulator } = useDataSource();
  return useMutation({
    mutationFn: (body: { company_id: string; station_id: string }) =>
      useSimulator ? Promise.resolve(demoStore.openShift(body)) : openRfidShift(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.lists() });
    },
  });
}

export function useCloseRfidShift() {
  const qc = useQueryClient();
  const { useSimulator } = useDataSource();
  return useMutation({
    mutationFn: (id: string) =>
      useSimulator ? Promise.resolve(demoStore.closeShift(id)) : closeRfidShift(id),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.lists() });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.detail(id) });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.transactions(id) });
    },
  });
}

export function useSubmitCashup(shiftId: string) {
  const qc = useQueryClient();
  const { useSimulator } = useDataSource();
  return useMutation({
    mutationFn: (payload: CashupPayload) =>
      useSimulator ? Promise.resolve(demoStore.addCashup(shiftId, payload)) : submitCashup(shiftId, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.cashups(shiftId) });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.summary(shiftId) });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.detail(shiftId) });
      void qc.invalidateQueries({ queryKey: rfidShiftKeys.lists() });
    },
  });
}
