import { appendReportTotals } from '../reportLanguage';
import { uiText } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { GradeDisclosure } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Table, Text, Loader, Center, Group, Select, Badge, Paper, Stack,
  ThemeIcon, Box, Tabs, SimpleGrid, Button,
} from '@mantine/core';
import { IconChartBar, IconDroplet, IconGasStation, IconListDetails, IconDownload } from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { EChart } from '@/components/charts/EChart';
import type { DateRange } from '@/types/common';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { env } from '@/config/env';
import { getStoredTokens } from '@/lib/storage/secureStore';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

// ─── Types ──────────────────────────────────────────────────

interface PtsTransaction {
  DateTime: string;
  Pump: number;
  Nozzle: number;
  FuelGradeId: number;
  FuelGradeName: string;
  Transaction: number;
  UserId: number;
  Volume: number;
  Amount: number;
  Price: number;
  TotalVolume: number;
  TotalAmount: number;
  DateTimeStart: string;
  TCVolume: number;
  FlowRate: number;
  IsOffline: boolean;
  IsPaid: boolean;
  Tag: string;
}

// ─── Constants ──────────────────────────────────────────────

const PUMP_OPTIONS = [
  { value: '0', label: 'All Pumps' },
  ...Array.from({ length: 20 }, (_, i) => ({
    value: String(i + 1),
    label: `Pump ${i + 1}`,
  })),
];

const FUEL_COLORS: Record<string, string> = {
  petrol: '#f97316',
  gasoline: '#f97316',
  unleaded: '#f97316',
  diesel: '#3b82f6',
};

function getFuelColor(name: string): string {
  const t = name.toLowerCase();
  for (const [key, color] of Object.entries(FUEL_COLORS)) {
    if (t.includes(key)) return color;
  }
  return '#22c55e';
}

function fuelBadgeColor(name: string): string {
  const t = name.toLowerCase();
  if (t.includes('diesel')) return 'blue';
  if (t.includes('petrol') || t.includes('gasoline')) return 'orange';
  return 'green';
}

