import { SegmentedControl } from '@mantine/core';
import type { ReportType } from '@/types/reports';

interface ReportPickerProps {
  value: ReportType;
  onChange: (value: ReportType) => void;
}

const reportOptions: { value: ReportType; label: string }[] = [
  { value: 'shift-summary', label: 'Shift Summary' },
  { value: 'daily-sales-by-payment', label: 'Daily Sales' },
  { value: 'attendant-performance', label: 'Attendant Performance' },
  { value: 'pump-totals', label: 'Pump Totals' },
  { value: 'tank-inventory', label: 'Tank Inventory' },
  { value: 'fuel-delivery', label: 'Fuel Delivery' },
  { value: 'variance-report', label: 'Variance Report' },
  { value: 'debtors-transactions', label: 'Debtors Transactions' },
  { value: 'tank-vs-pump', label: 'Tank vs Pump' },
  { value: 'exception-offline-sales', label: 'Exception: Offline Sales' },
  { value: 'exception-tank-vs-pump-variance', label: 'Exception: Tank vs Pump Variance' },
  { value: 'untagged-transactions', label: 'Untagged Transactions' },
  { value: 'z-read', label: 'Z-Read Report' },
];

export function ReportPicker({ value, onChange }: ReportPickerProps) {
  return (
    <SegmentedControl
      value={value}
      onChange={(v) => onChange(v as ReportType)}
      data={reportOptions}
      fullWidth
    />
  );
}
