import { IconShieldExclamation, IconReceiptOff, IconTrash, IconLockOpen, IconBucket, IconDroplet, IconTag, IconCopy, IconMoon, IconUserSearch, IconWifiOff } from '@tabler/icons-react';

export const fraudLibrary = [
  { slug: 'suspicious-transactions', title: 'Suspicious Transactions', description: 'Transactions flagged by configurable fraud rules', icon: IconShieldExclamation },
  { slug: 'voided-transactions', title: 'Voided Transactions', description: 'Cancelled transactions and reasons', icon: IconReceiptOff },
  { slug: 'deleted-transactions', title: 'Deleted Transactions', description: 'Audit trail of permitted transaction deletions', icon: IconTrash },
  { slug: 'unauthorized-fueling', title: 'Unauthorized Fueling', description: 'Fueling without valid authorization', icon: IconLockOpen },
  { slug: 'container-fueling', title: 'Container Fueling Report', description: 'Detected container fueling events', icon: IconBucket },
  { slug: 'abnormal-fuel-loss', title: 'Abnormal Fuel Loss', description: 'Unexpected tank stock reductions', icon: IconDroplet },
  { slug: 'price-override', title: 'Price Override Report', description: 'Unauthorized or unusual price adjustments', icon: IconTag },
  { slug: 'duplicate-payments', title: 'Duplicate Payments', description: 'Potential duplicate payment records', icon: IconCopy },
  { slug: 'after-hours-transactions', title: 'After-Hours Transactions', description: 'Transactions outside configured operating hours', icon: IconMoon },
  { slug: 'user-activity-audit', title: 'User Activity Audit', description: 'User actions and system changes', icon: IconUserSearch },
  { slug: 'system-offline', title: 'System Offline Report', description: 'Offline events and synchronization status', icon: IconWifiOff },
] as const;
export type FraudReport = typeof fraudLibrary[number];
