import { getApiService } from '@/lib/api/apiAdapter';

export async function getPumps() {
  const svc = await getApiService();
  return svc.getPumps();
}

export async function getPump(id: string) {
  const svc = await getApiService();
  return svc.getPump(id);
}

export const getPumpStatus = getPumps;

export async function getPumpTransactions(pumpId: string) {
  const svc = await getApiService();
  return svc.getPumpTransactions(pumpId);
}
