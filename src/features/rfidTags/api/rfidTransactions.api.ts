/**
 * RFID Transactions API - calls /api/rfid/transactions on the backend.
 */

import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

// ─── Types ──────────────────────────────────────────────────────

export interface RfidTransactionDto {
  transaction_id: number;
  authorization_id: number | null;
  pump_id: string | null;
  attendant_id: string | null;
  tag_number: string;
  pts_transaction_number: string | null;
  nozzle_number: number | null;
  fuel_grade_id: string | null;
  fuel_grade_name: string | null;
  volume: number | null;
  price: number | null;
  amount: number | null;
  start_datetime: string | null;
  end_datetime: string | null;
  status: string;
  created_at: string;
  attendant_name: string | null;
  pump_name: string | null;
}

interface TransactionsListResponse {
  success: boolean;
  count: number;
  transactions: RfidTransactionDto[];
}

// ─── API Functions ──────────────────────────────────────────────

export async function getRfidTransactions(params?: {
  limit?: number;
  from?: string;
  to?: string;
  attendant_id?: string;
  status?: string;
}): Promise<RfidTransactionDto[]> {
  const res = await api.get<TransactionsListResponse>(endpoints.rfidTransactions.list, {
    params: {
      ...(params?.limit && { limit: String(params.limit) }),
      ...(params?.from && { from: params.from }),
      ...(params?.to && { to: params.to }),
      ...(params?.attendant_id && { attendant_id: params.attendant_id }),
      ...(params?.status && { status: params.status }),
    },
  });
  return res.transactions ?? [];
}
