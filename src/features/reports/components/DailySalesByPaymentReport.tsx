import { uiText } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { GradeDisclosure } from '../components/GradeTotals';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Table, Text, Loader, Center, Badge, SimpleGrid, Grid, Group, Button,
} from '@mantine/core';
import { IconReceipt, IconDroplet, IconCurrencyDollar, IconTag, IconDownload } from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { EChart } from '@/components/charts/EChart';
import { ReportKpiCard } from './shared/ReportKpiCard';
import { ReportSectionTitle } from './shared/ReportSectionTitle';
import { ReportPrintWrapper } from '@/components/print/ReportPrintWrapper';
import type { DateRange } from '@/types/common';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useAuth } from '@/hooks/useAuth';
import { usePtsSummary } from '../api/ptsLiveReports.hooks';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDate(d: Date, endOfDay = false) {
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${y}-${m}-${day}T${pad(d.getHours())+':'+pad(d.getMinutes())+(endOfDay?':59':':00')}`;
}

function fmtDateLabel(d: Date) {
  return d.toLocaleString('en-US', { hour:'2-digit', minute:'2-digit', year: 'numeric', month: 'short', day: '2-digit' });
}

function fuelBadgeColor(name: string): string {
  const t = name.toLowerCase();
  if (t.includes('diesel')) return 'blue';
  if (t.includes('petrol')) return 'orange';
  return 'green';
}

function getFuelChartColor(name: string): string {
  const t = name.toLowerCase();
  if (t.includes('diesel')) return '#3b82f6';
  if (t.includes('petrol') || t.includes('gasoline')) return '#f97316';
  return '#22c55e';
}

export function DailySalesByPaymentReport() {
  const { t } = useTranslation();
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfToday = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfToday });

  const { stationName } = useStationConfig();
  const { user } = useAuth();

  const params = useMemo(() => {
    if (!dateRange.start || !dateRange.end) return null;
    return { from: fmtDate(dateRange.start), to: fmtDate(dateRange.end, true) };
  }, [dateRange]);

  const { data, isLoading } = usePtsSummary(params);

  // Pie: sales by fuel grade
  const pieOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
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
          radius: ['48%', '70%'],
          avoidLabelOverlap: true,
          label: { show: false },
          emphasis: { label: { show: true, fontSize: 13, fontWeight: 'bold' } },
          data: data.by_fuel_grade.map((g) => ({
            name: g.fuel_grade,
            value: g.amount,
            itemStyle: { color: getFuelChartColor(g.fuel_grade) },
          })),
        },
      ],
    };
  }, [data]);

  // Bar: top attendants
  const attendantBarOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    const top = [...data.by_attendant]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (p: unknown) => {
          const params = p as Array<{ name: string; value: number }>;
          return `${params[0].name}<br/>${formatMoney(params[0].value)}`;
        },
      },
      grid: { left: '3%', right: '8%', bottom: '3%', containLabel: true },
      xAxis: { type: 'value', axisLabel: { formatter: (v: number) => `${stationCurrency.symbol}${(v / 1000).toFixed(1)}` } },
      yAxis: {
        type: 'category',
        data: [...top].reverse().map((a) => a.attendant_name ?? 'Untagged'),
        axisLabel: { fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          data: [...top].reverse().map((a) => a.amount),
          barMaxWidth: 28,
          itemStyle: { color: '#f97316', borderRadius: [0, 4, 4, 0] },
          label: {
            show: true, position: 'right',
            formatter: (p: unknown) => formatMoney((p as { value: number }).value),
            fontSize: 10,
          },
        },
      ],
    };
  }, [data]);

  const dateRangeLabel = dateRange.start && dateRange.end
    ? `${fmtDateLabel(dateRange.start)} - ${fmtDateLabel(dateRange.end)}`
    : undefined;

  const handleExportCsv = () => {
    if (!data) return;
    downloadCsv(
      generateCsv(data.by_attendant, [
        { header: 'Attendant', accessor: (r) => r.attendant_name ?? 'UNTAGGED' },
        { header: 'Tag', accessor: (r) => r.tag ?? '' },
        { header: 'Transactions', accessor: (r) => r.count },
        { header: 'Volume (L)', accessor: (r) => r.volume },
        { header: 'Sales', accessor: (r) => r.amount },
      ]),
      `daily_sales_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <div>
      {/* SCREEN UI */}
      <div className="no-print">
        <Group align="flex-end" gap="xs" mb="xs">
          <DateRangePicker value={dateRange} onChange={setDateRange} label={t('reports.period')} />
          {data && (
            <Button variant="light" size="sm" leftSection={<IconDownload size={16} />} onClick={handleExportCsv}>
              {t('reports.exportCsv')}
            </Button>
          )}
        </Group>

        {isLoading ? (
          <Center h={280}>
            <Loader size="lg" />
          </Center>
        ) : data ? (
          <>
            {/* KPI Cards */}
            <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm" mt="md" mb="lg">
              <ReportKpiCard label={t('reports.dailySales.transactions')} value={data.totals.transaction_count} icon={<IconReceipt size={22} />} color="blue" />
              <ReportKpiCard label={t('reports.dailySales.totalVolume')} value={formatVolume(data.totals.total_volume)} icon={<IconDroplet size={22} />} color="cyan" />
              <ReportKpiCard label={t('reports.shiftSummary.totalSales')} value={formatMoney(data.totals.total_amount)} icon={<IconCurrencyDollar size={22} />} color="green" />
              <ReportKpiCard
                label={t('reports.dailySales.taggedUntagged')}
                value={`${data.totals.tagged_count} / ${data.totals.untagged_count}`}
                icon={<IconTag size={22} />}
                color="violet"
              />
            </SimpleGrid>

            {/* Charts */}
            <Grid gutter="sm" mb="lg">
              <Grid.Col span={{ base: 12, sm: 4 }}>
                <ReportSectionTitle>{t('reports.dailySales.salesByFuelGrade')}</ReportSectionTitle>
                <EChart option={pieOption} height={250} />
              </Grid.Col>
              <Grid.Col span={{ base: 12, sm: 8 }}>
                <ReportSectionTitle>{t('reports.dailySales.topAttendantsBySales')}</ReportSectionTitle>
                <EChart option={attendantBarOption} height={250} />
              </Grid.Col>
            </Grid>

            {/* By Fuel Grade */}
            <GradeDisclosure title={t('reports.dailySales.byFuelGrade')}>
              <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="xs" fz="sm" mb="lg">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('common.fuel')}</Table.Th>
                    <Table.Th ta="right">{t('common.price')}</Table.Th>
                    <Table.Th ta="right">{t('reports.dailySales.transactions')}</Table.Th>
                    <Table.Th ta="right">{t('common.volume')}</Table.Th>
                    <Table.Th ta="right">{t('reports.shiftSummary.sales')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {data.by_fuel_grade.map((g) => (
                    <Table.Tr key={g.fuel_grade}>
                      <Table.Td>
                        <Badge color={fuelBadgeColor(g.fuel_grade)} variant="light">{g.fuel_grade}</Badge>
                      </Table.Td>
                      <Table.Td ta="right">{formatMoney(g.price)}</Table.Td>
                      <Table.Td ta="right">{g.count}</Table.Td>
                      <Table.Td ta="right">{formatVolume(g.volume)}</Table.Td>
                      <Table.Td ta="right" fw={600}>{formatMoney(g.amount)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
                <Table.Tfoot><Table.Tr fw={700}>
                  <Table.Td colSpan={2}>{uiText('ui.Grand_total')}</Table.Td>
                  <Table.Td ta="right">{data.totals.transaction_count}</Table.Td>
                  <Table.Td ta="right">{formatVolume(data.totals.total_volume)}</Table.Td>
                  <Table.Td ta="right">{formatMoney(data.totals.total_amount)}</Table.Td>
                </Table.Tr></Table.Tfoot>
              </Table>
            </GradeDisclosure>

            {/* By Pump */}
            <ReportSectionTitle>{uiText('reports.pumpTotals.byPump')}</ReportSectionTitle>
            <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="xs" fz="sm" mb="lg">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('common.pump')}</Table.Th>
                  <Table.Th ta="right">{uiText('nav.transactions')}</Table.Th>
                  <Table.Th ta="right">{uiText('common.volume')}</Table.Th>
                  <Table.Th ta="right">{uiText('dashboard.sales')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.by_pump.map((p) => (
                  <Table.Tr key={p.pump}>
                    <Table.Td fw={500}>{uiText('common.pump') + ' '}{p.pump}</Table.Td>
                    <Table.Td ta="right">{p.count}</Table.Td>
                    <Table.Td ta="right">{formatVolume(p.volume)}</Table.Td>
                    <Table.Td ta="right" fw={600}>{formatMoney(p.amount)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>

            {/* By Attendant */}
            <ReportSectionTitle>{t('reports.dailySales.byAttendant')}</ReportSectionTitle>
            <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="xs" fz="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('reports.shiftSummary.attendant')}</Table.Th>
                  <Table.Th>{uiText('shifts.tag')}</Table.Th>
                  <Table.Th ta="right">{uiText('nav.transactions')}</Table.Th>
                  <Table.Th ta="right">{uiText('common.volume')}</Table.Th>
                  <Table.Th ta="right">{uiText('dashboard.sales')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.by_attendant.map((a) => (
                  <Table.Tr key={a.attendant_name ?? 'untagged'}>
                    <Table.Td fw={500}>
                      {a.attendant_name ?? <Text span c="dimmed" fz="sm">{uiText('manageShifts.untagged')}</Text>}
                    </Table.Td>
                    <Table.Td>
                      {a.tag
                        ? <Badge variant="light" color="violet" size="sm">{a.tag}</Badge>
                        : <Text c="dimmed">-</Text>}
                    </Table.Td>
                    <Table.Td ta="right">{a.count}</Table.Td>
                    <Table.Td ta="right">{formatVolume(a.volume)}</Table.Td>
                    <Table.Td ta="right" fw={600}>{formatMoney(a.amount)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </>
        ) : (
          <Text size="sm" c="dimmed" ta="center" py="xl">
            {t('reports.dailySales.selectDateRange')}
          </Text>
        )}
      </div>

      {/* PRINT SECTION */}
      <div className="print-only">
        <ReportPrintWrapper
          title={uiText('ui.Daily_Sales_Report')}
          stationName={stationName}
          dateRange={dateRangeLabel}
          generatedBy={user?.username}
          kpis={data ? [
            { label: 'Transactions', value: String(data.totals.transaction_count) },
            { label: 'Total Volume', value: formatVolume(data.totals.total_volume) },
            { label: 'Total Sales', value: formatMoney(data.totals.total_amount) },
            { label: 'Tagged', value: String(data.totals.tagged_count) },
          ] : []}
        >
          {data && (
            <>
              <div className="report-print-section">{uiText('reports.dailySales.byFuelGrade')}</div>
              <table>
                <thead>
                  <tr>
                    <th>{uiText('settings.fuelPrice.colGrade')}</th>
                    <th className="num">{uiText('reports.dailySales.pricePerL')}</th>
                    <th className="num">{uiText('nav.transactions')}</th>
                    <th className="num">{uiText('common.volume')}</th>
                    <th className="num">{uiText('dashboard.sales')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.by_fuel_grade.map((g) => (
                    <tr key={g.fuel_grade}>
                      <td className="bold">{g.fuel_grade}</td>
                      <td className="num">{formatMoney(g.price)}</td>
                      <td className="num">{g.count}</td>
                      <td className="num">{formatVolume(g.volume)}</td>
                      <td className="num bold">{formatMoney(g.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><th colSpan={2}>{uiText('ui.Grand_total')}</th><th className="num">{data.totals.transaction_count}</th>
                  <th className="num">{formatVolume(data.totals.total_volume)}</th>
                  <th className="num">{formatMoney(data.totals.total_amount)}</th></tr></tfoot>
              </table>

              <div className="report-print-section">{uiText('reports.pumpTotals.byPump')}</div>
              <table>
                <thead>
                  <tr>
                    <th>{uiText('common.pump')}</th>
                    <th className="num">{uiText('nav.transactions')}</th>
                    <th className="num">{uiText('common.volume')}</th>
                    <th className="num">{uiText('dashboard.sales')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.by_pump.map((p) => (
                    <tr key={p.pump}>
                      <td className="bold">{uiText('common.pump') + ' '}{p.pump}</td>
                      <td className="num">{p.count}</td>
                      <td className="num">{formatVolume(p.volume)}</td>
                      <td className="num bold">{formatMoney(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="report-print-section">{uiText('reports.dailySales.byAttendant')}</div>
              <table>
                <thead>
                  <tr>
                    <th>{uiText('settings.attendantsPanel.colAttendant')}</th>
                    <th>{uiText('shifts.tag')}</th>
                    <th className="num">{uiText('nav.transactions')}</th>
                    <th className="num">{uiText('common.volume')}</th>
                    <th className="num">{uiText('dashboard.sales')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.by_attendant.map((a) => (
                    <tr key={a.attendant_name ?? 'untagged'}>
                      <td className="bold">{a.attendant_name ?? uiText('manageShifts.untagged')}</td>
                      <td>{a.tag ?? '-'}</td>
                      <td className="num">{a.count}</td>
                      <td className="num">{formatVolume(a.volume)}</td>
                      <td className="num bold">{formatMoney(a.amount)}</td>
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
