import { IconChartBar,IconCash,IconCreditCard,IconDeviceMobile,IconWallet,IconUsers,IconKey,IconArrowsSplit,IconScale,IconAlertTriangle,IconReceipt } from '@tabler/icons-react';

export const paymentLibrary=[
  {slug:'payment-summary',title:'Payment Summary',description:'Sales grouped by payment method',icon:IconChartBar},
  {slug:'cash-payments',title:'Cash Payment Report',description:'All cash transactions',icon:IconCash},
  {slug:'card-payments',title:'Card Payment Report',description:'Bank card transactions',icon:IconCreditCard},
  {slug:'mobile-money',title:'Mobile Money Report',description:'Airtel Money, MTN MoMo and other providers',icon:IconDeviceMobile},
  {slug:'maestropay',title:'MaestroPay Report',description:'Wallet and digital payment transactions',icon:IconWallet},
  {slug:'account-sales',title:'Account Sales Report',description:'Credit and corporate account transactions',icon:IconUsers},
  {slug:'otp-transactions',title:'OTP Transaction Report',description:'Fuel orders redeemed through OTP',icon:IconKey},
  {slug:'split-payments',title:'Split Payment Report',description:'Transactions settled using multiple payment methods',icon:IconArrowsSplit},
  {slug:'payment-reconciliation',title:'Payment Reconciliation',description:'POS payments against provider settlements',icon:IconScale},
  {slug:'failed-payments',title:'Failed Payment Report',description:'Failed or incomplete payments',icon:IconAlertTriangle},
  {slug:'refunds',title:'Refund Report',description:'Refunded transactions and approval details',icon:IconReceipt},
] as const;
export type PaymentReport=typeof paymentLibrary[number];
