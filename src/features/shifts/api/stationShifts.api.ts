/**
 * Station Shifts API - calls /api/shifts on the backend.
 *
 * Covers the full shift lifecycle:
 *   Open → Assign Attendants → Close (pull PTS) → Cash-up → Summary
 */

import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

// ─── DTOs ───────────────────────────────────────────────────────

export interface StationShiftDto {
  cashier?: string;
  id: string;
  company_id: string;
  station_id: string;
  start_datetime: string;
  end_datetime: string | null;
  status: 'open' | 'closed' | 'reconciled';
  created_by: string | null;
  created_at: string;
}

export interface ShiftAttendantDto {
  id: string;
  shift_id: string;
  attendant_id: string;
  pump_id: number;
  full_name: string;
  phone: string | null;
}

export interface ShiftPtsSaleDto {
  AttendantName?: string;
  PaymentMethod?: string;
  payment_method?: string;
  // Supports both local DB (lowercase) and external API (PascalCase) fields
  id?: string;
  shift_id?: string;
  pump?: number;
  nozzle?: number;
  transaction_no?: number;
  volume?: number;
  tc_volume?: number;
  price?: number;
  amount?: number;
  total_volume?: number;
  total_amount?: number;
  flow_rate?: number;
  tag?: string | null;
  date_time_start?: string;
  date_time?: string;
  fuel_grade?: string;
  attendant_id?: string | null;
  attendant_name?: string | null;
  // External API fields (PascalCase)
  Pump?: number;
  Nozzle?: number;
  Transaction?: number;
  Volume?: number;
  TCVolume?: number;
  Price?: number;
  Amount?: number;
  TotalVolume?: number;
  TotalAmount?: number;
  FlowRate?: number;
  Tag?: string;
  UserId?: number;
  DateTime?: string;
  DateTimeStart?: string;
  FuelGradeName?: string;
  FuelGradeId?: number;
  IsOffline?: boolean;
  IsPaid?: boolean;
}

export interface PumpTotalDto {
  pump: number;
  txn_count: number;
  total_amount: number;
  total_volume: number;
}

export interface CashupRecordDto {
  id: string;
  shift_id: string;
  pump_id: number;
  attendant_id: string | null;
  attendant_name: string | null;
  pts_total: number;
  declared_card: number;
  declared_mobile: number;
  declared_debtor: number;
  debtor_id: string | null;
  debtor_name: string | null;
  declared_cash: number;
  declared_total: number;
  variance: number;
  created_at: string;
}

export interface CashupTotalsDto {
  total_pts: number;
  total_card: number;
  total_mobile: number;
  total_debtor: number;
  total_cash: number;
  total_declared: number;
  total_variance: number;
}

export interface ShiftSummaryDto {
  success: boolean;
  shift: StationShiftDto;
  attendants: ShiftAttendantDto[];
  pts_totals_per_pump: PumpTotalDto[];
  cashup_per_pump: CashupRecordDto[];
  grand_totals: CashupTotalsDto;
}

export interface CashupSubmitPayload {
  pump_id: number;
  attendant_id?: string;
  declared_card?: number;
  declared_mobile?: number;
  declared_debtor?: number;
  debtor_id?: string;
  declared_cash?: number;
  /** Optional: detailed debtor transaction lines */
  debtor_transactions?: {
    debtor_id: string;
    pts_transaction_id: string;
    driver_name: string;
    vehicle_id?: string;
    amount: number;
    volume: number;
    fuel_grade: string;
    price_per_litre: number;
    transaction_time: string;
  }[];
}

export interface AttendantAssignment {
  attendant_id: string;
  pump_id: number;
}

// ─── API Functions ──────────────────────────────────────────────

export async function getStationShifts(params?: {
  station_id?: string;
  status?: 'open' | 'closed' | 'reconciled';
  limit?: number;
  offset?: number;
}): Promise<StationShiftDto[]> {
  const res = await api.get<{ success: boolean; count: number; shifts: StationShiftDto[] }>(
    endpoints.stationShifts.list,
    {
      params: {
        limit: params?.limit ?? 50,
        offset: params?.offset ?? 0,
        ...(params?.station_id && { station_id: params.station_id }),
        ...(params?.status && { status: params.status }),
      },
    },
  );
  return res.shifts ?? [];
}

