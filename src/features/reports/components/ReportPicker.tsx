import { SegmentedControl } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { ReportType } from '@/types/reports';

interface ReportPickerProps {
  value: ReportType;
  onChange: (value: ReportType) => void;
}

export function ReportPicker({ value, onChange }: ReportPickerProps) {
  const { t } = useTranslation();

  const reportOptions: { value: ReportType; label: string }[] = [
    { value: 'shift-summary', label: t('reports.picker.shiftSummary') },
    { value: 'daily-sales-by-payment', label: t('reports.picker.dailySales') },
    { value: 'attendant-performance', label: t('reports.picker.attendantPerformance') },
    { value: 'pump-totals', label: t('reports.picker.pumpTotals') },
    { value: 'tank-inventory', label: t('reports.picker.tankInventory') },
    { value: 'fuel-delivery', label: t('reports.picker.fuelDelivery') },
    { value: 'variance-report', label: t('reports.picker.varianceReport') },
    { value: 'debtors-transactions', label: t('reports.picker.debtorsTransactions') },
    { value: 'tank-vs-pump', label: t('reports.picker.tankVsPump') },
    { value: 'exception-offline-sales', label: t('reports.picker.exceptionOfflineSales') },
    { value: 'exception-tank-vs-pump-variance', label: t('reports.picker.exceptionTankVsPumpVariance') },
    { value: 'untagged-transactions', label: t('reports.picker.untaggedTransactions') },
    { value: 'z-read', label: t('reports.picker.zRead') },
  ];

  return (
    <SegmentedControl
      value={value}
      onChange={(v) => onChange(v as ReportType)}
      data={reportOptions}
      fullWidth
    />
  );
}
