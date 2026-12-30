import { uiText } from '@/lib/i18n';
import { IconClipboardList, IconUser, IconReceipt, IconUsers, IconGasStation } from '@tabler/icons-react';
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
    { value: 'daily-sales-summary', label: t('nav.dailySalesSummary') },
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

  if (value === "daily-sales-summary") {
    const tabs = [reportOptions[1], reportOptions[0], ...reportOptions.slice(2)];
    const icons = [IconClipboardList, IconUser, IconReceipt, IconUsers, IconGasStation];
    return <nav className="ds-tabs no-print" aria-label={uiText('nav.reports')}>
      {tabs.slice(0,8).map((tab,i)=>{const Icon=icons[i]; return <button key={tab.value} aria-current={tab.value===value?"page":undefined} onClick={()=>onChange(tab.value)}>{Icon && <Icon size={17}/>}{tab.label}</button>})}
      <select aria-label={uiText('ui.More_reports')} value="" onChange={e=>onChange(e.target.value as ReportType)}>
        <option disabled value="">•••</option>
        {tabs.slice(8).map(tab=><option key={tab.value} value={tab.value}>{tab.label}</option>)}
      </select>
    </nav>;
  }
  return (
    <div style={{ overflowX: 'auto' }}>
      <SegmentedControl
        value={value}
        onChange={(v) => onChange(v as ReportType)}
        data={reportOptions}
        fullWidth
        style={{ minWidth: 'max-content' }}
      />
    </div>
  );
}
