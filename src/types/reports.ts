export type ReportType =
  | 'shift-summary'
  | 'daily-sales-summary'
  | 'daily-sales-by-payment'
  | 'attendant-performance'
  | 'pump-totals'
  | 'tank-inventory'
  | 'fuel-delivery'
  | 'variance-report'
  | 'debtors-transactions'
  | 'tank-vs-pump'
  | 'exception-offline-sales'
  | 'exception-tank-vs-pump-variance'
  | 'untagged-transactions'
  | 'z-read';

export interface ReportFilters {
  startDate: string;
  endDate: string;
  attendantId?: string;
  pumpId?: string;
  tankId?: string;
  shiftId?: string;
  debtorId?: string;
}

export interface ShiftSummaryReport {
  shiftId: string;
  attendantName: string;
  startTime: string;
  endTime: string;
  totalSales: number;
  totalVolume: number;
  transactionCount: number;
  variance: number;
  status: string;
}

export interface DailySalesReport {
  date: string;
  totalSales: number;
  totalVolume: number;
  transactionCount: number;
  byPaymentType: Record<string, number>;
  byFuelType: Record<string, { volume: number; amount: number }>;
}

export interface AttendantPerformanceReport {
  attendantId: string;
  attendantName: string;
  shiftCount: number;
  totalSales: number;
  totalVolume: number;
  averageVariance: number;
  transactionCount: number;
}

export interface PumpTotalsReport {
  pumpId: string;
  pumpNumber: number;
  totalVolume: number;
  totalSales: number;
  transactionCount: number;
  byFuelType: Record<string, { volume: number; amount: number }>;
}

export interface DebtorTransactionReportRow {
  id: string;
  date: string;
  shiftId: string;
  debtorId: string;
  debtorName: string;
  pumpId: number;
  attendantName: string;
  amount: number;
  totalDeclared: number;
  variance: number;
}
