/**
 * Real API Service — calls the cloud backend API.
 *
 * Uses the shared `api` client (fetch wrapper with auth headers).
 */

import type { IApiService } from './apiAdapter';
import type { User, LoginCredentials, AuthTokens } from '@/types/auth';
import type { Shift, ShiftCloseDeclaration, ShiftVerificationSummary } from '@/types/shifts';
import type {
  FuelTransaction,
  RawFuelTransaction,
  VerifiedFuelTransaction,
} from '@/types/fuel';
import type { Pump } from '@/types/pumps';
import type { Tank, TankReading, TankAlert, TankTrendPoint, TankStatus, PtsTankMeasurement, PtsTankDelivery } from '@/types/tanks';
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
  LoginResponseDto,
  TransactionsResponseDto,
  TransactionDto,
  TransactionsSummaryDto,
  VerifiedSummaryDto,
  AttendantsResponseDto,
  AttendantResponseDto,
  CreateAttendantRequestDto,
} from './dto';

import { api } from './client';
import { endpoints } from './endpoints';
import { getStoredStationId, getStoredUser } from '@/lib/storage/secureStore';

// ─── PTS2 tank normalizer ─────────────────────────────────────
//
// The GET /pts/tanks endpoint returns PTS2 ProbeMeasurements verbatim:
//   { tank, Probe, Status, ProductVolume, ProductVolumeFloat,
//     ProductUllage, ProductUllageFloat, ProductHeight,
//     TankFillingPercentage, Temperature, WaterVolume, WaterHeight,
//     FuelGradeName, FuelGradeId, InTankDeliveryDetected, lastUpdate }
//
// The frontend Tank type uses camelCase and includes derived fields
// (capacity, currentLevel, status enum, thresholds). Offline probes
// return only the minimal subset — most fields are absent.
export function normalizePtsTank(raw: unknown): Tank | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;

  const tankNum = Number(d.tank ?? d.Probe);
  if (!Number.isFinite(tankNum)) return null;

  const num = (v: unknown, fallback = 0): number => {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const currentVolume = num(d.ProductVolumeFloat ?? d.ProductVolume);
  const ullage = num(d.ProductUllageFloat ?? d.ProductUllage);
  // PTS2 doesn't send capacity on the live endpoint — derive from volume + ullage
  const capacity = currentVolume + ullage;
  const currentLevel = num(
    d.TankFillingPercentage,
    capacity > 0 ? (currentVolume / capacity) * 100 : 0,
  );
  const waterHeight = num(d.WaterHeight);
  const waterVolume = num(d.WaterVolume);

  const statusStr = String(d.Status ?? '').toLowerCase();
  let status: TankStatus = 'normal';
  if (statusStr === 'offline' || statusStr === '') {
    status = 'offline';
  } else if (currentLevel >= 98) {
    status = 'overfill';
  } else if (waterHeight > 0 || waterVolume > 0) {
    status = 'water_detected';
  } else if (currentLevel < 10) {
    status = 'critical';
  } else if (currentLevel < 20) {
    status = 'low';
  }

  const fuelName = typeof d.FuelGradeName === 'string' ? d.FuelGradeName : 'Unknown';

  return {
    id: String(tankNum),
    number: tankNum,
    name: `Tank ${tankNum}`,
    fuelType: fuelName,
    fuelTypeId: fuelName.toLowerCase(),
    capacity,
    currentVolume,
    currentLevel,
    ullage,
    temperature: num(d.Temperature),
    productHeight: num(d.ProductHeight),
    waterHeight,
    status,
    lowThreshold: 20,
    criticalThreshold: 10,
    highThreshold: 95,
    lastUpdated: (d.lastUpdate as string) || (d.DateTime as string) || new Date().toISOString(),
    atgSource: 'PTS2',
    deliveries: [],
    alarms: d.InTankDeliveryDetected
      ? [{ type: 'delivery', message: 'In-tank delivery detected', time: new Date().toISOString() }]
      : [],
  };
}

// ─── Helper to parse expiresIn string ─────────────────────────

function parseExpiresIn(expiresIn: string): number {
  const match = expiresIn?.match(/^(\d+)([hmd])$/);
  if (!match) return 24 * 60 * 60 * 1000; // Default 24h

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    case 'm': return value * 60 * 1000;
    default: return 24 * 60 * 60 * 1000;
  }
}

// ─── Real API Service ────────────────────────────────────────


