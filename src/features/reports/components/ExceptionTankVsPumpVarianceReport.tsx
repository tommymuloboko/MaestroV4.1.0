import { appendReportTotals } from '../reportLanguage';
import { uiText, useUiLanguage } from '@/lib/i18n';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
import { useState, useCallback, useMemo } from 'react';
import {
  Badge, Button, Center, Group, Loader, Paper, SimpleGrid, Table, Text, ThemeIcon, Stack,
} from '@mantine/core';
import {
  IconArrowDownRight, IconArrowUpRight, IconMath, IconMinus, IconRefresh, IconDownload,
} from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { EChart } from '@/components/charts/EChart';
import { ReportKpiCard } from './shared/ReportKpiCard';
import { ReportSectionTitle } from './shared/ReportSectionTitle';
import type { DateRange } from '@/types/common';
import { env } from '@/config/env';
import { getStoredTokens } from '@/lib/storage/secureStore';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

// ─── Types ──────────────────────────────────────────────────

interface TankReconciliation {
  tank: number;
  fuelGradeId: number;
  fuelGradeName: string;
  period: { from: string; to: string };
  openingVolume: number;
  actualClosingVolume: number;
  totalDeliveryVolume: number;
  totalPumpsDispensedDuringDelivery: number;
  totalPumpSales: number;
  expectedClosingVolume: number;
  variance: number;
  deliveryCount: number;
  pumpTransactionCount: number;
  measurementCount: number;
}

// ─── Helpers ─────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDate(d: Date, endOfDay = false) {
  const y = d.getFullYear(), m = pad(d.getMonth() + 1), day = pad(d.getDate());
  return `${y}-${m}-${day}T${pad(d.getHours())+':'+pad(d.getMinutes())+(endOfDay?':59':':00')}`;
}

function fuelBadgeColor(name: string): string {
  const t = name.toLowerCase();
  if (t.includes('diesel')) return 'blue';
  if (t.includes('petrol') || t.includes('unleaded') || t.includes('gasoline')) return 'orange';
  return 'green';
}

function varianceInfo(v: number): { color: string; label: string; icon: React.ReactNode } {
  if (Math.abs(v) < 5) return { color: 'green', label: 'Acceptable', icon: <IconMinus size={14} /> };
  if (v > 0) return { color: 'red', label: 'Over', icon: <IconArrowUpRight size={14} /> };
  return { color: 'blue', label: 'Under', icon: <IconArrowDownRight size={14} /> };
}

function variancePct(opening: number, variance: number): string {
  if (opening === 0) return '0.0%';
  return `${((Math.abs(variance) / opening) * 100).toFixed(2)}%`;
}

// ─── Component ───────────────────────────────────────────────

