import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Badge,
  Divider,
  Grid,
  Group,
  Loader,
  Paper,
  Stack,
  Table,
  Text,
  ThemeIcon,
} from '@mantine/core';
import { useNavigate } from 'react-router-dom';
import {
  IconAlertTriangle,
  IconCalendarStats,
  IconCar,
  IconCash,
  IconChartLine,
  IconClockPlay,
  IconCreditCard,
  IconDeviceMobile,
  IconGasStation,
  IconReportAnalytics,
  IconRoute,
  IconUsers,
  IconUsersGroup,
} from '@tabler/icons-react';
import type { EChartsOption } from 'echarts';
import { formatMoney } from '@/lib/utils/money';
import { paths } from '@/routes/paths';
import { useLivePumps } from '@/hooks/useLivePumps';
import { useDashboardPumpPerformance, useDashboardSummary } from '../api/dashboard.hooks';
import type { DashboardSummaryResponse } from '../api/dashboard.types';
import { useRfidShifts, useShiftSummary } from '@/features/advancedShift/api/rfidShifts.hooks';
import type { RfidShiftDto } from '@/features/advancedShift/api/rfidShifts.api';
import { DashboardQuickActions, type DashboardQuickActionItem } from '../components/DashboardQuickActions';
import { SalesMetricCard } from '../components/SalesMetricCard';
import { EChart } from '@/components/charts/EChart';

// ─── Helpers ────────────────────────────────────────────────

function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ─── Component ──────────────────────────────────────────────

interface PumpPerformanceRow {
  pump: number;
  amount: number;
  volume: number;
  count: number;
}

