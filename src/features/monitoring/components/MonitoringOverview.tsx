import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Grid, Group, Paper, Text } from '@mantine/core';
import { IconAlertTriangle, IconChartLine, IconClockPlay, IconDroplet, IconGasStation } from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { EChart } from '@/components/charts/EChart';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useLivePumps } from '@/hooks/useLivePumps';
import { formatMoney } from '@/lib/utils/money';
import { useDashboardAlerts, useDashboardPumpPerformance, useDashboardSummary } from '@/features/dashboard/api/dashboard.hooks';
import { AlertsWidget } from '@/features/dashboard/components/AlertsWidget';
import { PumpStatusGrid } from '@/features/dashboard/components/PumpStatusGrid';
import { SalesMetricCard } from '@/features/dashboard/components/SalesMetricCard';

interface PumpPerformanceRow {
  pump: number;
  amount: number;
  volume: number;
  count: number;
}

const PUMP_CHART_COLORS = [
  '#2563eb',
  '#0ea5e9',
  '#14b8a6',
  '#22c55e',
  '#84cc16',
  '#f59e0b',
  '#f97316',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#6366f1',
  '#06b6d4',
];

function getStatusBadgeColor(status: string): string {
  switch (status) {
    case 'connected':
      return 'teal';
    case 'connecting':
      return 'yellow';
    case 'error':
      return 'red';
    default:
      return 'gray';
  }
}

