import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getFuelGrades,
  getFuelGradePrices,
  setFuelGradePrices,
  getSchedules,
  setSchedules,
  getPriceLog,
  getPumps,
  lockPump,
  unlockPump,
  stopPump,
  suspendPump,
  resumePump,
  emergencyStopPump,
  emergencyStopAll,
} from './forecourt.api';
import type { FuelGrade, PriceSchedule } from './forecourt.types';

// ─── Query keys ─────────────────────────────────────
export const forecourtKeys = {
  fuelGrades: ['fuel-grades'] as const,
  fuelPrices: ['fuel-prices'] as const,
  schedules: ['price-schedules'] as const,
  priceLog: ['price-log'] as const,
  pumps: ['pts-pumps'] as const,
};

// ─── Queries ────────────────────────────────────────
export const useFuelGrades = () =>
  useQuery({ queryKey: forecourtKeys.fuelGrades, queryFn: getFuelGrades });

export const useFuelPrices = () =>
  useQuery({
    queryKey: forecourtKeys.fuelPrices,
    queryFn: getFuelGradePrices,
    refetchInterval: 30_000,
  });

export const useSchedules = () =>
  useQuery({ queryKey: forecourtKeys.schedules, queryFn: getSchedules });

export const usePriceLog = (limit = 50, enabled = true) =>
  useQuery({ queryKey: [...forecourtKeys.priceLog, limit], queryFn: () => getPriceLog(limit), enabled });

export const usePumps = () =>
  useQuery({
    queryKey: forecourtKeys.pumps,
    queryFn: getPumps,
    refetchInterval: 3_000,
  });

// ─── Mutations ──────────────────────────────────────
export const useSetFuelPrices = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fuelGrades: Pick<FuelGrade, 'Id' | 'Name' | 'Price'>[]) => setFuelGradePrices(fuelGrades),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: forecourtKeys.fuelPrices });
      qc.invalidateQueries({ queryKey: forecourtKeys.priceLog });
    },
  });
};

export const useSetSchedules = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (schedules: PriceSchedule[]) => setSchedules(schedules),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: forecourtKeys.schedules });
      qc.invalidateQueries({ queryKey: forecourtKeys.priceLog });
    },
  });
};

export const useLockPump = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: lockPump,
    onSuccess: () => qc.invalidateQueries({ queryKey: forecourtKeys.pumps }),
  });
};

export const useUnlockPump = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: unlockPump,
    onSuccess: () => qc.invalidateQueries({ queryKey: forecourtKeys.pumps }),
  });
};

export const useStopPump = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: stopPump,
    onSuccess: () => qc.invalidateQueries({ queryKey: forecourtKeys.pumps }),
  });
};

export const useSuspendPump = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: suspendPump,
    onSuccess: () => qc.invalidateQueries({ queryKey: forecourtKeys.pumps }),
  });
};

export const useResumePump = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: resumePump,
    onSuccess: () => qc.invalidateQueries({ queryKey: forecourtKeys.pumps }),
  });
};

export const useEmergencyStopPump = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: emergencyStopPump,
    onSuccess: () => qc.invalidateQueries({ queryKey: forecourtKeys.pumps }),
  });
};

export const useEmergencyStopAll = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: emergencyStopAll,
    onSuccess: () => qc.invalidateQueries({ queryKey: forecourtKeys.pumps }),
  });
};
