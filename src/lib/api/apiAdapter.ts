/**
 * API Adapter - provides the real API service for backend operations.
 *
 * Connects to the Node.js backend at localhost:3000/api.
 * All mock functionality has been removed - system runs on real data only.
 */

import type { User, LoginCredentials, AuthTokens } from '@/types/auth';
import type { Shift, ShiftCloseDeclaration, ShiftVerificationSummary } from '@/types/shifts';
import type { FuelTransaction, RawFuelTransaction, VerifiedFuelTransaction } from '@/types/fuel';
import type { Pump } from '@/types/pumps';
import type { Tank, TankReading, TankAlert, TankTrendPoint, PtsTankMeasurement, PtsTankDelivery } from '@/types/tanks';
import type { Attendant, AttendantRfidTag } from '@/types/attendants';
import type { PaginatedResponse } from '@/types/common';
import type {
  ShiftSummaryReport,
  DailySalesReport,
  AttendantPerformanceReport,
  PumpTotalsReport,
} from '@/types/reports';
import type {
  StartShiftRequestDto,
  EndShiftRequestDto,
  VerifyShiftRequestDto,
  VerifyShiftResponseDto,
  DashboardSummaryDto,
  ShiftListFiltersDto,
  ReportFiltersDto,
} from './dto';

// ─── API Service Interface ──────────────────────────────────

export interface IApiService {
  // Auth
  login(credentials: LoginCredentials): Promise<{ user: User; tokens: AuthTokens }>;
  logout(): Promise<void>;
  refreshToken(refreshToken: string): Promise<AuthTokens>;
  getCurrentUser(): Promise<User>;

  // Shifts
  getShifts(filters?: ShiftListFiltersDto): Promise<PaginatedResponse<Shift>>;
  getShift(id: string): Promise<Shift>;
  startShift(data: StartShiftRequestDto): Promise<{ shiftId: string }>;
  endShift(id: string, data: EndShiftRequestDto): Promise<void>;
  verifyShift(id: string, data: VerifyShiftRequestDto): Promise<VerifyShiftResponseDto>;
  getShiftRawTransactions(shiftId: string): Promise<RawFuelTransaction[]>;
  getShiftVerifiedTransactions(shiftId: string): Promise<VerifiedFuelTransaction[]>;
  getShiftDeclaration(shiftId: string): Promise<ShiftCloseDeclaration | null>;
  getShiftVerificationSummary(shiftId: string): Promise<ShiftVerificationSummary | null>;

  // Transactions (new /api/transactions endpoint)
  getTransactions(params?: {
    station_id?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ count: number; transactions: RawFuelTransaction[] }>;
  getTransactionsSummary(stationId?: string): Promise<{
    verifiedTotal: number;
    unverifiedTotal: number;
    totalCount: number;
    verifiedCount: number;
    unverifiedCount: number;
    currency: string;
  }>;
  getVerifiedTransactionsSummary(stationId?: string): Promise<{
    byPaymentType: Array<{
      paymentType: string;
      count: number;
      totalAmount: number;
      currency: string;
    }>;
    totalAmount: number;
    totalCount: number;
  }>;

  // Pumps
  getPumps(): Promise<Pump[]>;
  getPump(id: string): Promise<Pump>;
  getPumpTransactions(pumpId: string): Promise<FuelTransaction[]>;

  // Tanks
  getTanks(): Promise<Tank[]>;
  getTank(id: string): Promise<Tank>;
  getTankReadings(tankId: string): Promise<TankReading[]>;
  getTankTrend(tankId: string): Promise<TankTrendPoint[]>;
  getTankAlerts(): Promise<TankAlert[]>;
  /** Fetch time-series measurements for a tank from the PTS-2 report endpoint */
  getTankMeasurements(tankId: number, start: string, end: string): Promise<PtsTankMeasurement[]>;
  /** Fetch pre-computed deliveries from the PTS-2 delivery report endpoint (falls back to empty array if unavailable) */
  getTankDeliveries(tankId: number, start: string, end: string): Promise<PtsTankDelivery[]>;

  // Reports (ALWAYS use verified data)
  getShiftSummaryReport(filters: ReportFiltersDto): Promise<ShiftSummaryReport[]>;
  getDailySalesReport(filters: ReportFiltersDto): Promise<DailySalesReport[]>;
  getAttendantPerformanceReport(filters: ReportFiltersDto): Promise<AttendantPerformanceReport[]>;
  getPumpTotalsReport(filters: ReportFiltersDto): Promise<PumpTotalsReport[]>;

  // Dashboard
  getDashboardSummary(): Promise<DashboardSummaryDto>;
  getDashboardAlerts(): Promise<TankAlert[]>;
  getRecentUnverifiedShifts(): Promise<Shift[]>;

  // Settings - Attendants
  getAttendants(): Promise<Attendant[]>;
  getAttendant(id: string): Promise<Attendant>;
  createAttendant(data: Partial<Attendant>): Promise<Attendant>;
  updateAttendant(id: string, data: Partial<Attendant>): Promise<Attendant>;
  deleteAttendant(id: string): Promise<void>;
  getAttendantTags(): Promise<AttendantRfidTag[]>;
}

// ─── Factory ─────────────────────────────────────────────────

import { RealApiService } from './realApiService';

let _instance: IApiService | null = null;

export async function getApiService(): Promise<IApiService> {
  if (_instance) return _instance;

  _instance = new RealApiService();
  return _instance;
}

/**
 * Reset the cached instance (useful for testing or reconnecting).
 */
export function resetApiService(): void {
  _instance = null;
}
