// ─── Fuel POS - TypeScript types ─────────────────────────────────────────────

export type AccountType = 'prepaid' | 'postpaid';
export type AccountStatus = 'active' | 'suspended' | 'closed';
export type FuelProduct = 'diesel' | 'unleaded' | 'both';
export type AuthMethod = 'otp' | 'fuel_card' | 'pin' | 'app' | 'fingerprint';
export type PaymentMethod = 'bank_transfer' | 'mobile_money' | 'cash' | 'card';
export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'partial';
export type BillingCycle = 'weekly' | 'monthly';

// ─── Account ──────────────────────────────────────────────────────────────────

export interface FuelAccount {
  id: string;
  account_number: string;
  account_name: string;
  account_type: AccountType;
  status: AccountStatus;
  contact_person: string;
  phone: string;
  email: string;
  tpin: string;
  billing_address: string;
  credit_limit: number;           // postpaid only
  current_balance: number;        // prepaid: positive = available; postpaid: positive = outstanding
  payment_terms_days: number;     // e.g. 30
  billing_cycle: BillingCycle;
  created_at: string;
  updated_at: string;
}

// ─── Vehicle ─────────────────────────────────────────────────────────────────

export interface FuelVehicle {
  id: string;
  account_id: string;
  plate_number: string;
  make_model: string;
  tank_capacity_litres: number;
  allowed_product: FuelProduct;
  daily_limit_litres: number | null;
  weekly_limit_litres: number | null;
  active: boolean;
  created_at: string;
}

// ─── Driver ──────────────────────────────────────────────────────────────────

export interface FuelDriver {
  id: string;
  account_id: string;
  name: string;
  phone: string;
  pin_hash: string;              // stored hashed - never shown
  rfid_tag: string | null;
  auth_method: AuthMethod;
  active: boolean;
  created_at: string;
}

// ─── Fueling Rules ───────────────────────────────────────────────────────────

export interface FuelingRule {
  id: string;
  account_id: string;
  label: string;
  max_litres_per_transaction: number | null;
  max_amount_per_transaction: number | null;
  allowed_start_hour: number | null;   // 0-23
  allowed_end_hour: number | null;
  allowed_products: FuelProduct;
  frequency_per_day: number | null;
  active: boolean;
}

// ─── Transaction ─────────────────────────────────────────────────────────────

export interface FuelPosTransaction {
  id: string;
  account_id: string;
  account_name: string;
  vehicle_id: string | null;
  vehicle_plate: string | null;
  driver_id: string | null;
  driver_name: string | null;
  date_time: string;
  pump_number: number;
  nozzle: number;
  product: string;
  litres: number;
  price_per_litre: number;
  total_amount: number;
  auth_method: AuthMethod;
  attendant_name: string;
  balance_before: number;
  balance_after: number;
  type: 'fuel' | 'lubricant' | 'top_up' | 'payment';
  reference: string;
  notes: string | null;
}

// ─── Invoice ─────────────────────────────────────────────────────────────────

export interface FuelInvoice {
  id: string;
  account_id: string;
  account_name: string;
  invoice_number: string;
  period_start: string;
  period_end: string;
  issued_date: string;
  due_date: string;
  subtotal: number;
  vat_amount: number;
  total_amount: number;
  amount_paid: number;
  status: InvoiceStatus;
  lines: InvoiceLine[];
}

export interface InvoiceLine {
  date: string;
  vehicle: string;
  product: string;
  litres: number;
  price: number;
  amount: number;
}

// ─── OTP Order ───────────────────────────────────────────────────────────────

export type OtpOrderStatus = 'pending' | 'fulfilled' | 'expired' | 'cancelled';

export interface OtpOrder {
  id: string;
  order_number: string;
  account_id: string;
  account_name: string;
  vehicle_plate: string | null;
  driver_name: string | null;
  product: FuelProduct;
  requested_litres: number | null;
  requested_amount: number | null;
  otp_code: string;
  status: OtpOrderStatus;
  created_at: string;
  expires_at: string;
  fulfilled_at: string | null;
  pump_number: number | null;
  attendant_name: string | null;
  notes: string | null;
}

// ─── Payment ─────────────────────────────────────────────────────────────────

export interface FuelPayment {
  id: string;
  account_id: string;
  account_name: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  allocated_to_invoice: string | null;
  recorded_by: string;
  notes: string | null;
}
