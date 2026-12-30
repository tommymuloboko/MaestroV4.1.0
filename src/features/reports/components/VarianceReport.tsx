import { uiText } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Badge, Center, Grid, Group, Loader, SimpleGrid, Table, Text, Button,
} from '@mantine/core';
import {
  IconAlertCircle, IconArrowUpRight, IconArrowDownRight, IconMinus, IconMath, IconDownload,
} from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { EChart } from '@/components/charts/EChart';
import { ReportKpiCard } from './shared/ReportKpiCard';
import { ReportSectionTitle } from './shared/ReportSectionTitle';
import { ReportPrintWrapper } from '@/components/print/ReportPrintWrapper';
import type { DateRange } from '@/types/common';
import { formatMoney } from '@/lib/utils/money';
import { formatDateTime } from '@/lib/utils/dates';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useAuth } from '@/hooks/useAuth';
import { useVarianceReport } from '../api/reports.hooks';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

function fmtDateLabel(d: Date) {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' });
}

export function VarianceReport() {
  const { t } = useTranslation();
  const [dateRange, setDateRange] = useState<DateRange>({ start: null, end: null });
  const { stationName } = useStationConfig();
  const { user } = useAuth();

  const filters = useMemo(
    () => ({
      startDate: dateRange.start?.toISOString(),
      endDate: dateRange.end?.toISOString(),
    }),
    [dateRange],
  );

  const { data = [], isLoading } = useVarianceReport(filters);

  const rows = useMemo(() => data.filter((row) => row.variance !== 0), [data]);

  const summary = useMemo(() => {
    const positive = rows.filter((r) => r.variance > 0);
    const negative = rows.filter((r) => r.variance < 0);
    const totalPositive = positive.reduce((s, r) => s + r.variance, 0);
    const totalNegative = negative.reduce((s, r) => s + r.variance, 0);
    const netVariance = rows.reduce((s, r) => s + r.variance, 0);
    const avg = rows.length > 0 ? netVariance / rows.length : 0;
    return {
      total: rows.length, positiveCount: positive.length, negativeCount: negative.length,
      totalPositive, totalNegative, netVariance, avg,
    };
  }, [rows]);

  // ── Pie: over vs under ───────────────────────────────────────
  const pieOption = useMemo<EChartsOption>(() => ({
    tooltip: { trigger: 'item', formatter: '{b}: {c} shifts ({d}%)' },
    legend: { bottom: 0, left: 'center' },
    series: [
      {
        type: 'pie',
        radius: ['48%', '70%'],
        avoidLabelOverlap: true,
        label: { show: false },
        emphasis: { label: { show: true, fontSize: 13, fontWeight: 'bold' } },
        data: [
          { value: summary.positiveCount, name: 'Over (Positive)', itemStyle: { color: '#22c55e' } },
          { value: summary.negativeCount, name: 'Under (Negative)', itemStyle: { color: '#ef4444' } },
        ],
      },
    ],
  }), [summary]);

  // ── Bar: variance per shift ──────────────────────────────────
  const barOption = useMemo<EChartsOption>(() => {
    const top = rows.slice(0, 12);
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (p: unknown) => {
          const params = p as Array<{ name: string; value: number }>;
          return `${params[0].name}<br/>${formatMoney(params[0].value)}`;
        },
      },
      grid: { left: '3%', right: '10%', bottom: '3%', containLabel: true },
      xAxis: { type: 'value', axisLabel: { formatter: (v: number) => `${stationCurrency.symbol}${(v / 1000).toFixed(1)}` } },
      yAxis: {
        type: 'category',
        data: [...top].reverse().map((r) => r.attendantName),
        axisLabel: { fontSize: 10 },
      },
      series: [
        {
          type: 'bar',
          data: [...top].reverse().map((r) => ({
            value: r.variance,
            itemStyle: {
              color: r.variance >= 0 ? '#22c55e' : '#ef4444',
              borderRadius: r.variance >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4],
            },
          })),
          barMaxWidth: 26,
          label: {
            show: true,
            position: 'right',
            formatter: (p: unknown) => formatMoney((p as { value: number }).value),
            fontSize: 10,
          },
        },
      ],
    };
  }, [rows]);

  const dateRangeLabel = dateRange.start && dateRange.end
    ? `${fmtDateLabel(dateRange.start)} - ${fmtDateLabel(dateRange.end)}`
    : undefined;

  const handleExportCsv = () => {
    downloadCsv(
      generateCsv(rows, [
        { header: 'Shift ID', accessor: (r) => r.shiftId },
        { header: 'Attendant', accessor: (r) => r.attendantName },
        { header: 'Start', accessor: (r) => formatDateTime(r.startTime) },
        { header: 'End', accessor: (r) => (r.endTime ? formatDateTime(r.endTime) : '') },
        { header: 'Total Sales', accessor: (r) => r.totalSales },
        { header: 'Variance', accessor: (r) => r.variance },
        { header: 'Type', accessor: (r) => (r.variance < 0 ? 'Under' : 'Over') },
        { header: 'Status', accessor: (r) => r.status },
      ]),
      `variance_report_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <div>
      {/* ── SCREEN UI ──────────────────────────────────────────── */}
      <div className="no-print">
        <Group align="flex-end" gap="xs" mb="xs">
          <DateRangePicker clearable value={dateRange} onChange={setDateRange} label={t('reports.period')} />
          {rows.length > 0 && (
            <Button variant="light" size="sm" leftSection={<IconDownload size={16} />} onClick={handleExportCsv}>
              {t('reports.exportCsv')}
            </Button>
          )}
        </Group>

        {isLoading ? (
          <Center h={280}>
            <Loader size="lg" />
          </Center>
        ) : (
          <>
            {(dateRange.start && dateRange.end) && (
              <>
                <SimpleGrid cols={{ base: 2, sm: 5 }} mt="md" mb="lg" spacing="sm">
                  <ReportKpiCard label={t('reports.variance.shiftsWithVariance')} value={summary.total} icon={<IconAlertCircle size={22} />} color="orange" />
                  <ReportKpiCard label={t('reports.variance.overPositive')} value={summary.positiveCount} icon={<IconArrowUpRight size={22} />} color="green" />
                  <ReportKpiCard label={t('reports.variance.underNegative')} value={summary.negativeCount} icon={<IconArrowDownRight size={22} />} color="red" />
                  <ReportKpiCard label={t('reports.variance.netVariance')} value={formatMoney(Math.abs(summary.netVariance))} icon={<IconMinus size={22} />} color={summary.netVariance < 0 ? 'red' : 'green'} subtext={summary.netVariance < 0 ? t('reports.variance.under') : t('reports.variance.over')} />
                  <ReportKpiCard label={t('reports.variance.avgVariance')} value={formatMoney(Math.abs(summary.avg))} icon={<IconMath size={22} />} color="gray" />
                </SimpleGrid>

                {rows.length > 0 && (
                  <Grid gutter="sm" mb="lg">
                    <Grid.Col span={{ base: 12, sm: 4 }}>
                      <ReportSectionTitle>{t('reports.variance.overVsUnder')}</ReportSectionTitle>
                      <EChart option={pieOption} height={240} />
                    </Grid.Col>
                    <Grid.Col span={{ base: 12, sm: 8 }}>
                      <ReportSectionTitle>{t('reports.variance.varianceByAttendant')}</ReportSectionTitle>
                      <EChart option={barOption} height={240} />
                    </Grid.Col>
                  </Grid>
                )}

                {rows.length > 0 && (
                  <>
                    <ReportSectionTitle>{t('reports.variance.varianceDetails')}</ReportSectionTitle>
                    <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="xs" fz="sm">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>{uiText('ui.Shift')}</Table.Th>
                          <Table.Th>{t('reports.shiftSummary.attendant')}</Table.Th>
                          <Table.Th>{t('reports.shiftSummary.start')}</Table.Th>
                          <Table.Th>{t('reports.shiftSummary.end')}</Table.Th>
                          <Table.Th ta="right">{t('reports.shiftSummary.sales')}</Table.Th>
                          <Table.Th ta="right">{t('reports.shiftSummary.variance')}</Table.Th>
                          <Table.Th>{t('common.status')}</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {rows.map((row) => (
                          <Table.Tr key={row.shiftId}>
                            <Table.Td fz="xs" c="dimmed">{row.shiftId}</Table.Td>
                            <Table.Td fw={500}>{row.attendantName}</Table.Td>
                            <Table.Td fz="xs">{formatDateTime(row.startTime)}</Table.Td>
                            <Table.Td fz="xs">{row.endTime ? formatDateTime(row.endTime) : '-'}</Table.Td>
                            <Table.Td ta="right" fw={600}>{formatMoney(row.totalSales)}</Table.Td>
                            <Table.Td ta="right">
                              <Text c={row.variance < 0 ? 'red' : 'green'} fw={700} fz="sm">
                                {formatMoney(row.variance)}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Group gap={4}>
                                <Badge size="sm" color={row.variance < 0 ? 'red' : 'green'} variant="light">
                                  {row.variance < 0 ? uiText('reports.shiftSummary.under') : uiText('reports.shiftSummary.over')}
                                </Badge>
                                <Badge size="sm" variant="outline">{row.status}</Badge>
                              </Group>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </>
                )}

                {rows.length === 0 && !isLoading && (
                  <Text size="sm" c="dimmed" ta="center" py="xl">
                    {t('reports.variance.noVarianceFound')}
                  </Text>
                )}
              </>
            )}

            {!dateRange.start && !dateRange.end && (
              <Text size="sm" c="dimmed" ta="center" py="xl">
                {t('reports.variance.selectPeriod')}
              </Text>
            )}
          </>
        )}
      </div>

      {/* ── PRINT SECTION ─────────────────────────────────────── */}
      <div className="print-only">
        <ReportPrintWrapper
          title={uiText('nav.varianceReport')}
          stationName={stationName}
          dateRange={dateRangeLabel}
          generatedBy={user?.username}
          kpis={[
            { label: 'Shifts w/ Variance', value: String(summary.total) },
            { label: 'Over (Positive)', value: String(summary.positiveCount) },
            { label: 'Under (Negative)', value: String(summary.negativeCount) },
            { label: 'Net Variance', value: formatMoney(summary.netVariance) },
            { label: 'Avg Variance', value: formatMoney(summary.avg) },
          ]}
        >
          <div className="report-print-section">{uiText('reports.variance.varianceDetails')}</div>
          <table>
            <thead>
              <tr>
                <th>{uiText('settings.attendantsPanel.colAttendant')}</th>
                <th>{uiText('shifts.start')}</th>
                <th>{uiText('shifts.end')}</th>
                <th className="num">{uiText('monitoring.totalSales')}</th>
                <th className="num">{uiText('dashboard.variance')}</th>
                <th>{uiText('common.type')}</th>
                <th>{uiText('settings.attendantsPanel.colStatus')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.shiftId}>
                  <td className="bold">{row.attendantName}</td>
                  <td>{formatDateTime(row.startTime)}</td>
                  <td>{row.endTime ? formatDateTime(row.endTime) : '-'}</td>
                  <td className="num bold">{formatMoney(row.totalSales)}</td>
                  <td className={`num ${row.variance < 0 ? 'red' : 'green'}`}>{formatMoney(row.variance)}</td>
                  <td>{row.variance < 0 ? uiText('reports.shiftSummary.under') : uiText('reports.shiftSummary.over')}</td>
                  <td>{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ReportPrintWrapper>
      </div>
    </div>
  );
}
