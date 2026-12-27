import { GradeDisclosure } from '../components/GradeTotals';
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table, Text, Loader, Center, Group, Select, Badge, Paper, Stack,
  ThemeIcon, SimpleGrid, Tabs, ActionIcon, Tooltip, ScrollArea,
} from '@mantine/core';
import {
  IconChartBar, IconListDetails, IconDownload, IconRefresh,
  IconGasStation, IconDroplet, IconCurrencyDollar, IconReceipt,
} from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { EChart } from '@/components/charts/EChart';
import { Screen } from '@/layouts/Screen';
import type { DateRange } from '@/types/common';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { env } from '@/config/env';
import { getStoredTokens } from '@/lib/storage/secureStore';

// ─── Types ─────────────────────────────────────────────────

interface PumpReportTransaction {
  id: number;
  pump_id: number;
  nozzle: number | null;
  fuel_grade_id: number | null;
  fuel_grade_name: string | null;
  transaction_number: number;
  volume: number;
  tc_volume: number | null;
  price: number | null;
  amount: number;
  total_volume: number | null;
  total_amount: number | null;
  tag: string | null;
  flow_rate: number | null;
  is_offline: boolean;
  is_paid: boolean;
  pts_user_id: number | null;
  start_time: string | null;
  end_time: string | null;
  polled_at: string;
}

// ─── Constants ─────────────────────────────────────────────

const ALL_PUMPS = '0';

const PUMP_OPTIONS = [
  { value: ALL_PUMPS, label: 'All Pumps' },
  ...Array.from({ length: 20 }, (_, i) => ({
    value: String(i + 1),
    label: `Pump ${i + 1}`,
  })),
];

const PAID_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'true', label: 'Paid' },
  { value: 'false', label: 'Unpaid' },
];

