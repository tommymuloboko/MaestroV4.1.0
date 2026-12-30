import { uiText, useUiLanguage } from '@/lib/i18n';
import { PrintLayout } from './PrintLayout';
import type { Shift, ShiftSummary } from '@/types/shifts';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { formatDateTime } from '@/lib/utils/dates';

interface ShiftPrintPackProps {
  shift: Shift;
  summary: ShiftSummary;
}

export function ShiftPrintPack({ shift, summary }: ShiftPrintPackProps) {
  useUiLanguage();
  return (
    <PrintLayout
      title={uiText('ui.Shift_Report')}
      subtitle={`Attendant: ${shift.attendant?.name ?? 'Unknown'}`}
    >
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <strong>{uiText('ui.Start')}</strong> {formatDateTime(shift.startTime)}
        </div>
        <div>
          <strong>{uiText('ui.End')}</strong> {shift.endTime ? formatDateTime(shift.endTime) : uiText('settings.attendantsPanel.tagActive')}
        </div>
      </div>

      <table className="w-full border-collapse mb-4">
        <thead>
          <tr className="border-b">
            <th className="text-left py-1">{uiText('ui.Metric')}</th>
            <th className="text-right py-1">{uiText('reports.zReadFull.colValue')}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b">
            <td className="py-1">{uiText('monitoring.totalSales')}</td>
            <td className="text-right">{formatMoney(summary.totalAmount)}</td>
          </tr>
          <tr className="border-b">
            <td className="py-1">{uiText('reports.dailySales.totalVolume')}</td>
            <td className="text-right">{formatVolume(summary.totalVolume)}</td>
          </tr>
          <tr className="border-b">
            <td className="py-1">{uiText('nav.transactions')}</td>
            <td className="text-right">{summary.transactionCount}</td>
          </tr>
          {shift.variance && (
            <tr className="border-b">
              <td className="py-1">{uiText('dashboard.variance')}</td>
              <td className="text-right">{formatMoney(shift.variance.variance)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </PrintLayout>
  );
}
