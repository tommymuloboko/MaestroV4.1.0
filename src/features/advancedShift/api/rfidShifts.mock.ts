/**
 * Demo / simulator data for Advanced Shifts.
 * Used when the DataSource toggle is set to "Simulator".
 */

import type {
  RfidShiftDto,
  ShiftTransaction,
  AttendantGroup,
  ShiftTransactionsResponse,
  CashupRecord,
  ShiftSummaryResponse,
} from './rfidShifts.api';

// ─── Helpers ────────────────────────────────────────────────────

function iso(dateStr: string, timeStr: string): string {
  // dateStr: DD/MM/YYYY, timeStr: HH:mm
  const [d, m, y] = dateStr.split('/');
  return `${y}-${m}-${d}T${timeStr}:00.000Z`;
}

let demoIdCounter = 100;
function nextId() {
  return `demo-${++demoIdCounter}`;
}

// ─── Demo Shifts ────────────────────────────────────────────────

export const demoShifts: RfidShiftDto[] = [
  {
    id: 'demo-shift-001',
    company_id: 'demo-company',
    station_id: 'demo-station',
    start_datetime: iso('02/05/2026', '15:11'),
    end_datetime: null,
    status: 'open',
    created_by: 'Tommy',
    created_at: iso('02/05/2026', '15:11'),
  },
  {
    id: 'demo-shift-002',
    company_id: 'demo-company',
    station_id: 'demo-station',
    start_datetime: iso('01/05/2026', '15:35'),
    end_datetime: iso('02/05/2026', '07:25'),
    status: 'closed',
    created_by: 'Jerry',
    created_at: iso('01/05/2026', '15:35'),
  },
  {
    id: 'demo-shift-003',
    company_id: 'demo-company',
    station_id: 'demo-station',
    start_datetime: iso('30/04/2026', '15:11'),
    end_datetime: iso('01/05/2026', '07:28'),
    status: 'reconciled',
    created_by: 'Debo',
    created_at: iso('30/04/2026', '15:11'),
  },
];

// ─── Demo Transactions ───────────────────────────────────────────

const tommyTx: ShiftTransaction[] = [
  {
    date_time: iso('02/05/2026', '15:35'), date_time_start: iso('02/05/2026', '15:34'),
    pump: 1, nozzle: 1, fuel_grade_id: 1, fuel_grade: 'DIESEL',
    transaction_no: 1001, volume: 30.5, amount: 686.25, price: 22.5,
    total_volume: 30.5, total_amount: 686.25, tc_volume: 30.4,
    tag: 'TG-TOMMY-01', attendant_id: 'att-tommy', attendant_name: 'TOMMY',
  },
  {
    date_time: iso('02/05/2026', '16:10'), date_time_start: iso('02/05/2026', '16:09'),
    pump: 2, nozzle: 1, fuel_grade_id: 1, fuel_grade: 'DIESEL',
    transaction_no: 1002, volume: 50.0, amount: 1125.00, price: 22.5,
    total_volume: 80.5, total_amount: 1811.25, tc_volume: 49.8,
    tag: 'TG-TOMMY-01', attendant_id: 'att-tommy', attendant_name: 'TOMMY',
  },
  {
    date_time: iso('02/05/2026', '17:00'), date_time_start: iso('02/05/2026', '16:59'),
    pump: 3, nozzle: 1, fuel_grade_id: 1, fuel_grade: 'DIESEL',
    transaction_no: 1003, volume: 20.2, amount: 454.50, price: 22.5,
    total_volume: 100.7, total_amount: 2265.75, tc_volume: 20.1,
    tag: 'TG-TOMMY-01', attendant_id: 'att-tommy', attendant_name: 'TOMMY',
  },
  {
    date_time: iso('02/05/2026', '18:22'), date_time_start: iso('02/05/2026', '18:21'),
    pump: 1, nozzle: 2, fuel_grade_id: 2, fuel_grade: 'UNLEADED',
    transaction_no: 1004, volume: 15.0, amount: 270.00, price: 18.0,
    total_volume: 115.7, total_amount: 2535.75, tc_volume: 14.9,
    tag: 'TG-TOMMY-01', attendant_id: 'att-tommy', attendant_name: 'TOMMY',
  },
  {
    date_time: iso('02/05/2026', '19:45'), date_time_start: iso('02/05/2026', '19:44'),
    pump: 4, nozzle: 1, fuel_grade_id: 1, fuel_grade: 'DIESEL',
    transaction_no: 1005, volume: 40.0, amount: 900.00, price: 22.5,
    total_volume: 155.7, total_amount: 3435.75, tc_volume: 39.8,
    tag: 'TG-TOMMY-01', attendant_id: 'att-tommy', attendant_name: 'TOMMY',
  },
];

