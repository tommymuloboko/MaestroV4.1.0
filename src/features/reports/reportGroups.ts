import {titles} from '../calibration/reports'
import {IconBarrel} from '@tabler/icons-react'
export const calibrationReports=titles.map((title,i)=>({title,slug:'calibration-'+['table','history','manual','variance','shifts','delivery','stock'][i],
  description:'Station tank records and versioned calibration data',icon:IconBarrel}))
import { IconReceipt2,IconUsers } from '@tabler/icons-react';
import {fraudLibrary} from './fraudLibrary';
import {financeLibrary} from './financeLibrary';
import {fuelLibrary} from './fuelLibrary';
import {shiftLibrary} from './shiftLibrary';
import {pumpLibrary} from './pumpLibrary';
import {tankLibrary} from './tankLibrary';
import {paymentLibrary} from './paymentLibrary';
import {shopLibrary} from './shopLibrary';

export const attendantPerformance = {
  slug:'attendant-performance', title:'Attendant Performance Report', icon:IconUsers,
  description:'Transactions, litres and sales by attendant and fuel grade',
} as const;

export const attendantTransactions = {
  slug:'attendant-transactions', title:'Attendant Transactions', icon:IconReceipt2,
  description:'Live fuel sales by attendant, RFID tag, pump and product',
} as const;
export const fuelMenu=[fuelLibrary[0],attendantPerformance,attendantTransactions,...fuelLibrary.slice(1)];

export const reportGroups=[
  {key:'fuel',label:'Fuel & Sales Reports',reports:fuelMenu},
  {key:'shifts',label:'Shift & Cashier Reports',reports:shiftLibrary},
  {key:'pumps',label:'Forecourt & Pump Reports',reports:pumpLibrary},
  {key:'tanks',label:'Tank & Wet Stock Reports',reports:[...tankLibrary,...calibrationReports]},
  {key:'payments',label:'Payment Reports',reports:paymentLibrary},
  {key:'finance',label:'Financial & Tax Reports',reports:financeLibrary},
  {key:'shop',label:'Shop & Inventory Reports',reports:shopLibrary},
  {key:'fraud',label:'Fraud & Exception Reports',reports:fraudLibrary},
];
export const allReports=reportGroups.flatMap<(typeof reportGroups)[number]['reports'][number]>(group=>group.reports);
