/**
 * RFID Advanced Shift API - calls /api/rfid-shifts on the backend.
 *
 * Simple lifecycle: Open → Transactions stream in → Close → Cash-up per attendant
 */

import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

// ─── DTOs ───────────────────────────────────────────────────────

export interface RfidShiftDto {
  id: string;
  company_id: string;
  station_id: string;
  start_datetime: string;
  end_datetime: string | null;
  status: 'open' | 'closed' | 'reconciled';
  created_by: string | null;
  created_at: string;
}

export interface ShiftTransaction {
  date_time: string;
  date_time_start: string;
  pump: number;
  nozzle: number;
  fuel_grade_id: number;
  fuel_grade: string;
  transaction_no: number;
  volume: number;
  amount: number;
  price: number;
  total_volume: number;
  total_amount: number;
  tc_volume: number;
  tag: string | null;
  attendant_id: string | null;
  attendant_name: string | null;
}

export interface AttendantGroup {
  attendant_id: string | null;
  attendant_name: string | null;
  tag: string | null;
  transactions: ShiftTransaction[];
  total_amount: number;
  total_volume: number;
  count: number;
}

export interface ShiftTransactionsResponse {
  shift_id: string;
  shift_status: string;
  from: string;
  to: string | null;
  transaction_count: number;
  attendants: AttendantGroup[];
  transactions: ShiftTransaction[];
}

export interface CashupRecord {
  id: string;
  shift_id: string;
  attendant_id: string | null;
  tag_number: string | null;
  attendant_name: string | null;
  pts_total: number;
  pts_volume: number;
  pts_count: number;
  declared_cash: number;
  declared_card: number;
  declared_mobile: number;
  declared_debtor: number;
  declared_total: number;
  variance: number;
  notes: string | null;
  created_at: string;
}

export interface ShiftSummaryResponse {
  shift: RfidShiftDto;
  cashups: CashupRecord[];
  totals: {
    pts_total: number;
    declared_total: number;
    variance: number;
    declared_cash: number;
    declared_card: number;
    declared_mobile: number;
    declared_debtor: number;
    attendants_cashed_up: number;
  };
}

export interface CashupPayload {
  attendant_id: string | null;
  tag_number: string | null;
  attendant_name: string | null;
  pts_total: number;
  pts_volume: number;
  pts_count: number;
  declared_cash: number;
  declared_card: number;
  declared_mobile: number;
  declared_debtor: number;
  notes?: string;
}

// ─── API Functions ──────────────────────────────────────────────

export async function getRfidShifts(params?: { station_id?: string; status?: string }) {
  return api.get<RfidShiftDto[]>(endpoints.rfidShifts.list, { params });
}

export async function getRfidShift(id: string) {
  return api.get<RfidShiftDto>(endpoints.rfidShifts.get(id));
}

export async function openRfidShift(body: { company_id: string; station_id: string }) {
  return api.post<RfidShiftDto>(endpoints.rfidShifts.open, body);
}

export async function closeRfidShift(id: string) {
  return api.post<RfidShiftDto>(endpoints.rfidShifts.close(id));
}

export async function getShiftTransactions(id: string) {
  return api.get<ShiftTransactionsResponse>(endpoints.rfidShifts.transactions(id));
}

export async function submitCashup(shiftId: string, payload: CashupPayload) {
  return api.post<CashupRecord>(endpoints.rfidShifts.cashup(shiftId), payload);
}

export async function getShiftCashups(id: string) {
  return api.get<CashupRecord[]>(endpoints.rfidShifts.cashups(id));
}

export async function getShiftSummary(id: string) {
  return api.get<ShiftSummaryResponse>(endpoints.rfidShifts.summary(id));
}
