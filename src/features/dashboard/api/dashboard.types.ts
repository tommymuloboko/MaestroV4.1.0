/** Types for the GET /api/dashboard/summary response */

export interface OpenShiftAttendant {
  pump_id: number;
  attendant_id: string;
  full_name: string;
  phone: string | null;
}

export interface OpenShift {
  id: string;
  status: string;
  start_datetime: string;
  attendant_count: number;
  attendants: OpenShiftAttendant[];
  duration_minutes: number;
}

export interface ShiftStats {
  total: number;
  open: number;
  closed: number;
  today: number;
}

export interface AttendantStats {
  total: number;
  active: number;
  on_shift: number;
}

export interface DebtorStats {
  total: number;
  total_outstanding: number;
}

export interface CashupToday {
  count: number;
  cash: number;
  card: number;
  mobile: number;
  debtor: number;
  declared_total: number;
  variance: number;
}

export interface RecentShift {
  id: string;
  status: string;
  start_datetime: string;
  end_datetime: string | null;
  created_at: string;
  attendant_count: number;
}

export interface RecentCashup {
  id: string;
  shift_id: string;
  pump_id: number;
  attendant_id: string;
  attendant_name: string | null;
  pts_total: string;
  declared_cash: string;
  declared_card: string;
  declared_mobile: string;
  declared_debtor: string;
  declared_total: string;
  variance: string;
  created_at: string;
}

export interface PumpTransactionRecord {
  DateTime: string;
  Pump: number;
  Nozzle: number;
  FuelGradeId: number;
  FuelGradeName: string;
  Transaction: number;
  UserId: number;
  Volume: number;
  Amount: number;
  Price: number;
  TotalVolume: number;
  TotalAmount: number;
  DateTimeStart: string;
  TCVolume: number;
  FlowRate: number;
  IsOffline: boolean;
  IsPaid: boolean;
  AttendantName?: string;
  PaymentMethod?: string;
  Tag: string;
}

export interface PumpTransactionsQueryMeta {
  pumps: number[];
  start: string;
  end: string;
}

export interface PumpTransactionsResponse {
  success: boolean;
  timestamp: string;
  query: PumpTransactionsQueryMeta;
  count: number;
  data: PumpTransactionRecord[];
}

export interface DashboardSummaryResponse {
  success: boolean;
  timestamp: string;
  open_shift: OpenShift | null;
  shifts: ShiftStats;
  attendants: AttendantStats;
  debtors: DebtorStats;
  vehicles: number;
  drivers: number;
  cashup_today: CashupToday;
  price_changes_today: number;
  recent_shifts: RecentShift[];
  recent_cashups: RecentCashup[];
}
