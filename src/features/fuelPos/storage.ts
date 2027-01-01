import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
// ─── Fuel POS - localStorage storage helpers & demo seed data ────────────────

import type {
  FuelAccount, FuelVehicle, FuelDriver, FuelingRule,
  FuelPosTransaction, FuelInvoice, FuelPayment, OtpOrder,
} from './types';

// ── Keys ──────────────────────────────────────────────────────────────────────
const KEYS = {
  accounts:     'fuelpos_accounts',
  vehicles:     'fuelpos_vehicles',
  drivers:      'fuelpos_drivers',
  rules:        'fuelpos_rules',
  transactions: 'fuelpos_transactions',
  invoices:     'fuelpos_invoices',
  payments:     'fuelpos_payments',
  otpOrders:    'fuelpos_otp_orders_training',
};

function load<T>(key: string, seed: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T[];
  } catch { /* ignore */ }
  localStorage.setItem(key, JSON.stringify(seed));
  return seed;
}

function save<T>(key: string, data: T[]) {
  localStorage.setItem(key, JSON.stringify(data));
}

// ── Demo seed data ────────────────────────────────────────────────────────────

const DEMO_ACCOUNTS: FuelAccount[] = [
  {
    id: 'acc-001', account_number: 'FP-001', account_name: 'Zambia Breweries PLC',
    account_type: 'postpaid', status: 'active', contact_person: 'James Banda',
    phone: '+260 97 1234567', email: 'james.banda@zambreweries.com',
    tpin: '1001234567', billing_address: 'Plot 18A, Cairo Road, Lusaka',
    credit_limit: 500000, current_balance: 148200, payment_terms_days: 30,
    billing_cycle: 'monthly', created_at: '2025-01-10T08:00:00Z', updated_at: '2026-05-01T00:00:00Z',
  },
  {
    id: 'acc-002', account_number: 'FP-002', account_name: 'Konkola Copper Mines',
    account_type: 'postpaid', status: 'active', contact_person: 'Mary Mwale',
    phone: '+260 96 9876543', email: 'mary.mwale@kcm.co.zm',
    tpin: '1009876543', billing_address: 'Chingola Road, Chingola',
    credit_limit: 1000000, current_balance: 320000, payment_terms_days: 30,
    billing_cycle: 'monthly', created_at: '2025-02-15T09:00:00Z', updated_at: '2026-04-30T00:00:00Z',
  },
  {
    id: 'acc-003', account_number: 'FP-003', account_name: 'DHL Zambia Ltd',
    account_type: 'prepaid', status: 'active', contact_person: 'Peter Mulenga',
    phone: '+260 95 5556789', email: 'peter.mulenga@dhl.com',
    tpin: '1005556789', billing_address: '123 Airport Rd, Lusaka',
    credit_limit: 0, current_balance: 45000, payment_terms_days: 0,
    billing_cycle: 'weekly', created_at: '2025-03-01T10:00:00Z', updated_at: '2026-05-02T00:00:00Z',
  },
  {
    id: 'acc-004', account_number: 'FP-004', account_name: 'Government of Zambia - MOH',
    account_type: 'postpaid', status: 'active', contact_person: 'Grace Phiri',
    phone: '+260 97 2223344', email: 'grace.phiri@moh.gov.zm',
    tpin: '1002223344', billing_address: 'Ndeke House, Haile Selassie Ave, Lusaka',
    credit_limit: 750000, current_balance: 210000, payment_terms_days: 45,
    billing_cycle: 'monthly', created_at: '2025-04-01T07:30:00Z', updated_at: '2026-05-01T00:00:00Z',
  },
];

