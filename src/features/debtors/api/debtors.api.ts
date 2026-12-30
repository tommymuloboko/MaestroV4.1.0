/**
 * Debtor API functions - wired to the real backend /api/debtors.
 * Maps between backend DTO shape and frontend Debtor type.
 */

import type {
    Debtor,
    DebtorVehicle,
    Driver,
    DebtorTransaction,
    DebtorAging,
    DebtorFuelTransaction,
    AvailablePtsTransaction,
    ShiftDebtorSummary,
    EnhancedCashupRequest,
    EnhancedCashupResponse,
} from '@/types/debtors';
import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';

// ─── Backend DTO ─────────────────────────────────────────────

interface DebtorDto {
    id: string;
    company_id: string;
    station_id: string;
    account_no: string | null;
    customer_name: string;
    contact_name: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    credit_limit: number;
    current_balance: number;
    term_days: number;
    opening_balance?: number;
    statement_type?: Debtor['statementType'];
    last_transaction_at?: string | null;
    status: 'active' | 'suspended' | 'closed';
    created_at: string;
}

interface DebtorsListResponse { success: boolean; count: number; debtors: DebtorDto[]; }
interface DebtorSingleResponse { success: boolean; debtor: DebtorDto; }

// ─── Mappers ─────────────────────────────────────────────────

const emptyContact = { name: '', telephone: '', fax: '', cell: '', email: '' };

function mapStatusIn(s: string): 'enabled' | 'disabled' | 'suspended' {
    if (s === 'active') return 'enabled';
    if (s === 'suspended') return 'suspended';
    return 'disabled';
}

function mapStatusOut(s: string): 'active' | 'suspended' | 'closed' {
    if (s === 'enabled') return 'active';
    if (s === 'suspended') return 'suspended';
    return 'closed';
}

function mapTermDays(days: number): Debtor['termsOfPayment'] {
    if (days <= 0) return 'Cash';
    if (days <= 30) return '30 Days';
    if (days <= 60) return '60 Days';
    return '90 Days';
}

function mapTermsOut(t: string): number {
    if (t === 'Cash' || t === 'COD') return 0;
    if (t === '30 Days') return 30;
    if (t === '60 Days') return 60;
    if (t === '90 Days') return 90;
    return 30;
}

// Older station servers expose the running balance and payment terms only.
// The opening snapshot and statement preference must never replace those values.
type Preferences = Pick<Debtor,'openingBalance' | 'statementType'>;
const preferenceKey = (d: DebtorDto) => ['maestro.legacy-debtor', d.company_id, d.station_id, d.id].join(':');
function preferences(d: DebtorDto): Preferences {
    let saved: Partial<Preferences> = {};
    if (d.statement_type == null || d.opening_balance == null) {
        try { saved = JSON.parse(localStorage.getItem(preferenceKey(d)) || '{}') || {}; }
        catch { /* Use station defaults if this device has no readable preferences. */ }
    }
    const cycle = d.statement_type ?? saved.statementType;
    return {
        statementType: cycle === 'weekly' || cycle === 'on_request' ? cycle : 'monthly',
        openingBalance: Number(d.opening_balance ?? saved.openingBalance) || 0,
    };
}

function savedDebtor(row: DebtorDto, settings: Partial<Preferences>, warnings: string[] = []) {
    if (row.opening_balance == null || row.statement_type == null) {
        const fallback = { ...preferences(row), ...settings };
        try { localStorage.setItem(preferenceKey(row), JSON.stringify(fallback)); }
        catch { warnings.push('This device could not save the billing preferences.'); }
    }
    return { debtor: dtoToDebtor(row), warnings };
}

