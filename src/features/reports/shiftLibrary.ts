import { IconCalculator, IconReceipt, IconStack, IconUser, IconCoins, IconScale,
  IconLock, IconArrowsExchange, IconCalendar, IconClock } from '@tabler/icons-react';

export const shiftLibrary = [
  {slug:'x-read',title:'X-Read Report',icon:IconCalculator,description:'Current shift performance without closing the shift'},
  {slug:'z-read',title:'Z-Read Report',icon:IconReceipt,description:'Final sales summary upon shift closure'},
  {slug:'shift-balances',title:'Shift Summary',icon:IconStack,description:'Opening balances, sales, payments and closing balances'},
  {slug:'cashier-cash-up',title:'Cashier Cash-Up',icon:IconUser,description:'Expected cash against actual counted cash'},
  {slug:'cash-denominations',title:'Cash Denomination Report',icon:IconCoins,description:'Breakdown of physical notes and coins'},
  {slug:'cash-variance',title:'Cash Variance Report',icon:IconScale,description:'Cash shortages and overages'},
  {slug:'safe-drops',title:'Safe Drop Report',icon:IconLock,description:'Cash transferred from cashier to safe'},
  {slug:'cash-movements',title:'Cash Movement Report',icon:IconArrowsExchange,description:'Cash received, withdrawn and transferred'},
  {slug:'day-end',title:'Day-End Report',icon:IconCalendar,description:'Consolidated daily station performance'},
  {slug:'unclosed-shifts',title:'Unclosed Shifts Report',icon:IconClock,description:'Shifts that have not been properly closed'},
] as const;
export type ShiftReport = typeof shiftLibrary[number];
