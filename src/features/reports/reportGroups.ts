import {fraudLibrary} from './fraudLibrary';
import {financeLibrary} from './financeLibrary';
import {fuelLibrary} from './fuelLibrary';
import {shiftLibrary} from './shiftLibrary';
import {pumpLibrary} from './pumpLibrary';
import {tankLibrary} from './tankLibrary';
import {paymentLibrary} from './paymentLibrary';
import {shopLibrary} from './shopLibrary';

export const reportGroups=[
  {key:'fuel',label:'Fuel & Sales Reports',reports:fuelLibrary},
  {key:'shifts',label:'Shift & Cashier Reports',reports:shiftLibrary},
  {key:'pumps',label:'Forecourt & Pump Reports',reports:pumpLibrary},
  {key:'tanks',label:'Tank & Wet Stock Reports',reports:tankLibrary},
  {key:'payments',label:'Payment Reports',reports:paymentLibrary},
  {key:'finance',label:'Financial & Tax Reports',reports:financeLibrary},
  {key:'shop',label:'Shop & Inventory Reports',reports:shopLibrary},
  {key:'fraud',label:'Fraud & Exception Reports',reports:fraudLibrary},
];
export const allReports=reportGroups.flatMap<(typeof reportGroups)[number]['reports'][number]>(group=>group.reports);
