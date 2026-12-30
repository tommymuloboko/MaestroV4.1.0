/**
 * React Query hooks for the Debtors module.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import type { Debtor, DebtorVehicle, Driver, DebtorFuelTransaction, EnhancedCashupRequest } from '@/types/debtors';
import {
    getDebtors,
    getDebtor,
    createDebtor,
    updateDebtor,
    deleteDebtor,
    getDebtorVehicles,
    addDebtorVehicle,
    updateDebtorVehicle,
    removeDebtorVehicle,
    getDrivers,
    createDriver,
    updateDriver,
    deleteDriver,
    getDebtorTransactions,
    getDebtorBalance,
    getDebtorFuelTransactions,
    getDebtorFuelTransaction,
    createDebtorFuelTransaction,
    updateDebtorFuelTransaction,
    deleteDebtorFuelTransaction,
    getAvailablePtsTransactions,
    getShiftDebtorSummary,
    submitEnhancedCashup,
} from './debtors.api';

// ─── Query Keys ──────────────────────────────────────────────

export const debtorKeys = {
    all: ['debtors'] as const,
    lists: () => [...debtorKeys.all, 'list'] as const,
    detail: (id: string) => [...debtorKeys.all, 'detail', id] as const,
    vehicles: (id: string) => [...debtorKeys.all, 'vehicles', id] as const,
    transactions: (id: string) => [...debtorKeys.all, 'transactions', id] as const,
    balance: (id: string) => [...debtorKeys.all, 'balance', id] as const,
} as const;

export const driverKeys = {
    all: ['drivers'] as const,
    lists: (vehicleId?: string) => [...driverKeys.all, 'list', vehicleId ?? 'all'] as const,
    detail: (id: string) => [...driverKeys.all, 'detail', id] as const,
} as const;

export const debtorFuelTransactionKeys = {
    all: ['debtorFuelTransactions'] as const,
    lists: (params?: DebtorFuelTransactionParams) => [...debtorFuelTransactionKeys.all, 'list', params] as const,
    detail: (id: string) => [...debtorFuelTransactionKeys.all, 'detail', id] as const,
    availablePts: (shiftId: string, pumpId?: number) => [...debtorFuelTransactionKeys.all, 'availablePts', shiftId, pumpId] as const,
    shiftSummary: (shiftId: string) => [...debtorFuelTransactionKeys.all, 'shiftSummary', shiftId] as const,
} as const;

// ─── Queries ─────────────────────────────────────────────────

export function useDebtors() {
    const { user } = useAuth();
    return useQuery({
        queryKey: [...debtorKeys.lists(), user?.companyId, user?.stationId],
        queryFn: getDebtors,
    });
}

export function useDebtor(id: string | undefined) {
    return useQuery({
        queryKey: debtorKeys.detail(id ?? ''),
        queryFn: () => getDebtor(id!),
        enabled: !!id,
    });
}

export function useDebtorVehicles(debtorId: string | undefined) {
    return useQuery({
        queryKey: debtorKeys.vehicles(debtorId ?? ''),
        queryFn: () => getDebtorVehicles(debtorId!),
        enabled: !!debtorId,
    });
}

export function useDebtorTransactions(debtorId: string | undefined) {
    return useQuery({
        queryKey: debtorKeys.transactions(debtorId ?? ''),
        queryFn: () => getDebtorTransactions(debtorId!),
        enabled: !!debtorId,
    });
}

export function useDebtorBalance(debtorId: string | undefined) {
    return useQuery({
        queryKey: debtorKeys.balance(debtorId ?? ''),
        queryFn: () => getDebtorBalance(),
        enabled: !!debtorId,
    });
}

// ─── Mutations ───────────────────────────────────────────────

export function useCreateDebtor() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data: Partial<Debtor>) => createDebtor(data),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: debtorKeys.lists() });
        },
    });
}

export function useUpdateDebtor() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }: { id: string; data: Partial<Debtor> }) => updateDebtor(id, data),
        onSuccess: (_result, { id }) => {
            void qc.invalidateQueries({ queryKey: debtorKeys.lists() });
            void qc.invalidateQueries({ queryKey: debtorKeys.detail(id) });
        },
    });
}

export function useDeleteDebtor() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => deleteDebtor(id),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: debtorKeys.lists() });
        },
    });
}

export function useAddVehicle() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ debtorId, data }: { debtorId: string; data: Partial<DebtorVehicle> }) =>
            addDebtorVehicle(debtorId, data),
        onSuccess: (_result, { debtorId }) => {
            void qc.invalidateQueries({ queryKey: debtorKeys.vehicles(debtorId) });
        },
    });
}

export function useUpdateVehicle() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }: { id: string; data: Partial<DebtorVehicle> }) =>
            updateDebtorVehicle(id, data),
        onSuccess: (_result, { data }) => {
            if (data.debtor_id) {
                void qc.invalidateQueries({ queryKey: debtorKeys.vehicles(data.debtor_id) });
            }
            void qc.invalidateQueries({ queryKey: debtorKeys.all });
        },
    });
}

export function useRemoveVehicle() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ debtorId, vehicleId }: { debtorId: string; vehicleId: string }) =>
            removeDebtorVehicle(debtorId, vehicleId),
        onSuccess: (_result, { debtorId }) => {
            void qc.invalidateQueries({ queryKey: debtorKeys.vehicles(debtorId) });
        },
    });
}

// ─── Driver Queries ──────────────────────────────────────────

export function useDrivers(vehicleId?: string) {
    return useQuery({
        queryKey: driverKeys.lists(vehicleId),
        queryFn: () => getDrivers(vehicleId),
    });
}

// ─── Driver Mutations ────────────────────────────────────────

export function useCreateDriver() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data: Partial<Driver>) => createDriver(data),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: driverKeys.all });
        },
    });
}

export function useUpdateDriver() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }: { id: string; data: Partial<Driver> }) => updateDriver(id, data),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: driverKeys.all });
        },
    });
}

export function useDeleteDriver() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => deleteDriver(id),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: driverKeys.all });
        },
    });
}

// ─── Debtor Fuel Transactions (new system) ───────────────────

interface DebtorFuelTransactionParams {
    shift_id?: string;
    debtor_id?: string;
    start_date?: string;
    end_date?: string;
    limit?: number;
    offset?: number;
}

export function useDebtorFuelTransactions(params?: DebtorFuelTransactionParams) {
    return useQuery({
        queryKey: debtorFuelTransactionKeys.lists(params),
        queryFn: () => getDebtorFuelTransactions(params),
    });
}

export function useDebtorFuelTransaction(id: string) {
    return useQuery({
        queryKey: debtorFuelTransactionKeys.detail(id),
        queryFn: () => getDebtorFuelTransaction(id),
        enabled: !!id,
    });
}

export function useAvailablePtsTransactions(shiftId: string, pumpId?: number) {
    return useQuery({
        queryKey: debtorFuelTransactionKeys.availablePts(shiftId, pumpId),
        queryFn: () => getAvailablePtsTransactions(shiftId, pumpId),
        enabled: !!shiftId,
    });
}

export function useShiftDebtorSummary(shiftId: string) {
    return useQuery({
        queryKey: debtorFuelTransactionKeys.shiftSummary(shiftId),
        queryFn: () => getShiftDebtorSummary(shiftId),
        enabled: !!shiftId,
    });
}

// ─── Debtor Fuel Transaction Mutations ───────────────────────

export function useCreateDebtorFuelTransaction() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data: Omit<DebtorFuelTransaction, 'id' | 'created_at' | 'updated_at'>) =>
            createDebtorFuelTransaction(data),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: debtorFuelTransactionKeys.all });
            void qc.invalidateQueries({ queryKey: debtorKeys.all });
        },
    });
}

export function useUpdateDebtorFuelTransaction() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }: { 
            id: string; 
            data: Partial<Pick<DebtorFuelTransaction, 'driver_name' | 'vehicle_id' | 'amount' | 'volume' | 'fuel_grade' | 'price_per_litre'>>
        }) => updateDebtorFuelTransaction(id, data),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: debtorFuelTransactionKeys.all });
            void qc.invalidateQueries({ queryKey: debtorKeys.all });
        },
    });
}

export function useDeleteDebtorFuelTransaction() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => deleteDebtorFuelTransaction(id),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: debtorFuelTransactionKeys.all });
            void qc.invalidateQueries({ queryKey: debtorKeys.all });
        },
    });
}

// ─── Enhanced Cashup ─────────────────────────────────────────

export function useSubmitEnhancedCashup() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ shiftId, data }: { shiftId: string; data: EnhancedCashupRequest }) =>
            submitEnhancedCashup(shiftId, data),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: debtorFuelTransactionKeys.all });
            void qc.invalidateQueries({ queryKey: debtorKeys.all });
            void qc.invalidateQueries({ queryKey: ['shifts'] });
            void qc.invalidateQueries({ queryKey: ['cashups'] });
        },
    });
}
