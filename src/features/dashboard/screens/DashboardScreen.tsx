import './station.css';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Badge,
  Button,
  Grid,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  ThemeIcon,
} from '@mantine/core';
import { useNavigate } from 'react-router-dom';
import {
  IconActivity,
  IconAlertTriangle,
  IconClockPlay,
  IconGasStation,
  IconArrowRight,
  IconDroplet,
  IconTruckDelivery,
} from '@tabler/icons-react';
import type { TablerIcon } from '@tabler/icons-react';
import { formatMoney } from '@/lib/utils/money';
import { paths } from '@/routes/paths';
import { useLivePumps } from '@/hooks/useLivePumps';
import { useTanks } from '@/features/tanks/api/tanks.hooks';
import { getLocalDayKey, useDashboardPumpPerformance, useDashboardSummary } from '../api/dashboard.hooks';
import type { DashboardSummaryResponse } from '../api/dashboard.types';
import { StationMetrics } from '../components/StationMetrics';

// ─── Helpers ────────────────────────────────────────────────

function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ─── Component ──────────────────────────────────────────────

interface DashboardActivity {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  icon: TablerIcon;
  color: string;
}

export default function DashboardScreen() {
  const { t } = useTranslation();
  const today = getLocalDayKey(new Date());
  const [selected, setSelected] = useState('');
  const day = selected || today;
  const navigate = useNavigate();
  const { data, isLoading, isError, error } = useDashboardSummary();
  const {
    data: pumpPerformanceReport,
    isError: isPumpPerformanceError,
  } = useDashboardPumpPerformance(day);

  const { data: pumpsData = [] } = useLivePumps();
  const { data: tanksData = [] } = useTanks();

  const summary: DashboardSummaryResponse | undefined = data;

  const reportTransactions = useMemo(() => pumpPerformanceReport?.data ?? [], [pumpPerformanceReport?.data]);

  const recentActivity = useMemo<DashboardActivity[]>(() => {
    const activity: DashboardActivity[] = [];

    for (const pump of pumpsData) {
      if (pump.status !== 'fueling' || !pump.currentTransaction) continue;
      const transaction = pump.currentTransaction;
      activity.push({
        id: `live-pump-${pump.id}`,
        title: `Fueling in progress - Pump ${pump.number}`,
        detail: `${transaction.volume.toFixed(2)} L · ${transaction.fuelType}`,
        timestamp: transaction.startTime,
        icon: IconDroplet,
        color: 'green',
      });
    }

    for (const transaction of day === today ? reportTransactions : []) {
      activity.push({
        id: `sale-${transaction.Pump}-${transaction.Transaction}-${transaction.DateTime}`,
        title: `Fuel sale - Pump ${transaction.Pump}`,
        detail: `${transaction.Volume.toFixed(2)} L · ${transaction.FuelGradeName || 'Fuel'}`,
        timestamp: transaction.DateTime,
        icon: IconGasStation,
        color: 'pink',
      });
    }

    for (const cashup of summary?.recent_cashups ?? []) {
      activity.push({
        id: `cashup-${cashup.id}`,
        title: `Shift cash-up - ${cashup.attendant_name ?? 'Attendant'}`,
        detail: `${formatMoney(Number(cashup.declared_total))} declared`,
        timestamp: cashup.created_at,
        icon: IconClockPlay,
        color: 'violet',
      });
    }

    for (const tank of tanksData ?? []) {
      for (const alarm of tank.alarms ?? []) {
        activity.push({
          id: `alarm-${tank.id}-${alarm.time}`,
          title: `Tank ${tank.number} alert - ${alarm.message}`,
          detail: `${tank.fuelType} · ${tank.currentLevel.toFixed(0)}% full`,
          timestamp: alarm.time,
          icon: IconAlertTriangle,
          color: 'orange',
        });
      }
      for (const delivery of tank.deliveries ?? []) {
        activity.push({
          id: `delivery-${delivery.id}`,
          title: `Delivery recorded - Tank ${tank.number}`,
          detail: `${delivery.volumeDelivered.toLocaleString()} L · ${tank.fuelType}`,
          timestamp: delivery.endTime,
          icon: IconTruckDelivery,
          color: 'pink',
        });
      }
    }

    return activity
      .filter((entry) => Number.isFinite(new Date(entry.timestamp).getTime()))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 4);
  }, [pumpsData, reportTransactions, summary, tanksData, day, today]);

  // ─── Loading / Error states ───────────────────────────────

  if (isLoading) {
    return (
      <Group justify="center" pt={80}>
        <Loader size="lg" />
        <Text c="dimmed">{t('dashboard.loadingDashboard', 'Loading dashboard…')}</Text>
      </Group>
    );
  }

  if (isError || !summary) {
    return (
      <Paper p="lg" radius="md" withBorder style={{ borderColor: '#ef4444' }}>
        <Text c="red" fw={600}>
          {t('dashboard.failedToLoad', 'Failed to load dashboard')}
        </Text>
        <Text size="sm" c="dimmed">
          {error instanceof Error ? error.message : t('common.unknownError', 'Unknown error')}
        </Text>
      </Paper>
    );
  }

  // ─── Render ───────────────────────────────────────────────

  return (
    <Stack className="station dashboard-page" gap="md">
      <StationMetrics day={day} today={today} onDayChange={value => setSelected(value === today ? '' : value)}
        rows={pumpPerformanceReport?.data} failed={isPumpPerformanceError} />
      <Paper id="station-activity" p="md" radius="md" withBorder style={{ boxShadow: '0 4px 16px rgba(27,39,67,0.05)' }}>
        <Group justify="space-between" mb="sm">
          <Group gap="xs">
            <ThemeIcon size={28} radius="sm" color="pink" variant="light"><IconActivity size={17} /></ThemeIcon>
            <Text fw={700}>Recent Activity</Text>
                {summary.open_shift && <Text size="xs" c="dimmed" visibleFrom="md">Shift started {fmtDateTime(summary.open_shift.start_datetime)} · {fmtDuration(summary.open_shift.duration_minutes)} · {summary.open_shift.attendant_count} attendants</Text>}
          </Group>
          <Button size="compact-xs" variant="subtle" color="pink" rightSection={<IconArrowRight size={13} />} onClick={() => navigate(paths.reports)}>
            View all
          </Button>
        </Group>
        {recentActivity.length === 0 ? (
          <Text size="sm" c="dimmed" ta="center" py={0}>No recent station activity</Text>
        ) : (
          <Grid gutter="xs">
            {recentActivity.map((entry) => {
              const ActivityIcon = entry.icon;
              return (
                <Grid.Col key={entry.id} span={{ base: 12, sm: 6, md: 3 }}>
                  <Group align="flex-start" gap="xs" wrap="nowrap" style={{ minHeight: 42, borderRight: '1px solid #e8ebf2', paddingRight: 8 }}>
                    <ThemeIcon size={30} radius="sm" color={entry.color} variant="light" style={{ flexShrink: 0 }}>
                      <ActivityIcon size={16} />
                    </ThemeIcon>
                    <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                      <Text size="xs" fw={700} lineClamp={1}>{entry.title}</Text>
                      <Text size="xs" c="dimmed" lineClamp={1}>{entry.detail}</Text>
                    </Stack>
                    <Badge size="xs" color="gray" variant="light" style={{ flexShrink: 0 }}>
                      {new Date(entry.timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                    </Badge>
                  </Group>
                </Grid.Col>
              );
            })}
          </Grid>
        )}
      </Paper>
    </Stack>
  );
}
