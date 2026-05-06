/**
 * Pump Sales API – Fetch uncleared attendant transactions for POS
 */

import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type { PumpSalesTransaction } from '../types/pumpsales';

// ---------------------------------------------------------------------------
// Demo data – shown when the backend is offline
// ---------------------------------------------------------------------------
const DEMO_TX: PumpSalesTransaction[] = [
  { id: 'tx-001', pumpNo: 1, txNo: 'TXN-1001', attendantId: 'att-1', attendantName: 'Mary Banda',   product: 'Diesel',   qtyLitres: 25.50, amount: 382.50, time: '08:15', status: 'Pending' },
  { id: 'tx-002', pumpNo: 1, txNo: 'TXN-1002', attendantId: 'att-1', attendantName: 'Mary Banda',   product: 'Diesel',   qtyLitres: 30.00, amount: 450.00, time: '09:32', status: 'Pending' },
  { id: 'tx-003', pumpNo: 1, txNo: 'TXN-1003', attendantId: 'att-2', attendantName: 'John Phiri',   product: 'Unleaded', qtyLitres: 15.00, amount: 247.50, time: '10:10', status: 'Pending' },
  { id: 'tx-004', pumpNo: 2, txNo: 'TXN-2001', attendantId: 'att-3', attendantName: 'Peter Mwale',  product: 'Diesel',   qtyLitres: 40.00, amount: 600.00, time: '07:55', status: 'Pending' },
  { id: 'tx-005', pumpNo: 2, txNo: 'TXN-2002', attendantId: 'att-3', attendantName: 'Peter Mwale',  product: 'Diesel',   qtyLitres: 22.00, amount: 330.00, time: '11:20', status: 'Pending' },
  { id: 'tx-006', pumpNo: 3, txNo: 'TXN-3001', attendantId: 'att-4', attendantName: 'Ruth Tembo',   product: 'Unleaded', qtyLitres: 18.00, amount: 297.00, time: '08:45', status: 'Pending' },
];

/**
 * Fetch all uncleared transactions for a specific pump.
 * Falls back to demo data when the backend is unreachable.
 */
export function usePumpSalesTransactions(pumpId: number | null, enabled: boolean = true) {
  return useQuery({
    queryKey: ['pump-sales', pumpId],
    queryFn: async () => {
      if (!pumpId) return [];

      try {
        const data = await api.get<PumpSalesTransaction[]>(
          endpoints.pumps.transactions(String(pumpId))
        );
        return data.filter((tx) => tx.status === 'Pending');
      } catch {
        // Backend offline – return demo data for this pump
        return DEMO_TX.filter((tx) => tx.pumpNo === pumpId && tx.status === 'Pending');
      }
    },
    enabled: enabled && pumpId !== null,
  });
}

/**
 * Mark transactions as cleared (after successful payment)
 */
export function useClearTransactions() {
  return useMutation({
    mutationFn: async (transactionIds: string[]) => {
      return api.post('/transactions/clear', { transactionIds });
    },
  });
}

/**
 * Add transaction to cart (mark as "Added to Cart")
 */
export function useAddTransactionToCart() {
  return useMutation({
    mutationFn: async (transactionIds: string[]) => {
      return api.post('/transactions/cart', { transactionIds });
    },
  });
}
