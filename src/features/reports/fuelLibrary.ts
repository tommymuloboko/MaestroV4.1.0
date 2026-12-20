import {
  IconArrowsExchange, IconClipboardList, IconClock, IconCoins, IconDroplet,
  IconGasStation, IconReceipt, IconTag, IconTrendingUp, IconTools,
} from '@tabler/icons-react';

export const fuelLibrary = [
  { slug:'daily-sales-summary', title:'Daily Sales Summary', icon:IconClipboardList, description:'Total litres sold, revenue, discounts and net sales' },
  { slug:'fuel-sales-by-grade', title:'Fuel Sales by Grade', icon:IconDroplet, description:'Diesel, Unleaded, Premium and other fuel products' },
  { slug:'fuel-sales-by-pump', title:'Fuel Sales by Pump', icon:IconGasStation, description:'Sales performance per pump' },
  { slug:'fuel-sales-by-nozzle', title:'Fuel Sales by Nozzle', icon:IconTools, description:'Litres and revenue per nozzle' },
  { slug:'hourly-sales', title:'Hourly Sales Report', icon:IconClock, description:'Peak and low trading hours' },
  { slug:'fuel-sales-trend', title:'Fuel Sales Trend', icon:IconTrendingUp, description:'Daily, weekly, monthly and annual performance' },
  { slug:'fuel-transactions', title:'Fuel Transaction Report', icon:IconReceipt, description:'Detailed individual fueling transactions' },
  { slug:'fuel-price-changes', title:'Fuel Price Change Report', icon:IconTag, description:'Previous price, new price, effective date and authorized user' },
  { slug:'fuel-sales-comparison', title:'Fuel Sales Comparison', icon:IconArrowsExchange, description:'Compare sales across selected periods' },
  { slug:'fuel-profitability', title:'Fuel Profitability Report', icon:IconCoins, description:'Cost price, selling price, gross profit and margin' },
] as const;

export type FuelReport = typeof fuelLibrary[number];
export const reportUrl = (slug:string) => '/reports/' + slug;
