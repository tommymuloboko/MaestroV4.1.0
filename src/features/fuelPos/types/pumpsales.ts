/**
 * Pump Sales Types - Attendant Transaction Management in POS
 */

export type TransactionStatus = 'Pending' | 'Added to Cart' | 'Cleared';

/**
 * Attendant transaction record displayed in Pump Sales popup
 */
export interface PumpSalesTransaction {
  id: string;
  pumpNo: number;
  attendantName: string;
  attendantId: string;
  qtyLitres: number;
  amount: number;
  txNo: string;
  product: 'Diesel' | 'Petrol';
  time: string; // ISO timestamp
  status: TransactionStatus;
}

/**
 * Cart item (can be single sale or bulk attendant sales)
 */
export interface CartTransaction {
  id: string;
  transactionIds: string[]; // Original transaction IDs being added
  description: string; // e.g., "John's Sales - Pump 02" or "Pump 02 All Sales"
  quantity: number; // Number of transactions
  amount: number;
  attendantName?: string;
  pumpNo: number;
  status: TransactionStatus;
  addedAt: string;
}

/**
 * Payment record
 */
export type PaymentMethod = 'cash' | 'card' | 'mobile_money' | 'split_payment' | 'account_customer';

export interface CartPayment {
  method: PaymentMethod;
  amount: number;
  reference?: string; // For card/mobile/account reference
  accountCustomerId?: string; // For account customer
}

/**
 * Complete cart with transactions and payment info
 */
export interface PosCart {
  items: CartTransaction[];
  subtotal: number;
  vat: number;
  total: number;
  payments: CartPayment[];
}

// ─── Quick Clear Attendant ───────────────────────────────────────────────────

/**
 * Summary row shown in the Quick Clear attendant selection list
 */
export interface AttendantPendingSummary {
  attendantId: string;
  attendantName: string;
  /** Pump numbers that have pending sales for this attendant */
  pumpsUsed: number[];
  pendingTxCount: number;
  totalLitres: number;
  totalAmount: number;
}

/**
 * A single transaction in the Quick Clear attendant detail view
 */
export interface QuickClearTransaction {
  id: string;
  pumpNo: number;
  txNo: string;
  product: 'Diesel' | 'Petrol';
  qtyLitres: number;
  amount: number;
  time: string; // ISO timestamp
  status: TransactionStatus;
  selected?: boolean;
}

/**
 * Clearance record saved after successful payment
 */
export interface ClearanceRecord {
  id: string;
  attendantId: string;
  attendantName: string;
  cashierId: string;
  cashierName: string;
  shiftId: string;
  clearedAt: string;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  transactionIds: string[];
  totalAmount: number;
  totalLitres: number;
}
