/**
 * PTS Live Reports API - calls /api/reports/* on the backend.
 * These endpoints query the PTS controller directly and resolve
 * RFID tags to attendant names from the local rfid_tags table.
 */

import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

// ─── Types ──────────────────────────────────────────────────

export interface PtsLiveTransaction {
  date_time: string;
  date_time_start: string;
  pump: number;
  nozzle: number;
  fuel_grade_id: number;
  fuel_grade: string;
  transaction_no: number;
  user_id_pts: number;
  volume: number;
  amount: number;
  price: number;
  total_volume: number;
  total_amount: number;
  tc_volume: number;
  flow_rate: number;
  is_offline: boolean;
  is_paid: boolean;
  tag: string | null;
  attendant_id: string | null;
  attendant_name: string | null;
}

export interface PtsLiveTransactionsResponse {
  success: boolean;
  period: { from: string; to: string };
  count: number;
  transactions: PtsLiveTransaction[];
}

export interface AttendantGroup {
  attendant_name: string | null;
  attendant_id: string | null;
  tag: string | null;
  transaction_count: number;
  total_volume: number;
  total_amount: number;
  petrol: { volume: number; amount: number; count: number };
  diesel: { volume: number; amount: number; count: number };
  transactions: PtsLiveTransaction[];
}

export interface PtsByAttendantResponse {
  success: boolean;
  period: { from: string; to: string };
  total_transactions: number;
  attendant_count: number;
  attendants: AttendantGroup[];
}

export interface FuelGradeGroup {
  fuel_grade: string;
  fuel_grade_id: number;
  price: number;
  transaction_count: number;
  total_volume: number;
  total_amount: number;
  transactions: PtsLiveTransaction[];
}

export interface PtsByFuelGradeResponse {
  success: boolean;
  period: { from: string; to: string };
  total_transactions: number;
  grand_total_volume: number;
  grand_total_amount: number;
  fuel_grades: FuelGradeGroup[];
}

export interface PumpGroup {
  pump: number;
  transaction_count: number;
  total_volume: number;
  total_amount: number;
  petrol: { volume: number; amount: number; count: number };
  diesel: { volume: number; amount: number; count: number };
  attendants_seen: string[];
  transactions: PtsLiveTransaction[];
}

export interface PtsByPumpResponse {
  success: boolean;
  period: { from: string; to: string };
  total_transactions: number;
  grand_total_volume: number;
  grand_total_amount: number;
  pumps: PumpGroup[];
}

export interface SummaryFuelGrade {
  fuel_grade: string;
  price: number;
  count: number;
  volume: number;
  amount: number;
}

export interface SummaryPump {
  pump: number;
  count: number;
  volume: number;
  amount: number;
}

export interface SummaryAttendant {
  attendant_name: string | null;
  tag: string | null;
  count: number;
  volume: number;
  amount: number;
}

export interface PtsSummaryResponse {
  success: boolean;
  period: { from: string; to: string };
  totals: {
    transaction_count: number;
    total_volume: number;
    total_amount: number;
    total_discounts?: number | null;
    tagged_count: number;
    untagged_count: number;
  };
  by_fuel_grade: SummaryFuelGrade[];
  by_pump: SummaryPump[];
  by_attendant: SummaryAttendant[];
}

export interface PtsReportDateParams {
  from: string;
  to: string;
}

// ─── API Functions ──────────────────────────────────────────

export async function getPtsLiveTransactions(params: PtsReportDateParams): Promise<PtsLiveTransactionsResponse> {
  return api.get<PtsLiveTransactionsResponse>(endpoints.ptsLiveReports.transactions, {
    params: { from: params.from, to: params.to },
  });
}

export async function getPtsByAttendant(params: PtsReportDateParams): Promise<PtsByAttendantResponse> {
  return api.get<PtsByAttendantResponse>(endpoints.ptsLiveReports.byAttendant, {
    params: { from: params.from, to: params.to },
  });
}

export async function getPtsByFuelGrade(params: PtsReportDateParams): Promise<PtsByFuelGradeResponse> {
  return api.get<PtsByFuelGradeResponse>(endpoints.ptsLiveReports.byFuelGrade, {
    params: { from: params.from, to: params.to },
  });
}

export async function getPtsByPump(params: PtsReportDateParams): Promise<PtsByPumpResponse> {
  return api.get<PtsByPumpResponse>(endpoints.ptsLiveReports.byPump, {
    params: { from: params.from, to: params.to },
  });
}

export async function getPtsSummary(params: PtsReportDateParams): Promise<PtsSummaryResponse> {
  return api.get<PtsSummaryResponse>(endpoints.ptsLiveReports.summary, {
    params: { from: params.from, to: params.to },
  });
}
