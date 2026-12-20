import type { Tank } from '@/types/tanks';

export const paymentLabels = {
  moneySold: 'Money Sold', cashSales: 'Cash', cardSales: 'Card',
  creditSales: 'Account', mobileMoney: 'Mobile Money',
};
export type Payments = Record<keyof typeof paymentLabels, number>;
export const paymentKeys = Object.keys(paymentLabels) as (keyof Payments)[];
export type Dips = Record<string, { height?: number; litres?: number }>;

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
    return valid(dip?.height) && valid(dip?.litres) && (!tank.capacity || dip.litres <= tank.capacity);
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
      manual_volume_litres: dip.litres!, variance_litres: tank.currentVolume - dip.litres!,
    };
  });
}
