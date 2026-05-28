import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Table, Text, Loader, Center, Badge, Group, SimpleGrid, Grid, Button,
} from '@mantine/core';
import { TimeInput } from '@mantine/dates';
import {
  IconClock, IconUsers, IconReceipt, IconCurrencyDollar, IconDroplet, IconDownload,
} from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import { EChart } from '@/components/charts/EChart';
import { ReportKpiCard } from './shared/ReportKpiCard';
import { ReportSectionTitle } from './shared/ReportSectionTitle';
import { ReportPrintWrapper } from '@/components/print/ReportPrintWrapper';
import type { DateRange } from '@/types/common';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useAuth } from '@/hooks/useAuth';
import { usePtsByAttendant } from '../api/ptsLiveReports.hooks';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDateTime(d: Date, time: string) {
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${y}-${m}-${day}T${time}:00`;
}

function fmtDateLabel(d: Date) {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' });
}

export function AttendantPerformanceReport() {
  const { t } = useTranslation();
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfToday = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfToday });
  const [startTime, setStartTime] = useState('00:00');
  const [endTime, setEndTime] = useState('23:59');

  const { stationName } = useStationConfig();
  const { user } = useAuth();

  const params = useMemo(() => {
    if (!dateRange.start || !dateRange.end) return null;
    return {
      from: fmtDateTime(dateRange.start, startTime),
      to: fmtDateTime(dateRange.end, endTime),
    };
  }, [dateRange, startTime, endTime]);

  const { data, isLoading } = usePtsByAttendant(params);
  const attendants = useMemo(
    () => [...(data?.attendants ?? [])].sort((a, b) => b.total_amount - a.total_amount),
    [data],
  );

  // ── KPIs ────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const totalSales = attendants.reduce((s, r) => s + r.total_amount, 0);
    const totalVolume = attendants.reduce((s, r) => s + r.total_volume, 0);
    const totalTxns = attendants.reduce((s, r) => s + r.transaction_count, 0);
    return { count: attendants.length, totalTxns, totalSales, totalVolume };
  }, [attendants]);

  // ── Pie chart: Petrol vs Diesel ──────────────────────────────
  const pieOption = useMemo<EChartsOption>(() => {
    const petrolTotal = attendants.reduce((s, r) => s + r.petrol.amount, 0);
    const dieselTotal = attendants.reduce((s, r) => s + r.diesel.amount, 0);
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: unknown) => {
          const params = p as { name: string; value: number; percent: number };
          return `${params.name}<br/>${formatMoney(params.value)} (${params.percent}%)`;
        },
      },
      legend: { bottom: 0, left: 'center' },
      series: [
        {
          type: 'pie',
          radius: ['50%', '72%'],
          avoidLabelOverlap: true,
          label: { show: false },
          emphasis: { label: { show: true, fontSize: 13, fontWeight: 'bold' } },
          data: [
            { value: petrolTotal, name: 'Petrol', itemStyle: { color: '#f97316' } },
            { value: dieselTotal, name: 'Diesel', itemStyle: { color: '#3b82f6' } },
          ],
        },
      ],
    };
  }, [attendants]);

  // ── Bar chart: Top attendants ────────────────────────────────
  const barOption = useMemo<EChartsOption>(() => {
    const top = attendants.slice(0, 10);
    const names = top.map((a) => a.attendant_name ?? 'Untagged');
    const values = top.map((a) => a.total_amount);
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (p: unknown) => {
          const params = p as Array<{ name: string; value: number }>;
          return `${params[0].name}<br/>${formatMoney(params[0].value)}`;
        },
      },
      grid: { left: '3%', right: '8%', bottom: '3%', containLabel: true },
      xAxis: { type: 'value', axisLabel: { formatter: (v: number) => `K${(v / 1000).toFixed(1)}` } },
      yAxis: { type: 'category', data: [...names].reverse(), axisLabel: { fontSize: 11 } },
      series: [
        {
          type: 'bar',
          data: [...values].reverse(),
          barMaxWidth: 28,
          itemStyle: { color: '#22c55e', borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right', formatter: (p: unknown) => formatMoney((p as { value: number }).value), fontSize: 10 },
        },
      ],
    };
  }, [attendants]);

  // ── Date range label ─────────────────────────────────────────
  const dateRangeLabel = dateRange.start && dateRange.end
    ? `${fmtDateLabel(dateRange.start)} – ${fmtDateLabel(dateRange.end)}`
    : undefined;

  const totalSales = kpis.totalSales;

  const handleExportCsv = () => {
    downloadCsv(
      generateCsv(attendants, [
        { header: 'Attendant', accessor: (r) => r.attendant_name ?? 'UNTAGGED' },
        { header: 'Tag', accessor: (r) => r.tag ?? '' },
        { header: 'Transactions', accessor: (r) => r.transaction_count },
        { header: 'Total Sales', accessor: (r) => r.total_amount },
        { header: 'Total Volume (L)', accessor: (r) => r.total_volume },
        { header: 'Petrol Sales', accessor: (r) => r.petrol.amount },
        { header: 'Petrol Volume (L)', accessor: (r) => r.petrol.volume },
        { header: 'Diesel Sales', accessor: (r) => r.diesel.amount },
        { header: 'Diesel Volume (L)', accessor: (r) => r.diesel.volume },
      ]),
      `attendant_performance_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <div>
      {/* ── SCREEN UI ──────────────────────────────────────────── */}
      <div className="no-print">
        {/* Filters */}
        <Group align="end" gap="xs" mb="md">
          <DateRangePicker value={dateRange} onChange={setDateRange} label={t('reports.period')} />
          <TimeInput
            label={t('reports.fromTime')}
            value={startTime}
            onChange={(e) => setStartTime(e.currentTarget.value)}
            leftSection={<IconClock size={16} />}
            w={120}
          />
          <TimeInput
            label={t('reports.toTime')}
            value={endTime}
            onChange={(e) => setEndTime(e.currentTarget.value)}
            leftSection={<IconClock size={16} />}
            w={120}
          />
          {attendants.length > 0 && (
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
            {/* KPI Cards */}
            <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm" mb="lg">
              <ReportKpiCard
                label={t('reports.attendantPerformance.attendants')}
                value={kpis.count}
                icon={<IconUsers size={22} />}
                color="blue"
              />
              <ReportKpiCard
                label={t('reports.attendantPerformance.transactions')}
                value={kpis.totalTxns}
                icon={<IconReceipt size={22} />}
                color="orange"
              />
              <ReportKpiCard
                label={t('reports.attendantPerformance.totalSales')}
                value={formatMoney(kpis.totalSales)}
                icon={<IconCurrencyDollar size={22} />}
                color="green"
              />
              <ReportKpiCard
                label={t('reports.attendantPerformance.totalVolume')}
                value={formatVolume(kpis.totalVolume)}
                icon={<IconDroplet size={22} />}
                color="cyan"
              />
            </SimpleGrid>

            {attendants.length > 0 && (
              <>
                {/* Charts */}
                <Grid gutter="sm" mb="lg">
                  <Grid.Col span={{ base: 12, sm: 5 }}>
                    <ReportSectionTitle>{t('reports.attendantPerformance.salesByFuelGrade')}</ReportSectionTitle>
                    <EChart option={pieOption} height={260} />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 7 }}>
                    <ReportSectionTitle>{t('reports.attendantPerformance.topAttendants')}</ReportSectionTitle>
                    <EChart option={barOption} height={260} />
                  </Grid.Col>
                </Grid>

                {/* Table */}
                  <ReportSectionTitle>{t('reports.attendantPerformance.attendantBreakdown')}</ReportSectionTitle>
                <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="xs" fz="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th w={36}>#</Table.Th>
                      <Table.Th>{t('reports.shiftSummary.attendant')}</Table.Th>
                      <Table.Th>Tag</Table.Th>
                      <Table.Th ta="right">Txns</Table.Th>
                      <Table.Th ta="right">Total Sales</Table.Th>
                      <Table.Th ta="right">Volume</Table.Th>
                      <Table.Th ta="right">Petrol</Table.Th>
                      <Table.Th ta="right">Diesel</Table.Th>
                      <Table.Th ta="right">% of Total</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {attendants.map((row, idx) => {
                      const pct = totalSales > 0 ? ((row.total_amount / totalSales) * 100).toFixed(1) : '0.0';
                      return (
                        <Table.Tr
                          key={row.attendant_name ?? 'untagged'}
                          style={idx === 0 ? { background: 'var(--mantine-color-green-0)' } : undefined}
                        >
                          <Table.Td c="dimmed" fz="xs">{idx + 1}</Table.Td>
                          <Table.Td fw={idx === 0 ? 700 : 500}>
                            {row.attendant_name ?? <Text span c="dimmed" fz="sm">UNTAGGED</Text>}
                          </Table.Td>
                          <Table.Td ff="monospace">
                            {row.tag
                              ? <Badge variant="light" color="violet" size="sm">{row.tag}</Badge>
                              : <Text c="dimmed">—</Text>}
                          </Table.Td>
                          <Table.Td ta="right">{row.transaction_count}</Table.Td>
                          <Table.Td ta="right" fw={600}>{formatMoney(row.total_amount)}</Table.Td>
                          <Table.Td ta="right">{formatVolume(row.total_volume)}</Table.Td>
                          <Table.Td ta="right" fz="xs">
                            {row.petrol.count > 0
                              ? <>{formatVolume(row.petrol.volume)}<br /><Text span c="dimmed" fz="xs">{formatMoney(row.petrol.amount)}</Text></>
                              : <Text c="dimmed">—</Text>}
                          </Table.Td>
                          <Table.Td ta="right" fz="xs">
                            {row.diesel.count > 0
                              ? <>{formatVolume(row.diesel.volume)}<br /><Text span c="dimmed" fz="xs">{formatMoney(row.diesel.amount)}</Text></>
                              : <Text c="dimmed">—</Text>}
                          </Table.Td>
                          <Table.Td ta="right">
                            <Badge variant="outline" color={idx === 0 ? 'green' : 'gray'} size="sm">{pct}%</Badge>
                          </Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </>
            )}

            {attendants.length === 0 && (
              <Text size="sm" c="dimmed" ta="center" py="xl">
                No attendant data for selected period
              </Text>
            )}
          </>
        )}
      </div>

      {/* ── PRINT SECTION ─────────────────────────────────────── */}
      <div className="print-only">
        <ReportPrintWrapper
          title="Attendant Performance Report"
          stationName={stationName}
          dateRange={dateRangeLabel}
          generatedBy={user?.username}
          kpis={[
            { label: 'Attendants', value: String(kpis.count) },
            { label: 'Transactions', value: String(kpis.totalTxns) },
            { label: 'Total Sales', value: formatMoney(kpis.totalSales) },
            { label: 'Total Volume', value: formatVolume(kpis.totalVolume) },
          ]}
        >
          <div className="report-print-section">Attendant Breakdown</div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Attendant</th>
                <th>Tag</th>
                <th className="num">Txns</th>
                <th className="num">Total Sales</th>
                <th className="num">Volume</th>
                <th className="num">Petrol Vol.</th>
                <th className="num">Diesel Vol.</th>
                <th className="num">% of Total</th>
              </tr>
            </thead>
            <tbody>
              {attendants.map((row, idx) => {
                const pct = totalSales > 0 ? ((row.total_amount / totalSales) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={row.attendant_name ?? 'untagged'}>
                    <td className="dim">{idx + 1}</td>
                    <td className="bold">{row.attendant_name ?? 'UNTAGGED'}</td>
                    <td>{row.tag ?? '—'}</td>
                    <td className="num">{row.transaction_count}</td>
                    <td className="num bold">{formatMoney(row.total_amount)}</td>
                    <td className="num">{formatVolume(row.total_volume)}</td>
                    <td className="num">{row.petrol.count > 0 ? formatVolume(row.petrol.volume) : '—'}</td>
                    <td className="num">{row.diesel.count > 0 ? formatVolume(row.diesel.volume) : '—'}</td>
                    <td className="num">{pct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ReportPrintWrapper>
      </div>
    </div>
  );
}