export function MonitoringOverview() {
  const { t } = useTranslation();
  const { apiStatus, wsStatus } = useConnectivity();
  const { data: summary } = useDashboardSummary();
  const { data: alerts = [] } = useDashboardAlerts();
  const { data: pumps = [] } = useLivePumps();
  const {
    data: pumpPerformanceReport,
    isLoading: isPumpPerformanceLoading,
    isError: isPumpPerformanceError,
    error: pumpPerformanceError,
  } = useDashboardPumpPerformance();

  const safePumps = Array.isArray(pumps) ? pumps : [];
  const activePumps = safePumps.filter((pump) => pump.status !== 'offline' && pump.status !== 'error').length;
  const fuelingPumps = safePumps.filter((pump) => pump.status === 'fueling').length;

  const pumpPerformanceRows = useMemo<PumpPerformanceRow[]>(() => {
    const rowsByPump = new Map<number, PumpPerformanceRow>();
    const transactions = pumpPerformanceReport?.data ?? [];

    for (const tx of transactions) {
      const pumpId = Number(tx.Pump);
      if (!Number.isFinite(pumpId)) continue;

      const amount = Number(tx.Amount);
      const volume = Number(tx.Volume);
      const previous = rowsByPump.get(pumpId) ?? {
        pump: pumpId,
        amount: 0,
        volume: 0,
        count: 0,
      };

      rowsByPump.set(pumpId, {
        pump: pumpId,
        amount: previous.amount + (Number.isFinite(amount) ? amount : 0),
        volume: previous.volume + (Number.isFinite(volume) ? volume : 0),
        count: previous.count + 1,
      });
    }

    return [...rowsByPump.values()].sort((a, b) => a.pump - b.pump);
  }, [pumpPerformanceReport]);

  const totals = useMemo(
    () =>
      pumpPerformanceRows.reduce(
        (acc, row) => ({
          amount: acc.amount + row.amount,
          volume: acc.volume + row.volume,
          count: acc.count + row.count,
        }),
        { amount: 0, volume: 0, count: 0 },
      ),
    [pumpPerformanceRows],
  );

  const criticalAlerts = alerts.filter((alert) => alert.severity === 'critical').length;
  const openShifts = summary?.shifts.open ?? (summary?.open_shift ? 1 : 0);
  const attendantsOnShift = summary?.attendants.on_shift ?? 0;
  const lastUpdated = pumpPerformanceReport?.timestamp ?? summary?.timestamp ?? null;

  const pumpPerformanceOption: EChartsOption = useMemo(() => {
    const pieData = pumpPerformanceRows.map((entry, index) => ({
      name: `Pump ${entry.pump}`,
      value: Math.round(entry.amount * 100) / 100,
      itemStyle: {
        color: PUMP_CHART_COLORS[index % PUMP_CHART_COLORS.length],
        borderRadius: 6,
        borderColor: '#ffffff',
        borderWidth: 2,
      },
    }));
    const totalAmount = pieData.reduce((sum, item) => sum + item.value, 0);

    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: unknown) => {
          const params = p as {
            dataIndex: number;
            name: string;
            value: number;
            percent: number;
          };
          const row = pumpPerformanceRows[params.dataIndex];
          if (!row) return '';
          return `<b>${params.name}</b><br/>Sales: ${formatMoney(row.amount)}<br/>Share: ${params.percent.toFixed(1)}%<br/>Volume: ${row.volume.toFixed(2)} L<br/>Transactions: ${row.count}`;
        },
      },
      legend: {
        bottom: 0,
        left: 'center',
        icon: 'circle',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: '#64748b', fontSize: 12 },
      },
      series: [
        {
          name: 'Sales Share',
          type: 'pie',
          radius: ['48%', '74%'],
          center: ['50%', '42%'],
          avoidLabelOverlap: true,
          minAngle: 4,
          label: {
            show: true,
            formatter: '{d}%',
            color: '#334155',
            fontSize: 11,
            fontWeight: 600,
          },
          labelLine: {
            length: 10,
            length2: 8,
          },
          emphasis: {
            scale: true,
            scaleSize: 6,
            itemStyle: {
              shadowBlur: 14,
              shadowColor: 'rgba(15, 23, 42, 0.25)',
            },
          },
          data: pieData,
        },
      ],
      graphic:
        pieData.length === 0
          ? [
              {
                type: 'text',
                left: 'center',
                top: 'middle',
                style: {
                  text: t('monitoring.noPumpTransactions', 'No pump transactions found for today'),
                  fill: '#64748b',
                  fontSize: 13,
                },
              },
            ]
          : [
              {
                type: 'text',
                left: 'center',
                top: '35%',
                style: {
                  text: t('monitoring.totalSales', 'Total Sales'),
                  fill: '#64748b',
                  fontSize: 12,
                },
              },
              {
                type: 'text',
                left: 'center',
                top: '42%',
                style: {
                  text: formatMoney(totalAmount),
                  fill: '#0f172a',
                  fontSize: 18,
                  fontWeight: 700,
                },
              },
            ],
    };
  }, [pumpPerformanceRows]);

  return (
    <>
      <Paper p="md" radius="md" withBorder mb="md">
        <Group justify="space-between" align="center" wrap="wrap" gap="xs">
          <Text fw={600}>{t('monitoring.liveSnapshot', 'Live Monitoring Snapshot')}</Text>
          <Group gap="xs" wrap="wrap">
            <Badge color={getStatusBadgeColor(apiStatus)} variant="light">
              API: {apiStatus}
            </Badge>
            <Badge color={getStatusBadgeColor(wsStatus)} variant="light">
              WS: {wsStatus}
            </Badge>
            {lastUpdated && (
              <Text size="xs" c="dimmed">
                Updated {new Date(lastUpdated).toLocaleTimeString()}
              </Text>
            )}
          </Group>
        </Group>
      </Paper>

      <Grid mb="md" gutter="md">
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <SalesMetricCard
            label={t('monitoring.activePumps', 'Active Pumps')}
            value={`${activePumps} / ${safePumps.length}`}
            icon={IconGasStation}
            color="blue"
            helper={t('monitoring.fuelingNow', { count: fuelingPumps, defaultValue: '{{count}} fueling now' })}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <SalesMetricCard
            label={t('monitoring.openShifts', 'Open Shifts')}
            value={String(openShifts)}
            icon={IconClockPlay}
            color="teal"
            helper={t('monitoring.attendantsOnShift', { count: attendantsOnShift, defaultValue: '{{count}} attendants on shift' })}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <SalesMetricCard
            label={t('monitoring.tankAlerts', 'Tank Alerts')}
            value={String(alerts.length)}
            icon={IconAlertTriangle}
            color={alerts.length > 0 ? 'red' : 'teal'}
            helper={t('monitoring.criticalAlerts', { count: criticalAlerts, defaultValue: '{{count}} critical' })}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <SalesMetricCard
            label={t('monitoring.todaysVolume', "Today's Volume")}
            value={`${totals.volume.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })} L`}
            icon={IconDroplet}
            color="orange"
            helper={t('monitoring.transactions', { count: totals.count, defaultValue: '{{count}} transactions' })}
          />
        </Grid.Col>
      </Grid>

      <Grid gutter="md" mb="md">
        <Grid.Col span={12}>
          <Paper
            p="md"
            radius="md"
            withBorder
            style={{
              background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
              borderColor: '#d8e1ed',
            }}
          >
            <Text fw={600} mb="sm">
              {t('monitoring.pumpPerformanceTitle', 'Pump Performance - Sales Share by Pump (Today)')}
            </Text>
            <EChart option={pumpPerformanceOption} loading={isPumpPerformanceLoading} height={300} />
            {!isPumpPerformanceLoading && (
              <Group justify="space-between" mt="sm" gap="xs" wrap="wrap">
                <Text size="sm" c="dimmed">
                  {t('monitoring.totalSalesLabel', 'Total sales')}: {formatMoney(totals.amount)}
                </Text>
                <Group gap={6}>
                  <IconChartLine size={14} />
                  <Text size="sm" c="dimmed">
                    {t('monitoring.pumpsWithTransactions', { count: pumpPerformanceRows.length, defaultValue: '{{count}} pumps with transactions' })}
                  </Text>
                </Group>
              </Group>
            )}
            {isPumpPerformanceError && (
              <Text size="xs" c="red" mt="xs">
                {pumpPerformanceError instanceof Error
                  ? pumpPerformanceError.message
                  : t('monitoring.failedToLoadPumpPerformance', 'Failed to load pump performance data')}
              </Text>
            )}
          </Paper>
        </Grid.Col>
      </Grid>

      <Grid gutter="md">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Paper
            p="lg"
            radius="md"
            withBorder
            style={{
              background: '#cecece',
              borderColor: '#b8b8b8',
            }}
          >
            <Text fw={700} size="sm" mb="md" style={{ color: '#334155', letterSpacing: '0.02em', textTransform: 'uppercase' }}>
              {t('monitoring.pumpStatus', 'Pump Status')}
            </Text>
            <PumpStatusGrid />
          </Paper>
        </Grid.Col>

        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Paper p="md" radius="md" withBorder>
            <Text fw={600} mb="md">
              {t('monitoring.activeAlerts', 'Active Alerts')}
            </Text>
            <AlertsWidget />
          </Paper>
        </Grid.Col>
      </Grid>
    </>
  );
}