export class RealApiService implements IApiService {
  // ── Auth ───────────────────────────────────────────────────

  async login(credentials: LoginCredentials): Promise<{ user: User; tokens: AuthTokens }> {
    const res = await api.post<LoginResponseDto>(endpoints.auth.login, credentials, {
      skipAuthRedirect: true, // Don't redirect on 401 for login failures
    });

    if (!res.success || !res.token || !res.user) {
      throw new Error('Invalid response from server');
    }

    // Map backend user to frontend User type
    const user: User = {
      id: res.user.id,
      username: res.user.username,
      name: res.user.full_name || res.user.username,
      email: res.user.email,
      role: res.user.roles?.[0] || 'user',
      companyId: res.user.company_id,
      stationId: res.user.station_id,
    };

    // Build tokens with calculated expiry
    const tokens: AuthTokens = {
      accessToken: res.token,
      refreshToken: res.token, // Backend uses single token
      expiresAt: Date.now() + parseExpiresIn(res.expiresIn),
    };

    return { user, tokens };
  }

  async logout(): Promise<void> {
    try {
      // skipAuthRedirect: true — a 401 here (expired token) must not trigger
      // window.location navigation, since the app is already logging out
      await api.post(endpoints.auth.logout, undefined, { skipAuthRedirect: true });
    } catch {
      // Ignore logout errors - we're clearing local state anyway
    }
  }

  async refreshToken(refreshToken: string): Promise<AuthTokens> {
    return api.post<AuthTokens>(endpoints.auth.refresh, { refreshToken });
  }

  async getCurrentUser(): Promise<User> {
    return api.get<User>(endpoints.auth.me);
  }

  // ── Shifts ─────────────────────────────────────────────────

  async getShifts(filters?: ShiftListFiltersDto): Promise<PaginatedResponse<Shift>> {
    // Get current user's stationId from stored user
    const user = getStoredUser();
    const stationId = user?.stationId || getStoredStationId();
    const page = filters?.page ?? 1;
    const pageSize = filters?.pageSize ?? 50;

    if (!stationId) {
      console.warn('[API] No stationId available, returning empty shifts');
      return { data: [], total: 0, page, pageSize, totalPages: 0 };
    }

    // Backend response format: { success, count, shifts: [...] }
    interface ShiftResponseDto {
      success: boolean;
      count: number;
      shifts: Array<{
        id: string;
        company_id: string;
        station_id: string;
        attendant_id: string;
        tag_number: string | null;
        started_at: string;
        ended_at: string | null;
        is_open: boolean;
        is_ended: boolean;
        is_pending_verification: boolean;
        is_verified: boolean;
        is_disputed: boolean;
        created_at: string;
        attendant_no?: string;
        attendant_name?: string;
      }>;
    }

    const res = await api.get<ShiftResponseDto>(endpoints.shifts.listByStation(stationId), {
      params: {
        limit: pageSize,
        offset: (page - 1) * pageSize,
        ...(filters?.attendantId && { attendant_id: filters.attendantId }),
        ...(filters?.startDate && { from: filters.startDate }),
        ...(filters?.endDate && { to: filters.endDate }),
      },
    });

    // Map snake_case to camelCase
    const shifts: Shift[] = (res.shifts || []).map((s) => ({
      id: s.id,
      companyId: s.company_id,
      stationId: s.station_id,
      attendantId: s.attendant_id,
      tagNumber: s.tag_number || '',
      pumpIds: [],
      startTime: s.started_at,
      endTime: s.ended_at || undefined,
      status: s.is_verified ? 'verified' : s.is_ended ? 'ended' : 'active',
      isOpen: s.is_open,
      isEnded: s.is_ended,
      isPendingVerification: s.is_pending_verification,
      isVerified: s.is_verified,
      isDisputed: s.is_disputed,
      openedByUserId: '',
      createdAt: s.created_at,
      updatedAt: s.created_at,
      openingReadings: [],
      transactions: [],
      payments: [],
      attendant: s.attendant_name ? {
        id: s.attendant_id,
        companyId: s.company_id,
        stationId: s.station_id,
        employeeId: '',
        attendantNo: s.attendant_no || '',
        name: s.attendant_name,
        employeeCode: s.attendant_no || '',
        isActive: true,
        createdAt: s.created_at,
        updatedAt: s.created_at,
      } : undefined,
    }));

    return {
      data: shifts,
      total: res.count || shifts.length,
      page,
      pageSize,
      totalPages: Math.ceil((res.count || 0) / pageSize),
    };
  }

