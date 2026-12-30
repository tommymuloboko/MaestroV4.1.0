import {defaultCurrency,stationNotes} from '@/config/stationDefaults';
const zambia = [
  { label: '50 Ngwee (Coin)',   value: 0.50,  type: 'coin' },
  { label: '1 Kwacha (Coin)',   value: 1.00,  type: 'coin' },
  { label: '2 Kwacha (Coin)',   value: 2.00,  type: 'coin' },
  { label: '5 Kwacha (Note)',   value: 5.00,  type: 'note' },
  { label: '10 Kwacha (Note)',  value: 10.00, type: 'note' },
  { label: '20 Kwacha (Note)',  value: 20.00, type: 'note' },
  { label: '50 Kwacha (Note)',  value: 50.00, type: 'note' },
  { label: '100 Kwacha (Note)', value: 100.00, type: 'note' },
  { label: '200 Kwacha (Note)', value: 200.00, type: 'note' },
  { label: '500 Kwacha (Note)', value: 500.00, type: 'note' },
] as const;

export function denominations() {
  if(defaultCurrency.code==='ZMW')return [...zambia];
  return [...stationNotes().map(value=>({label:defaultCurrency.symbol+' '+value+' (Note)', value, type:'note'})),
    {label:'Other cash (× 0.01)', value:0.01, type:'coin'}];
}
