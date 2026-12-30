import { useRfidTags } from '@/features/rfidTags/api/rfidTags.hooks';
import { identifySales } from '../model/saleAttendants';
import { getPtsLiveTransactions } from '@/features/reports/api/ptsLiveReports.api';
import { ApiError } from '@/lib/api/errors';
import type { PumpTotalDto } from './stationShifts.api';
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
  storedShiftSales,
  submitCashup,
  updateCashup,
  getShiftCashupView,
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

function controllerTime(date: Date) {
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,19);
}

export async function readSales(id:string, opened?:string): Promise<Awaited<ReturnType<typeof getShiftPtsSales>> & {liveReport:boolean;stored?:boolean}> {
  // Use one source per shift. Never add a controller report to the same saved sales.
  if(opened){
    try {
      const result=await getPtsLiveTransactions({from:controllerTime(new Date(opened)),to:controllerTime(new Date())});
      if(!result.success || !Array.isArray(result.transactions) || result.count!==result.transactions.length) throw Error('Incomplete pump report');
      if(!result.transactions.length){
        try{
          const saved=await storedShiftSales(id,opened);
          if(saved)return {...saved,liveReport:false,stored:true};
        }catch(error){
          if(error instanceof ApiError && error.statusCode===401)throw error;
          // The controller returned a valid empty report. Saved records are optional.
        }
      }
      const pumps=new Map<number,PumpTotalDto>();
      for(const t of result.transactions){
        if(![t.pump,t.amount,t.volume].every(v=>v!=null&&Number.isFinite(Number(v)))) throw Error('Invalid pump report');
        const pump=Number(t.pump);
        const row=pumps.get(pump)??{pump,txn_count:0,total_amount:0,total_volume:0};
        row.txn_count++;
        row.total_amount+=Number(t.amount);
        row.total_volume+=Number(t.volume);
        pumps.set(pump,row);
      }
      return {transactions:result.transactions,pump_totals:[...pumps.values()],liveReport:true};
    } catch(error) {
      if(error instanceof ApiError && error.statusCode===401) throw error;
    }
  } else {
    try {
      const saved=await storedShiftSales(id);
      if(saved) return {...saved,liveReport:false,stored:true};
    } catch(error) {
      if(error instanceof ApiError && error.statusCode===401) throw error;
    }
  }
  const sales=await getShiftPtsSales(id);
  if(!Array.isArray(sales?.transactions)) throw new Error('Missing shift transactions');
  return {...sales,liveReport:false};
}

export function useShiftPtsSales(shiftId: string | undefined, opened?:string) {
  const tags=useRfidTags();
  return useQuery({
    select:data=>({...data,transactions:identifySales(data.transactions,tags.data??[])}),
    queryKey: [...stationShiftKeys.ptsSales(shiftId ?? ''),opened],
    queryFn: () => readSales(shiftId!,opened),
    retry:false,
    enabled: !!shiftId,
    refetchInterval: 30_000, // Auto-refresh every 30s for live PTS data
  });
}

export function useShiftCashups(shiftId: string | undefined) {
  return useQuery({
    queryKey: stationShiftKeys.cashups(shiftId ?? ''),
    queryFn: () => getShiftCashupView(shiftId!),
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
      void qc.invalidateQueries({ queryKey: ['dashboard','summary'] });
    },
  });
}

export function useCloseShift() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => closeShift(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: stationShiftKeys.lists() });
      void qc.invalidateQueries({ queryKey: ['dashboard','summary'] });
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
