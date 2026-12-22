export type PumpStatus = 'idle' | 'calling' | 'authorized' | 'fueling' | 'offline' | 'error';

export interface Pump {
  id: string;
  number: number;
  name: string;
  status: PumpStatus;
  configurationConfirmed?: boolean;
  configurationInferred?: boolean;
  statusUnknown?: boolean;
  offlineSince?: string;
  nozzles: Nozzle[];
  currentTransaction?: CurrentTransaction;
  lastUpdated: string;
}

export interface Nozzle {
  id: string;
  number: number;
  fuelType: string;
  fuelTypeId: string;
  totalizer: number;
}

export interface CurrentTransaction {
  nozzle?: number;
  price?: number;
  targetVolume?: number;
  attendant?: string;
  attendantId?: string;
  tag?: string;
  transactionNumber?: string;
  vehicle?: string;
  volume: number;
  amount: number;
  fuelType: string;
  startTime: string;
}

export interface PumpTotals {
  pumpId: string;
  pumpNumber: number;
  totalVolume: number;
  totalAmount: number;
  transactionCount: number;
  byNozzle: Record<string, { volume: number; amount: number }>;
}
