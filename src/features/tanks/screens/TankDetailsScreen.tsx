import { useAccess } from '@/features/access/useAccess';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
  Grid, Paper, Text, Loader, Center, Group, Button, Badge,
  Table, ThemeIcon, Stack,
} from '@mantine/core';
import { IconRefresh, IconTemperature, IconDroplet } from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { Screen } from '@/layouts/Screen';
import { TankAlertsPanel } from '../components/TankAlertsPanel';
import { TankCard } from '../components/TankCard';
import { FuelDeliveryReport } from '../components/FuelDeliveryReport';
import { EChart } from '@/components/charts/EChart';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import type { Tank } from '@/types/tanks';
import type { DateRange } from '@/types/common';
import { getApiService } from '@/lib/api/apiAdapter';
import { env } from '@/config/env';
import { getStoredTokens } from '@/lib/storage/secureStore';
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
  return `${y}-${m}-${day}T${endOfDay ? '23:59:59' : '00:00:00'}`;
}

// ─── Screen ──────────────────────────────────────────────────

export function TankDetailsScreen() {
  const {can}=useAccess();
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const [tank, setTank] = useState<Tank | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Measurements state
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);
  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfDay });
  const [measurements, setMeasurements] = useState<TankMeasurement[]>([]);
  const [measLoading, setMeasLoading] = useState(false);
  const [measError, setMeasError] = useState<string | null>(null);

  useEffect(() => {
    async function loadTank() {
      if (!id) return;
      try {
        const api = await getApiService();
        // Use getTanks() (the list endpoint) and find by number - the list endpoint
        // is confirmed working and returns properly normalized tanks. The single-tank
        // endpoint (/pts/tanks/:id) may not exist or returns a different shape.
        const tanks = await api.getTanks();
        const tankNum = Number(id);
        const found = tanks.find((t) => t.number === tankNum || t.id === id);
        setTank(found ?? null);
      } catch (error) {
        console.error('Failed to load tank:', error);
      } finally {
        setIsLoading(false);
      }
    }
    loadTank();
  }, [id]);

  const fetchMeasurements = useCallback(async (tankNumber: number) => {
    if (!dateRange.start || !dateRange.end) return;
    setMeasLoading(true);
    setMeasError(null);
    try {
      const url = `${env.apiUrl}/pts/reports/tank-measurements?tank=${tankNumber}&start=${fmtDate(dateRange.start)}&end=${fmtDate(dateRange.end, true)}`;
      const tokens = getStoredTokens();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (tokens?.accessToken) headers['Authorization'] = `Bearer ${tokens.accessToken}`;
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const json = await res.json();
      setMeasurements(json.data ?? []);
    } catch (err) {
      setMeasError(err instanceof Error ? err.message : 'Failed to fetch measurements');
      setMeasurements([]);
    } finally {
      setMeasLoading(false);
    }
  }, [dateRange]);

  // Auto-load measurements once tank is loaded.
  // tank.id IS the tank number (set by normalizePtsTank as String(tankNum)),
  // so we fall back to Number(id) if tank.number is missing on the raw response.
  useEffect(() => {
    const tankNum = tank?.number ?? Number(id);
    if (tankNum) {
      if(can('tanks.trends')) fetchMeasurements(tankNum);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tank?.number, id]);

  const trendOption = useMemo<EChartsOption>(() => {
    const sorted = [...measurements].sort((a, b) => a.DateTime.localeCompare(b.DateTime));
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (p: unknown) => {
          const params = p as Array<{ value: [string, number]; seriesName: string }>;
          const time = new Date(params[0]?.value[0]).toLocaleString();
          return params.map((px) =>
            `${time}<br/>${px.seriesName}: <b>${px.value[1].toLocaleString()}</b>`
          ).join('<br/>');
        },
      },
      legend: { data: ['Volume (L)', 'Temperature (°C)'], bottom: 0 },
      grid: { left: '3%', right: '60px', bottom: '18%', top: '5%', containLabel: true },
      xAxis: { type: 'time', axisLabel: { fontSize: 10 } },
      yAxis: [
        {
          type: 'value',
          name: 'Volume (L)',
          axisLabel: { formatter: (v: number) => `${(v / 1000).toFixed(0)}k` },
        },
        {
          type: 'value',
          name: 'Temp (°C)',
          position: 'right',
          axisLabel: { formatter: (v: number) => `${v}°` },
        },
      ],
      series: [
        {
          name: 'Volume (L)',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 5,
          areaStyle: { opacity: 0.12, color: '#3b82f6' },
          itemStyle: { color: '#3b82f6' },
          data: sorted.map((m) => [m.DateTime, m.ProductVolume]),
        },
        {
          name: 'Temperature (°C)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbol: 'diamond',
          symbolSize: 4,
          lineStyle: { type: 'dashed', width: 1.5 },
          itemStyle: { color: '#f97316' },
          data: sorted.map((m) => [m.DateTime, m.Temperature]),
        },
      ],
    };
  }, [measurements]);

  if (isLoading) {
    return (
      <Screen title={t('loading')}>
        <Center h={300}>
          <Loader size="lg" />
        </Center>
      </Screen>
    );
  }

  if (!tank) {
    return <Screen title={t('tank.notFoundTitle')}><Text>{t('tank.notFound')}</Text></Screen>;
  }

  return (
    <Screen title={tank.name}>
      <Grid>
        <Grid.Col span={{ base: 12, md: 4 }}>
          <TankCard tank={tank} showTrend={can('tanks.trends')} showDetailsButton={false} />
        </Grid.Col>

        <Grid.Col span={{ base: 12, md: 8 }}>
          {can('tanks.trends')&&<>
          <Paper p="md" radius="md" withBorder mb="md">
            <Group justify="space-between" mb="sm">
              <Group gap="xs">
                <ThemeIcon size={32} radius="md" variant="light" color="blue">
                  <IconDroplet size={16} />
                </ThemeIcon>
                <Stack gap={0}>
                  <Text fw={700} size="sm">{t('tank.levelTrend')}</Text>
                  <Text size="xs" c="dimmed">{t('tank.ptsMeasurements')}</Text>
                </Stack>
              </Group>
            </Group>

            <Group align="flex-end" gap="xs" mb="md">
              <DateRangePicker value={dateRange} onChange={setDateRange} label={t('common.period')} />
              <Button
                size="sm"
                variant="light"
                leftSection={<IconRefresh size={14} />}
                onClick={() => fetchMeasurements(tank.number)}
                loading={measLoading}
              >
                {t('common.refresh')}
              </Button>
            </Group>

            {measError && <Text c="red" size="sm" mb="sm">{measError}</Text>}

            {measLoading ? (
              <Center h={200}><Loader size="md" /></Center>
            ) : measurements.length === 0 ? (
              <Center h={160}>
                <Text c="dimmed" size="sm">{t('tank.noMeasurements')}</Text>
              </Center>
            ) : (
              <EChart option={trendOption} height={260} />
            )}
          </Paper>

          {/* ── Measurements Table ── */}
          {measurements.length > 0 && (
            <Paper p="md" radius="md" withBorder mb="md">
              <Group justify="space-between" mb="sm">
                <Text fw={700} size="sm">{t('tank.measurementLog')}</Text>
                <Badge variant="light" color="blue">{measurements.length} {t('tank.readings')}</Badge>
              </Group>
              <Table striped highlightOnHover fz="xs" withTableBorder>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('tank.datetime')}</Table.Th>
                    <Table.Th>{t('tank.status')}</Table.Th>
                    <Table.Th ta="right">{t('tank.volumeL')}</Table.Th>
                    <Table.Th ta="right">{t('tank.heightMm')}</Table.Th>
                    <Table.Th ta="right">
                      <Group gap={2} justify="flex-end">
                        <IconTemperature size={11} />{t('tank.temp')}
                      </Group>
                    </Table.Th>
                    <Table.Th ta="right">{t('tank.ullageL')}</Table.Th>
                    <Table.Th ta="right">{t('tank.fillPercent')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {[...measurements]
                    .sort((a, b) => b.DateTime.localeCompare(a.DateTime))
                    .map((m, i) => (
                      <Table.Tr key={`${m.DateTime}-${i}`}>
                        <Table.Td>{formatDateTime(m.DateTime)}</Table.Td>
                        <Table.Td>
                          <Badge size="xs" variant="dot" color={m.Status === 'OK' ? 'green' : 'red'}>
                            {m.Status}
                          </Badge>
                        </Table.Td>
                        <Table.Td ta="right">{m.ProductVolume.toLocaleString()}</Table.Td>
                        <Table.Td ta="right">{m.ProductHeight}</Table.Td>
                        <Table.Td ta="right">{m.Temperature}°C</Table.Td>
                        <Table.Td ta="right">{m.ProductUllage.toLocaleString()}</Table.Td>
                        <Table.Td ta="right">
                          <Badge size="xs" color={m.TankFillingPercentage <= 10 ? 'red' : m.TankFillingPercentage <= 20 ? 'orange' : 'green'}>
                            {m.TankFillingPercentage}%
                          </Badge>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                </Table.Tbody>
              </Table>
            </Paper>
          )}

          {/* ── Alerts ── */}
          <Paper p="md" radius="md" withBorder mb="md">
            <Group justify="space-between" mb="md">
              <Text fw={700}>{t('tank.alerts')}</Text>
              <Text size="xs" c="dimmed">{t('tank.active')}</Text>
            </Group>
            <TankAlertsPanel tankId={tank.id} />
          </Paper>

          {/* ── Fuel Delivery Report ── */}
          </>}
          {can('tanks.deliveries')&&<FuelDeliveryReport tanks={[tank]} />}
        </Grid.Col>
      </Grid>
    </Screen>
  );
}
