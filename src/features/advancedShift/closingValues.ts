import type { Tank } from '@/types/tanks';
import type { Pump } from '@/types/pumps';

export const paymentLabels = {
  moneySold: 'Money Sold', cashSales: 'Cash', cardSales: 'Card',
  creditSales: 'Account', mobileMoney: 'Mobile Money',
};
export type Payments = Record<keyof typeof paymentLabels, number>;
export const paymentKeys = Object.keys(paymentLabels) as (keyof Payments)[];
export type Dips = Record<string, { height?: number; litres?: number; version?:number;chartTank?:string;tolerance?:number;remarks?:string }>;
export interface AtgReading {
  tank_id: string;
  name: string;
  fuel_type: string;
  product_height_mm: number;
  volume_litres: number;
  temperature_c: number;
  status: Tank['status'];
  source: string;
  measured: boolean;
}
export interface PumpElectronicReading {
  pump_id: string;
  pump_number: number;
  nozzle_id: string;
  nozzle_number: number;
  fuel_type: string;
  totalizer: number;
}

function valid(value: number | undefined): value is number {
  return value !== undefined && value >= 0 && Number.isSafeInteger(Math.round(value * 100));
}

export function paymentSummary(values: Partial<Payments>) {
  const cents = (key: keyof Payments) => Math.round((values[key] ?? 0) * 100);
  const total = cents('cashSales') + cents('cardSales') + cents('creditSales') + cents('mobileMoney');
  return { total: total / 100, difference: (total - cents('moneySold')) / 100 };
}

export function completePayments(values: Partial<Payments>): values is Payments {
  return paymentKeys.every(key => valid(values[key]));
}

export function completeDips(tanks: Tank[], dips: Dips) {
  return tanks.length > 0 && tanks.every(tank => {
    const dip = dips[tank.id];
    return !!dip?.version && !!dip.chartTank && (!!dip.remarks?.trim() ||
      !['offline','sensor_fault'].includes(tank.status)&&Math.abs(tank.currentVolume-(dip.litres??0))<=(dip.tolerance??0)) && valid(dip?.height) && valid(dip?.litres) && (!tank.capacity || dip.litres <= tank.capacity);
  });
}

export function closingEntries(tanks: Tank[], dips: Dips) {
  if (!completeDips(tanks, dips)) throw new Error('Enter every tank closing dip.');
  return tanks.map(tank => {
    const dip = dips[tank.id];
    return {
      tank_id: tank.id, name: tank.name, fuelType: tank.fuelType,
      measured: tank.atgSource !== 'SIMULATOR' && !['offline','sensor_fault'].includes(tank.status)
        && Number.isFinite(tank.productHeight) && Number.isFinite(tank.currentVolume),
      atg_product_height_mm: tank.productHeight ?? 0, atg_volume_litres: tank.currentVolume,
      atg_temperature_c: tank.temperature ?? 0, manual_height_mm: dip.height!,
      manual_volume_litres: dip.litres!, variance_litres: dip.litres! - tank.currentVolume,
      chart_version:dip.version, chart_tank_id:dip.chartTank, remarks:dip.remarks, atg_time:tank.lastUpdated,
    };
  });
}

export function captureAtgReadings(tanks: Tank[]): AtgReading[] {
  return tanks.map(tank => ({
    tank_id: tank.id,
    name: tank.name,
    fuel_type: tank.fuelType,
    product_height_mm: tank.productHeight,
    volume_litres: tank.currentVolume,
    temperature_c: tank.temperature,
    status: tank.status,
    source: tank.atgSource,
    measured: tank.atgSource !== 'SIMULATOR' && !['offline', 'sensor_fault'].includes(tank.status)
      && Number.isFinite(tank.productHeight) && Number.isFinite(tank.currentVolume),
  }));
}

export function capturePumpReadings(pumps: Pump[]): PumpElectronicReading[] {
  return pumps.flatMap(pump => pump.nozzles.map(nozzle => ({
    pump_id: pump.id,
    pump_number: pump.number,
    nozzle_id: nozzle.id,
    nozzle_number: nozzle.number,
    fuel_type: nozzle.fuelType,
    totalizer: nozzle.totalizer,
  })));
}
