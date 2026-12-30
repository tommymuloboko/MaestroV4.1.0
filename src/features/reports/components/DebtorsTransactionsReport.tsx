import { uiText } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Center, Group, Loader, Select, SimpleGrid, Table, Text, Grid, Button,
} from '@mantine/core';
import {
  IconReceipt, IconCurrencyDollar, IconUsers, IconChartBar, IconDownload,
} from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { EChart } from '@/components/charts/EChart';
import { ReportKpiCard } from './shared/ReportKpiCard';
import { ReportSectionTitle } from './shared/ReportSectionTitle';
import { ReportPrintWrapper } from '@/components/print/ReportPrintWrapper';
import type { DateRange } from '@/types/common';
import { formatDateTime } from '@/lib/utils/dates';
import { formatMoney } from '@/lib/utils/money';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useAuth } from '@/hooks/useAuth';
import { useDebtors } from '@/features/debtors/api/debtors.hooks';
import { useDebtorsTransactionsReport } from '../api/reports.hooks';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

function fmtDateLabel(d: Date) {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' });
}

export function DebtorsTransactionsReport() {
  const { t } = useTranslation();
  const [dateRange, setDateRange] = useState<DateRange>({ start: null, end: null });
  const [debtorId, setDebtorId] = useState<string | null>(null);

  const { stationName } = useStationConfig();
  const { user } = useAuth();

  const { data: debtors = [] } = useDebtors();

  const debtorOptions = useMemo(() => {
    return debtors.map((debtor) => ({
      value: debtor.id,
      label: `${debtor.accountNumber} - ${debtor.companyName}`,
    }));
  }, [debtors]);

  const filters = useMemo(
    () => ({
      startDate: dateRange.start?.toISOString(),
      endDate: dateRange.end?.toISOString(),
      debtorId: debtorId ?? undefined,
    }),
    [dateRange, debtorId],
  );

  const { data = [], isLoading } = useDebtorsTransactionsReport(filters);

  // KPI summary
  const summary = useMemo(() => {
    const uniqueDebtors = new Set(data.map((r) => r.debtorId)).size;
    const totalAmount = data.reduce((s, r) => s + r.amount, 0);
    return {
      records: data.length,
      totalAmount,
      avgPerTx: data.length > 0 ? totalAmount / data.length : 0,
      uniqueDebtors,
    };
  }, [data]);

  // Pie: debtor sales share (top 5 + Other)
  const pieOption = useMemo<EChartsOption>(() => {
    if (!data.length) return {};

    const grouped: Record<string, number> = {};
    for (const row of data) {
      grouped[row.debtorName] = (grouped[row.debtorName] ?? 0) + row.amount;
    }
    const sorted = Object.entries(grouped).sort((a, b) => b[1] - a[1]);
    const top5 = sorted.slice(0, 5);
    const otherTotal = sorted.slice(5).reduce((s, [, v]) => s + v, 0);
    const chartData = top5.map(([name, value]) => ({ name, value }));
    if (otherTotal > 0) chartData.push({ name: 'Other', value: otherTotal });

    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: unknown) => {
          const params = p as { name: string; value: number; percent: number };
          return `${params.name}<br/>${formatMoney(params.value)} (${params.percent}%)`;
        },
      },
      legend: { bottom: 0, left: 'center', type: 'scroll' },
      series: [
        {
          type: 'pie',
          radius: ['45%', '68%'],
          avoidLabelOverlap: true,
          label: { show: false },
          emphasis: { label: { show: true, fontSize: 13, fontWeight: 'bold' } },
          data: chartData,
        },
      ],
    };
  }, [data]);

  const dateRangeLabel = dateRange.start && dateRange.end
    ? `${fmtDateLabel(dateRange.start)} - ${fmtDateLabel(dateRange.end)}`
    : undefined;

  const hasRange = !!dateRange.start && !!dateRange.end;

  const handleExportCsv = () => {
    downloadCsv(
      generateCsv(data, [
        { header: 'Date', accessor: (r) => formatDateTime(r.date) },
        { header: 'Debtor', accessor: (r) => r.debtorName },
        { header: 'Shift', accessor: (r) => r.shiftId },
        { header: 'Pump', accessor: (r) => `P${r.pumpId}` },
        { header: 'Attendant', accessor: (r) => r.attendantName },
        { header: 'Debtor Amount', accessor: (r) => r.amount },
        { header: 'Declared', accessor: (r) => r.totalDeclared },
        { header: 'Variance', accessor: (r) => r.variance },
      ]),
      `debtor_transactions_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <div>
      {/* SCREEN UI */}
      <div className="no-print">
        <Group align="flex-end" gap="md" wrap="wrap">
          <DateRangePicker clearable value={dateRange} onChange={setDateRange} label={t('reports.period')} />
          <Select
            label={t('reports.debtorsTransactions.allDebtors')}
            placeholder={uiText('debtors.transactions.allDebtors')}
            data={debtorOptions}
            value={debtorId}
            onChange={setDebtorId}
            clearable
            searchable
            w={320}
          />
          {data.length > 0 && (
            <Button variant="light" size="sm" leftSection={<IconDownload size={16} />} onClick={handleExportCsv} style={{ alignSelf: 'flex-end' }}>
              {t('reports.exportCsv')}
            </Button>
          )}
        </Group>

        {isLoading ? (
          <Center h={280}>
            <Loader size="lg" />
          </Center>
        ) : data.length > 0 ? (
          <>
            {/* KPI Cards */}
            <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm" mt="md" mb="lg">
              <ReportKpiCard label={t('reports.debtorsTransactions.totalRecords')} value={summary.records} icon={<IconReceipt size={22} />} color="blue" />
              <ReportKpiCard label={t('reports.debtorsTransactions.totalAmount')} value={formatMoney(summary.totalAmount)} icon={<IconCurrencyDollar size={22} />} color="green" />
              <ReportKpiCard label={t('reports.debtorsTransactions.avgPerTxn')} value={formatMoney(summary.avgPerTx)} icon={<IconChartBar size={22} />} color="orange" />
              <ReportKpiCard label={t('reports.debtorsTransactions.uniqueDebtors')} value={summary.uniqueDebtors} icon={<IconUsers size={22} />} color="violet" />
            </SimpleGrid>

            {/* Pie chart */}
            <Grid gutter="sm" mb="lg">
              <Grid.Col span={{ base: 12, sm: 5 }}>
                <ReportSectionTitle>{t('reports.debtorsTransactions.salesShareByDebtor')}</ReportSectionTitle>
                <EChart option={pieOption} height={260} />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 7 }} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                <ReportSectionTitle>{t('reports.debtorsTransactions.transactionRecords')}</ReportSectionTitle>
                <Text size="sm" c="dimmed">
                  {summary.records}{' ' + uiText('ui.transaction')}{summary.records !== 1 ? 's' : ''}{' ' + uiText('ui.across') + ' '}{summary.uniqueDebtors}{' ' + uiText('ui.debtor')}{summary.uniqueDebtors !== 1 ? 's' : ''}{' ' + uiText('ui.totalling') + ' '}{formatMoney(summary.totalAmount)}
                </Text>
              </Grid.Col>
            </Grid>

            {/* Table */}
            <ReportSectionTitle>{t('reports.debtorsTransactions.transactionDetail')}</ReportSectionTitle>
            <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="xs" fz="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('common.date')}</Table.Th>
                  <Table.Th>{uiText('debtors.transactions.colDebtor')}</Table.Th>
                  <Table.Th>{uiText('ui.Shift')}</Table.Th>
                  <Table.Th>{t('common.pump')}</Table.Th>
                  <Table.Th>{t('reports.shiftSummary.attendant')}</Table.Th>
                  <Table.Th ta="right">{t('reports.debtorsTransactions.debtorAmt')}</Table.Th>
                  <Table.Th ta="right">{t('reports.debtorsTransactions.declared')}</Table.Th>
                  <Table.Th ta="right">{t('reports.shiftSummary.variance')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.map((row) => (
                  <Table.Tr key={row.id}>
                    <Table.Td>{formatDateTime(row.date)}</Table.Td>
                    <Table.Td fw={500}>{row.debtorName}</Table.Td>
                    <Table.Td c="dimmed">{row.shiftId}</Table.Td>
                    <Table.Td>P{row.pumpId}</Table.Td>
                    <Table.Td>{row.attendantName}</Table.Td>
                    <Table.Td ta="right" fw={600}>{formatMoney(row.amount)}</Table.Td>
                    <Table.Td ta="right">{formatMoney(row.totalDeclared)}</Table.Td>
                    <Table.Td ta="right" c={row.variance > 0 ? 'green' : row.variance < 0 ? 'red' : undefined}>
                      {formatMoney(row.variance)}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </>
        ) : hasRange && !isLoading ? (
          <Text size="sm" c="dimmed" ta="center" py="xl">
            {t('reports.debtorsTransactions.noRecordsFound')}
          </Text>
        ) : !hasRange ? (
          <Text size="sm" c="dimmed" ta="center" py="xl">
            {t('reports.debtorsTransactions.selectPeriod')}
          </Text>
        ) : null}
      </div>

      {/* PRINT SECTION */}
      <div className="print-only">
        <ReportPrintWrapper
          title={uiText('ui.Debtor_Transactions_Report')}
          stationName={stationName}
          dateRange={dateRangeLabel}
          generatedBy={user?.username}
          kpis={data.length > 0 ? [
            { label: 'Records', value: String(summary.records) },
            { label: 'Total Amount', value: formatMoney(summary.totalAmount) },
            { label: 'Avg per Txn', value: formatMoney(summary.avgPerTx) },
            { label: 'Unique Debtors', value: String(summary.uniqueDebtors) },
          ] : []}
        >
          {data.length > 0 && (
            <>
              <div className="report-print-section">{uiText('reports.debtorsTransactions.transactionDetail')}</div>
              <table>
                <thead>
                  <tr>
                    <th>{uiText('common.date')}</th>
                    <th>{uiText('debtors.transactions.colDebtor')}</th>
                    <th>{uiText('ui.Shift')}</th>
                    <th>{uiText('common.pump')}</th>
                    <th>{uiText('settings.attendantsPanel.colAttendant')}</th>
                    <th className="num">{uiText('reports.debtorsTransactions.debtorAmt')}</th>
                    <th className="num">{uiText('shifts.variancePanel.declared')}</th>
                    <th className="num">{uiText('dashboard.variance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.date)}</td>
                      <td className="bold">{row.debtorName}</td>
                      <td className="dim">{row.shiftId}</td>
                      <td>P{row.pumpId}</td>
                      <td>{row.attendantName}</td>
                      <td className="num bold">{formatMoney(row.amount)}</td>
                      <td className="num">{formatMoney(row.totalDeclared)}</td>
                      <td className={`num ${row.variance > 0 ? 'green' : row.variance < 0 ? 'red' : ''}`}>
                        {formatMoney(row.variance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </ReportPrintWrapper>
      </div>
    </div>
  );
}