const DEMO_VEHICLES: FuelVehicle[] = [
  { id: 'v-001', account_id: 'acc-001', plate_number: 'ABN 1234', make_model: 'Toyota Hilux', tank_capacity_litres: 75, allowed_product: 'diesel', daily_limit_litres: 60, weekly_limit_litres: null, active: true, created_at: '2025-01-15T00:00:00Z' },
  { id: 'v-002', account_id: 'acc-001', plate_number: 'ABN 5678', make_model: 'Isuzu NPS', tank_capacity_litres: 150, allowed_product: 'diesel', daily_limit_litres: 120, weekly_limit_litres: null, active: true, created_at: '2025-01-15T00:00:00Z' },
  { id: 'v-003', account_id: 'acc-002', plate_number: 'CCM 0012', make_model: 'Volvo FH16', tank_capacity_litres: 400, allowed_product: 'diesel', daily_limit_litres: null, weekly_limit_litres: 800, active: true, created_at: '2025-02-20T00:00:00Z' },
  { id: 'v-004', account_id: 'acc-003', plate_number: 'DHL 0045', make_model: 'Mercedes Sprinter', tank_capacity_litres: 90, allowed_product: 'unleaded', daily_limit_litres: 70, weekly_limit_litres: null, active: true, created_at: '2025-03-05T00:00:00Z' },
  { id: 'v-005', account_id: 'acc-004', plate_number: 'GRZ 1100', make_model: 'Land Cruiser GX', tank_capacity_litres: 87, allowed_product: 'diesel', daily_limit_litres: 80, weekly_limit_litres: null, active: true, created_at: '2025-04-10T00:00:00Z' },
];

const DEMO_DRIVERS: FuelDriver[] = [
  { id: 'd-001', account_id: 'acc-001', name: 'Charles Tembo', phone: '+260 977 111222', pin_hash: 'hashed', rfid_tag: 'RFID-A001', auth_method: 'fuel_card', active: true, created_at: '2025-01-20T00:00:00Z' },
  { id: 'd-002', account_id: 'acc-001', name: 'Brian Sakala', phone: '+260 966 333444', pin_hash: 'hashed', rfid_tag: null, auth_method: 'pin', active: true, created_at: '2025-01-25T00:00:00Z' },
  { id: 'd-003', account_id: 'acc-002', name: 'David Zimba', phone: '+260 955 555666', pin_hash: 'hashed', rfid_tag: 'RFID-B002', auth_method: 'fuel_card', active: true, created_at: '2025-02-22T00:00:00Z' },
  { id: 'd-004', account_id: 'acc-003', name: 'John Mwansa', phone: '+260 977 777888', pin_hash: 'hashed', rfid_tag: null, auth_method: 'otp', active: true, created_at: '2025-03-10T00:00:00Z' },
];

const DEMO_RULES: FuelingRule[] = [
  { id: 'rule-001', account_id: 'acc-001', label: 'Standard Diesel Rule', max_litres_per_transaction: 100, max_amount_per_transaction: null, allowed_start_hour: 6, allowed_end_hour: 18, allowed_products: 'diesel', frequency_per_day: 2, active: true },
  { id: 'rule-002', account_id: 'acc-002', label: 'Heavy Fleet Rule', max_litres_per_transaction: 400, max_amount_per_transaction: null, allowed_start_hour: null, allowed_end_hour: null, allowed_products: 'diesel', frequency_per_day: null, active: true },
  { id: 'rule-003', account_id: 'acc-003', label: 'DHL Delivery Fleet', max_litres_per_transaction: 70, max_amount_per_transaction: 5000, allowed_start_hour: 5, allowed_end_hour: 22, allowed_products: 'unleaded', frequency_per_day: 1, active: true },
];

