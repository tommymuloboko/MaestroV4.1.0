import { IconDatabase, IconScale, IconGauge, IconPencil, IconArrowsExchange, IconTruck, IconClipboardList, IconGasStation, IconChartBar, IconDroplet, IconThermometer, IconHistory, IconTrendingUp } from '@tabler/icons-react';

export const tankLibrary = [
  {slug:'tank-stock-summary',title:'Tank Stock Summary',description:'Opening stock, deliveries, sales and closing stock',icon:IconDatabase},
  {slug:'wet-stock-reconciliation',title:'Wet Stock Reconciliation',description:'Expected stock against actual measured stock',icon:IconScale},
  {slug:'atg-readings',title:'ATG Reading Report',description:'Fuel level, volume, temperature, water and ullage',icon:IconGauge},
  {slug:'manual-dips',title:'Manual Dip Report',description:'Manually captured tank measurements',icon:IconPencil},
  {slug:'atg-vs-dip',title:'ATG vs Manual Dip',description:'Comparison of automatic and manual readings',icon:IconArrowsExchange},
  {slug:'fuel-deliveries',title:'Fuel Delivery Report',description:'All fuel received into storage tanks',icon:IconTruck},
  {slug:'offloading-reconciliation',title:'Offloading Reconciliation',description:'Delivery note vs ATG vs meter vs manual dip',icon:IconClipboardList},
  {slug:'tank-pump-sales',title:'Tank vs Pump Reconciliation Report',description:'Tank vs pump sales, variance and tolerance status',icon:IconGasStation},
  {slug:'fuel-loss-gain',title:'Fuel Loss and Gain Report',description:'Stock differences in litres and percent, with recommended actions',icon:IconChartBar},
  {slug:'water-detection',title:'Water Detection Report',description:'Water levels and contamination alerts',icon:IconDroplet},
  {slug:'tank-temperature',title:'Tank Temperature Report',description:'Temperature changes over time',icon:IconThermometer},
  {slug:'tank-stock-movement',title:'Tank Stock Movement',description:'Complete history of stock movements',icon:IconHistory},
  {slug:'stock-forecast',title:'Stock Forecast Report',description:'Estimated stock depletion and replenishment dates',icon:IconTrendingUp},
] as const;
export type TankReport=typeof tankLibrary[number];
