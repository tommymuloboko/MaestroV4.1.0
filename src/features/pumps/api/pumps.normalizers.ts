import type { Pump, PumpStatus } from '@/types/pumps';

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function number(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback;
}

export function normalizePumpStatus(value: unknown): PumpStatus | undefined {
  if (typeof value !== 'string') return undefined;
  const status = value.toLowerCase();
  if (/offline|finished|closed/.test(status)) return 'offline';
  if (/error|fault|alarm/.test(status)) return 'error';
  if (/filling|fueling|dispensing/.test(status)) return 'fueling';
  if (/calling|nozzle/.test(status)) return 'calling';
  if (/authorized/.test(status)) return 'authorized';
  if (/idle/.test(status)) return 'idle';
  return undefined;
}

export function normalizePump(payload: unknown): Pump {
  const root = record(payload);
  const pump = record(root?.data) ?? record(root?.pump) ?? root;
  if (!pump) throw new Error('Invalid controller pump response');
  const data = record(pump.Data) ?? pump;
  const pumpNumber = number(data.Pump ?? pump.pump ?? pump.number ?? pump.pumpNumber ?? pump.pumpId ?? pump.Id);
  if (pumpNumber === undefined || !Number.isInteger(pumpNumber) || pumpNumber <= 0) {
    throw new Error('Controller pump response is missing a valid pump number');
  }

  const now = new Date().toISOString();
  const status = normalizePumpStatus(pump._resolvedStatus ?? data._resolvedStatus ?? data.State ?? pump.status)
    ?? normalizePumpStatus(pump.Type) ?? 'offline';
  const nozzles: Pump['nozzles'] = [];
  if (Array.isArray(data.nozzles)) {
    for (const entry of data.nozzles) {
      const nozzle = record(entry);
      const nozzleNumber = number(nozzle?.number);
      if (!nozzle || nozzleNumber === undefined) throw new Error('Invalid controller nozzle response');
      nozzles.push({
        id: String(nozzle.id ?? `P${pumpNumber}-N${nozzleNumber}`),
        number: nozzleNumber,
        fuelType: text(nozzle.fuelType, 'Unknown'),
        fuelTypeId: String(nozzle.fuelTypeId ?? nozzleNumber),
        totalizer: number(nozzle.totalizer) ?? 0,
      });
    }
  } else if (Array.isArray(data.NozzlePrices)) {
    data.NozzlePrices.forEach((price, index) => {
      if ((number(price) ?? 0) <= 0) return;
      const nozzleNumber = index + 1;
      const last = nozzleNumber === number(data.LastNozzle);
      nozzles.push({
        id: `P${pumpNumber}-N${nozzleNumber}`,
        number: nozzleNumber,
        fuelType: last ? text(data.LastFuelGradeName, 'Fuel') : `Grade ${nozzleNumber}`,
        fuelTypeId: String(last ? data.LastFuelGradeId ?? nozzleNumber : nozzleNumber),
        totalizer: last ? number(data.LastTotalVolume) ?? 0 : 0,
      });
    });
  }
  if (nozzles.length === 0 && typeof data.FuelGradeName === 'string') {
    const nozzleNumber = number(data.Nozzle) ?? 1;
    nozzles.push({
      id: `P${pumpNumber}-N${nozzleNumber}`,
      number: nozzleNumber,
      fuelType: data.FuelGradeName,
      fuelTypeId: String(data.FuelGradeId ?? nozzleNumber),
      totalizer: 0,
    });
  }

  const result: Pump = {
    id: String(pumpNumber),
    number: pumpNumber,
    name: text(pump.name, `Pump ${pumpNumber}`),
    status,
    nozzles,
    lastUpdated: text(pump.lastUpdate ?? pump.lastUpdated ?? data.LastDateTime, now),
  };
  const transaction = record(data.currentTransaction);
  if (transaction) {
    const volume = number(transaction.volume);
    const amount = number(transaction.amount);
    if (volume === undefined || amount === undefined) throw new Error('Invalid controller pump transaction');
    result.currentTransaction = {
      volume,
      amount,
      fuelType: text(transaction.fuelType, 'Unknown'),
      startTime: text(transaction.startTime, now),
    };
  } else if (status === 'fueling' && number(data.Volume) !== undefined) {
    result.currentTransaction = {
      volume: number(data.Volume) ?? 0,
      amount: number(data.Amount) ?? 0,
      fuelType: text(data.FuelGradeName, 'Unknown'),
      startTime: text(data.DateTimeStart, now),
    };
  } else if ((number(data.LastVolume) ?? 0) > 0) {
    result.currentTransaction = {
      volume: number(data.LastVolume) ?? 0,
      amount: number(data.LastAmount) ?? 0,
      fuelType: text(data.LastFuelGradeName, 'Unknown'),
      startTime: text(data.LastDateTimeStart, now),
    };
  }
  return result;
}

export function normalizePumpsResponse(payload: unknown): Pump[] {
  const root = record(payload);
  const data = record(root?.data);
  const collection = Array.isArray(payload) ? payload
    : [root?.data, root?.pumps, root?.items, root?.results, data?.pumps, data?.items, data?.results]
      .find(Array.isArray);
  if (!collection) throw new Error('Invalid controller pumps response: expected an array');
  return collection.map(normalizePump);
}

export interface ControllerPumpTransaction {
  DateTime: string;
  Pump: number;
  FuelGradeName: string;
  Transaction: string;
  Volume: number;
  Amount: number;
  Price: number;
  TotalVolume?: number;
}

export function normalizePumpTransactions(payload: unknown): ControllerPumpTransaction[] {
  const root = record(payload);
  const rows = Array.isArray(payload) ? payload : root?.data ?? root?.transactions;
  if (!Array.isArray(rows)) throw new Error('Invalid controller pump transactions response');
  return rows.map((entry) => {
    const row = record(entry);
    if (!row) throw new Error('Invalid controller pump transaction');
    const volume = number(row.Volume ?? row.volume);
    const amount = number(row.Amount ?? row.amount);
    const price = number(row.Price ?? row.unitPrice);
    const pump = number(row.Pump ?? row.pumpId);
    const dateTime = row.DateTime ?? row.timestamp;
    const transaction = row.Transaction ?? row.pts2TransactionId ?? row.transactionNumber ?? row.id;
    if (volume === undefined || amount === undefined || price === undefined || pump === undefined
      || typeof dateTime !== 'string' || !Number.isFinite(Date.parse(dateTime))
      || (typeof transaction !== 'string' && typeof transaction !== 'number')) {
      throw new Error('Controller pump transaction is missing required fields');
    }
    return {
      DateTime: dateTime,
      Pump: pump,
      FuelGradeName: text(row.FuelGradeName ?? row.fuelType, 'Unknown'),
      Transaction: String(transaction),
      Volume: volume,
      Amount: amount,
      Price: price,
      TotalVolume: number(row.TotalVolume),
    };
  });
}