// ─── Helpers ───────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDate(d: Date, endOfDay = false) {
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${y}-${m}-${day}T${pad(d.getHours())+':'+pad(d.getMinutes())+(endOfDay?':59':':00')}`;
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function fuelBadgeColor(name: string | null): string {
  if (!name) return 'gray';
  const t = name.toLowerCase();
  if (t.includes('diesel')) return 'blue';
  if (t.includes('petrol') || t.includes('gasoline') || t.includes('unleaded')) return 'orange';
  return 'green';
}

// ─── Component ─────────────────────────────────────────────

export function GeneralMaestroReportScreen() {
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [pumpFilter, setPumpFilter] = useState<string>(ALL_PUMPS);
  const [paidFilter, setPaidFilter] = useState<string>('');
  const [fuelGradeFilter, setFuelGradeFilter] = useState<string>('');
  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfDay });
  const [data, setData] = useState<PumpReportTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<string | null>('dashboard');

  const fetchReport = useCallback(async () => {
    if (!dateRange.start || !dateRange.end) return;
    setIsLoading(true);
    setError(null);

    try {
      const apiUrl = env.apiUrl || `http://${window.location.hostname}:3000/api`;

      const params = new URLSearchParams();
      params.set('from_date', fmtDate(dateRange.start));
      params.set('to_date', fmtDate(dateRange.end, true));
      params.set('limit', '500');
      if (pumpFilter !== ALL_PUMPS) params.set('pump_id', pumpFilter);
      if (paidFilter !== '') params.set('is_paid', paidFilter);

      const res = await fetch(`${apiUrl}/pump-reports?${params.toString()}`, {
        headers: {
          'Content-Type': 'application/json',
          ...(getStoredTokens()?.accessToken
            ? { Authorization: `Bearer ${getStoredTokens()!.accessToken}` }
            : {}),
        },
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const json = await res.json();
      setData(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch report');
      setData([]);
    } finally {
      setIsLoading(false);
    }
  }, [pumpFilter, paidFilter, dateRange]);

  useEffect(() => {
    if (dateRange.start && dateRange.end) fetchReport();
  }, [fetchReport]);

  // ── CSV export ──────────────────────────────────────────

  const exportCsv = () => {
    const apiUrl = env.apiUrl || `http://${window.location.hostname}:3000/api`;
    const params = new URLSearchParams();
    if (dateRange.start) params.set('from_date', fmtDate(dateRange.start));
    if (dateRange.end) params.set('to_date', fmtDate(dateRange.end, true));
    window.open(`${apiUrl}/pump-reports/export/csv?${params.toString()}`, '_blank');
  };

  // ── Fuel grade options (dynamic from fetched data) ─────

  const fuelGradeOptions = useMemo(() => {
    const grades = Array.from(new Set(data.map((t) => t.fuel_grade_name ?? 'Unknown'))).sort();
    return [
      { value: '', label: 'All Grades' },
      ...grades.map((g) => ({ value: g, label: g })),
    ];
  }, [data]);

  // ── Apply client-side fuel grade filter ─────────────────

  const displayData = useMemo(() => {
    if (!fuelGradeFilter) return data;
    return data.filter((t) => (t.fuel_grade_name ?? 'Unknown') === fuelGradeFilter);
  }, [data, fuelGradeFilter]);

  // ── Aggregations ────────────────────────────────────────

  const summary = useMemo(() => {
    const totalVolume = displayData.reduce((s, t) => s + Number(t.volume), 0);
    const totalAmount = displayData.reduce((s, t) => s + Number(t.amount), 0);
    const paidCount = displayData.filter((t) => t.is_paid).length;
    const offlineCount = displayData.filter((t) => t.is_offline).length;

    const byFuel = new Map<string, { volume: number; amount: number; count: number }>();
    const byPump = new Map<number, { volume: number; amount: number; count: number }>();

    for (const t of displayData) {
      const grade = t.fuel_grade_name ?? 'Unknown';
      const f = byFuel.get(grade) ?? { volume: 0, amount: 0, count: 0 };
      byFuel.set(grade, {
        volume: f.volume + Number(t.volume),
        amount: f.amount + Number(t.amount),
        count: f.count + 1,
      });
      const p = byPump.get(t.pump_id) ?? { volume: 0, amount: 0, count: 0 };
      byPump.set(t.pump_id, {
        volume: p.volume + Number(t.volume),
        amount: p.amount + Number(t.amount),
        count: p.count + 1,
      });
    }

    return { totalVolume, totalAmount, txCount: displayData.length, paidCount, offlineCount, byFuel, byPump };
  }, [displayData]);

  // ── Chart options ───────────────────────────────────────

  const fuelColors: Record<string, string> = useMemo(() => {
    const colors = ['#3b82f6', '#f97316', '#22c55e', '#a855f7', '#ec4899', '#14b8a6'];
    const map: Record<string, string> = {};
    [...summary.byFuel.keys()].forEach((k, i) => {
      map[k] = colors[i % colors.length];
    });
    return map;
  }, [summary.byFuel]);

  const pieOption: EChartsOption = useMemo(() => ({
    tooltip: {
      trigger: 'item',
      formatter: (p: unknown) => {
        const params = p as { name: string; value: number; percent: number };
        return `<b>${params.name}</b><br/>Sales: K${params.value.toLocaleString()}<br/>Share: ${params.percent}%`;
      },
    },
    legend: { bottom: 0, textStyle: { color: '#94a3b8', fontSize: 12 } },
    series: [{
      type: 'pie',
      radius: ['50%', '72%'],
      center: ['50%', '44%'],
      itemStyle: { borderRadius: 6, borderColor: '#1e293b', borderWidth: 2 },
      label: { show: false },
      emphasis: { label: { show: true, fontWeight: 'bold', fontSize: 14 } },
      data: [...summary.byFuel.entries()].map(([name, v]) => ({
        name,
        value: Math.round(v.amount * 100) / 100,
        itemStyle: { color: fuelColors[name] ?? '#64748b' },
      })),
    }],
  }), [summary.byFuel, fuelColors]);

  const barOption: EChartsOption = useMemo(() => {
    const sorted = [...summary.byPump.entries()].sort((a, b) => a[0] - b[0]);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, textStyle: { color: '#94a3b8', fontSize: 12 } },
      grid: { top: 16, right: 16, bottom: 46, left: 56 },
      xAxis: {
        type: 'category',
        data: sorted.map(([p]) => `Pump ${p}`),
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
          name: 'Sales (K)',
          type: 'bar',
          data: sorted.map(([, v]) => Math.round(v.amount * 100) / 100),
          barMaxWidth: 28,
          itemStyle: { color: '#3b82f6', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Volume (L)',
          type: 'bar',
          data: sorted.map(([, v]) => Math.round(v.volume * 100) / 100),
          barMaxWidth: 28,
          itemStyle: { color: '#22c55e', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [summary.byPump]);

  // ─── Render ─────────────────────────────────────────────

  return (
    <Screen
      title="General Maestro Reports"
      actions={
        <Group gap="xs">
          <Tooltip label="Refresh">
            <ActionIcon variant="default" onClick={fetchReport} loading={isLoading}>
              <IconRefresh size={16} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Export CSV">
            <ActionIcon variant="default" onClick={exportCsv}>
              <IconDownload size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      }
    >
      <Stack gap="md">
        {/* ── Filters ── */}
        <Paper p="md" radius="md" withBorder>
          <Group gap="md" align="flex-end" wrap="wrap">
            <DateRangePicker value={dateRange} onChange={setDateRange} label="Period" />
            <Select
              label="Pump"
              data={PUMP_OPTIONS}
              value={pumpFilter}
              onChange={(v) => setPumpFilter(v ?? ALL_PUMPS)}
              w={160}
              allowDeselect={false}
            />
            <Select
              label="Fuel Grade"
              data={fuelGradeOptions}
              value={fuelGradeFilter}
              onChange={(v) => setFuelGradeFilter(v ?? '')}
              w={160}
              allowDeselect={false}
            />
            <Select
              label="Payment Status"
              data={PAID_OPTIONS}
              value={paidFilter}
              onChange={(v) => setPaidFilter(v ?? '')}
              w={140}
              allowDeselect={false}
            />
          </Group>
        </Paper>

        {/* ── Loading / Error ── */}
        {isLoading && <Center h={200}><Loader size="lg" /></Center>}
        {error && (
          <Paper p="md" radius="md" withBorder>
            <Text c="red" ta="center">{error}</Text>
          </Paper>
        )}

        {!isLoading && !error && (
          <Tabs value={tab} onChange={setTab} variant="pills" radius="md">
            <Tabs.List mb="md">
              <Tabs.Tab value="dashboard" leftSection={<IconChartBar size={16} />}>
                Dashboard
              </Tabs.Tab>
              <Tabs.Tab value="transactions" leftSection={<IconListDetails size={16} />}>
                Transactions ({displayData.length})
              </Tabs.Tab>
            </Tabs.List>

            {/* ═══ DASHBOARD ═══ */}
            <Tabs.Panel value="dashboard">
              <Stack gap="md">
                {/* Summary cards */}
                <SimpleGrid cols={{ base: 2, sm: 5 }} spacing="md">
                  <Paper p="md" radius="md" withBorder>
                    <ThemeIcon variant="light" color="blue" size="lg" mb={8}>
                      <IconReceipt size={18} />
                    </ThemeIcon>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={2}>Transactions</Text>
                    <Text size="xl" fw={800}>{summary.txCount}</Text>
                  </Paper>
                  <Paper p="md" radius="md" withBorder>
                    <ThemeIcon variant="light" color="green" size="lg" mb={8}>
                      <IconDroplet size={18} />
                    </ThemeIcon>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={2}>Total Volume</Text>
                    <Text size="xl" fw={800}>{formatVolume(summary.totalVolume)}</Text>
                  </Paper>
                  <Paper p="md" radius="md" withBorder>
                    <ThemeIcon variant="light" color="orange" size="lg" mb={8}>
                      <IconCurrencyDollar size={18} />
                    </ThemeIcon>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={2}>Total Sales</Text>
                    <Text size="xl" fw={800}>{formatMoney(summary.totalAmount)}</Text>
                  </Paper>
                  <Paper p="md" radius="md" withBorder>
                    <ThemeIcon variant="light" color="teal" size="lg" mb={8}>
                      <IconCurrencyDollar size={18} />
                    </ThemeIcon>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={2}>Avg per Txn</Text>
                    <Text size="xl" fw={800}>
                      {summary.txCount > 0 ? formatMoney(summary.totalAmount / summary.txCount) : '-'}
                    </Text>
                  </Paper>
                  <Paper p="md" radius="md" withBorder>
                    <ThemeIcon variant="light" color="indigo" size="lg" mb={8}>
                      <IconGasStation size={18} />
                    </ThemeIcon>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={2}>Offline Txns</Text>
                    <Text size="xl" fw={800}>{summary.offlineCount}</Text>
                  </Paper>
                </SimpleGrid>

                {/* Charts */}
                {data.length > 0 && (
                  <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                    <Paper p="md" radius="md" withBorder>
                      <Text size="sm" fw={600} mb="sm">Sales by Fuel Grade</Text>
                      <EChart option={pieOption} height={220} />
                    </Paper>
                    <Paper p="md" radius="md" withBorder>
                      <Text size="sm" fw={600} mb="sm">Sales & Volume by Pump</Text>
                      <EChart option={barOption} height={220} />
                    </Paper>
                  </SimpleGrid>
                )}

                {/* Fuel grade breakdown */}
                {summary.byFuel.size > 0 && (
                  <Paper p="md" radius="md" withBorder>
                    <GradeDisclosure title="Fuel Grade Breakdown">
                      <Table striped highlightOnHover>
                        <Table.Thead>
                          <Table.Tr>
                            <Table.Th>Fuel Grade</Table.Th>
                            <Table.Th ta="right">Transactions</Table.Th>
                            <Table.Th ta="right">Volume (L)</Table.Th>
                            <Table.Th ta="right">Sales (K)</Table.Th>
                          </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                          {[...summary.byFuel.entries()].map(([grade, v]) => (
                            <Table.Tr key={grade}>
                              <Table.Td>
                                <Badge color={fuelBadgeColor(grade)} variant="light">{grade}</Badge>
                              </Table.Td>
                              <Table.Td ta="right">{v.count}</Table.Td>
                              <Table.Td ta="right">{formatVolume(v.volume)}</Table.Td>
                              <Table.Td ta="right">{formatMoney(v.amount)}</Table.Td>
                            </Table.Tr>
                          ))}
                        </Table.Tbody>
                      </Table>
                    </GradeDisclosure>
                  </Paper>
                )}

                {data.length === 0 && (
                  <Center h={120}>
                    <Text c="dimmed">No data for selected period</Text>
                  </Center>
                )}
              </Stack>
            </Tabs.Panel>

            {/* ═══ TRANSACTIONS TABLE ═══ */}
            <Tabs.Panel value="transactions">
              <Paper radius="md" withBorder>
                <ScrollArea>
                  <Table striped highlightOnHover withColumnBorders style={{ minWidth: 900 }}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Txn #</Table.Th>
                        <Table.Th>Pump</Table.Th>
                        <Table.Th>Nozzle</Table.Th>
                        <Table.Th>Fuel Grade</Table.Th>
                        <Table.Th ta="right">Volume (L)</Table.Th>
                        <Table.Th ta="right">TC Volume</Table.Th>
                        <Table.Th ta="right">Price</Table.Th>
                        <Table.Th ta="right">Amount (K)</Table.Th>
                        <Table.Th>Tag (RFID)</Table.Th>
                        <Table.Th>Flow Rate</Table.Th>
                        <Table.Th>Offline</Table.Th>
                        <Table.Th>Start Time</Table.Th>
                        <Table.Th>End Time</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {data.length === 0 ? (
                        <Table.Tr>
                          <Table.Td colSpan={13}>
                            <Center py="xl">
                              <Text c="dimmed">No transactions found</Text>
                            </Center>
                          </Table.Td>
                        </Table.Tr>
                      ) : (
                        displayData.map((t) => (
                          <Table.Tr key={t.id}>
                            <Table.Td fw={600}>{t.transaction_number}</Table.Td>
                            <Table.Td>
                              <Badge variant="light" color="blue">P{t.pump_id}</Badge>
                            </Table.Td>
                            <Table.Td>{t.nozzle ?? '-'}</Table.Td>
                            <Table.Td>
                              {t.fuel_grade_name
                                ? <Badge color={fuelBadgeColor(t.fuel_grade_name)} variant="light">{t.fuel_grade_name}</Badge>
                                : '-'}
                            </Table.Td>
                            <Table.Td ta="right">{formatVolume(Number(t.volume))}</Table.Td>
                            <Table.Td ta="right">{t.tc_volume != null ? formatVolume(Number(t.tc_volume)) : '-'}</Table.Td>
                            <Table.Td ta="right">{t.price != null ? formatMoney(Number(t.price)) : '-'}</Table.Td>
                            <Table.Td ta="right" fw={600}>{formatMoney(Number(t.amount))}</Table.Td>
                            <Table.Td>
                              {t.tag && t.tag !== '0000000000000000'
                                ? <Text size="xs" ff="monospace">{t.tag}</Text>
                                : <Text size="xs" c="dimmed">-</Text>}
                            </Table.Td>
                            <Table.Td>{t.flow_rate != null ? `${t.flow_rate} L/min` : '-'}</Table.Td>
                            <Table.Td>
                              {t.is_offline
                                ? <Badge color="yellow" variant="light" size="sm">Offline</Badge>
                                : <Text size="xs" c="dimmed">-</Text>}
                            </Table.Td>
                            <Table.Td><Text size="xs">{fmtDateTime(t.start_time)}</Text></Table.Td>
                            <Table.Td><Text size="xs">{fmtDateTime(t.end_time)}</Text></Table.Td>
                          </Table.Tr>
                        ))
                      )}
                    </Table.Tbody>
                  </Table>
                </ScrollArea>
              </Paper>
            </Tabs.Panel>
          </Tabs>
        )}
      </Stack>
    </Screen>
  );
}