const DEMO_TRANSACTIONS: FuelPosTransaction[] = [
  { id: 'txn-001', account_id: 'acc-001', account_name: 'Zambia Breweries PLC', vehicle_id: 'v-001', vehicle_plate: 'ABN 1234', driver_id: 'd-001', driver_name: 'Charles Tembo', date_time: '2026-05-02T07:30:00Z', pump_number: 2, nozzle: 3, product: 'Diesel', litres: 55.4, price_per_litre: 30.50, total_amount: 1689.7, auth_method: 'fuel_card', attendant_name: 'Alice Phiri', balance_before: 149889.7, balance_after: 148200, type: 'fuel', reference: 'TXN-20260502-001', notes: null },
  { id: 'txn-002', account_id: 'acc-002', account_name: 'Konkola Copper Mines', vehicle_id: 'v-003', vehicle_plate: 'CCM 0012', driver_id: 'd-003', driver_name: 'David Zimba', date_time: '2026-05-02T08:15:00Z', pump_number: 1, nozzle: 1, product: 'Diesel', litres: 320, price_per_litre: 30.50, total_amount: 9760, auth_method: 'fuel_card', attendant_name: 'John Mbewe', balance_before: 329760, balance_after: 320000, type: 'fuel', reference: 'TXN-20260502-002', notes: null },
  { id: 'txn-003', account_id: 'acc-003', account_name: 'DHL Zambia Ltd', vehicle_id: 'v-004', vehicle_plate: 'DHL 0045', driver_id: 'd-004', driver_name: 'John Mwansa', date_time: '2026-05-02T09:00:00Z', pump_number: 3, nozzle: 5, product: 'Unleaded', litres: 65, price_per_litre: 32.00, total_amount: 2080, auth_method: 'otp', attendant_name: 'Alice Phiri', balance_before: 47080, balance_after: 45000, type: 'fuel', reference: 'TXN-20260502-003', notes: null },
  { id: 'txn-004', account_id: 'acc-004', account_name: 'Government of Zambia - MOH', vehicle_id: 'v-005', vehicle_plate: 'GRZ 1100', driver_id: null, driver_name: 'Grace Phiri', date_time: '2026-05-02T10:45:00Z', pump_number: 2, nozzle: 4, product: 'Diesel', litres: 75, price_per_litre: 30.50, total_amount: 2287.5, auth_method: 'pin', attendant_name: 'Bob Mwanza', balance_before: 212287.5, balance_after: 210000, type: 'fuel', reference: 'TXN-20260502-004', notes: null },
];

const DEMO_INVOICES: FuelInvoice[] = [
  {
    id: 'inv-001', account_id: 'acc-001', account_name: 'Zambia Breweries PLC',
    invoice_number: 'INV-2026-0051', period_start: '2026-04-01', period_end: '2026-04-30',
    issued_date: '2026-05-01', due_date: '2026-05-31',
    subtotal: 148200, vat_amount: 22230, total_amount: 170430, amount_paid: 0,
    status: 'sent',
    lines: [
      { date: '2026-04-03', vehicle: 'ABN 1234', product: 'Diesel', litres: 55, price: 30.5, amount: 1677.5 },
      { date: '2026-04-10', vehicle: 'ABN 5678', product: 'Diesel', litres: 120, price: 30.5, amount: 3660 },
    ],
  },
  {
    id: 'inv-002', account_id: 'acc-002', account_name: 'Konkola Copper Mines',
    invoice_number: 'INV-2026-0052', period_start: '2026-04-01', period_end: '2026-04-30',
    issued_date: '2026-05-01', due_date: '2026-05-31',
    subtotal: 320000, vat_amount: 48000, total_amount: 368000, amount_paid: 100000,
    status: 'partial',
    lines: [
      { date: '2026-04-05', vehicle: 'CCM 0012', product: 'Diesel', litres: 320, price: 30.5, amount: 9760 },
    ],
  },
];

const DEMO_PAYMENTS: FuelPayment[] = [
  { id: 'pay-001', account_id: 'acc-002', account_name: 'Konkola Copper Mines', date: '2026-04-20', amount: 100000, method: 'bank_transfer', reference: 'BNK-202604-001', allocated_to_invoice: 'inv-002', recorded_by: 'Admin', notes: 'Partial payment - cheque cleared' },
  { id: 'pay-002', account_id: 'acc-003', account_name: 'DHL Zambia Ltd', date: '2026-05-01', amount: 50000, method: 'mobile_money', reference: 'MM-2026050100', allocated_to_invoice: null, recorded_by: 'Admin', notes: 'Top-up of prepaid balance' },
];

// ── Public API ────────────────────────────────────────────────────────────────

