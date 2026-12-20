import { IconActivity, IconGauge, IconScale, IconChartBar, IconCash, IconUserOff, IconTool, IconClock, IconPencil, IconWifi } from '@tabler/icons-react';

export const pumpLibrary = [
  {slug:'live-transactions',title:'Live Transactions',description:'Real-time fueling transactions',icon:IconActivity},
  {slug:'pump-totalizers',title:'Pump Totalizer Report',description:'Opening and closing electronic totalizers',icon:IconGauge},
  {slug:'pump-reconciliation',title:'Pump Reconciliation',description:'Totalizer movement against recorded sales',icon:IconScale},
  {slug:'pump-performance',title:'Pump Performance',description:'Utilization, transaction count and volume',icon:IconChartBar},
  {slug:'unpaid-transactions',title:'Unpaid Transactions',description:'Fuel dispensed but not settled',icon:IconCash},
  {slug:'unassigned-transactions',title:'Unassigned Transactions',description:'Transactions without an assigned attendant',icon:IconUserOff},
  {slug:'pump-tests',title:'Pump Test Report',description:'Calibration and testing transactions',icon:IconTool},
  {slug:'pump-downtime',title:'Pump Downtime Report',description:'Offline duration and equipment availability',icon:IconClock},
  {slug:'manual-transactions',title:'Manual Transaction Report',description:'Transactions manually entered into the POS',icon:IconPencil},
  {slug:'pump-communication',title:'Pump Communication Log',description:'Controller and pump communication events',icon:IconWifi},
] as const;
export type PumpReport = typeof pumpLibrary[number];
