import { useAccess } from '@/features/access/useAccess';

import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { Paper, Group, Button } from '@mantine/core';
import { IconPrinter } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { usePrint } from '@/hooks/usePrint';
import { ReportPicker } from '../components/ReportPicker';
import { ShiftSummaryReport } from '../components/ShiftSummaryReport';
import { DailySalesSummary } from '../components/DailySalesSummary';
import { DailySalesByPaymentReport } from '../components/DailySalesByPaymentReport';
import { AttendantPerformanceReport } from '../components/AttendantPerformanceReport';
import { PumpTotalsReport } from '../components/PumpTotalsReport';
import { TankInventoryReport } from '../components/TankInventoryReport';
import { VarianceReport } from '../components/VarianceReport';
import { DebtorsTransactionsReport } from '../components/DebtorsTransactionsReport';
import { TankVsPumpReport } from '../components/TankVsPumpReport';
import { ExceptionOfflineSalesReport } from '../components/ExceptionOfflineSalesReport';
import { ExceptionTankVsPumpVarianceReport } from '../components/ExceptionTankVsPumpVarianceReport';
import { UntaggedTransactionsReport } from '../components/UntaggedTransactionsReport';
import { FuelDeliveryReportView } from '../components/FuelDeliveryReportView';
import type { ReportType } from '@/types/reports';

const pathToReport: Record<string, ReportType> = {
  '/reports/shift-summary': 'shift-summary',
  '/reports/daily-sales-summary': 'daily-sales-summary',
  '/reports/daily-sales': 'daily-sales-by-payment',
  '/reports/attendant-performance': 'attendant-performance',
  '/reports/pump-totals': 'pump-totals',
  '/reports/tank-inventory': 'tank-inventory',
  '/reports/fuel-delivery': 'fuel-delivery',
  '/reports/variance': 'variance-report',
  '/reports/debtors-transactions': 'debtors-transactions',
  '/reports/tank-vs-pump': 'tank-vs-pump',
  '/reports/exception/offline-sales': 'exception-offline-sales',
  '/reports/exception/tank-vs-pump-variance': 'exception-tank-vs-pump-variance',
  '/reports/untagged-transactions': 'untagged-transactions',
  '/reports/z-read': 'z-read',
};

const reportToPath: Record<ReportType, string> = {
  'shift-summary': '/reports/shift-summary',
  'daily-sales-summary': '/reports/daily-sales-summary',
  'daily-sales-by-payment': '/reports/daily-sales',
  'attendant-performance': '/reports/attendant-performance',
  'pump-totals': '/reports/pump-totals',
  'tank-inventory': '/reports/tank-inventory',
  'fuel-delivery': '/reports/fuel-delivery',
  'variance-report': '/reports/variance',
  'debtors-transactions': '/reports/debtors-transactions',
  'tank-vs-pump': '/reports/tank-vs-pump',
  'exception-offline-sales': '/reports/exception/offline-sales',
  'exception-tank-vs-pump-variance': '/reports/exception/tank-vs-pump-variance',
  'untagged-transactions': '/reports/untagged-transactions',
  'z-read': '/reports/z-read',
};

export function ReportsScreen() {
  const {can}=useAccess();
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isPrinting, printById } = usePrint();
  const selectedReport = pathToReport[pathname] ?? 'pump-totals';
  const handleReportChange = (report: ReportType) => {

    const targetPath = reportToPath[report];
    if (targetPath && targetPath !== pathname) {
      navigate(targetPath);
    }
  };

  if (selectedReport === "daily-sales-summary") return <DailySalesSummary onChange={handleReportChange} />;

  const renderReport = () => {
    switch (selectedReport) {
      case 'shift-summary':
        return <ShiftSummaryReport />;

      case 'daily-sales-by-payment':
        return <DailySalesByPaymentReport />;
      case 'attendant-performance':
        return <AttendantPerformanceReport />;
      case 'pump-totals':
        return <PumpTotalsReport />;
      case 'tank-inventory':
        return <TankInventoryReport />;
      case 'fuel-delivery':
        return <FuelDeliveryReportView />;
      case 'variance-report':
        return <VarianceReport />;
      case 'debtors-transactions':
        return <DebtorsTransactionsReport />;
      case 'tank-vs-pump':
        return <TankVsPumpReport />;
      case 'exception-offline-sales':
        return <ExceptionOfflineSalesReport />;
      case 'exception-tank-vs-pump-variance':
        return <ExceptionTankVsPumpVarianceReport />;
      case 'untagged-transactions':
        return <UntaggedTransactionsReport />;
      case 'z-read':
        return null;
      default:
        return null;
    }
  };

  return (
    <Screen
      title={t('nav.reports')}
      actions={
        <Group gap="sm">
          <Button
            variant="light"
            leftSection={<IconPrinter size={16} />}
            onClick={() => printById('report-content')}
            hidden={!can('reports.print')} loading={isPrinting}
          >
            {t('common.print')}
          </Button>
        </Group>
      }
    >
      <div className="no-print">
        {can('reports.view')&&<ReportPicker value={selectedReport} onChange={handleReportChange} />}
      </div>

      <Paper p="md" radius="md" withBorder mt="md" id="report-content">
        {renderReport()}
      </Paper>
    </Screen>
  );
}