function dtoToDebtor(d: DebtorDto): Debtor {
    return {
        id: d.id,
        stationId: d.station_id,
        accountNumber: d.account_no ?? '',
        companyName: d.customer_name,
        titleInitials: '',
        accountType: 'balance_brought_forward',
        vatRegNo: '',
        companyRegNo: '',
        contact1: { name: d.contact_name ?? '', telephone: d.phone ?? '', fax: '', cell: d.phone ?? '', email: d.email ?? '' },
        contact2: { ...emptyContact },
        postalAddress: '',
        physicalAddress: d.address ?? '',
        isMainAccount: true,
        mainAccountNo: '',
        mainAccountName: '',
        debtorCategory: '',
        creditLimit: Number(d.credit_limit ?? 0),
        termsOfPayment: mapTermDays(d.term_days ?? 30),
        chargeInterest: false,
        enterOrderNumber: false,
        enterOdometer: false,
        enterRegionCode: false,
        printBalance: 'system_default',
        ...preferences(d),
        sendViaPrint: true,
        sendViaEmail: false,
        accountStatus: mapStatusIn(d.status),
        settlementDiscountPct: 0,
        settlementTerms: 'Cash',
        tradeDiscountCategory: '',
        tradeDiscountPct: 0,
        currentBalance: Number(d.current_balance ?? 0),
        lastTransactionAt: d.last_transaction_at,
        deposit: 0,
        createdAt: d.created_at,
        updatedAt: d.created_at,
    };
}

// ─── Debtors CRUD ────────────────────────────────────────────

export async function getDebtors(): Promise<Debtor[]> {
    const station_id = getStoredUser()?.stationId || getStoredStationId();
    const rows = new Map<string, Debtor>();
    const limit = 200;
    for (let offset = 0; ; offset += limit) {
        const res = await api.get<DebtorsListResponse>(endpoints.debtors.list, {
            params: { station_id, limit, offset },
        });
        const batch = res.debtors ?? [];
        const before = rows.size;
        for (const row of batch) {
            if (!station_id || !row.station_id || row.station_id === station_id) rows.set(row.id, dtoToDebtor(row));
        }
        if (batch.length < limit || rows.size === before) break;
    }
    return [...rows.values()];
}

export async function getDebtor(id: string): Promise<Debtor | undefined> {
    try {
        const res = await api.get<DebtorSingleResponse>(endpoints.debtors.get(id));
        return dtoToDebtor(res.debtor);
    } catch {
        return undefined;
    }
}

export async function createDebtor(data: Partial<Debtor>) {
    const user = getStoredUser();
    const station_id = data.stationId || user?.stationId || getStoredStationId() || '';
    const company_id = user?.companyId || '';
    const status = mapStatusOut(data.accountStatus ?? 'enabled');
    const opening = data.openingBalance ?? 0;
    const statementType = data.statementType ?? 'monthly';

    const res = await api.post<DebtorSingleResponse>(endpoints.debtors.create, {
        company_id,
        station_id,
        account_no: data.accountNumber || undefined,
        customer_name: data.companyName,
        contact_name: data.contact1?.name || undefined,
        phone: data.contact1?.cell || data.contact1?.telephone || undefined,
        email: data.contact1?.email || undefined,
        address: data.physicalAddress || undefined,
        credit_limit: data.creditLimit ?? 0,
        term_days: mapTermsOut(data.termsOfPayment ?? 'Cash'),
        opening_balance: opening,
        statement_type: statementType,
        status,
    });
    let row = res.debtor;
    const warnings: string[] = [];
    // Only complete missing fields on a newly created account. Never replay an
    // adjustment on edit or retry it after a lost response.
    if (row.status !== status) {
        try { row = (await api.put<DebtorSingleResponse>(endpoints.debtors.update(row.id), { status })).debtor; }
        catch { /* The account already exists. Check what the server confirmed below. */ }
        if (row.status !== status) warnings.push('Check the account status. The requested change was not confirmed.');
    }
    if (opening > 0 && Number(row.current_balance) === 0 && row.opening_balance == null) {
        try {
            const result = await api.post<DebtorSingleResponse>(endpoints.debtors.adjustBalance(row.id), {
                amount: opening, type: 'correction', description: 'Opening balance',
            });
            row = result.debtor;
        } catch { /* Do not retry a balance posting after an ambiguous response. */ }
    }
    const confirmed = Number(row.current_balance) === opening;
    if (!confirmed) warnings.push('Verify the balance with the station before posting any adjustment.');
    return savedDebtor(row, { statementType, openingBalance: confirmed ? opening : 0 }, warnings);
}