export default function DashboardScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, isLoading, isError, error } = useDashboardSummary();
  const {
    data: pumpPerformanceReport,
    isLoading: isPumpPerformanceLoading,
    isError: isPumpPerformanceError,
    error: pumpPerformanceError,
  } = useDashboardPumpPerformance();
  const { data: pumpsData = [] } = useLivePumps();

  const summary: DashboardSummaryResponse | undefined = data;

  // ── Advanced shift data ──
  const { data: rfidShifts = [] } = useRfidShifts();

  const activeShift = useMemo<RfidShiftDto | undefined>(() => {
    const open = rfidShifts.find((s) => s.status === 'open');
    if (open) return open;
    // Fallback: most recent shift from today
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const todayShifts = rfidShifts.filter((s) => s.start_datetime.startsWith(todayPrefix));
    if (todayShifts.length === 0) return undefined;
    return todayShifts.reduce((latest, s) =>
      s.start_datetime > latest.start_datetime ? s : latest,
    );
  }, [rfidShifts]);

  const { data: shiftSummary, isLoading: isShiftSummaryLoading } = useShiftSummary(activeShift?.id);

  // ── Active pumps from WebSocket ──
  const activePumpMeta = useMemo(() => {
    const pumps = Array.isArray(pumpsData) ? pumpsData : [];
    const active = pumps.filter(
      (p) => p.status !== 'offline' && p.status !== 'error',
    ).length;
    return { active, total: pumps.length };
  }, [pumpsData]);

  // ── Cashup breakdown pie chart — from active advanced shift ──
  const cashupPieOption: EChartsOption = useMemo(() => {
    const totals = shiftSummary?.totals;
    const entries = [
      { name: 'Cash', value: totals?.declared_cash ?? 0, color: '#22c55e' },
      { name: 'Card', value: totals?.declared_card ?? 0, color: '#3b82f6' },
      { name: 'Mobile', value: totals?.declared_mobile ?? 0, color: '#a855f7' },
      { name: 'Debtor', value: totals?.declared_debtor ?? 0, color: '#f97316' },
    ].filter((e) => e.value > 0);

    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: unknown) => {
          const params = p as { name: string; value: number; percent: number };
          return `<b>${params.name}</b><br/>Amount: ${formatMoney(params.value)}<br/>Share: ${params.percent}%`;
        },
      },
      legend: { bottom: 0, textStyle: { color: '#94a3b8', fontSize: 12 } },
      series: [
        {
          type: 'pie',
          radius: ['50%', '72%'],
          center: ['50%', '44%'],
          itemStyle: { borderRadius: 6, borderColor: '#1e293b', borderWidth: 2 },
          label: { show: false },
          emphasis: {
            label: { show: true, fontWeight: 'bold', fontSize: 14 },
            itemStyle: { shadowBlur: 10 },
          },
          data: entries.map((e) => ({
            name: e.name,
            value: Math.round(e.value * 100) / 100,
            itemStyle: { color: e.color },
          })),
        },
      ],
      graphic:
        entries.length === 0
          ? [
              {
                type: 'text',
                left: 'center',
                top: 'middle',
                style: {
                  text: activeShift ? 'No cashups for this shift yet' : 'No active shift found',
                  fill: '#64748b',
                  fontSize: 13,
                },
              },
            ]
          : undefined,
    };
  }, [shiftSummary, activeShift]);

  // ── Recent shifts bar chart ──
  const shiftsBarOption: EChartsOption = useMemo(() => {
    if (!summary || summary.recent_shifts.length === 0) return {};
    const shifts = [...summary.recent_shifts].reverse();
    const labels = shifts.map((s) =>
      new Date(s.start_datetime).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      }),
    );
    const attendants = shifts.map((s) => s.attendant_count);

    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { top: 16, right: 16, bottom: 34, left: 40 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: '#94a3b8', fontSize: 11 },
        axisLine: { lineStyle: { color: '#334155' } },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: '#94a3b8', fontSize: 11 },
        splitLine: { lineStyle: { color: '#1e293b' } },
      },
      series: [
        {
          name: 'Attendants',
          type: 'bar',
          data: attendants,
          barMaxWidth: 28,
          itemStyle: { color: '#14b8a6', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [summary]);

  // Pump performance by pump (amount, volume, transaction count)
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

  const pumpPerformanceBarOption: EChartsOption = useMemo(() => {
    const labels = pumpPerformanceRows.map((entry) => `Pump ${entry.pump}`);
    const amounts = pumpPerformanceRows.map((entry) => Math.round(entry.amount * 100) / 100);

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (p: unknown) => {
          const params = p as Array<{ dataIndex: number }>;
          if (!Array.isArray(params) || params.length === 0) return '';
          const row = pumpPerformanceRows[params[0].dataIndex];
          if (!row) return '';
          return `<b>Pump ${row.pump}</b><br/>Sales: ${formatMoney(row.amount)}<br/>Volume: ${row.volume.toFixed(2)} L<br/>Transactions: ${row.count}`;
        },
      },
      grid: { top: 16, right: 16, bottom: 44, left: 48 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: '#94a3b8', fontSize: 11 },
        axisLine: { lineStyle: { color: '#334155' } },
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: '#94a3b8',
          fontSize: 11,
          formatter: (value: number) => formatMoney(value),
        },
        splitLine: { lineStyle: { color: '#1e293b' } },
      },
      series: [
        {
          name: 'Sales',
          type: 'bar',
          data: amounts,
          barMaxWidth: 36,
          itemStyle: { color: '#0ea5e9', borderRadius: [4, 4, 0, 0] },
        },
      ],
      graphic:
        pumpPerformanceRows.length === 0
          ? [
              {
                type: 'text',
                left: 'center',
                top: 'middle',
                style: {
                  text: 'No pump transactions found for today',
                  fill: '#64748b',
                  fontSize: 13,
                },
              },
            ]
          : undefined,
    };
  }, [pumpPerformanceRows]);

  // ── Quick actions ──
  const quickActions = useMemo<DashboardQuickActionItem[]>(
    () => [
      { id: 'daily-reports', label: 'Daily Reports', icon: IconCalendarStats, onClick: () => navigate(paths.reportDailySales) },
      { id: 'monitoring', label: 'Monitoring', icon: IconRoute, onClick: () => navigate(paths.monitoring) },
      { id: 'shifts', label: 'Station Shifts', icon: IconClockPlay, onClick: () => navigate(paths.stationShifts) },
      { id: 'reports', label: 'Reports', icon: IconReportAnalytics, onClick: () => navigate(paths.reports) },
    ],
    [navigate],
  );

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
    <Stack gap="md">
      {/* Header */}
      <div>
        <Text fw={700} size="xl">
          {t('dashboard.title', 'Dashboard')}
        </Text>
        <Text size="sm" c="dimmed">
          {t('dashboard.liveOverview', 'Live operations overview — refreshes every 30 s')}
        </Text>
      </div>

      {/* Open Shift Banner */}
      {summary.open_shift && (
        <Paper
          p="md"
          radius="md"
          withBorder
          style={{
            background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
            borderColor: '#6ee7b7',
          }}
        >
          <Group justify="space-between" wrap="wrap" gap="sm">
            <Group gap="sm">
              <ThemeIcon size="lg" radius="md" color="green">
                <IconClockPlay size={20} />
              </ThemeIcon>
              <div>
                <Text fw={700} size="sm">
                  {t('dashboard.shiftInProgress', 'Shift In Progress')}
                </Text>
                <Text size="xs" c="dimmed">
                  {t('dashboard.started', 'Started')} {fmtDateTime(summary.open_shift.start_datetime)} · {t('dashboard.running', 'Running')} {fmtDuration(summary.open_shift.duration_minutes)}
                </Text>
              </div>
            </Group>
            <Group gap="lg">
              <div>
                <Text size="xs" c="dimmed" fw={600}>
                  {t('dashboard.attendants', 'Attendants')}
                </Text>
                <Text fw={700}>{summary.open_shift.attendant_count}</Text>
              </div>
              {summary.open_shift.attendants.map((a) => (
                <Badge key={a.attendant_id} variant="light" color="green" size="lg">
                  {a.full_name} — {t('common.pump', 'Pump')} {a.pump_id}
                </Badge>
              ))}
            </Group>
          </Group>
        </Paper>
      )}

      {!summary.open_shift && (
        <Paper
          p="sm"
          radius="md"
          withBorder
          style={{
            background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
            borderColor: '#fca5a5',
          }}
        >
          <Group gap="xs">
            <IconAlertTriangle size={18} color="#ef4444" />
            <Text size="sm" fw={600} c="red.7">
              {t('dashboard.noShiftOpen', 'No shift currently open')}
            </Text>
          </Group>
        </Paper>
      )}

      {/* Metric cards */}
      <Grid gutter="md">
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <SalesMetricCard
            label={t('dashboard.todaysDeclared', "Today's Declared")}
            value={formatMoney(summary.cashup_today.declared_total)}
            icon={IconChartLine}
            color="teal"
            helper={t('dashboard.cashupsCount', { count: summary.cashup_today.count, defaultValue: '{{count}} cash-ups' })}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <SalesMetricCard
            label={t('dashboard.activePumps', 'Active Pumps')}
            value={`${activePumpMeta.active} / ${activePumpMeta.total}`}
            icon={IconGasStation}
            color="blue"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <SalesMetricCard
            label={t('dashboard.attendants', 'Attendants')}
            value={t('dashboard.onShift', { count: summary.attendants.on_shift, defaultValue: '{{count}} on shift' }, { count: summary.attendants.on_shift })}
            icon={IconUsersGroup}
            color="orange"
            helper={t('dashboard.attendantsHelper', { total: summary.attendants.total, active: summary.attendants.active, defaultValue: '{{total}} total · {{active}} active' })}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <SalesMetricCard
            label={t('dashboard.variance', 'Variance')}
            value={formatMoney(Math.abs(summary.cashup_today.variance))}
            icon={IconAlertTriangle}
            color={summary.cashup_today.variance < 0 ? 'red' : 'teal'}
            helper={summary.cashup_today.variance < 0 ? t('dashboard.underDeclared', 'Under-declared') : summary.cashup_today.variance > 0 ? t('dashboard.overDeclared', 'Over-declared') : t('dashboard.noVariance', 'No variance')}
          />
        </Grid.Col>
      </Grid>

      {/* Quick actions */}
      <DashboardQuickActions actions={quickActions.map(a => ({ ...a, label: t(`dashboard.quickAction.${a.id}`, a.label) }))} centered />

      {/* Charts row: Cashup Breakdown + Shifts Attendance */}
      <Grid gutter="md">
        <Grid.Col span={{ base: 12, lg: 5 }}>
          <Paper p="md" radius="md" withBorder>
            <Text fw={600} mb="sm">
              {t('dashboard.shiftCashupBreakdown', 'Shift Cash-Up Breakdown')}
            </Text>
            <EChart option={cashupPieOption} loading={isShiftSummaryLoading} height={280} />
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 7 }}>
          <Paper p="md" radius="md" withBorder>
            <Text fw={600} mb="sm">
              {t('dashboard.recentShiftsAttendantCount', 'Recent Shifts — Attendant Count')}
            </Text>
            <EChart option={shiftsBarOption} loading={isLoading} height={280} />
          </Paper>
        </Grid.Col>
      </Grid>

      <Grid gutter="md">
        <Grid.Col span={12}>
          <Paper p="md" radius="md" withBorder>
            <Group justify="space-between" mb="sm" align="center">
              <Text fw={600}>{t('dashboard.pumpPerformanceTitle', 'Pump Performance - Sales by Pump (Today)')}</Text>
              <Text size="xs" c="dimmed">
                {t('dashboard.pumpPerformanceSource', 'Source: /pts/reports/pump-transactions (pump=0)')}
              </Text>
            </Group>
            <EChart option={pumpPerformanceBarOption} loading={isPumpPerformanceLoading} height={320} />
            {isPumpPerformanceError && (
              <Text size="xs" c="red" mt="xs">
                {pumpPerformanceError instanceof Error
                  ? pumpPerformanceError.message
                  : t('dashboard.failedToLoadPumpPerformance', 'Failed to load pump performance data')}
              </Text>
            )}
          </Paper>
        </Grid.Col>
      </Grid>

      {/* Stats row: Payment type cards */}
      <Grid gutter="md">
        <Grid.Col span={{ base: 6, sm: 3 }}>
          <Paper p="md" radius="md" withBorder>
            <Group gap="xs" mb={4}>
              <IconCash size={18} color="#22c55e" />
              <Text size="xs" c="dimmed" fw={600}>{t('dashboard.cash', 'Cash')}</Text>
            </Group>
            <Text fw={700} size="lg">{formatMoney(summary.cashup_today.cash)}</Text>
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 6, sm: 3 }}>
          <Paper p="md" radius="md" withBorder>
            <Group gap="xs" mb={4}>
              <IconCreditCard size={18} color="#3b82f6" />
              <Text size="xs" c="dimmed" fw={600}>{t('dashboard.card', 'Card')}</Text>
            </Group>
            <Text fw={700} size="lg">{formatMoney(summary.cashup_today.card)}</Text>
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 6, sm: 3 }}>
          <Paper p="md" radius="md" withBorder>
            <Group gap="xs" mb={4}>
              <IconDeviceMobile size={18} color="#a855f7" />
              <Text size="xs" c="dimmed" fw={600}>{t('dashboard.mobile', 'Mobile')}</Text>
            </Group>
            <Text fw={700} size="lg">{formatMoney(summary.cashup_today.mobile)}</Text>
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 6, sm: 3 }}>
          <Paper p="md" radius="md" withBorder>
            <Group gap="xs" mb={4}>
              <IconUsers size={18} color="#f97316" />
              <Text size="xs" c="dimmed" fw={600}>{t('dashboard.debtor', 'Debtor')}</Text>
            </Group>
            <Text fw={700} size="lg">{formatMoney(summary.cashup_today.debtor)}</Text>
          </Paper>
        </Grid.Col>
      </Grid>

      {/* Bottom row: Shift Cash-Ups + Overview Stats */}
      <Grid gutter="md">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Paper p="md" radius="md" withBorder>
            <Text fw={600} mb="sm">
              {t('dashboard.shiftCashups', 'Shift Cash-Ups')}
            </Text>
            {!activeShift ? (
              <Text size="sm" c="dimmed" ta="center" py="md">
                {t('dashboard.noActiveAdvancedShift', 'No active advanced shift found')}
              </Text>
            ) : (
              <Table horizontalSpacing="sm" verticalSpacing="xs" striped>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('dashboard.attendant', 'Attendant')}</Table.Th>
                    <Table.Th>{t('dashboard.tag', 'Tag')}</Table.Th>
                    <Table.Th>{t('dashboard.systemTotal', 'System Total')}</Table.Th>
                    <Table.Th>{t('dashboard.declared', 'Declared')}</Table.Th>
                    <Table.Th>{t('dashboard.variance', 'Variance')}</Table.Th>
                    <Table.Th>{t('dashboard.time', 'Time')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {(shiftSummary?.cashups ?? []).length === 0 && (
                    <Table.Tr>
                      <Table.Td colSpan={6}>
                        <Text size="sm" c="dimmed" ta="center" py="sm">
                          {t('dashboard.noCashupsForShift', 'No cash-ups submitted for this shift yet')}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  )}
                  {(shiftSummary?.cashups ?? []).map((c) => (
                    <Table.Tr key={c.id}>
                      <Table.Td>
                        <Text size="sm">{c.attendant_name ?? t('dashboard.unknown', 'Unknown')}</Text>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" c="dimmed">{c.tag_number ?? '—'}</Text>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm">{formatMoney(c.pts_total)}</Text>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" fw={600}>{formatMoney(c.declared_total)}</Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge
                          variant="light"
                          color={c.variance === 0 ? 'gray' : c.variance > 0 ? 'green' : 'red'}
                          size="sm"
                        >
                          {c.variance >= 0 ? '+' : ''}{formatMoney(c.variance)}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs" c="dimmed">{fmtDateTime(c.created_at)}</Text>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Stack gap="md">
            <Paper p="md" radius="md" withBorder>
              <Text fw={600} mb="sm">
                {t('dashboard.overview', 'Overview')}
              </Text>
              <Stack gap="xs">
                {/* Advanced shift stats */}
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.shiftStatus', 'Shift Status')}</Text>
                  {activeShift ? (
                    <Badge
                      variant="light"
                      color={activeShift.status === 'open' ? 'green' : activeShift.status === 'reconciled' ? 'blue' : 'gray'}
                      size="sm"
                    >
                      {activeShift.status}
                    </Badge>
                  ) : (
                    <Text size="sm" c="dimmed">{t('dashboard.none', 'None')}</Text>
                  )}
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.started', 'Started')}</Text>
                  <Text size="sm" fw={600}>{fmtDateTime(activeShift?.start_datetime ?? null)}</Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.attendantsCashedUp', 'Attendants Cashed Up')}</Text>
                  <Text size="sm" fw={600}>{shiftSummary?.totals.attendants_cashed_up ?? '—'}</Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.systemTotal', 'System Total')}</Text>
                  <Text size="sm" fw={600}>{shiftSummary ? formatMoney(shiftSummary.totals.pts_total) : '—'}</Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.declaredTotal', 'Declared Total')}</Text>
                  <Text size="sm" fw={600}>{shiftSummary ? formatMoney(shiftSummary.totals.declared_total) : '—'}</Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.shiftVariance', 'Shift Variance')}</Text>
                  <Text
                    size="sm"
                    fw={600}
                    c={shiftSummary && shiftSummary.totals.variance < 0 ? 'red' : undefined}
                  >
                    {shiftSummary
                      ? `${shiftSummary.totals.variance >= 0 ? '+' : ''}${formatMoney(shiftSummary.totals.variance)}`
                      : '—'}
                  </Text>
                </Group>

                <Divider my={4} />

                {/* Station-level stats (from dashboard summary) */}
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.debtors', 'Debtors')}</Text>
                  <Text size="sm" fw={600}>{summary.debtors.total}</Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.outstandingDebt', 'Outstanding Debt')}</Text>
                  <Text size="sm" fw={600} c={summary.debtors.total_outstanding > 0 ? 'orange' : undefined}>
                    {formatMoney(summary.debtors.total_outstanding)}
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.vehicles', 'Vehicles')}</Text>
                  <Group gap={4}>
                    <IconCar size={14} />
                    <Text size="sm" fw={600}>{summary.vehicles}</Text>
                  </Group>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.drivers', 'Drivers')}</Text>
                  <Text size="sm" fw={600}>{summary.drivers}</Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">{t('dashboard.priceChangesToday', 'Price Changes Today')}</Text>
                  <Text size="sm" fw={600}>{summary.price_changes_today}</Text>
                </Group>
              </Stack>
            </Paper>

            {/* Recent Shifts mini-list */}
            <Paper p="md" radius="md" withBorder>
              <Text fw={600} mb="sm">
                {t('dashboard.recentShifts', 'Recent Shifts')}
              </Text>
              <Stack gap="xs">
                {summary.recent_shifts.map((s) => (
                  <Group key={s.id} justify="space-between">
                    <div>
                      <Text size="sm">{fmtDateTime(s.start_datetime)}</Text>
                      <Text size="xs" c="dimmed">
                        {t('dashboard.attendantCount', { count: s.attendant_count, defaultValue: '{{count}} attendant' + (s.attendant_count !== 1 ? 's' : '') })}
                      </Text>
                    </div>
                    <Badge
                      variant="light"
                      color={s.status === 'open' ? 'green' : 'gray'}
                      size="sm"
                    >
                      {s.status}
                    </Badge>
                  </Group>
                ))}
                {summary.recent_shifts.length === 0 && (
                  <Text size="sm" c="dimmed">
                    {t('dashboard.noShiftsYet', 'No shifts yet')}
                  </Text>
                )}
              </Stack>
            </Paper>
          </Stack>
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