const jerryTx: ShiftTransaction[] = [
  {
    date_time: iso('02/05/2026', '15:50'), date_time_start: iso('02/05/2026', '15:49'),
    pump: 5, nozzle: 2, fuel_grade_id: 2, fuel_grade: 'UNLEADED',
    transaction_no: 1006, volume: 25.0, amount: 450.00, price: 18.0,
    total_volume: 25.0, total_amount: 450.00, tc_volume: 24.9,
    tag: 'TG-JERRY-01', attendant_id: 'att-jerry', attendant_name: 'JERRY',
  },
  {
    date_time: iso('02/05/2026', '17:30'), date_time_start: iso('02/05/2026', '17:29'),
    pump: 6, nozzle: 2, fuel_grade_id: 2, fuel_grade: 'UNLEADED',
    transaction_no: 1007, volume: 10.0, amount: 180.00, price: 18.0,
    total_volume: 35.0, total_amount: 630.00, tc_volume: 9.9,
    tag: 'TG-JERRY-01', attendant_id: 'att-jerry', attendant_name: 'JERRY',
  },
  {
    date_time: iso('02/05/2026', '20:15'), date_time_start: iso('02/05/2026', '20:14'),
    pump: 2, nozzle: 1, fuel_grade_id: 1, fuel_grade: 'DIESEL',
    transaction_no: 1008, volume: 35.5, amount: 798.75, price: 22.5,
    total_volume: 70.5, total_amount: 1428.75, tc_volume: 35.3,
    tag: 'TG-JERRY-01', attendant_id: 'att-jerry', attendant_name: 'JERRY',
  },
];

const deboTx: ShiftTransaction[] = [
  {
    date_time: iso('02/05/2026', '16:00'), date_time_start: iso('02/05/2026', '15:59'),
    pump: 3, nozzle: 1, fuel_grade_id: 1, fuel_grade: 'DIESEL',
    transaction_no: 1009, volume: 60.0, amount: 1350.00, price: 22.5,
    total_volume: 60.0, total_amount: 1350.00, tc_volume: 59.7,
    tag: 'TG-DEBO-01', attendant_id: 'att-debo', attendant_name: 'DEBO',
  },
  {
    date_time: iso('02/05/2026', '21:00'), date_time_start: iso('02/05/2026', '20:59'),
    pump: 4, nozzle: 2, fuel_grade_id: 2, fuel_grade: 'UNLEADED',
    transaction_no: 1010, volume: 18.0, amount: 324.00, price: 18.0,
    total_volume: 78.0, total_amount: 1674.00, tc_volume: 17.9,
    tag: 'TG-DEBO-01', attendant_id: 'att-debo', attendant_name: 'DEBO',
  },
];

// ─── Attendant Groups ────────────────────────────────────────────

const tommyGroup: AttendantGroup = {
  attendant_id: 'att-tommy',
  attendant_name: 'TOMMY',
  tag: 'TG-TOMMY-01',
  transactions: tommyTx,
  total_amount: tommyTx.reduce((s, t) => s + t.amount, 0),
  total_volume: tommyTx.reduce((s, t) => s + t.volume, 0),
  count: tommyTx.length,
};

const jerryGroup: AttendantGroup = {
  attendant_id: 'att-jerry',
  attendant_name: 'JERRY',
  tag: 'TG-JERRY-01',
  transactions: jerryTx,
  total_amount: jerryTx.reduce((s, t) => s + t.amount, 0),
  total_volume: jerryTx.reduce((s, t) => s + t.volume, 0),
  count: jerryTx.length,
};

const deboGroup: AttendantGroup = {
  attendant_id: 'att-debo',
  attendant_name: 'DEBO',
  tag: 'TG-DEBO-01',
  transactions: deboTx,
  total_amount: deboTx.reduce((s, t) => s + t.amount, 0),
  total_volume: deboTx.reduce((s, t) => s + t.volume, 0),
  count: deboTx.length,
};

// ─── Transactions Response ───────────────────────────────────────

export const demoTransactionsResponse: Record<string, ShiftTransactionsResponse> = {
  'demo-shift-001': {
    shift_id: 'demo-shift-001',
    shift_status: 'open',
    from: iso('02/05/2026', '15:11'),
    to: null,
    transaction_count: tommyTx.length + jerryTx.length + deboTx.length,
    attendants: [tommyGroup, jerryGroup, deboGroup],
    transactions: [...tommyTx, ...jerryTx, ...deboTx],
  },
  'demo-shift-002': {
    shift_id: 'demo-shift-002',
    shift_status: 'closed',
    from: iso('01/05/2026', '15:35'),
    to: iso('02/05/2026', '07:25'),
    transaction_count: 6,
    attendants: [tommyGroup, jerryGroup],
    transactions: [...tommyTx, ...jerryTx],
  },
};

