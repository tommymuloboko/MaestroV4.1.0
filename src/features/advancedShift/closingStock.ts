import type { AtgReading, Payments, PumpElectronicReading } from './closingValues';
export interface ClosingStockRecord {
  payments?: Payments;
  atgReadings?: AtgReading[];
  pumpReadings?: PumpElectronicReading[];
  station_id?: string;
  id: string;
  shift_id: string;
  shift_number: string;
  recorded_at: string;
  tanks: ClosingTankEntry[];
}

export interface ClosingTankEntry {
  measured?: boolean;
  name: string;                  // e.g. "Diesel", "Unleaded"
  atg_product_height_mm: number;
  atg_volume_litres: number;
  atg_temperature_c: number;
  manual_height_mm: number;
  manual_volume_litres: number;
  variance_litres: number;       // manual_volume - atg_volume
  chart_version?: number; chart_tank_id?:string; remarks?:string; atg_time?:string;
}

// ─── Storage helpers ─────────────────────────────────────────────────────────

export const STORAGE_KEY = 'closingStockReports';

export function loadRecords(): ClosingStockRecord[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function saveRecord(record: ClosingStockRecord) {
  const records: ClosingStockRecord[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
  const all = records.filter(old => old.id !== record.id || old.station_id !== record.station_id);
  all.unshift(record);                     // newest first
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

/** Latest closing stock - used as opening stock for the new shift */
export function getLatestClosingStock(): ClosingStockRecord | null {
  const all = loadRecords();
  return all.length > 0 ? all[0] : null;
}