function readAccounts(): FuelAccount[] {
  const raw = localStorage.getItem(KEYS.accounts);
  if (raw === null) {
    return document.documentElement.dataset.training === 'true' ? DEMO_ACCOUNTS : [];
  }
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.some(a => !a?.id || typeof a.account_number !== 'string'
    || typeof a.account_name !== 'string' || !Number.isFinite(a.current_balance)
    || !Number.isFinite(a.credit_limit))) throw Error('Unable to read Fuel POS accounts.');
  return rows;
}

export const AccountsStore = {
  list: readAccounts,
  hasLinks: (id: string) => Object.values(KEYS).some(key => {
    if (key === KEYS.accounts) return false;
    const entries: { account_id: string }[] = JSON.parse(localStorage.getItem(key) ?? '[]');
    return entries.some(item => item.account_id === id);
  }),
  save: (data: FuelAccount[]) => save(KEYS.accounts, data),
  add:  (a: FuelAccount)  => { const all = AccountsStore.list(); AccountsStore.save([a, ...all]); },
  update: (a: FuelAccount) => { AccountsStore.save(AccountsStore.list().map(x => x.id === a.id ? a : x)); },
  delete: (id: string)    => { AccountsStore.save(AccountsStore.list().filter(x => x.id !== id)); },
};

export const VehiclesStore = {
  list: () => load<FuelVehicle>(KEYS.vehicles, DEMO_VEHICLES),
  save: (data: FuelVehicle[]) => save(KEYS.vehicles, data),
  add:  (v: FuelVehicle)  => { const all = VehiclesStore.list(); VehiclesStore.save([v, ...all]); },
  update: (v: FuelVehicle) => { VehiclesStore.save(VehiclesStore.list().map(x => x.id === v.id ? v : x)); },
  delete: (id: string)    => { VehiclesStore.save(VehiclesStore.list().filter(x => x.id !== id)); },
  forAccount: (accountId: string) => VehiclesStore.list().filter(v => v.account_id === accountId),
};

export const DriversStore = {
  list: () => load<FuelDriver>(KEYS.drivers, DEMO_DRIVERS),
  save: (data: FuelDriver[]) => save(KEYS.drivers, data),
  add:  (d: FuelDriver)  => { const all = DriversStore.list(); DriversStore.save([d, ...all]); },
  update: (d: FuelDriver) => { DriversStore.save(DriversStore.list().map(x => x.id === d.id ? d : x)); },
  forAccount: (accountId: string) => DriversStore.list().filter(d => d.account_id === accountId),
};

export const RulesStore = {
  list: () => load<FuelingRule>(KEYS.rules, DEMO_RULES),
  save: (data: FuelingRule[]) => save(KEYS.rules, data),
  add:  (r: FuelingRule)  => { const all = RulesStore.list(); RulesStore.save([r, ...all]); },
  update: (r: FuelingRule) => { RulesStore.save(RulesStore.list().map(x => x.id === r.id ? r : x)); },
  delete: (id: string)    => { RulesStore.save(RulesStore.list().filter(x => x.id !== id)); },
};

export const TransactionsStore = {
  list: () => load<FuelPosTransaction>(KEYS.transactions, DEMO_TRANSACTIONS),
  add:  (t: FuelPosTransaction) => { const all = TransactionsStore.list(); save(KEYS.transactions, [t, ...all]); },
  forAccount: (accountId: string) => TransactionsStore.list().filter(t => t.account_id === accountId),
};

export const InvoicesStore = {
  list: () => load<FuelInvoice>(KEYS.invoices, DEMO_INVOICES),
  save: (data: FuelInvoice[]) => save(KEYS.invoices, data),
  add:  (i: FuelInvoice) => { const all = InvoicesStore.list(); InvoicesStore.save([i, ...all]); },
  update: (i: FuelInvoice) => { InvoicesStore.save(InvoicesStore.list().map(x => x.id === i.id ? i : x)); },
  forAccount: (accountId: string) => InvoicesStore.list().filter(i => i.account_id === accountId),
};

export const PaymentsStore = {
  list: () => load<FuelPayment>(KEYS.payments, DEMO_PAYMENTS),
  add:  (p: FuelPayment) => { const all = PaymentsStore.list(); save(KEYS.payments, [p, ...all]); },
  forAccount: (accountId: string) => PaymentsStore.list().filter(p => p.account_id === accountId),
};