export async function updateDebtor(id: string, data: Partial<Debtor>) {
    const payload: Record<string, unknown> = {};

    if (data.companyName !== undefined) payload.customer_name = data.companyName;
    if (data.accountNumber !== undefined) payload.account_no = data.accountNumber;
    if (data.contact1?.name !== undefined) payload.contact_name = data.contact1.name;
    if (data.contact1) payload.phone = data.contact1.cell || data.contact1.telephone || '';
    if (data.contact1?.email !== undefined) payload.email = data.contact1.email;
    if (data.physicalAddress !== undefined) payload.address = data.physicalAddress;
    if (data.creditLimit !== undefined) payload.credit_limit = data.creditLimit;
    if (data.termsOfPayment !== undefined) payload.term_days = mapTermsOut(data.termsOfPayment);
    if (data.accountStatus !== undefined) payload.status = mapStatusOut(data.accountStatus);
    if (data.statementType !== undefined) payload.statement_type = data.statementType;

    const res = await api.put<DebtorSingleResponse>(endpoints.debtors.update(id), payload);
    return savedDebtor(res.debtor, data.statementType ? {statementType: data.statementType} : {});
}

export async function deleteDebtor(id: string): Promise<void> {
    await api.delete(endpoints.debtors.delete(id));
}

// ─── Balance Adjustment ──────────────────────────────────────

export async function adjustDebtorBalance(
    id: string,
    amount: number,
    type: 'payment' | 'correction' | 'fuel_sale',
    description?: string,
): Promise<Debtor> {
    const res = await api.post<DebtorSingleResponse>(endpoints.debtors.adjustBalance(id), {
        amount, type, description,
    });
    return dtoToDebtor(res.debtor);
}

// ─── Vehicles (wired to backend /api/vehicles) ──────────────

interface VehiclesListResponse { success: boolean; count: number; vehicles: DebtorVehicle[]; }
interface VehicleSingleResponse { success: boolean; vehicle: DebtorVehicle; drivers?: Driver[]; }

export async function getDebtorVehicles(debtorId: string): Promise<DebtorVehicle[]> {
    const res = await api.get<VehiclesListResponse>(endpoints.vehicles.list, {
        params: { debtor_id: debtorId },
    });
    return res.vehicles ?? [];
}

export async function addDebtorVehicle(debtorId: string, data: Partial<DebtorVehicle>): Promise<DebtorVehicle> {
    const res = await api.post<VehicleSingleResponse>(endpoints.vehicles.create, {
        debtor_id: debtorId,
        account_id: data.account_id || null,
        number_plate: data.number_plate,
        mileage: data.mileage ?? 0,
        tank_capacity: data.tank_capacity || null,
        fuel_type: data.fuel_type || 'Diesel',
        is_active: data.is_active !== false,
    });
    return res.vehicle;
}

export async function updateDebtorVehicle(id: string, data: Partial<DebtorVehicle>): Promise<DebtorVehicle> {
    const res = await api.put<VehicleSingleResponse>(endpoints.vehicles.update(id), {
        debtor_id: data.debtor_id,
        account_id: data.account_id,
        number_plate: data.number_plate,
        mileage: data.mileage,
        tank_capacity: data.tank_capacity,
        fuel_type: data.fuel_type,
        is_active: data.is_active,
    });
    return res.vehicle;
}

export async function removeDebtorVehicle(_debtorId: string, vehicleId: string): Promise<void> {
    await api.delete(endpoints.vehicles.delete(vehicleId));
}

export async function getVehicleWithDrivers(vehicleId: string): Promise<VehicleSingleResponse> {
    return api.get<VehicleSingleResponse>(endpoints.vehicles.get(vehicleId));
}

// ─── Drivers (wired to backend /api/drivers) ─────────────────

interface DriversListResponse { success: boolean; count: number; drivers: Driver[]; }
interface DriverSingleResponse { success: boolean; driver: Driver; }

export async function getDrivers(vehicleId?: string): Promise<Driver[]> {
    const params: Record<string, string> = {};
    if (vehicleId) params.vehicle_id = vehicleId;
    const res = await api.get<DriversListResponse>(endpoints.drivers.list, { params });
    return res.drivers ?? [];
}

export async function getDriver(id: string): Promise<Driver> {
    const res = await api.get<DriverSingleResponse>(endpoints.drivers.get(id));
    return res.driver;
}

export async function createDriver(data: Partial<Driver>): Promise<Driver> {
    const res = await api.post<DriverSingleResponse>(endpoints.drivers.create, {
        vehicle_id: data.vehicle_id || null,
        full_name: data.full_name,
        nrc: data.nrc || null,
        nationality: data.nationality || 'Zambian',
        phone: data.phone || null,
        email: data.email || null,
        is_active: data.is_active !== false,
    });
    return res.driver;
}

