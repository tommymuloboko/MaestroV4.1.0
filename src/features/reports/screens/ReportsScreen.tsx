import {GridActions} from '@/components/common/GridActions';
import {readGrid} from '@/components/common/gridFiles';
import type {ReportSection} from '@/components/common/reportFiles';
import {Ledger} from '@/features/shifts/components/Handover';
import { useAccess } from '@/features/access/useAccess';

import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { Paper } from '@mantine/core';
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
  const { printById } = usePrint();
  const selectedReport = pathToReport[pathname] ?? 'pump-totals';
  const handleReportChange = (report: ReportType) => {

    const targetPath = reportToPath[report];
    if (targetPath && targetPath !== pathname) {
      navigate(targetPath);
    }
  };

  if (selectedReport === "attendant-performance") return <AttendantPerformanceReport />;
  if (selectedReport === "daily-sales-summary") return <DailySalesSummary onChange={handleReportChange} />;

  const renderReport = () => {
    switch (selectedReport) {
      case 'shift-summary':
        return <ShiftSummaryReport />;

      case 'daily-sales-by-payment':
        return <DailySalesByPaymentReport />;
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
      actions={<GridActions title={selectedReport.replaceAll('-',' ')} file={selectedReport}
        resolve={()=>collectReport(selectedReport)} scope="Current report"
        print={['shift-summary','daily-sales-by-payment','debtors-transactions','variance-report'].includes(selectedReport)
          ?undefined:()=>printById('report-content')}/>}
    >
      <div className="no-print">
        {can('reports.view')&&<ReportPicker value={selectedReport} onChange={handleReportChange} />}
        {selectedReport==='shift-summary'&&can('shifts.reconcile')&&<Ledger/>}
      </div>

      <Paper p="md" radius="md" withBorder mt="md" id="report-content">
        {renderReport()}
      </Paper>
    </Screen>
  );
}

// Reports with a print layout include all rows, even when the on-screen list is paged.
function collectReport(slug:string){
  const root=document.getElementById('report-content');
  if(!root)return;
  const layout=root.querySelector('.report-print-header')?.parentElement;
  const title=layout?.querySelector('h1')?.textContent||slug.replaceAll('-',' ').replace(/\b\w/g,c=>c.toUpperCase());
  const scope=layout?.querySelector('.report-print-header-right div')?.textContent||'Current report';
  const sections:ReportSection[]=[];
  const metrics=Array.from(layout?.querySelectorAll('.report-print-kpi')??[]);
  if(metrics.length)sections.push({name:'Summary',headers:['Metric','Value'],
    rows:metrics.map(m=>[m.firstElementChild?.textContent??'',m.lastElementChild?.textContent??''])});
  const tables=(layout??root).querySelectorAll('table');
  for(const table of tables){
    const grade=table.closest('.grade-content');
    if(!layout&&!grade&&!table.getClientRects().length)continue;
    const name=table.getAttribute('aria-label')||table.caption?.textContent||
      (table.previousElementSibling?.matches('.report-print-section')&&table.previousElementSibling.textContent)||'Report details';
    const data=layout||grade?readPrintTable(table):readGrid(table);
    if(data.headers.length&&data.rows.length)sections.push({name,...data});
  }
  const last=sections.pop();
  if(last)return {title,scope,grid:{...last,sections}};
}

function readPrintTable(table:HTMLTableElement){
  const cells=(row:HTMLTableRowElement)=>Array.from(row.cells).flatMap(c=>[c.textContent?.trim()??'',...Array<string>(c.colSpan-1).fill('')]);
  const rows=Array.from(table.rows);
  const header=table.tHead?.rows[table.tHead.rows.length-1];
  return {headers:header?cells(header):[],rows:rows.filter(r=>r.parentElement!==table.tHead).map(cells)};
}
