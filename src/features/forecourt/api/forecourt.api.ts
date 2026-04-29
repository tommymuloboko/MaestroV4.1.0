import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type {
  FuelGradesResponse,
  SchedulesResponse,
  PriceLogResponse,
  FuelGrade,
  PriceSchedule,
  PumpStatus,
} from './forecourt.types';

type UnknownRecord = Record<string, unknown>;

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeFuelGrades(payload: unknown): FuelGrade[] {
  // Shape A: [{ Id, Name, Price, ExpansionCoefficient }]
  if (Array.isArray(payload)) {
    return payload
      .map((item) => {
        const row = item as UnknownRecord;
        const id = toNumber(row.Id);
        if (!id) return null;
        return {
          Id: id,
          Name: String(row.Name ?? `Grade ${id}`),
          Price: toNumber(row.Price),
          ExpansionCoefficient:
            row.ExpansionCoefficient === undefined
              ? undefined
              : toNumber(row.ExpansionCoefficient),
        } satisfies FuelGrade;
      })
      .filter(Boolean) as FuelGrade[];
  }

  // Shape B: { FuelGradesPrices: [{ FuelGradeId, Price }] }
  const obj = payload as UnknownRecord;
  if (obj && Array.isArray(obj.FuelGradesPrices)) {
    return (obj.FuelGradesPrices as unknown[])
      .map((item) => {
        const row = item as UnknownRecord;
        const id = toNumber(row.FuelGradeId);
        if (!id) return null;
        return {
          Id: id,
          Name: `Grade ${id}`,
          Price: toNumber(row.Price),
        } satisfies FuelGrade;
      })
      .filter(Boolean) as FuelGrade[];
  }

  return [];
}

function normalizeSchedules(payload: unknown) {
  if (Array.isArray(payload)) return payload;
  const obj = payload as UnknownRecord;
  if (obj && Array.isArray(obj.PriceSchedules)) return obj.PriceSchedules;
  return [];
}

// ─── Fuel Grades & Prices ───────────────────────────

/** Get fuel grades configuration (names, prices, expansion coefficients) */
export const getFuelGrades = () =>
  api.get<FuelGradesResponse>(endpoints.fuelGrades.list).then((res) => ({
    ...res,
    fuel_grades: normalizeFuelGrades((res as unknown as UnknownRecord).fuel_grades),
  }));

/** Get current fuel grade prices only */
export const getFuelGradePrices = () =>
  api.get<FuelGradesResponse>(endpoints.fuelGrades.prices).then((res) => ({
    ...res,
    fuel_grades: normalizeFuelGrades((res as unknown as UnknownRecord).fuel_grades),
  }));

/** Set fuel grade prices immediately */
export const setFuelGradePrices = (fuelGrades: Pick<FuelGrade, 'Id' | 'Name' | 'Price'>[]) =>
  api.put<{ success: boolean; message: string }>(endpoints.fuelGrades.setPrices, {
    // Backward-compatible API payload consumed by existing backend route.
    fuel_grades: fuelGrades,
    // Protocol-aligned payload for SetFuelGradesPrices.
    FuelGradesPrices: fuelGrades.map((fg) => ({ FuelGradeId: fg.Id, Price: fg.Price })),
  });

// ─── Price Scheduler ────────────────────────────────

/** Get price scheduler configuration */
export const getSchedules = () =>
  api.get<SchedulesResponse>(endpoints.fuelGrades.schedules).then((res) => ({
    ...res,
    schedules: normalizeSchedules((res as unknown as UnknownRecord).schedules) as SchedulesResponse['schedules'],
  }));

/** Set / update price schedules */
export const setSchedules = (schedules: PriceSchedule[]) =>
  api.put<{ success: boolean; message: string }>(endpoints.fuelGrades.setSchedules, { schedules });

// ─── Price Change Log ───────────────────────────────

/** Get audit log of past price changes */
export const getPriceLog = (limit = 50, fuelGradeId?: number) =>
  api.get<PriceLogResponse>(endpoints.fuelGrades.priceLog, {
    params: { limit, ...(fuelGradeId ? { fuel_grade_id: fuelGradeId } : {}) },
  });

// ─── Pump Control ───────────────────────────────────

/** Get all pumps status */
export const getPumps = () =>
  api.get<{ success: boolean; data: PumpStatus[] }>(endpoints.ptsControl.pumps);

/** Lock a single pump */
export const lockPump = (pump: number) =>
  api.post<{ success: boolean }>(endpoints.ptsControl.lockPump(pump));

/** Unlock a single pump */
export const unlockPump = (pump: number) =>
  api.post<{ success: boolean }>(endpoints.ptsControl.unlockPump(pump));

/** Stop a single pump */
export const stopPump = (pump: number) =>
  api.post<{ success: boolean }>(endpoints.ptsControl.stopPump(pump));

/** Suspend (pause) a pump filling */
export const suspendPump = (pump: number) =>
  api.post<{ success: boolean }>(endpoints.ptsControl.suspendPump(pump));

/** Resume a suspended pump */
export const resumePump = (pump: number) =>
  api.post<{ success: boolean }>(endpoints.ptsControl.resumePump(pump));

/** Emergency stop a single pump */
export const emergencyStopPump = (pump: number) =>
  api.post<{ success: boolean }>(endpoints.ptsControl.emergencyStop(pump));

/** Emergency stop ALL pumps */
export const emergencyStopAll = () =>
  api.post<{ success: boolean; message: string }>(endpoints.ptsControl.emergencyStopAll);