export function ExceptionTankVsPumpVarianceReport() {
  useUiLanguage();
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfDay });
  const [data, setData] = useState<TankReconciliation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    if (!dateRange.start || !dateRange.end) return;
    setIsLoading(true);
    setError(null);
    try {
      const url = `${env.apiUrl}/pts/reports/tank-reconciliation?tank=0&start=${fmtDate(dateRange.start)}&end=${fmtDate(dateRange.end, true)}`;
      const tokens = getStoredTokens();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (tokens?.accessToken) headers['Authorization'] = `Bearer ${tokens.accessToken}`;
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const json = await res.json();
      setData(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch report');
      setData([]);
    } finally {
      setIsLoading(false);
    }
  }, [dateRange]);

  const summary = useMemo(() => {
    const positive = data.filter((r) => r.variance > 5);
    const negative = data.filter((r) => r.variance < -5);
    const acceptable = data.filter((r) => Math.abs(r.variance) <= 5);
    return {
      total: data.length,
      positiveCount: positive.length,
      negativeCount: negative.length,
      acceptableCount: acceptable.length,
      netVariance: data.reduce((s, r) => s + r.variance, 0),
    };
  }, [data]);

  const barOption = useMemo<EChartsOption>(() => ({
    tooltip: {
      trigger: 'axis',
      formatter: (p: unknown) => {
        const params = p as Array<{ name: string; value: number }>;
        return `${params[0].name}<br/>Variance: <b>${params[0].value >= 0 ? '+' : ''}${params[0].value.toLocaleString()} L</b>`;
      },
    },
    grid: { left: '3%', right: '4%', bottom: '5%', containLabel: true },
    xAxis: {
      type: 'category',
      data: data.map((r) => `Tank ${r.tank} (${r.fuelGradeName})`),
      axisLabel: { fontSize: 10, rotate: data.length > 3 ? 15 : 0 },
    },
    yAxis: { type: 'value', name: 'Variance (L)' },
    series: [
      {
        type: 'bar',
        data: data.map((r) => ({
          value: r.variance,
          itemStyle: {
            color: Math.abs(r.variance) <= 5 ? '#22c55e' : r.variance > 0 ? '#ef4444' : '#3b82f6',
            borderRadius: r.variance >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
          },
        })),
        label: {
          show: true,
          position: 'top',
          formatter: (p: unknown) => {
            const v = (p as { value: number }).value;
            return `${v >= 0 ? '+' : ''}${v.toLocaleString()}`;
          },
          fontSize: 11,
          fontWeight: 'bold',
        },
      },
    ],
  }), [data]);

  const gradeSummary=gradeTotals(data.map(r=>({fuel_grade:r.fuelGradeName,volume:r.totalPumpSales})),'Pump sales by grade');
  const handleExportCsv = () => {
    downloadCsv(appendReportTotals(generateCsv(data, [
        { header: 'Tank', accessor: (r) => r.tank },
        { header: 'Fuel Grade', accessor: (r) => r.fuelGradeName },
        { header: 'Opening Volume (L)', accessor: (r) => r.openingVolume },
        { header: 'Pump Sales (L)', accessor: (r) => r.totalPumpSales },
        { header: 'Expected Closing (L)', accessor: (r) => r.expectedClosingVolume },
        { header: 'Actual Closing (L)', accessor: (r) => r.actualClosingVolume },
        { header: 'Variance (L)', accessor: (r) => r.variance },
        { header: 'Variance %', accessor: (r) => variancePct(r.openingVolume, r.variance) },
        { header: 'Status', accessor: (r) => varianceInfo(r.variance).label },
      ]),gradeSummary),
      `tank_variance_exception_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <div>
      <Group align="flex-end" gap="xs" mb="md">
        <DateRangePicker value={dateRange} onChange={setDateRange} label={uiText('common.period')} />
        <Button onClick={fetchReport} loading={isLoading} leftSection={<IconRefresh size={16} />} size="sm">{uiText('reports.loadReport')}</Button>
        {data.length > 0 && (
          <Button variant="light" size="sm" leftSection={<IconDownload size={16} />} onClick={handleExportCsv}>{uiText('reports.exportCsv')}</Button>
        )}
      </Group>

      {error && <Text c="red" size="sm" mb="md">{error}</Text>}

      {isLoading ? (
        <Center h={280}><Loader size="lg" /></Center>
      ) : data.length === 0 ? (
        <Center h={200}>
          <Text c="dimmed">{uiText('reports.tankInventory.selectDateRange')}</Text>
        </Center>
      ) : (
        <>
          <SimpleGrid cols={{ base: 2, sm: 4 }} mb="md">
            <ReportKpiCard label={uiText('monitoring.tanks')} value={summary.total} icon={<IconMath size={22} />} color="gray" />
            <ReportKpiCard
              label={uiText('reports.variance.overPositive')}
              value={summary.positiveCount}
              icon={<IconArrowUpRight size={22} />}
              color="red"
              subtext="Tank volume higher than expected"
            />
            <ReportKpiCard
              label={uiText('reports.variance.underNegative')}
              value={summary.negativeCount}
              icon={<IconArrowDownRight size={22} />}
              color="blue"
              subtext="Tank volume lower than expected"
            />
            <ReportKpiCard
              label={uiText('shifts.attendantBalancing.netVariance')}
              value={`${summary.netVariance >= 0 ? '+' : ''}${summary.netVariance.toLocaleString()} L`}
              icon={<IconMath size={22} />}
              color={Math.abs(summary.netVariance) <= 20 ? 'green' : summary.netVariance > 0 ? 'red' : 'blue'}
            />
          </SimpleGrid>

          <GradeTotals summary={gradeSummary}/>
          <Paper withBorder p="md" radius="md" mb="md">
            <ReportSectionTitle>{uiText('reports.exceptionTankVariance.varianceByTank')}</ReportSectionTitle>
            <EChart option={barOption} height={260} />
          </Paper>

          <Paper withBorder p="md" radius="md">
            <ReportSectionTitle>{uiText('reports.exceptionTankVariance.tankVarianceDetail')}</ReportSectionTitle>
            <Table striped highlightOnHover fz="sm" withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{uiText('common.tank')}</Table.Th>
                  <Table.Th>{uiText('settings.fuelPrice.colGrade')}</Table.Th>
                  <Table.Th ta="right">{uiText('reports.tankVsPump.openingL')}</Table.Th>
                  <Table.Th ta="right">{uiText('reports.tankVsPump.pumpSalesL')}</Table.Th>
                  <Table.Th ta="right">{uiText('reports.exceptionTankVariance.expectedL')}</Table.Th>
                  <Table.Th ta="right">{uiText('reports.exceptionTankVariance.actualL')}</Table.Th>
                  <Table.Th ta="right">{uiText('reports.tankVsPump.varianceL')}</Table.Th>
                  <Table.Th ta="right">{uiText('reports.exceptionTankVariance.variancePct')}</Table.Th>
                  <Table.Th>{uiText('settings.attendantsPanel.colStatus')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.map((row) => {
                  const info = varianceInfo(row.variance);
                  return (
                    <Table.Tr key={row.tank}>
                      <Table.Td><Badge variant="light" color="gray">{uiText('common.tank') + ' '}{row.tank}</Badge></Table.Td>
                      <Table.Td>
                        <Badge variant="light" color={fuelBadgeColor(row.fuelGradeName)}>
                          {row.fuelGradeName}
                        </Badge>
                      </Table.Td>
                      <Table.Td ta="right">{row.openingVolume.toLocaleString()}</Table.Td>
                      <Table.Td ta="right">{row.totalPumpSales.toLocaleString()}</Table.Td>
                      <Table.Td ta="right">{row.expectedClosingVolume.toLocaleString()}</Table.Td>
                      <Table.Td ta="right">{row.actualClosingVolume.toLocaleString()}</Table.Td>
                      <Table.Td ta="right">
                        <Text fw={700} c={info.color} size="sm">
                          {row.variance >= 0 ? '+' : ''}{row.variance.toLocaleString()}
                        </Text>
                      </Table.Td>
                      <Table.Td ta="right">
                        <Text size="sm" c="dimmed">
                          {variancePct(row.openingVolume, row.variance)}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Group gap={4}>
                          <ThemeIcon size={20} radius="xl" color={info.color} variant="light">
                            {info.icon}
                          </ThemeIcon>
                          <Text size="xs" c={info.color} fw={600}>{info.label}</Text>
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>

            {summary.acceptableCount === summary.total && (
              <Stack align="center" mt="md" gap={4}>
                <Text fw={600} c="green">{uiText('reports.allTanksVariance')}</Text>
              </Stack>
            )}
          </Paper>
        </>
      )}
    </div>
  );
}
