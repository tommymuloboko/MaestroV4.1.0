/**
 * Debtor types - mirrors the Supabase schema and Hipos Debtors Maintenance screens.
 */

// ─── Account Types ───────────────────────────────────────────

export type DebtorAccountType = 'balance_brought_forward' | 'open_item';
export type DebtorAccountStatus = 'enabled' | 'disabled' | 'suspended';
export type DebtorTermsOfPayment = 'Cash' | 'COD' | '30 Days' | '60 Days' | '90 Days';
export type DebtorStatementType = 'monthly' | 'weekly' | 'on_request';

// ─── Main Debtor ─────────────────────────────────────────────

export interface ContactDetails {
    name: string;
    telephone: string;
    fax: string;
    cell: string;
    email: string;
}

export interface Debtor {
    id: string;
    stationId: string;

    // General
    accountNumber: string;
    companyName: string;
    titleInitials: string;
    accountType: DebtorAccountType;
    vatRegNo: string;
    companyRegNo: string;
    contact1: ContactDetails;
    contact2: ContactDetails;
    postalAddress: string;
    physicalAddress: string;

    // Settings
    isMainAccount: boolean;
    mainAccountNo: string;
    mainAccountName: string;
    debtorCategory: string;
    creditLimit: number;
    termsOfPayment: DebtorTermsOfPayment;
    chargeInterest: boolean;
    enterOrderNumber: boolean;
    enterOdometer: boolean;
    enterRegionCode: boolean;
    printBalance: string;
    statementType: DebtorStatementType;
    sendViaPrint: boolean;
    sendViaEmail: boolean;
    accountStatus: DebtorAccountStatus;

    // Discount
    settlementDiscountPct: number;
    settlementTerms: string;
    tradeDiscountCategory: string;
    tradeDiscountPct: number;

    // Balances
    openingBalance: number;
    currentBalance: number;
    deposit: number;
    lastTransactionAt?: string | null;

    createdAt: string;
    updatedAt: string;
}

// ─── Vehicles ────────────────────────────────────────────────

export interface DebtorVehicle {
    id: string;
    debtor_id: string;
    account_id: string | null;
    number_plate: string;
    mileage: number;
    tank_capacity: number | null;
    fuel_type: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    // Joined fields
    debtor_name?: string;
    debtor_account?: string;
}

// ─── Drivers ─────────────────────────────────────────────────

export interface Driver {
    id: string;
    vehicle_id: string | null;
    full_name: string;
    nrc: string | null;
    nationality: string;
    phone: string | null;
    email: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    // Joined fields
    number_plate?: string;
    fuel_type?: string;
    debtor_name?: string;
}

// ─── Transactions ────────────────────────────────────────────

export type DebtorTransactionType = 'invoice' | 'credit_note' | 'payment' | 'debit_note' | 'fuel_sale';

export interface DebtorTransaction {
    id: string;
    debtorId: string;
    date: string;
    type: DebtorTransactionType;
    docNo: string;
    reference: string;
    description: string;
    debit: number;
    credit: number;
    createdAt: string;
}

// ─── Detailed Fuel Transactions (new system) ─────────────────

export interface DebtorFuelTransaction {
    id: string;
    shift_id: string;
    debtor_id: string;
    pts_transaction_id: string;
    driver_name: string;
    vehicle_id: string | null;
    pump_id: number;
    amount: number;
    volume: number;
    fuel_grade: string;
    price_per_litre: number;
    transaction_time: string;
    created_at: string;
    updated_at: string;
    // Joined fields from API
    customer_name?: string;
    account_no?: string;
    number_plate?: string;
    fuel_type?: string;
}

export interface AvailablePtsTransaction {
    id: string;
    transaction_id: string;
    pump_id: number;
    amount: number;
    volume: number;
    fuel_grade: string;
    price_per_litre: number;
    transaction_date: string;
    pump_name?: string;
}

export interface DebtorTransactionSummary {
    debtor_id: string;
    customer_name: string;
    account_no: string;
    transaction_count: number;
    total_amount: number;
    total_volume: number;
}

export interface ShiftDebtorSummary {
    shift_id: string;
    debtor_summary: DebtorTransactionSummary[];
    totals: {
        total_transactions: number;
        total_amount: number;
        total_volume: number;
    };
}

// ─── Enhanced Cashup Types ───────────────────────────────────

export interface EnhancedCashupDebtorTransaction {
    debtor_id: string;
    pts_transaction_id: string;
    driver_name: string;
    vehicle_id?: string;
    amount: number;
    volume: number;
    fuel_grade: string;
    price_per_litre: number;
    transaction_time: string;
}

export interface EnhancedCashupRequest {
    pump_id: number;
    attendant_id?: string;
    declared_card?: number;
    declared_mobile?: number;
    declared_cash?: number;
    debtor_transactions: EnhancedCashupDebtorTransaction[];
}

export interface EnhancedCashupResponse {
    success: boolean;
    cashup: any; // Standard cashup record
    debtor_transactions: DebtorFuelTransaction[];
    summary: {
        pts_total: number;
        declared_total: number;
        declared_debtor_total: number;
        debtor_transaction_count: number;
        variance: number;
        status: 'matched' | 'over' | 'short';
    };
}

// ─── Aging ───────────────────────────────────────────────────

export interface DebtorAging {
    debtorId: string;
    currentAmount: number;
    days30: number;
    days60: number;
    days90: number;
    days120Plus: number;
    updatedAt: string;
}

// ─── Form input type (for create / edit) ─────────────────────

export type DebtorFormData = Omit<Debtor, 'id' | 'createdAt' | 'updatedAt' | 'currentBalance'>;
