import { appendReportTotals } from '../reportLanguage';
import { uiText } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Table, Text, Badge, Loader, Center, SimpleGrid, Grid, Group, Button,
} from '@mantine/core';
import {
  IconList, IconCircleCheck, IconAlertTriangle, IconCurrencyDollar, IconTrendingUp, IconDownload,
} from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { EChart } from '@/components/charts/EChart';
import { ReportKpiCard } from './shared/ReportKpiCard';
import { ReportSectionTitle } from './shared/ReportSectionTitle';
import { ReportPrintWrapper } from '@/components/print/ReportPrintWrapper';
import type { DateRange } from '@/types/common';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { formatDateTime } from '@/lib/utils/dates';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useAuth } from '@/hooks/useAuth';
import { useShiftSummaryReport } from '../api/reports.hooks';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

function statusColor(status: string): string {
  switch (status.toLowerCase()) {
    case 'verified': return 'green';
    case 'active': return 'blue';
    case 'disputed': return 'red';
    default: return 'yellow';
  }
}

function fmtDateLabel(d: Date) {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' });
}

function getDuration(start: string, end: string): string {
  if (!end) return '-';
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (ms < 0) return '-';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h}h ${m}m`;
}

export function ShiftSummaryReport() {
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
  const { data = [], isLoading } = useShiftSummaryReport(filters);

  // ── KPIs ────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const verified = data.filter((r) => r.status.toLowerCase() === 'verified').length;
    const issues = data.filter((r) =>
      ['disputed', 'pending', 'ended'].includes(r.status.toLowerCase()),
    ).length;
    const totalSales = data.reduce((s, r) => s + r.totalSales, 0);
    const netVariance = data.reduce((s, r) => s + r.variance, 0);
    return { total: data.length, verified, issues, totalSales, netVariance };
  }, [data]);

  // ── Pie: status distribution ─────────────────────────────────
  const pieOption = useMemo<EChartsOption>(() => {
    const counts: Record<string, number> = {};
    data.forEach((r) => {
      const s = r.status.toLowerCase();
      counts[s] = (counts[s] ?? 0) + 1;
    });
    const colorMap: Record<string, string> = {
      verified: '#22c55e', active: '#3b82f6', disputed: '#ef4444',
      pending: '#f59e0b', ended: '#8b5cf6', closed: '#6b7280',
    };
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: { bottom: 0, left: 'center' },
      series: [
        {
          type: 'pie',
          radius: ['48%', '70%'],
          avoidLabelOverlap: true,
          label: { show: false },
          emphasis: { label: { show: true, fontSize: 13, fontWeight: 'bold' } },
          data: Object.entries(counts).map(([name, value]) => ({
            name: name.charAt(0).toUpperCase() + name.slice(1),
            value,
            itemStyle: { color: colorMap[name] ?? '#94a3b8' },
          })),
        },
      ],
    };
  }, [data]);

  // ── Bar: daily sales trend ───────────────────────────────────
  const barOption = useMemo<EChartsOption>(() => {
    const byDate: Record<string, number> = {};
    data.forEach((r) => {
      const d = r.startTime.slice(0, 10);
      byDate[d] = (byDate[d] ?? 0) + r.totalSales;
    });
    const dates = Object.keys(byDate).sort();
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (p: unknown) => {
          const params = p as Array<{ name: string; value: number }>;
          return `${params[0].name}<br/>${formatMoney(params[0].value)}`;
        },
      },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: { type: 'category', data: dates, axisLabel: { fontSize: 10, rotate: dates.length > 5 ? 30 : 0 } },
      yAxis: { type: 'value', axisLabel: { formatter: (v: number) => `${stationCurrency.symbol}${(v / 1000).toFixed(0)}` } },
      series: [
        {
          type: 'bar',
          data: dates.map((d) => byDate[d]),
          barMaxWidth: 36,
          itemStyle: { color: '#22c55e', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [data]);

  const dateRangeLabel = dateRange.start && dateRange.end
    ? `${fmtDateLabel(dateRange.start)} - ${fmtDateLabel(dateRange.end)}`
    : undefined;

  const gradeSummary=gradeTotals(data.map(r=>({fuel_grade:'Unspecified',volume:r.totalVolume,amount:r.totalSales})),'Shift totals');
  const handleExportCsv = () => {
    downloadCsv(appendReportTotals(generateCsv(data, [
        { header: 'Attendant', accessor: (r) => r.attendantName },
        { header: 'Start', accessor: (r) => formatDateTime(r.startTime) },
        { header: 'End', accessor: (r) => (r.endTime ? formatDateTime(r.endTime) : '') },
        { header: 'Duration', accessor: (r) => getDuration(r.startTime, r.endTime) },
        { header: 'Sales', accessor: (r) => r.totalSales },
        { header: 'Volume (L)', accessor: (r) => r.totalVolume },
        { header: 'Transactions', accessor: (r) => r.transactionCount },
        { header: 'Variance', accessor: (r) => r.variance },
        { header: 'Status', accessor: (r) => r.status },
      ]),gradeSummary),
      `shift_summary_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <div>
      {/* ── SCREEN UI ──────────────────────────────────────────── */}
      <div className="no-print">
        <Group align="flex-end" gap="xs" mb="xs">
          <DateRangePicker clearable value={dateRange} onChange={setDateRange} label={t('reports.period')} />
          {data.length > 0 && (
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
            {data.length > 0 && (
              <>
                {/* KPI Cards */}
                <SimpleGrid cols={{ base: 2, sm: 5 }} spacing="sm" mt="md" mb="lg">
                  <ReportKpiCard label={t('reports.shiftSummary.totalShifts')} value={kpis.total} icon={<IconList size={22} />} color="blue" />
                  <ReportKpiCard label={t('reports.shiftSummary.verified')} value={kpis.verified} icon={<IconCircleCheck size={22} />} color="green" />
                  <ReportKpiCard label={t('reports.shiftSummary.pendingDisputed')} value={kpis.issues} icon={<IconAlertTriangle size={22} />} color="orange" />
                  <ReportKpiCard label={t('reports.shiftSummary.totalSales')} value={formatMoney(kpis.totalSales)} icon={<IconCurrencyDollar size={22} />} color="teal" />
                  <ReportKpiCard
                    label={t('reports.shiftSummary.netVariance')}
                    value={formatMoney(Math.abs(kpis.netVariance))}
                    icon={<IconTrendingUp size={22} />}
                    color={kpis.netVariance < 0 ? 'red' : 'green'}
                    subtext={kpis.netVariance < 0 ? t('reports.shiftSummary.under') : t('reports.shiftSummary.over')}
                  />
                </SimpleGrid>

                {/* Charts */}
                <Grid gutter="sm" mb="lg">
                  <Grid.Col span={{ base: 12, sm: 4 }}>
                    <ReportSectionTitle>{t('reports.shiftSummary.statusDistribution')}</ReportSectionTitle>
                    <EChart option={pieOption} height={240} />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 8 }}>
                    <ReportSectionTitle>{t('reports.shiftSummary.dailySalesTrend')}</ReportSectionTitle>
                    <EChart option={barOption} height={240} />
                  </Grid.Col>
                </Grid>

                {/* Table */}
                <GradeTotals summary={gradeSummary}/>
          <ReportSectionTitle>{t('reports.shiftSummary.shiftDetails')}</ReportSectionTitle>
                <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="xs" fz="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{t('reports.shiftSummary.attendant')}</Table.Th>
                      <Table.Th>{t('reports.shiftSummary.start')}</Table.Th>
                      <Table.Th>{t('reports.shiftSummary.end')}</Table.Th>
                      <Table.Th>{t('reports.shiftSummary.duration')}</Table.Th>
                      <Table.Th ta="right">{t('reports.shiftSummary.sales')}</Table.Th>
                      <Table.Th ta="right">{t('common.volume')}</Table.Th>
                      <Table.Th ta="right">{t('reports.shiftSummary.txns')}</Table.Th>
                      <Table.Th ta="right">{t('reports.shiftSummary.variance')}</Table.Th>
                      <Table.Th>{t('common.status')}</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {data.map((row) => (
                      <Table.Tr key={row.shiftId}>
                        <Table.Td fw={500}>{row.attendantName}</Table.Td>
                        <Table.Td fz="xs">{formatDateTime(row.startTime)}</Table.Td>
                        <Table.Td fz="xs">{row.endTime ? formatDateTime(row.endTime) : '-'}</Table.Td>
                        <Table.Td fz="xs" c="dimmed">{getDuration(row.startTime, row.endTime)}</Table.Td>
                        <Table.Td ta="right" fw={600}>{formatMoney(row.totalSales)}</Table.Td>
                        <Table.Td ta="right">{formatVolume(row.totalVolume)}</Table.Td>
                        <Table.Td ta="right">{row.transactionCount}</Table.Td>
                        <Table.Td ta="right">
                          <Text c={row.variance < 0 ? 'red' : 'green'} fw={600} fz="sm">
                            {formatMoney(row.variance)}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Badge size="sm" variant="light" color={statusColor(row.status)}>
                            {row.status}
                          </Badge>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </>
            )}

            {data.length === 0 && dateRange.start && dateRange.end && (
              <Text size="sm" c="dimmed" ta="center" py="xl">
                {t('reports.shiftSummary.noShiftData')}
              </Text>
            )}
            {!dateRange.start && !dateRange.end && (
              <Text size="sm" c="dimmed" ta="center" py="xl">
                {t('reports.shiftSummary.selectPeriod')}
              </Text>
            )}
          </>
        )}
      </div>

      {/* ── PRINT SECTION ─────────────────────────────────────── */}
      <div className="print-only">
        <ReportPrintWrapper
          title={uiText('ui.Shift_Summary_Report')}
          stationName={stationName}
          dateRange={dateRangeLabel}
          generatedBy={user?.username}
          kpis={[
            { label: 'Total Shifts', value: String(kpis.total) },
            { label: 'Verified', value: String(kpis.verified) },
            { label: 'Pending / Disputed', value: String(kpis.issues) },
            { label: 'Total Sales', value: formatMoney(kpis.totalSales) },
            { label: 'Net Variance', value: formatMoney(kpis.netVariance) },
          ]}
        >
          <GradeTotals summary={gradeSummary}/>
          <div className="report-print-section">{uiText('reports.shiftSummary.shiftDetails')}</div>
          <table>
            <thead>
              <tr>
                <th>{uiText('settings.attendantsPanel.colAttendant')}</th>
                <th>{uiText('shifts.start')}</th>
                <th>{uiText('shifts.end')}</th>
                <th>{uiText('reports.shiftSummary.duration')}</th>
                <th className="num">{uiText('dashboard.sales')}</th>
                <th className="num">{uiText('common.volume')}</th>
                <th className="num">{uiText('reports.shiftSummary.txns')}</th>
                <th className="num">{uiText('dashboard.variance')}</th>
                <th>{uiText('settings.attendantsPanel.colStatus')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.shiftId}>
                  <td className="bold">{row.attendantName}</td>
                  <td>{formatDateTime(row.startTime)}</td>
                  <td>{row.endTime ? formatDateTime(row.endTime) : '-'}</td>
                  <td className="dim">{getDuration(row.startTime, row.endTime)}</td>
                  <td className="num bold">{formatMoney(row.totalSales)}</td>
                  <td className="num">{formatVolume(row.totalVolume)}</td>
                  <td className="num">{row.transactionCount}</td>
                  <td className={`num ${row.variance < 0 ? 'red' : 'green'}`}>{formatMoney(row.variance)}</td>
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
