import { IconShoppingCart,IconPackage,IconCategory,IconBox,IconArrowsExchange,IconAlertTriangle,IconCalendar,IconClipboardList,IconChartBar } from '@tabler/icons-react';

export const shopLibrary=[
  {slug:'shop-sales-summary',title:'Shop Sales Summary',description:'Convenience store sales performance',icon:IconShoppingCart},
  {slug:'product-sales',title:'Product Sales Report',description:'Sales by individual product',icon:IconPackage},
  {slug:'category-sales',title:'Category Sales Report',description:'Sales grouped by product category',icon:IconCategory},
  {slug:'stock-on-hand',title:'Stock on Hand',description:'Available inventory',icon:IconBox},
  {slug:'stock-movement',title:'Stock Movement Report',description:'Receipts, sales, transfers and adjustments',icon:IconArrowsExchange},
  {slug:'low-stock',title:'Low Stock Report',description:'Products requiring replenishment',icon:IconAlertTriangle},
  {slug:'expired-products',title:'Expired Products Report',description:'Expired and near-expiry products',icon:IconCalendar},
  {slug:'stocktake-variance',title:'Stocktake Variance',description:'Physical stock against system stock',icon:IconClipboardList},
  {slug:'product-profitability',title:'Product Profitability',description:'Gross profit and margin per product',icon:IconChartBar},
] as const;
export type ShopReport=typeof shopLibrary[number];