const DEMO_OTP_ORDERS: OtpOrder[] = [
  {
    id: 'otp-001', order_number: 'OTP-2026-001',
    account_id: 'acc-001', account_name: 'Zambia Breweries PLC',
    vehicle_plate: 'ABZ 1234', driver_name: 'Charles Phiri',
    product: 'diesel', requested_litres: 200, requested_amount: null,
    otp_code: '482913', status: 'pending',
    created_at: new Date(Date.now() - 8 * 60000).toISOString(),
    expires_at: new Date(Date.now() + 22 * 60000).toISOString(),
    fulfilled_at: null, pump_number: null, attendant_name: null, notes: null,
  },
  {
    id: 'otp-002', order_number: 'OTP-2026-002',
    account_id: 'acc-003', account_name: 'DHL Zambia Ltd',
    vehicle_plate: 'DHL 5678', driver_name: 'Grace Tembo',
    product: 'diesel', requested_litres: null, requested_amount: 5000,
    otp_code: '761042', status: 'fulfilled',
    created_at: new Date(Date.now() - 90 * 60000).toISOString(),
    expires_at: new Date(Date.now() - 60 * 60000).toISOString(),
    fulfilled_at: new Date(Date.now() - 65 * 60000).toISOString(),
    pump_number: 3, attendant_name: 'John Mwansa', notes: null,
  },
  {
    id: 'otp-003', order_number: 'OTP-2026-003',
    account_id: 'acc-002', account_name: 'Konkola Copper Mines',
    vehicle_plate: 'KCM 9900', driver_name: 'David Nkonde',
    product: 'unleaded', requested_litres: 50, requested_amount: null,
    otp_code: '339207', status: 'expired',
    created_at: new Date(Date.now() - 4 * 3600000).toISOString(),
    expires_at: new Date(Date.now() - 3.5 * 3600000).toISOString(),
    fulfilled_at: null, pump_number: null, attendant_name: null, notes: 'Driver did not arrive',
  },
  {
    id: 'otp-004', order_number: 'OTP-2026-004',
    account_id: 'acc-004', account_name: 'Government of Zambia - MOH',
    vehicle_plate: 'GRZ 0042', driver_name: 'Esther Lungu',
    product: 'diesel', requested_litres: 300, requested_amount: null,
    otp_code: '915834', status: 'pending',
    created_at: new Date(Date.now() - 3 * 60000).toISOString(),
    expires_at: new Date(Date.now() + 27 * 60000).toISOString(),
    fulfilled_at: null, pump_number: null, attendant_name: null, notes: null,
  },
];

export const isOtpTraining = () => document.documentElement.dataset.training === 'true';

export function clearLegacyOtpSamples() {
  const key = 'fuelpos_otp_orders';
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const orders = JSON.parse(raw);
    if (!Array.isArray(orders)) return;
    const kept = orders.filter(order => !DEMO_OTP_ORDERS.some(sample =>
      sample.id === order?.id && sample.order_number === order?.order_number));
    if (!kept.length) localStorage.removeItem(key);
    else if (kept.length !== orders.length) save(key, kept);
  } catch { /* Live orders remain disabled even if storage is unavailable. */ }
}

export const OtpOrdersStore = {
  list: () => isOtpTraining() ? load<OtpOrder>(KEYS.otpOrders, DEMO_OTP_ORDERS) : [],
  add:  (o: OtpOrder) => { if (!isOtpTraining()) return; const all = OtpOrdersStore.list(); save(KEYS.otpOrders, [o, ...all]); },
  update: (o: OtpOrder) => { if (!isOtpTraining()) return; save(KEYS.otpOrders, OtpOrdersStore.list().map(x => x.id === o.id ? o : x)); },
  forAccount: (accountId: string) => OtpOrdersStore.list().filter(o => o.account_id === accountId),
};

// ── Helpers ───────────────────────────────────────────────────────────────────

export function generateId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function fmtZMW(n: number) {
  return `${stationCurrency.symbol} ${n.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
