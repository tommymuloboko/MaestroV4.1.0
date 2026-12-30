import { appendReportTotals } from '../reportLanguage';
import { uiText } from '@/lib/i18n';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
import { useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Badge, Button, Center, Group, Loader, Paper, SimpleGrid, Table, Text,
} from '@mantine/core';
import {
  IconDroplet, IconGasStation, IconMath, IconRefresh, IconDownload, IconTruck,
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

function varianceBadgeColor(v: number): string {
  if (Math.abs(v) < 10) return 'green';
  if (v > 0) return 'red';
  return 'blue';
}

// ─── Component ───────────────────────────────────────────────

export function TankVsPumpReport() {
  const { t } = useTranslation();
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

  const summary = useMemo(() => ({
    tankCount: data.length,
    totalPumpSales: data.reduce((s, r) => s + r.totalPumpSales, 0),
    totalDeliveries: data.reduce((s, r) => s + r.totalDeliveryVolume, 0),
    totalVariance: data.reduce((s, r) => s + r.variance, 0),
  }), [data]);

  const barOption = useMemo<EChartsOption>(() => ({
    tooltip: { trigger: 'axis', formatter: (p: unknown) => {
      const params = p as Array<{ seriesName: string; value: number; name: string }>;
      return params.map((px) => `${px.seriesName}: ${px.value.toLocaleString()} L`).join('<br/>');
    }},
    legend: { data: ['Expected Closing', 'Actual Closing'], bottom: 0 },
    grid: { left: '3%', right: '4%', bottom: '18%', containLabel: true },
    xAxis: {
      type: 'category',
      data: data.map((r) => `Tank ${r.tank} (${r.fuelGradeName})`),
      axisLabel: { fontSize: 10, rotate: data.length > 3 ? 15 : 0 },
    },
    yAxis: {
      type: 'value',
      name: 'Volume (L)',
      axisLabel: { formatter: (v: number) => `${(v / 1000).toFixed(0)}k` },
    },
    series: [
      {
        name: 'Expected Closing',
        type: 'bar',
        data: data.map((r) => r.expectedClosingVolume),
        itemStyle: { color: '#3b82f6', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: 'Actual Closing',
        type: 'bar',
        data: data.map((r) => r.actualClosingVolume),
        itemStyle: { color: '#22c55e', borderRadius: [4, 4, 0, 0] },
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
        { header: 'Deliveries (L)', accessor: (r) => r.totalDeliveryVolume },
        { header: 'Expected Closing (L)', accessor: (r) => r.expectedClosingVolume },
        { header: 'Actual Closing (L)', accessor: (r) => r.actualClosingVolume },
        { header: 'Variance (L)', accessor: (r) => r.variance },
        { header: 'Transactions', accessor: (r) => r.pumpTransactionCount },
      ]),gradeSummary),
      `tank_vs_pump_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <div>
      <Group align="flex-end" gap="xs" mb="md">
        <DateRangePicker value={dateRange} onChange={setDateRange} label={t('reports.period')} />
        <Button onClick={fetchReport} loading={isLoading} leftSection={<IconRefresh size={16} />} size="sm">
          {t('reports.loadReport')}
        </Button>
        {data.length > 0 && (
          <Button variant="light" size="sm" leftSection={<IconDownload size={16} />} onClick={handleExportCsv}>
            {t('reports.exportCsv')}
          </Button>
        )}
      </Group>

      {error && <Text c="red" size="sm" mb="md">{error}</Text>}

      {isLoading ? (
        <Center h={280}><Loader size="lg" /></Center>
      ) : data.length === 0 ? (
        <Center h={200}>
          <Text c="dimmed">{t('reports.tankVsPump.selectDateRange')}</Text>
        </Center>
      ) : (
        <>
          <SimpleGrid cols={{ base: 2, sm: 4 }} mb="md">
            <ReportKpiCard
              label={t('reports.tankVsPump.tanksReconciled')}
              value={summary.tankCount}
              icon={<IconDroplet size={22} />}
              color="blue"
            />
            <ReportKpiCard
              label={t('reports.tankVsPump.totalPumpSales')}
              value={`${summary.totalPumpSales.toLocaleString()} L`}
              icon={<IconGasStation size={22} />}
              color="orange"
            />
            <ReportKpiCard
              label={t('reports.tankVsPump.totalDeliveries')}
              value={`${summary.totalDeliveries.toLocaleString()} L`}
              icon={<IconTruck size={22} />}
              color="teal"
            />
            <ReportKpiCard
              label={t('reports.tankVsPump.netVariance')}
              value={`${summary.totalVariance >= 0 ? '+' : ''}${summary.totalVariance.toLocaleString()} L`}
              icon={<IconMath size={22} />}
              color={Math.abs(summary.totalVariance) < 20 ? 'green' : summary.totalVariance > 0 ? 'red' : 'blue'}
            />
          </SimpleGrid>

          <GradeTotals summary={gradeSummary}/>
          <Paper withBorder p="md" radius="md" mb="md">
            <ReportSectionTitle>{t('reports.tankVsPump.expectedVsActual')}</ReportSectionTitle>
            <EChart option={barOption} height={280} />
          </Paper>

          <Paper withBorder p="md" radius="md">
            <ReportSectionTitle>{t('reports.tankVsPump.reconciliationDetail')}</ReportSectionTitle>
            <Table striped highlightOnHover fz="sm" withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{uiText('common.tank')}</Table.Th>
                  <Table.Th>{t('common.fuel')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankVsPump.openingL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankVsPump.pumpSalesL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankVsPump.deliveriesL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankVsPump.expectedClosingL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankVsPump.actualClosingL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankVsPump.varianceL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankVsPump.txnCount')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.map((row) => (
                  <Table.Tr key={row.tank}>
                    <Table.Td><Badge variant="light" color="gray">{uiText('common.tank') + ' '}{row.tank}</Badge></Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={fuelBadgeColor(row.fuelGradeName)}>
                        {row.fuelGradeName}
                      </Badge>
                    </Table.Td>
                    <Table.Td ta="right">{row.openingVolume.toLocaleString()}</Table.Td>
                    <Table.Td ta="right">{row.totalPumpSales.toLocaleString()}</Table.Td>
                    <Table.Td ta="right">{row.totalDeliveryVolume.toLocaleString()}</Table.Td>
                    <Table.Td ta="right">{row.expectedClosingVolume.toLocaleString()}</Table.Td>
                    <Table.Td ta="right">{row.actualClosingVolume.toLocaleString()}</Table.Td>
                    <Table.Td ta="right">
                      <Badge color={varianceBadgeColor(row.variance)}>
                        {row.variance >= 0 ? '+' : ''}{row.variance.toLocaleString()}
                      </Badge>
                    </Table.Td>
                    <Table.Td ta="right">{row.pumpTransactionCount}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        </>
      )}
    </div>
  );
}