export async function updateDriver(id: string, data: Partial<Driver>): Promise<Driver> {
    const res = await api.put<DriverSingleResponse>(endpoints.drivers.update(id), {
        vehicle_id: data.vehicle_id,
        full_name: data.full_name,
        nrc: data.nrc,
        nationality: data.nationality,
        phone: data.phone,
        email: data.email,
        is_active: data.is_active,
    });
    return res.driver;
}

export async function deleteDriver(id: string): Promise<void> {
    await api.delete(endpoints.drivers.delete(id));
}

// ─── Transactions & Balance ──────────────────────────────────

export async function getDebtorTransactions(debtorId: string): Promise<DebtorTransaction[]> {
    const sales = await getDebtorFuelTransactions({ debtor_id: debtorId, limit: 100 });
    return sales.filter(s => s.debtor_id === debtorId).map(s => ({
        id: s.id, debtorId, date: s.transaction_time, type: 'fuel_sale',
        docNo: s.pts_transaction_id, reference: s.number_plate || s.driver_name,
        description: s.fuel_grade + ' · Pump ' + s.pump_id,
        debit: Number(s.amount), credit: 0, createdAt: s.created_at,
    }));
}

// ─── Detailed Fuel Transactions (new system) ─────────────────

export async function getDebtorFuelTransactions(params?: {
    shift_id?: string;
    debtor_id?: string;
    start_date?: string;
    end_date?: string;
    limit?: number;
    offset?: number;
}): Promise<DebtorFuelTransaction[]> {
    const res = await api.get<{
        success: boolean;
        count: number;
        transactions: DebtorFuelTransaction[];
    }>(endpoints.debtorTransactions.list, { params });
    return res.transactions ?? [];
}

export async function getDebtorFuelTransaction(id: string): Promise<DebtorFuelTransaction | null> {
    try {
        const res = await api.get<{
            success: boolean;
            transaction: DebtorFuelTransaction;
        }>(endpoints.debtorTransactions.get(id));
        return res.transaction;
    } catch {
        return null;
    }
}

export async function createDebtorFuelTransaction(
    data: Omit<DebtorFuelTransaction, 'id' | 'created_at' | 'updated_at'>
): Promise<DebtorFuelTransaction> {
    const res = await api.post<{
        success: boolean;
        transaction: DebtorFuelTransaction;
    }>(endpoints.debtorTransactions.create, data);
    return res.transaction;
}

export async function updateDebtorFuelTransaction(
    id: string,
    data: Partial<Pick<DebtorFuelTransaction, 'driver_name' | 'vehicle_id' | 'amount' | 'volume' | 'fuel_grade' | 'price_per_litre'>>
): Promise<DebtorFuelTransaction> {
    const res = await api.put<{
        success: boolean;
        transaction: DebtorFuelTransaction;
    }>(endpoints.debtorTransactions.update(id), data);
    return res.transaction;
}

export async function deleteDebtorFuelTransaction(id: string): Promise<void> {
    await api.delete(endpoints.debtorTransactions.delete(id));
}

export async function getAvailablePtsTransactions(shiftId: string, pumpId?: number): Promise<AvailablePtsTransaction[]> {
    const res = await api.get<{
        success: boolean;
        count: number;
        available_transactions: AvailablePtsTransaction[];
    }>(endpoints.debtorTransactions.availablePts(shiftId), {
        params: pumpId ? { pump_id: pumpId } : undefined,
    });
    return res.available_transactions ?? [];
}

export async function getShiftDebtorSummary(shiftId: string): Promise<ShiftDebtorSummary> {
    const res = await api.get<ShiftDebtorSummary>(endpoints.debtorTransactions.shiftSummary(shiftId));
    return res;
}

// ─── Enhanced Cashup ─────────────────────────────────────────

export async function submitEnhancedCashup(
    shiftId: string,
    data: EnhancedCashupRequest
): Promise<EnhancedCashupResponse> {
    const res = await api.post<EnhancedCashupResponse>(
        endpoints.stationShifts.enhancedCashup(shiftId),
        data
    );
    return res;
}

export async function getDebtorBalance(): Promise<DebtorAging | null> {
    // TODO: Wire to backend when aging endpoint is available
    return null;
}