// ─── Cashup Records ──────────────────────────────────────────────

export const demoCashups: Record<string, CashupRecord[]> = {
  // demo-shift-002: Tommy is already cashed up, Jerry is NOT yet — cash up Jerry to trigger Z-Read
  'demo-shift-002': [
    {
      id: 'cu-001', shift_id: 'demo-shift-002',
      attendant_id: 'att-tommy', tag_number: 'TG-TOMMY-01', attendant_name: 'TOMMY',
      pts_total: tommyGroup.total_amount, pts_volume: tommyGroup.total_volume, pts_count: tommyGroup.count,
      declared_cash: 2000, declared_card: 800, declared_mobile: 635.75, declared_debtor: 0,
      declared_total: 3435.75, variance: 0, notes: null, created_at: iso('02/05/2026', '07:15'),
    },
  ],
  'demo-shift-001': [],
};

// ─── In-memory store (mutable) ───────────────────────────────────

export const demoStore = {
  shifts: [...demoShifts] as RfidShiftDto[],
  transactions: { ...demoTransactionsResponse } as Record<string, ShiftTransactionsResponse>,
  cashups: { ...demoCashups } as Record<string, CashupRecord[]>,

  getShifts(params?: { station_id?: string; status?: string }): RfidShiftDto[] {
    let list = this.shifts;
    if (params?.status) list = list.filter((s) => s.status === params.status);
    return list;
  },

  getShift(id: string): RfidShiftDto | undefined {
    return this.shifts.find((s) => s.id === id);
  },

  openShift(body: { company_id: string; station_id: string }): RfidShiftDto {
    const newShift: RfidShiftDto = {
      id: `demo-shift-${nextId()}`,
      company_id: body.company_id || 'demo-company',
      station_id: body.station_id || 'demo-station',
      start_datetime: new Date().toISOString(),
      end_datetime: null,
      status: 'open',
      created_by: 'Demo User',
      created_at: new Date().toISOString(),
    };
    this.shifts.unshift(newShift);
    this.transactions[newShift.id] = {
      shift_id: newShift.id,
      shift_status: 'open',
      from: newShift.start_datetime,
      to: null,
      transaction_count: 0,
      attendants: [],
      transactions: [],
    };
    this.cashups[newShift.id] = [];
    return newShift;
  },

  closeShift(id: string): RfidShiftDto {
    const shift = this.shifts.find((s) => s.id === id);
    if (!shift) throw new Error('Shift not found');
    shift.status = 'closed';
    shift.end_datetime = new Date().toISOString();
    if (this.transactions[id]) {
      this.transactions[id].shift_status = 'closed';
      this.transactions[id].to = shift.end_datetime;
    }
    return shift;
  },

  addCashup(shiftId: string, payload: import('./rfidShifts.api').CashupPayload): CashupRecord {
    const declared = payload.declared_cash + payload.declared_card + payload.declared_mobile + payload.declared_debtor;
    const record: CashupRecord = {
      id: nextId().toString(),
      shift_id: shiftId,
      attendant_id: payload.attendant_id,
      tag_number: payload.tag_number,
      attendant_name: payload.attendant_name,
      pts_total: payload.pts_total,
      pts_volume: payload.pts_volume,
      pts_count: payload.pts_count,
      declared_cash: payload.declared_cash,
      declared_card: payload.declared_card,
      declared_mobile: payload.declared_mobile,
      declared_debtor: payload.declared_debtor,
      declared_total: declared,
      variance: declared - payload.pts_total,
      notes: payload.notes ?? null,
      created_at: new Date().toISOString(),
    };
    if (!this.cashups[shiftId]) this.cashups[shiftId] = [];
    this.cashups[shiftId].push(record);
    return record;
  },

  getSummary(shiftId: string): ShiftSummaryResponse {
    const shift = this.getShift(shiftId);
    if (!shift) throw new Error('Shift not found');
    const cashups = this.cashups[shiftId] ?? [];
    const totals = cashups.reduce(
      (acc, c) => ({
        pts_total: acc.pts_total + c.pts_total,
        declared_total: acc.declared_total + c.declared_total,
        variance: acc.variance + c.variance,
        declared_cash: acc.declared_cash + c.declared_cash,
        declared_card: acc.declared_card + c.declared_card,
        declared_mobile: acc.declared_mobile + c.declared_mobile,
        declared_debtor: acc.declared_debtor + c.declared_debtor,
        attendants_cashed_up: acc.attendants_cashed_up + 1,
      }),
      { pts_total: 0, declared_total: 0, variance: 0, declared_cash: 0, declared_card: 0, declared_mobile: 0, declared_debtor: 0, attendants_cashed_up: 0 },
    );
    return { shift, cashups, totals };
  },
};