export async function getStationShift(id: string): Promise<{
  shift: StationShiftDto;
  attendants: ShiftAttendantDto[];
}> {
  return api.get(endpoints.stationShifts.get(id));
}

export async function openShift(body: {
  company_id: string;
  station_id: string;
}): Promise<StationShiftDto> {
  const res = await api.post<{ success: boolean; shift: StationShiftDto }>(
    endpoints.stationShifts.open,
    body,
  );
  return res.shift;
}

export async function closeShift(id: string): Promise<{
  shift: StationShiftDto;
  pts_records_stored: number;
  message: string;
}> {
  return api.post(endpoints.stationShifts.close(id));
}

export async function assignAttendants(
  shiftId: string,
  assignments: AttendantAssignment[],
): Promise<ShiftAttendantDto[]> {
  const res = await api.post<{ success: boolean; count: number; assignments: ShiftAttendantDto[] }>(
    endpoints.stationShifts.assignAttendants(shiftId),
    { assignments },
  );
  return res.assignments ?? [];
}

export async function getShiftAttendants(shiftId: string): Promise<ShiftAttendantDto[]> {
  const res = await api.get<{ success: boolean; count: number; attendants: ShiftAttendantDto[] }>(
    endpoints.stationShifts.getAttendants(shiftId),
  );
  return res.attendants ?? [];
}

export async function storedShiftSales(id:string) {
  const data=await api.get<{success:boolean;count:number;shift:StationShiftDto;records:(ShiftPtsSaleDto & {fuel_grade_name?:string})[];pump_totals:PumpTotalDto[]}>(
    endpoints.stationShifts.get(id)+'/pts-sales-records',{signal:AbortSignal.timeout(10000)});
  if(!data.success || data.shift?.id!==id || !data.shift.end_datetime || !Array.isArray(data.records)
     || !data.records.length || data.count!==data.records.length || data.records.some(t=>t.shift_id!==id)) return;
  return {transactions:data.records.map(t=>({...t,fuel_grade:t.fuel_grade??t.fuel_grade_name})),pump_totals:data.pump_totals};
}

export async function getShiftPtsSales(
  shiftId: string,
  pumpId?: number,
): Promise<{ transactions: ShiftPtsSaleDto[]; pump_totals: PumpTotalDto[] }> {
  return api.get(endpoints.stationShifts.ptsSales(shiftId), {
    signal: AbortSignal.timeout(18000),
    params: pumpId !== undefined ? { pump_id: pumpId } : undefined,
  });
}

export async function submitCashup(
  shiftId: string,
  data: CashupSubmitPayload,
): Promise<{
  cashup: CashupRecordDto;
  summary: { pts_total: number; declared_total: number; variance: number; status: string };
}> {
  // Use enhanced endpoint when debtor transactions are provided
  if (data.debtor_transactions && data.debtor_transactions.length > 0) {
    return api.post(endpoints.stationShifts.enhancedCashup(shiftId), data);
  }
  return api.post(endpoints.stationShifts.submitCashup(shiftId), data);
}

export async function getShiftCashups(shiftId: string): Promise<{
  cashups: CashupRecordDto[];
  totals: CashupTotalsDto;
}> {
  return api.get(endpoints.stationShifts.getCashups(shiftId));
}

export async function updateCashup(
  shiftId: string,
  pumpId: number,
  data: Omit<CashupSubmitPayload, 'pump_id'>,
): Promise<{
  cashup: CashupRecordDto;
  summary: { pts_total: number; declared_total: number; variance: number; status: string };
}> {
  return api.put(endpoints.stationShifts.updateCashup(shiftId, pumpId), data);
}

export async function getShiftSummary(shiftId: string): Promise<ShiftSummaryDto> {
  return api.get(endpoints.stationShifts.summary(shiftId));
}