// ─── Date helpers ───────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDate(d: Date, endOfDay = false) {
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${y}-${m}-${day}T${pad(d.getHours())+':'+pad(d.getMinutes())+(endOfDay?':59':':00')}`;
}

// ─── Component ──────────────────────────────────────────────

export function PumpTotalsReport() {
  const { t } = useTranslation();
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [pumpFilter, setPumpFilter] = useState<string>('0');
  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfDay });
  const [data, setData] = useState<PtsTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<string | null>('dashboard');

  const fetchReport = useCallback(async () => {
    if (!dateRange.start || !dateRange.end) return;
    setIsLoading(true);
    setError(null);

    try {
      const apiUrl = env.apiUrl;
      const url = `${apiUrl}/pts/reports/pump-transactions?pump=${pumpFilter}&start=${fmtDate(dateRange.start)}&end=${fmtDate(dateRange.end, true)}`;

      const tokens = getStoredTokens();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (tokens?.accessToken) {
        headers['Authorization'] = `Bearer ${tokens.accessToken}`;
      }

      const response = await fetch(url, { headers });

      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      const json = await response.json();
      setData(json.data ?? []);
    } catch (err) {
      console.error('[PumpTotalsReport] Fetch error:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch report');
      setData([]);
    } finally {
      setIsLoading(false);
    }
  }, [pumpFilter, dateRange]);

  useEffect(() => {
    if (dateRange.start && dateRange.end) fetchReport();
  }, [fetchReport]);

  // ── Aggregations ──

  const summary = useMemo(() => {
    const totalVolume = data.reduce((s, t) => s + t.Volume, 0);
    const totalAmount = data.reduce((s, t) => s + t.Amount, 0);

    const byFuel = new Map<string, { volume: number; amount: number; count: number }>();
    const byPump = new Map<number, { volume: number; amount: number; count: number }>();

    for (const t of data) {
      // By fuel
      const fPrev = byFuel.get(t.FuelGradeName) ?? { volume: 0, amount: 0, count: 0 };
      byFuel.set(t.FuelGradeName, {
        volume: fPrev.volume + t.Volume,
        amount: fPrev.amount + t.Amount,
        count: fPrev.count + 1,
      });
      // By pump
      const pPrev = byPump.get(t.Pump) ?? { volume: 0, amount: 0, count: 0 };
      byPump.set(t.Pump, {
        volume: pPrev.volume + t.Volume,
        amount: pPrev.amount + t.Amount,
        count: pPrev.count + 1,
      });
    }

    return { totalVolume, totalAmount, txCount: data.length, byFuel, byPump };
  }, [data]);

  // ── Chart options ──

  const pieOption: EChartsOption = useMemo(() => {
    const pieData = [...summary.byFuel.entries()].map(([name, v]) => ({
      name,
      value: Math.round(v.amount * 100) / 100,
      itemStyle: { color: getFuelColor(name) },
    }));

    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: unknown) => {
          const params = p as { name: string; value: number; percent: number };
          return `<b>${params.name}</b><br/>Sales: ${stationCurrency.symbol}${params.value.toLocaleString()}<br/>Share: ${params.percent}%`;
        },
      },
      legend: { bottom: 0, textStyle: { color: '#94a3b8', fontSize: 12 } },
      series: [{
        type: 'pie',
        radius: ['50%', '72%'],
        center: ['50%', '44%'],
        itemStyle: { borderRadius: 6, borderColor: '#1e293b', borderWidth: 2 },
        label: { show: false },
        emphasis: {
          label: { show: true, fontWeight: 'bold', fontSize: 14 },
          itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0,0,0,0.3)' },
        },
        data: pieData,
      }],
      graphic: pieData.length === 0 ? [{
        type: 'text', left: 'center', top: 'middle',
        style: { text: 'No data', fill: '#64748b', fontSize: 13 },
      }] : undefined,
    };
  }, [summary.byFuel]);

  const barOption: EChartsOption = useMemo(() => {
    const sorted = [...summary.byPump.entries()].sort((a, b) => a[0] - b[0]);
    const labels = sorted.map(([p]) => `P${p}`);
    const amounts = sorted.map(([, v]) => Math.round(v.amount * 100) / 100);
    const volumes = sorted.map(([, v]) => Math.round(v.volume * 100) / 100);

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (p: unknown) => {
          const params = p as Array<{ axisValue: string; seriesName: string; value: number; color: string }>;
          if (!Array.isArray(params) || params.length === 0) return '';
          let html = `<b>${params[0].axisValue}</b>`;
          for (const s of params) {
            html += `<br/><span style="color:${s.color}">●</span> ${s.seriesName}: ${s.value.toLocaleString()}`;
          }
          return html;
        },
      },
      legend: { bottom: 0, textStyle: { color: '#94a3b8', fontSize: 12 } },
      grid: { top: 16, right: 16, bottom: 40, left: 50 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: '#94a3b8', fontSize: 11 },
        axisLine: { lineStyle: { color: '#334155' } },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#94a3b8', fontSize: 11 },
        splitLine: { lineStyle: { color: '#1e293b' } },
      },
      series: [
        {
          name: `Sales (${stationCurrency.symbol})`,
          type: 'bar',
          data: amounts,
          barMaxWidth: 28,
          itemStyle: { color: '#3b82f6', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Volume (L)',
          type: 'bar',
          data: volumes,
          barMaxWidth: 28,
          itemStyle: { color: '#22c55e', borderRadius: [4, 4, 0, 0] },
        },
      ],
      graphic: sorted.length === 0 ? [{
        type: 'text', left: 'center', top: 'middle',
        style: { text: 'No data', fill: '#64748b', fontSize: 13 },
      }] : undefined,
    };
  }, [summary.byPump]);

  // ─── Render ───────────────────────────────────────────────

  const handleExportCsv = () => {
    const totals=gradeTotals(data.map(t=>({fuel_grade:t.FuelGradeName,volume:t.Volume,amount:t.Amount})));
    downloadCsv(appendReportTotals(generateCsv(data, [
        { header: 'Date/Time', accessor: (r) => r.DateTime },
        { header: 'Pump', accessor: (r) => r.Pump },
        { header: 'Nozzle', accessor: (r) => r.Nozzle },
        { header: 'Fuel Grade', accessor: (r) => r.FuelGradeName },
        { header: 'Transaction #', accessor: (r) => r.Transaction },
        { header: 'Volume (L)', accessor: (r) => r.Volume },
        { header: 'Amount', accessor: (r) => r.Amount },
        { header: 'Price/L', accessor: (r) => r.Price },
        { header: 'Tag', accessor: (r) => r.Tag },
        { header: 'Paid', accessor: (r) => (r.IsPaid ? 'Yes' : 'No') },
      ]),totals),
      `pump_totals_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <Stack gap="md">
      {/* ── Filters ── */}
      <Group gap="md" align="flex-end" wrap="wrap">
        <Select
          label={t('common.pump')}
          data={PUMP_OPTIONS}
          value={pumpFilter}
          onChange={(v) => setPumpFilter(v ?? 'all')}
          w={160}
          allowDeselect={false}
        />
        <DateRangePicker value={dateRange} onChange={setDateRange} label={t('reports.period')} />
        {data.length > 0 && (
          <Button variant="light" size="sm" leftSection={<IconDownload size={16} />} onClick={handleExportCsv}>{uiText('reports.exportCsv')}</Button>
        )}
      </Group>

      {/* ── Loading / Error ── */}
      {isLoading && <Center h={200}><Loader size="lg" /></Center>}
      {error && <Text c="red" ta="center" py="md">{error}</Text>}

      {/* ── Tabs ── */}
      {!isLoading && !error && (
        <Tabs value={tab} onChange={setTab} variant="pills" radius="md">
          <Tabs.List mb="md">
            <Tabs.Tab value="dashboard" leftSection={<IconChartBar size={16} />}>
              {t('reports.pumpTotals.dashboard')}
            </Tabs.Tab>
            <Tabs.Tab value="transactions" leftSection={<IconListDetails size={16} />}>
              {t('reports.pumpTotals.transactionsTable')} ({data.length})
            </Tabs.Tab>
          </Tabs.List>

          {/* ═══════ DASHBOARD TAB ═══════ */}
          <Tabs.Panel value="dashboard">
            <Stack gap="md">
              {/* Summary cards */}
              <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md">
                <Paper p="md" radius="md" withBorder>
                  <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={4}>{t('reports.pumpTotals.transactions')}</Text>
                  <Text size="xl" fw={800}>{summary.txCount}</Text>
                </Paper>
                <Paper p="md" radius="md" withBorder>
                  <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={4}>{t('reports.pumpTotals.totalVolume')}</Text>
                  <Text size="xl" fw={800}>{formatVolume(summary.totalVolume)}</Text>
                </Paper>
                <Paper p="md" radius="md" withBorder>
                  <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={4}>{t('reports.pumpTotals.totalSales')}</Text>
                  <Text size="xl" fw={800}>{formatMoney(summary.totalAmount)}</Text>
                </Paper>
                <Paper p="md" radius="md" withBorder>
                  <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={4}>{t('reports.pumpTotals.avgPerTxn')}</Text>
                  <Text size="xl" fw={800}>
                    {summary.txCount > 0 ? formatMoney(summary.totalAmount / summary.txCount) : '-'}
                  </Text>
                </Paper>
              </SimpleGrid>

              {/* Fuel grade breakdown cards */}
              {summary.byFuel.size > 0 && (
                <GradeDisclosure title={uiText('ui.Totals_per_grade')}>
                  <Group gap="md" wrap="wrap">
                    {[...summary.byFuel.entries()].map(([fuel, totals]) => (
                      <Paper key={fuel} p="sm" radius="md" withBorder style={{ flex: 1, minWidth: 160 }}>
                        <Group gap={6} mb={4}>
                          <ThemeIcon size="xs" color={fuelBadgeColor(fuel)} variant="light" radius="xl">
                            <IconDroplet size={10} />
                          </ThemeIcon>
                          <Text size="xs" tt="uppercase" fw={700} c="dimmed">{fuel}</Text>
                        </Group>
                        <Text size="lg" fw={700}>{formatVolume(totals.volume)}</Text>
                        <Text size="xs" c="dimmed">{formatMoney(totals.amount)} · {totals.count}{' ' + uiText('ui.txns')}</Text>
                      </Paper>
                    ))}
                  </Group>
                </GradeDisclosure>
              )}

              {/* Charts row */}
              <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                <Paper p="md" radius="md" withBorder>
                  <Text size="sm" fw={700} mb="sm">{uiText('reports.dailySales.salesByFuelGrade')}</Text>
                  <EChart option={pieOption} height={280} loading={isLoading} />
                </Paper>
                <Paper p="md" radius="md" withBorder>
                  <Text size="sm" fw={700} mb="sm">{uiText('ui.Sales_by_Pump')}</Text>
                  <EChart option={barOption} height={280} loading={isLoading} />
                </Paper>
              </SimpleGrid>

              {data.length === 0 && (
                <Text size="sm" c="dimmed" ta="center" py="xl">
                  {t('reports.pumpTotals.noTransactionsFound')}
                </Text>
              )}
            </Stack>
          </Tabs.Panel>

          {/* ═══════ TRANSACTIONS TAB ═══════ */}
          <Tabs.Panel value="transactions">
            {data.length > 0 ? (
              <Box style={{ overflowX: 'auto' }}>
                <Table striped highlightOnHover withTableBorder withColumnBorders>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{t('common.time')}</Table.Th>
                      <Table.Th>{t('common.pump')}</Table.Th>
                      <Table.Th>{t('common.fuel')}</Table.Th>
                      <Table.Th>{t('reports.pumpTotals.transactionNo')}</Table.Th>
                      <Table.Th ta="right">{t('reports.pumpTotals.volumeL')}</Table.Th>
                      <Table.Th ta="right">{t('reports.pumpTotals.pricePerL')}</Table.Th>
                      <Table.Th ta="right">{t('common.amount')}</Table.Th>
                      <Table.Th ta="right">{uiText('ui.Totalizer')}</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {data.map((tx) => (
                      <Table.Tr key={`${tx.Pump}-${tx.Transaction}`}>
                        <Table.Td>
                          <Text size="sm" ff="monospace">
                            {new Date(tx.DateTime).toLocaleString('en-GB', {
                              day: '2-digit', month: 'short',
                              hour: '2-digit', minute: '2-digit',
                            })}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Group gap={6} wrap="nowrap">
                            <IconGasStation size={14} />
                            <Text size="sm" fw={600}>{uiText('common.pump') + ' '}{tx.Pump}</Text>
                          </Group>
                        </Table.Td>
                        <Table.Td>
                          <Badge size="sm" variant="light" color={fuelBadgeColor(tx.FuelGradeName)}>
                            {tx.FuelGradeName}
                          </Badge>
                        </Table.Td>
                        <Table.Td>
                          <Text size="sm" c="dimmed">#{tx.Transaction}</Text>
                        </Table.Td>
                        <Table.Td ta="right">
                          <Text size="sm" fw={600} ff="monospace">{tx.Volume.toFixed(2)}</Text>
                        </Table.Td>
                        <Table.Td ta="right">
                          <Text size="sm" c="dimmed" ff="monospace">{tx.Price.toFixed(2)}</Text>
                        </Table.Td>
                        <Table.Td ta="right">
                          <Text size="sm" fw={700} ff="monospace">{formatMoney(tx.Amount)}</Text>
                        </Table.Td>
                        <Table.Td ta="right">
                          <Text size="sm" c="dimmed" ff="monospace">
                            {tx.TotalVolume.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                          </Text>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Box>
            ) : (
              <Text size="sm" c="dimmed" ta="center" py="xl">
                {t('reports.pumpTotals.noTransactionsFound')}
              </Text>
            )}
          </Tabs.Panel>
        </Tabs>
      )}
    </Stack>
  );
}