  async getShift(id: string): Promise<Shift> {
    return api.get<Shift>(endpoints.shifts.get(id));
  }

  async startShift(data: StartShiftRequestDto): Promise<{ shiftId: string }> {
    return api.post<{ shiftId: string }>(endpoints.shifts.open, data);
  }

  async endShift(id: string, data: EndShiftRequestDto): Promise<void> {
    await api.post(endpoints.shifts.end(id), data);
  }

  async verifyShift(id: string, data: VerifyShiftRequestDto): Promise<VerifyShiftResponseDto> {
    return api.post<VerifyShiftResponseDto>(endpoints.shifts.verify(id), data);
  }

  async getShiftRawTransactions(shiftId: string): Promise<RawFuelTransaction[]> {
    const res = await api.get<{ data: RawFuelTransaction[] }>(endpoints.shifts.get(shiftId));
    return res.data;
  }

  async getShiftVerifiedTransactions(shiftId: string): Promise<VerifiedFuelTransaction[]> {
    const res = await api.get<{ data: VerifiedFuelTransaction[] }>(endpoints.shifts.get(shiftId));
    return res.data;
  }

  async getShiftDeclaration(shiftId: string): Promise<ShiftCloseDeclaration | null> {
    try {
      return await api.get<ShiftCloseDeclaration>(endpoints.shifts.closeDeclaration(shiftId));
    } catch {
      return null;
    }
  }

  async getShiftVerificationSummary(shiftId: string): Promise<ShiftVerificationSummary | null> {
    try {
      return await api.get<ShiftVerificationSummary>(endpoints.shifts.verification(shiftId));
    } catch {
      return null;
    }
  }

  // ── Pumps ──────────────────────────────────────────────────

