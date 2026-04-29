import { getApiService } from '@/lib/api/apiAdapter';
import type { ReportFiltersDto } from '@/lib/api/dto';
import type { Tank } from '@/types/tanks';
import type { DebtorTransactionReportRow, ShiftSummaryReport } from '@/types/reports';
import { getStoredStationId, getStoredUser } from '@/lib/storage/secureStore';
import { getShiftCashups, getStationShifts, type CashupRecordDto } from '@/features/shifts/api/stationShifts.api';

/**
 * ALL report data uses VERIFIED transactions only.
 * This is enforced at both the API adapter level and the backend.
 */

export async function getShiftSummaryReport(filters: ReportFiltersDto) {
  const svc = await getApiService();
  return svc.getShiftSummaryReport(filters);
}

export async function getDailySalesReport(filters: ReportFiltersDto) {
  const svc = await getApiService();
  return svc.getDailySalesReport(filters);
}

export async function getAttendantPerformanceReport(filters: ReportFiltersDto) {
  const svc = await getApiService();
  return svc.getAttendantPerformanceReport(filters);
}

export async function getPumpTotalsReport(filters: ReportFiltersDto) {
  const svc = await getApiService();
  return svc.getPumpTotalsReport(filters);
}

export async function getTankInventoryReport(): Promise<Tank[]> {
  const svc = await getApiService();
  return svc.getTanks();
}

export async function getVarianceReport(filters: ReportFiltersDto): Promise<ShiftSummaryReport[]> {
  const svc = await getApiService();
  return svc.getShiftSummaryReport(filters);
}

export async function getDebtorsTransactionsReport(
  filters: ReportFiltersDto,
): Promise<DebtorTransactionReportRow[]> {
  const user = getStoredUser();
  const stationId = user?.stationId || getStoredStationId();
  if (!stationId) return [];

  const shifts = await getStationShifts({ station_id: stationId, limit: 200, offset: 0 });
  if (shifts.length === 0) return [];

  const cashupByShift = await Promise.all(
    shifts.map(async (shift) => {
      try {
        const res = await getShiftCashups(shift.id);
        return (res.cashups ?? []).map((cashup) => ({ shiftId: shift.id, cashup }));
      } catch {
        return [] as Array<{ shiftId: string; cashup: CashupRecordDto }>;
      }
    }),
  );

  const start = filters.startDate ? new Date(filters.startDate).getTime() : null;
  const end = filters.endDate ? new Date(filters.endDate).getTime() : null;

  const rows = cashupByShift
    .flat()
    .filter(({ cashup }) => {
      const hasDebtorRecord = (cashup.declared_debtor ?? 0) > 0 || !!cashup.debtor_id || !!cashup.debtor_name;
      if (!hasDebtorRecord) return false;

      if (filters.debtorId && cashup.debtor_id !== filters.debtorId) return false;

      const createdAt = new Date(cashup.created_at).getTime();
      if (start !== null && createdAt < start) return false;
      if (end !== null && createdAt > end) return false;

      return true;
    })
    .map(({ shiftId, cashup }) => ({
      id: cashup.id,
      date: cashup.created_at,
      shiftId,
      debtorId: cashup.debtor_id ?? 'unknown',
      debtorName: cashup.debtor_name ?? 'Unknown debtor',
      pumpId: cashup.pump_id,
      attendantName: cashup.attendant_name ?? 'Unassigned',
      amount: cashup.declared_debtor ?? 0,
      totalDeclared: cashup.declared_total ?? 0,
      variance: cashup.variance ?? 0,
    }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return rows;
}
