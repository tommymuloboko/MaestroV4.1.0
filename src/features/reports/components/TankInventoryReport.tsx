import { appendReportTotals } from '../reportLanguage';
import { uiText } from '@/lib/i18n';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
import { useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Badge, Button, Center, Group, Loader, Paper, Progress, SimpleGrid,
  Stack, Table, Text, ThemeIcon,
} from '@mantine/core';
import {
  IconDroplet, IconRefresh, IconDownload, IconTemperature, IconAlertTriangle,
} from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { EChart } from '@/components/charts/EChart';
import { ReportSectionTitle } from './shared/ReportSectionTitle';
import type { DateRange } from '@/types/common';
import { env } from '@/config/env';
import { getStoredTokens } from '@/lib/storage/secureStore';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';
import { formatDateTime } from '@/lib/utils/dates';

// ─── Types ──────────────────────────────────────────────────

interface TankMeasurement {
  DateTime: string;
  Tank: number;
  FuelGradeId: number;
  FuelGradeName: string;
  Status: string;
  Alarms: string[];
  ProductHeight: number;
  WaterHeight: number;
  Temperature: number;
  ProductVolume: number;
  WaterVolume: number;
  ProductUllage: number;
  TankFillingPercentage: number;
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

function fillLevelColor(pct: number): string {
  if (pct <= 10) return 'red';
  if (pct <= 20) return 'orange';
  return 'green';
}

// ─── Component ───────────────────────────────────────────────

export function TankInventoryReport() {
  const { t } = useTranslation();
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfDay });
  const [data, setData] = useState<TankMeasurement[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    if (!dateRange.start || !dateRange.end) return;
    setIsLoading(true);
    setError(null);
    try {
      const url = `${env.apiUrl}/pts/reports/tank-measurements?tank=0&start=${fmtDate(dateRange.start)}&end=${fmtDate(dateRange.end, true)}`;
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

  // Latest snapshot per tank
  const latestByTank = useMemo(() => {
    const map = new Map<number, TankMeasurement>();
    for (const m of data) {
      const existing = map.get(m.Tank);
      if (!existing || m.DateTime > existing.DateTime) {
        map.set(m.Tank, m);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.Tank - b.Tank);
  }, [data]);

  // Trend chart: volume over time per tank
  const trendOption = useMemo<EChartsOption>(() => {
    const tanks = Array.from(new Set(data.map((d) => d.Tank))).sort();
    const colors = ['#3b82f6', '#f97316', '#22c55e', '#a855f7', '#ef4444'];
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (p: unknown) => {
          const params = p as Array<{ seriesName: string; value: [string, number]; color: string }>;
          const time = new Date(params[0]?.value[0]).toLocaleString();
          return [time, ...params.map((px) =>
            `<span style="color:${px.color}">●</span> ${px.seriesName}: ${px.value[1].toLocaleString()} L`
          )].join('<br/>');
        },
      },
      legend: { data: tanks.map((t) => `Tank ${t}`), bottom: 0 },
      grid: { left: '3%', right: '4%', bottom: '18%', top: '5%', containLabel: true },
      xAxis: { type: 'time', axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', name: 'Volume (L)', axisLabel: { formatter: (v: number) => `${(v / 1000).toFixed(0)}k` } },
      series: tanks.map((tankNum, i) => ({
        name: `Tank ${tankNum}`,
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 5,
        areaStyle: { opacity: 0.08 },
        itemStyle: { color: colors[i % colors.length] },
        data: data
          .filter((d) => d.Tank === tankNum)
          .sort((a, b) => a.DateTime.localeCompare(b.DateTime))
          .map((d) => [d.DateTime, d.ProductVolume]),
      })),
    };
  }, [data]);

  const gradeSummary=gradeTotals(latestByTank.map(m=>({fuel_grade:m.FuelGradeName,volume:m.ProductVolume})),'Latest stock by grade');
  const handleExportCsv = () => {
    downloadCsv(appendReportTotals(generateCsv(data, [
        { header: 'DateTime', accessor: (r) => r.DateTime },
        { header: 'Tank', accessor: (r) => r.Tank },
        { header: 'Fuel Grade', accessor: (r) => r.FuelGradeName },
        { header: 'Status', accessor: (r) => r.Status },
        { header: 'Product Volume (L)', accessor: (r) => r.ProductVolume },
        { header: 'Product Height (mm)', accessor: (r) => r.ProductHeight },
        { header: 'Water Volume (L)', accessor: (r) => r.WaterVolume },
        { header: 'Water Height (mm)', accessor: (r) => r.WaterHeight },
        { header: 'Temperature (°C)', accessor: (r) => r.Temperature },
        { header: 'Ullage (L)', accessor: (r) => r.ProductUllage },
        { header: 'Fill %', accessor: (r) => r.TankFillingPercentage },
      ]),gradeSummary),
      `tank_inventory_${new Date().toISOString().slice(0, 10)}.csv`,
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
          <Text c="dimmed">{t('reports.tankInventory.selectDateRange')}</Text>
        </Center>
      ) : (
        <>
          {/* ── Latest Snapshot per Tank ── */}
          <GradeTotals summary={gradeSummary}/>
          <SimpleGrid cols={{ base: 1, sm: 2, md: latestByTank.length >= 3 ? 3 : 2 }} mb="md">
            {latestByTank.map((m) => (
              <Paper key={m.Tank} withBorder p="md" radius="md">
                <Group justify="space-between" mb={8}>
                  <Group gap="xs">
                    <ThemeIcon size={36} radius="md" variant="light" color={fuelBadgeColor(m.FuelGradeName)}>
                      <IconDroplet size={18} />
                    </ThemeIcon>
                    <Stack gap={0}>
                      <Text fw={700} size="sm">{uiText('common.tank') + ' '}{m.Tank}</Text>
                      <Badge size="xs" variant="light" color={fuelBadgeColor(m.FuelGradeName)}>
                        {m.FuelGradeName}
                      </Badge>
                    </Stack>
                  </Group>
                  {m.Alarms.length > 0 && (
                    <ThemeIcon size={28} radius="xl" color="red" variant="light">
                      <IconAlertTriangle size={14} />
                    </ThemeIcon>
                  )}
                </Group>

                <Text size="xl" fw={800} mb={4}>{m.ProductVolume.toLocaleString()} L</Text>
                <Progress
                  value={m.TankFillingPercentage}
                  color={fillLevelColor(m.TankFillingPercentage)}
                  size="sm"
                  radius="xl"
                  mb={6}
                />
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">{m.TankFillingPercentage}{uiText('ui.full')}</Text>
                  <Group gap={4}>
                    <IconTemperature size={12} color="var(--mantine-color-dimmed)" />
                    <Text size="xs" c="dimmed">{m.Temperature}°C</Text>
                  </Group>
                </Group>
                {m.WaterVolume > 0 && (
                  <Text size="xs" c="red" mt={4}>{uiText('ui.Water_detected') + ' '}{m.WaterVolume} L</Text>
                )}
                <Text size="xs" c="dimmed" mt={4}>{uiText('ui.Ullage') + ' '}{m.ProductUllage.toLocaleString()}{' ' + uiText('ui.L_Height') + ' '}{m.ProductHeight} mm
                </Text>
                <Text size="xs" c="dimmed">{uiText('forecourt.fuelPrices.updated') + ' '}{formatDateTime(m.DateTime)}</Text>
              </Paper>
            ))}
          </SimpleGrid>

          {/* ── Volume Trend Chart ── */}
          {data.length > 1 && (
            <Paper withBorder p="md" radius="md" mb="md">
              <ReportSectionTitle>{t('reports.tankInventory.volumeTrend')}</ReportSectionTitle>
              <EChart option={trendOption} height={300} />
            </Paper>
          )}

          {/* ── Measurements Table ── */}
          <Paper withBorder p="md" radius="md">
            <ReportSectionTitle>{`${t('reports.tankInventory.allMeasurements')} (${data.length})`}</ReportSectionTitle>
            <Table striped highlightOnHover fz="sm" withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{uiText('tank.datetime')}</Table.Th>
                  <Table.Th>{uiText('common.tank')}</Table.Th>
                  <Table.Th>{t('common.fuel')}</Table.Th>
                  <Table.Th>{t('common.status')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankInventory.volumeL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankInventory.heightMm')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankInventory.waterL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankInventory.tempC')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankInventory.ullageL')}</Table.Th>
                  <Table.Th ta="right">{t('reports.tankInventory.fillPct')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.map((row, i) => (
                  <Table.Tr key={`${row.Tank}-${row.DateTime}-${i}`}>
                    <Table.Td>{formatDateTime(row.DateTime)}</Table.Td>
                    <Table.Td><Badge variant="light" color="gray">{uiText('common.tank') + ' '}{row.Tank}</Badge></Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={fuelBadgeColor(row.FuelGradeName)}>
                        {row.FuelGradeName}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="dot" color={row.Status === 'OK' ? 'green' : 'red'}>
                        {row.Status}
                      </Badge>
                    </Table.Td>
                    <Table.Td ta="right">{row.ProductVolume.toLocaleString()}</Table.Td>
                    <Table.Td ta="right">{row.ProductHeight}</Table.Td>
                    <Table.Td ta="right">
                      {row.WaterVolume > 0
                        ? <Text c="red" size="sm">{row.WaterVolume}</Text>
                        : '0'
                      }
                    </Table.Td>
                    <Table.Td ta="right">{row.Temperature}</Table.Td>
                    <Table.Td ta="right">{row.ProductUllage.toLocaleString()}</Table.Td>
                    <Table.Td ta="right">
                      <Badge color={fillLevelColor(row.TankFillingPercentage)} variant="light">
                        {row.TankFillingPercentage}%
                      </Badge>
                    </Table.Td>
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
