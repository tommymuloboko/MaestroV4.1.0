import {IconCoins,IconPercentage,IconReceipt,IconWallet,IconChartBar,IconUsers,IconFileText,IconTag,IconFileInvoice,IconClipboardList} from '@tabler/icons-react';

export const financeLibrary=[
  {slug:'revenue-summary',title:'Revenue Summary',description:'Combined fuel and shop revenue',icon:IconCoins},
  {slug:'vat-report',title:'VAT Report',description:'Taxable sales and VAT breakdown',icon:IconPercentage},
  {slug:'zra-smart-invoice',title:'ZRA Smart Invoice Report',description:'Fiscal invoice submission and status',icon:IconReceipt},
  {slug:'expenses',title:'Expense Report',description:'Station operating expenses',icon:IconWallet},
  {slug:'gross-profit',title:'Gross Profit Report',description:'Revenue less cost of goods sold',icon:IconChartBar},
  {slug:'accounts-receivable',title:'Accounts Receivable',description:'Outstanding customer balances',icon:IconUsers},
  {slug:'customer-statement',title:'Customer Statement',description:'Customer transactions and balances',icon:IconFileText},
  {slug:'discounts',title:'Discount Report',description:'Discounts issued and approved',icon:IconTag},
  {slug:'credit-notes',title:'Credit Note Report',description:'Issued credit notes',icon:IconFileInvoice},
  {slug:'invoice-report',title:'Invoice Report',description:'All generated invoices',icon:IconClipboardList},
] as const;
export type FinanceReport=typeof financeLibrary[number];