  async getPumps(): Promise<Pump[]> {
    const res = await api.get<unknown>(endpoints.pumps.list);

    // Extract the data array from { success, data: [...] } wrapper
    const raw: unknown[] = Array.isArray(res)
      ? res
      : (res as { data?: unknown[] })?.data ?? [];

    // Backend returns nested format: { pump, Id, Type: "PumpIdleStatus", Data: { Pump, NozzlePrices, ... } }
    return raw
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const p = item as Record<string, unknown>;

        // Detect nested format: has Type + Data
        const hasNestedData = typeof p.Type === 'string' && p.Data && typeof p.Data === 'object';
        const d = hasNestedData ? (p.Data as Record<string, unknown>) : p;

        // Extract pump number
        const rawNum = d.Pump ?? p.pump ?? p.Id ?? d.pump ?? d.number ?? d.pumpNumber;
        const num = typeof rawNum === 'number' ? rawNum : Number(rawNum);
        if (!num && num !== 0) return null;

        // Resolve status from Type field (nested) or _resolvedStatus/State/status (flat)
        let status: Pump['status'] = 'offline';
        const typeStr = (p.Type ?? '') as string;
        const resolvedStr = (p._resolvedStatus ?? d._resolvedStatus ?? d.State ?? d.status ?? '') as string;

        if (typeStr) {
          const t = typeStr.toLowerCase();
          if (t.includes('idle')) status = 'idle';
          else if (t.includes('filling') || t.includes('fueling') || t.includes('dispensing')) status = 'fueling';
          else if (t.includes('authorized') || t.includes('calling')) status = 'authorized';
          else if (t.includes('offline') || t.includes('finished') || t.includes('closed')) status = 'offline';
          else if (t.includes('error') || t.includes('fault')) status = 'error';
          else status = 'idle';
        } else if (typeof resolvedStr === 'string' && resolvedStr) {
          const t = resolvedStr.toLowerCase();
          if (t === 'idle') status = 'idle';
          else if (t === 'filling' || t.includes('fueling') || t.includes('dispensing')) status = 'fueling';
          else if (t === 'authorized' || t.includes('calling')) status = 'authorized';
          else if (t === 'finished' || t.includes('offline') || t.includes('closed')) status = 'offline';
          else if (t.includes('error') || t.includes('fault')) status = 'error';
          else status = 'idle';
        }

        // Build nozzles from NozzlePrices
        const nozzles: Pump['nozzles'] = [];
        const prices = Array.isArray(d.NozzlePrices) ? d.NozzlePrices as number[] : [];
        for (let i = 0; i < prices.length; i++) {
          if (prices[i] > 0) {
            const nozzleNum = i + 1;
            const isLast = nozzleNum === (d.LastNozzle as number ?? 0);
            nozzles.push({
              id: `P${num}-N${nozzleNum}`,
              number: nozzleNum,
              fuelType: isLast ? ((d.LastFuelGradeName as string) || 'Fuel') : `Grade ${nozzleNum}`,
              fuelTypeId: isLast ? String(d.LastFuelGradeId ?? nozzleNum) : String(nozzleNum),
              totalizer: isLast ? ((d.LastTotalVolume as number) ?? 0) : 0,
            });
          }
        }
        if (nozzles.length === 0 && typeof d.FuelGradeName === 'string') {
          nozzles.push({
            id: `P${num}-N${(d.Nozzle as number) ?? 1}`,
            number: (d.Nozzle as number) ?? 1,
            fuelType: d.FuelGradeName,
            fuelTypeId: String(d.FuelGradeId ?? 1),
            totalizer: 0,
          });
        }

        const result: Pump = {
          id: String(p.id ?? num),
          number: num,
          name: typeof d.name === 'string' ? d.name : `Pump ${num}`,
          status,
          nozzles,
          lastUpdated: (p.lastUpdate ?? d.LastDateTime ?? new Date().toISOString()) as string,
        };

        // Attach transaction data
        if (status === 'fueling' && typeof d.Volume === 'number') {
          result.currentTransaction = {
            volume: d.Volume as number,
            amount: (d.Amount as number) ?? 0,
            fuelType: (d.FuelGradeName as string) || 'Unknown',
            startTime: (d.DateTimeStart as string) || new Date().toISOString(),
          };
        } else if (typeof d.LastVolume === 'number' && (d.LastVolume as number) > 0) {
          result.currentTransaction = {
            volume: d.LastVolume as number,
            amount: (d.LastAmount as number) ?? 0,
            fuelType: (d.LastFuelGradeName as string) || 'Unknown',
            startTime: (d.LastDateTimeStart as string) || new Date().toISOString(),
          };
        }

        return result;
      })
      .filter((p): p is Pump => p !== null);
  }

  async getPump(id: string): Promise<Pump> {
    return api.get<Pump>(endpoints.pumps.get(id));
  }

  async getPumpTransactions(pumpId: string): Promise<FuelTransaction[]> {
    return api.get<FuelTransaction[]>(endpoints.pumps.transactions(pumpId));
  }

  // ── Tanks ──────────────────────────────────────────────────

  async getTanks(): Promise<Tank[]> {
    const res = await api.get<unknown>(endpoints.tanks.list);
    const raw: unknown[] = Array.isArray(res)
      ? res
      : (res as { data?: unknown[] })?.data ?? [];
    return raw
      .map((entry) => normalizePtsTank(entry))
      .filter((t): t is Tank => t !== null);
  }

  async getTank(id: string): Promise<Tank> {
    const res = await api.get<unknown>(endpoints.tanks.get(id));
    // The PTS single-tank endpoint returns the same raw shape as the list
    // endpoint, so we must normalize it the same way.
    const normalized = normalizePtsTank(res);
    if (normalized) return normalized;
    // Fallback: if already normalized (e.g. mock service), return as-is
    return res as Tank;
  }

  async getTankReadings(tankId: string): Promise<TankReading[]> {
    return api.get<TankReading[]>(endpoints.tanks.readings(tankId));
  }

  async getTankTrend(tankId: string): Promise<TankTrendPoint[]> {
    return api.get<TankTrendPoint[]>(endpoints.tanks.history(tankId));
  }

  async getTankAlerts(): Promise<TankAlert[]> {
    const payload = await api.get<TankAlert[] | { data?: TankAlert[] }>(endpoints.tanks.alerts);

    if (Array.isArray(payload)) {
      return payload;
    }

    if (payload && typeof payload === 'object' && Array.isArray(payload.data)) {
      return payload.data;
    }

    return [];
  }

  // ── PTS-2 Tank Report Endpoints ────────────────────────────

  async getTankMeasurements(tankId: number, start: string, end: string): Promise<PtsTankMeasurement[]> {
    const res = await api.get<{ data?: PtsTankMeasurement[] } | PtsTankMeasurement[]>(
      endpoints.ptsReports.tankMeasurements,
      { params: { tank: tankId, start, end } },
    );
    const rows: PtsTankMeasurement[] = Array.isArray(res)
      ? res
      : (res as { data?: PtsTankMeasurement[] }).data ?? [];
    // Ensure Tank field is populated (some builds omit it)
    return rows.map((m) => ({ ...m, Tank: m.Tank ?? tankId }));
  }

  async getTankDeliveries(tankId: number, start: string, end: string): Promise<PtsTankDelivery[]> {
    try {
      const res = await api.get<{ data?: PtsTankDelivery[] } | PtsTankDelivery[]>(
        endpoints.ptsReports.tankDeliveries,
        { params: { tank: tankId, start, end } },
      );
      return Array.isArray(res) ? res : (res as { data?: PtsTankDelivery[] }).data ?? [];
    } catch {
      // Endpoint may not exist on older backends — caller falls back to measurement scan
      return [];
    }
  }

  // ── Reports (derived from shifts + transactions endpoints) ──

  async getShiftSummaryReport(filters: ReportFiltersDto): Promise<ShiftSummaryReport[]> {
    const user = getStoredUser();
    const stationId = user?.stationId || getStoredStationId();
    if (!stationId) return [];

    interface ShiftDto {
      id: string;
      attendant_name?: string;
      attendant_no?: string;
      started_at: string;
      ended_at: string | null;
      is_open: boolean;
      is_ended: boolean;
      is_verified: boolean;
      is_pending_verification: boolean;
      is_disputed: boolean;
    }

    interface ShiftSummaryResponseDto {
      grand_totals: {
        pts_grand_total: string;
        grand_variance: string;
      };
      pts_totals_per_pump: Array<{
        txn_count: string;
        total_volume: string;
      }>;
    }

    const res = await api.get<{ shifts: ShiftDto[] }>(
      endpoints.shifts.listByStation(stationId),
      {
        params: {
          limit: 200,
          offset: 0,
          ...(filters.startDate && { from: filters.startDate }),
          ...(filters.endDate && { to: filters.endDate }),
          ...(filters.attendantId && { attendant_id: filters.attendantId }),
        },
      }
    );

    const shifts = res.shifts || [];

    // Fetch per-shift summaries for ended/closed shifts to get real totals
    const endedShifts = shifts.filter((s) => !s.is_open);
    const summaryResults = await Promise.allSettled(
      endedShifts.map((s) =>
        api.get<ShiftSummaryResponseDto>(endpoints.stationShifts.summary(s.id))
      )
    );

    const summaryMap = new Map<string, { totalSales: number; totalVolume: number; transactionCount: number; variance: number }>();
    endedShifts.forEach((s, idx) => {
      const result = summaryResults[idx];
      if (result.status === 'fulfilled') {
        const gt = result.value.grand_totals;
        const pts = result.value.pts_totals_per_pump || [];
        summaryMap.set(s.id, {
          totalSales: parseFloat(gt.pts_grand_total) || 0,
          totalVolume: pts.reduce((sum, p) => sum + (parseFloat(p.total_volume) || 0), 0),
          transactionCount: pts.reduce((sum, p) => sum + (parseInt(p.txn_count) || 0), 0),
          variance: parseFloat(gt.grand_variance) || 0,
        });
      }
    });

    return shifts.map((s) => {
      const stats = summaryMap.get(s.id);
      const status = s.is_verified
        ? 'verified'
        : s.is_disputed
          ? 'disputed'
          : s.is_pending_verification
            ? 'pending'
            : s.is_ended
              ? 'ended'
              : 'active';

      return {
        shiftId: s.id,
        attendantName: s.attendant_name || s.attendant_no || 'Unknown',
        startTime: s.started_at,
        endTime: s.ended_at || '',
        totalSales: stats?.totalSales ?? 0,
        totalVolume: stats?.totalVolume ?? 0,
        transactionCount: stats?.transactionCount ?? 0,
        variance: stats?.variance ?? 0,
        status,
      };
    });
  }

  async getDailySalesReport(filters: ReportFiltersDto): Promise<DailySalesReport[]> {
    const user = getStoredUser();
    const stationId = user?.stationId || getStoredStationId();

    const res = await api.get<TransactionsResponseDto>(endpoints.transactions.list, {
      params: {
        station_id: stationId,
        limit: 1000,
        offset: 0,
      },
    });

    const txs = res.transactions || [];

    // Filter by date range
    const filtered = txs.filter((t) => {
      const txDate = new Date(t.time || t.created_at);
      if (filters.startDate && txDate < new Date(filters.startDate)) return false;
      if (filters.endDate && txDate > new Date(filters.endDate)) return false;
      return true;
    });

    // Group by date (YYYY-MM-DD)
    const byDate = new Map<string, TransactionDto[]>();
    for (const tx of filtered) {
      const dateKey = (tx.time || tx.created_at).substring(0, 10);
      const group = byDate.get(dateKey) || [];
      group.push(tx);
      byDate.set(dateKey, group);
    }

    const result: DailySalesReport[] = [];
    for (const [date, dateTxs] of byDate.entries()) {
      let totalSales = 0;
      let cash = 0;
      let card = 0;
      let mobile = 0;

      for (const tx of dateTxs) {
        const amt = parseFloat(tx.amount) || 0;
        totalSales += amt;
        // Transactions don't have payment_type field, so count all as cash for now
        cash += amt;
      }

      result.push({
        date,
        totalSales,
        totalVolume: 0,
        transactionCount: dateTxs.length,
        byPaymentType: { cash, card, mobile },
        byFuelType: {},
      });
    }

    return result.sort((a, b) => a.date.localeCompare(b.date));
  }

  async getAttendantPerformanceReport(filters: ReportFiltersDto): Promise<AttendantPerformanceReport[]> {
    const user = getStoredUser();
    const stationId = user?.stationId || getStoredStationId();
    if (!stationId) return [];

    interface ShiftDto {
      id: string;
      attendant_id: string;
      attendant_name?: string;
      attendant_no?: string;
      started_at: string;
      ended_at: string | null;
      is_open: boolean;
      is_verified: boolean;
    }

    interface ShiftSummaryResponseDto {
      grand_totals: {
        pts_grand_total: string;
        grand_variance: string;
      };
      pts_totals_per_pump: Array<{
        txn_count: string;
        total_volume: string;
      }>;
    }

    const res = await api.get<{ shifts: ShiftDto[] }>(
      endpoints.shifts.listByStation(stationId),
      {
        params: {
          limit: 200,
          offset: 0,
          ...(filters.startDate && { from: filters.startDate }),
          ...(filters.endDate && { to: filters.endDate }),
        },
      }
    );

    const shifts = res.shifts || [];

    // Fetch per-shift summaries for ended shifts to get real totals
    const endedShifts = shifts.filter((s) => !s.is_open);
    const summaryResults = await Promise.allSettled(
      endedShifts.map((s) =>
        api.get<ShiftSummaryResponseDto>(endpoints.stationShifts.summary(s.id))
      )
    );

    const summaryMap = new Map<string, { totalSales: number; totalVolume: number; transactionCount: number; variance: number }>();
    endedShifts.forEach((s, idx) => {
      const result = summaryResults[idx];
      if (result.status === 'fulfilled') {
        const gt = result.value.grand_totals;
        const pts = result.value.pts_totals_per_pump || [];
        summaryMap.set(s.id, {
          totalSales: parseFloat(gt.pts_grand_total) || 0,
          totalVolume: pts.reduce((sum, p) => sum + (parseFloat(p.total_volume) || 0), 0),
          transactionCount: pts.reduce((sum, p) => sum + (parseInt(p.txn_count) || 0), 0),
          variance: parseFloat(gt.grand_variance) || 0,
        });
      }
    });

    // Group by attendant and aggregate stats
    const byAttendant = new Map<string, { name: string; shifts: ShiftDto[] }>();
    for (const s of shifts) {
      const key = s.attendant_id;
      const group = byAttendant.get(key) || {
        name: s.attendant_name || s.attendant_no || 'Unknown',
        shifts: [],
      };
      group.shifts.push(s);
      byAttendant.set(key, group);
    }

    const result: AttendantPerformanceReport[] = [];
    for (const [attendantId, { name, shifts: attendantShifts }] of byAttendant.entries()) {
      let totalSales = 0;
      let totalVolume = 0;
      let transactionCount = 0;
      let totalVariance = 0;
      let shiftsWithData = 0;

      for (const s of attendantShifts) {
        const stats = summaryMap.get(s.id);
        if (stats) {
          totalSales += stats.totalSales;
          totalVolume += stats.totalVolume;
          transactionCount += stats.transactionCount;
          totalVariance += stats.variance;
          shiftsWithData++;
        }
      }

      result.push({
        attendantId,
        attendantName: name,
        shiftCount: attendantShifts.length,
        totalSales,
        totalVolume,
        averageVariance: shiftsWithData > 0 ? totalVariance / shiftsWithData : 0,
        transactionCount,
      });
    }

    return result;
  }

  async getPumpTotalsReport(filters: ReportFiltersDto): Promise<PumpTotalsReport[]> {
    const user = getStoredUser();
    const stationId = user?.stationId || getStoredStationId();

    const res = await api.get<TransactionsResponseDto>(endpoints.transactions.list, {
      params: {
        station_id: stationId,
        limit: 1000,
        offset: 0,
      },
    });

    const txs = res.transactions || [];

    // Filter by date range
    const filtered = txs.filter((t) => {
      const txDate = new Date(t.time || t.created_at);
      if (filters.startDate && txDate < new Date(filters.startDate)) return false;
      if (filters.endDate && txDate > new Date(filters.endDate)) return false;
      return true;
    });

    // Group by pump_id
    const byPump = new Map<number, TransactionDto[]>();
    for (const tx of filtered) {
      const key = tx.pump_id;
      const group = byPump.get(key) || [];
      group.push(tx);
      byPump.set(key, group);
    }

    const result: PumpTotalsReport[] = [];
    for (const [pumpId, pumpTxs] of byPump.entries()) {
      let totalSales = 0;
      for (const tx of pumpTxs) {
        totalSales += parseFloat(tx.amount) || 0;
      }

      result.push({
        pumpId: String(pumpId),
        pumpNumber: pumpId,
        totalVolume: 0,
        totalSales,
        transactionCount: pumpTxs.length,
        byFuelType: {},
      });
    }

    return result.sort((a, b) => a.pumpNumber - b.pumpNumber);
  }

  // ── Dashboard ──────────────────────────────────────────────

  async getDashboardSummary(): Promise<DashboardSummaryDto> {
    return api.get<DashboardSummaryDto>(endpoints.dashboard.summary);
  }

  async getDashboardAlerts(): Promise<TankAlert[]> {
    const normalizeAlerts = (payload: unknown): TankAlert[] => {
      if (Array.isArray(payload)) {
        return payload as TankAlert[];
      }

      if (payload && typeof payload === 'object') {
        const data = (payload as { data?: unknown }).data;
        if (Array.isArray(data)) {
          return data as TankAlert[];
        }
      }

      return [];
    };

    try {
      const dashboardAlerts = await api.get<TankAlert[] | { data?: TankAlert[] }>(endpoints.dashboard.alerts);
      const normalizedDashboardAlerts = normalizeAlerts(dashboardAlerts);
      if (normalizedDashboardAlerts.length > 0) {
        return normalizedDashboardAlerts;
      }
    } catch {
      // Ignore dashboard alerts fetch failures and use tank alerts fallback.
    }

    try {
      const tankAlerts = await api.get<TankAlert[] | { data?: TankAlert[] }>(endpoints.tanks.alerts);
      return normalizeAlerts(tankAlerts);
    } catch {
      return [];
    }
  }

  async getRecentUnverifiedShifts(): Promise<Shift[]> {
    return api.get<Shift[]>(endpoints.dashboard.recentShifts);
  }

  // ── Transactions (new /api/transactions endpoint) ──────────

  async getTransactions(params?: {
    station_id?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ count: number; transactions: RawFuelTransaction[] }> {
    const user = getStoredUser();
    const stationId = params?.station_id || user?.stationId || getStoredStationId();

    const res = await api.get<TransactionsResponseDto>(endpoints.transactions.list, {
      params: {
        station_id: stationId,
        limit: params?.limit ?? 100,
        offset: params?.offset ?? 0,
      },
    });

    // Map snake_case to camelCase
    const transactions: RawFuelTransaction[] = (res.transactions || []).map((t) => ({
      id: t.id,
      companyId: t.company_id,
      stationId: t.station_id,
      shiftId: t.shift_id || '',
      attendantId: t.attendant_id || '',
      tagNumber: t.tag_number,
      fullName: t.full_name || '',
      pumpId: t.pump_id,
      time: t.time,
      amount: parseFloat(t.amount),
      currency: t.currency,
      transactionId: t.transaction_id,
      isVerified: t.is_verified,
      createdAt: t.created_at,
    }));

    return { count: res.count, transactions };
  }

  async getTransactionsSummary(stationId?: string): Promise<{
    verifiedTotal: number;
    unverifiedTotal: number;
    totalCount: number;
    verifiedCount: number;
    unverifiedCount: number;
    currency: string;
  }> {
    const user = getStoredUser();
    const resolvedStationId = stationId || user?.stationId || getStoredStationId();

    if (!resolvedStationId) {
      throw new Error('Station ID is required');
    }

    const res = await api.get<TransactionsSummaryDto>(endpoints.transactions.summary(resolvedStationId));

    const summary = res.summary?.[0] || {
      verified_total: '0',
      unverified_total: '0',
      total_count: '0',
      verified_count: '0',
      unverified_count: '0',
      currency: 'ZMW',
    };

    return {
      verifiedTotal: parseFloat(summary.verified_total),
      unverifiedTotal: parseFloat(summary.unverified_total),
      totalCount: parseInt(summary.total_count, 10),
      verifiedCount: parseInt(summary.verified_count, 10),
      unverifiedCount: parseInt(summary.unverified_count, 10),
      currency: summary.currency,
    };
  }

  async getVerifiedTransactionsSummary(stationId?: string): Promise<{
    byPaymentType: Array<{
      paymentType: string;
      count: number;
      totalAmount: number;
      currency: string;
    }>;
    totalAmount: number;
    totalCount: number;
  }> {
    const user = getStoredUser();
    const resolvedStationId = stationId || user?.stationId || getStoredStationId();

    const res = await api.get<VerifiedSummaryDto>(endpoints.transactions.verifiedSummary, {
      params: { station_id: resolvedStationId },
    });

    return {
      byPaymentType: (res.summary?.by_payment_type || []).map((p) => ({
        paymentType: p.payment_type,
        count: parseInt(p.count, 10),
        totalAmount: parseFloat(p.total_amount),
        currency: p.currency,
      })),
      totalAmount: res.summary?.total_amount || 0,
      totalCount: res.summary?.total_count || 0,
    };
  }

  // ── Attendants (new /api/attendants endpoint) ──────────────

  async getAttendants(): Promise<Attendant[]> {
    const res = await api.get<AttendantsResponseDto>(endpoints.attendants.list, {
      params: { limit: 100, offset: 0 },
    });

    // Map snake_case to camelCase
    return (res.attendants || []).map((a) => ({
      id: a.id,
      companyId: a.company_id,
      stationId: a.station_id,
      employeeId: a.employee_id,
      attendantNo: a.attendant_no,
      name: a.attendant_no, // Use attendant_no as name if full_name not available
      employeeCode: a.attendant_no,
      phone: a.phone,
      isActive: a.is_active,
      createdAt: a.created_at,
      updatedAt: a.created_at,
    }));
  }

  async getAttendant(id: string): Promise<Attendant> {
    return api.get<Attendant>(endpoints.attendants.get(id));
  }

  async createAttendant(data: CreateAttendantRequestDto): Promise<Attendant> {
    const res = await api.post<AttendantResponseDto>(endpoints.attendants.create, data);

    const a = res.attendant;
    return {
      id: a.id,
      companyId: a.company_id,
      stationId: a.station_id,
      employeeId: a.employee_id,
      attendantNo: a.attendant_no,
      name: a.attendant_no,
      employeeCode: a.attendant_no,
      phone: a.phone,
      isActive: a.is_active,
      createdAt: a.created_at,
      updatedAt: a.created_at,
    };
  }

  async updateAttendant(id: string, data: Partial<Attendant>): Promise<Attendant> {
    return api.put<Attendant>(endpoints.attendants.update(id), data);
  }

  async deleteAttendant(id: string): Promise<void> {
    await api.delete(endpoints.attendants.delete(id));
  }

  async getAttendantTags(): Promise<AttendantRfidTag[]> {
    const res = await api.get<{
      error: boolean; data: Array<{
        id: string;
        attendant_id: string;
        station_id: string;
        tag_number: string;
        is_active: boolean;
        issued_at: string;
        revoked_at: string | null;
        attendant_no?: string;
        attendant_name?: string;
      }>
    }>(endpoints.rfidTags.list);

    return (res.data || []).map((t) => ({
      id: t.id,
      attendantId: t.attendant_id,
      stationId: t.station_id,
      tagNumber: t.tag_number,
      isActive: t.is_active,
      issuedAt: t.issued_at,
      revokedAt: t.revoked_at,
      attendantNo: t.attendant_no,
      attendantName: t.attendant_name,
    }));
  }
}

