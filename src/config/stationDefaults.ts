import type { PaymentType, Currency } from '@/types/common';

import profiles from '../../server/access/countryProfiles.json';

export type Country = keyof typeof profiles;
export type RegionChoice = { country: Country; registered: boolean; taxFuel: boolean };
export type StationRegion = RegionChoice & { name: string; currency: Currency; vatRate: number };
export const countries = (Object.keys(profiles) as Country[]).map(value => ({
  value, label: profiles[value].name
})).sort((a, b) => a.label.localeCompare(b.label));

export function regionFor(choice: RegionChoice): StationRegion {
  if (!Object.hasOwn(profiles, choice.country) || typeof choice.registered !== 'boolean' || typeof choice.taxFuel !== 'boolean') {
    throw Error('Invalid station country or VAT settings.');
  }
  return { country: choice.country, registered: choice.registered, taxFuel: choice.taxFuel, ...profiles[choice.country] };
}

export const initialRegion = regionFor({country: 'ZM', registered: true, taxFuel: true});
export function cashNotes(country: Country) {
  return profiles[country].notes.map(note => note * 100);
}
// The desktop runs one station at a time. Shared formatters read the live ES binding.
export let defaultCurrency: Currency = initialRegion.currency;
export function setDisplayCurrency(next: Currency) { defaultCurrency = next; }
export function stationNotes() {
  return Object.values(profiles).find(p => p.currency.code === defaultCurrency.code)!.notes;
}

export const defaultPaymentTypes: PaymentType[] = [
  'cash',
  'card',
  'mobile',
  'credit',
];

export const paymentTypeLabels: Record<PaymentType, string> = {
  cash: 'Cash',
  card: 'Card',
  debtors: 'Debtors',
  mobile: 'Mobile Money',
  credit: 'Credit',
  other: 'Other',
};
