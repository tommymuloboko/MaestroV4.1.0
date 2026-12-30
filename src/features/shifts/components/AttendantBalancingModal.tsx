import { uiText } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
/**
 * AttendantBalancingModal - per-attendant balance after shift draft is saved.
 *
 * Groups PTS transactions by RFID tag / attendant and lets the manager declare
 * how each attendant settled their sales (Cash, Mobile, Card, Account/Debtor).
 *
 * Flow:
 *   ShiftCashUpModal → "Save as Draft & Balance Attendants" → this modal opens
 */

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal, Stack, Text, Group, Paper, Table, NumberInput,
  Button, Badge, ScrollArea, Divider, Textarea, Collapse,
  ActionIcon, Box, ThemeIcon, Alert,
} from '@mantine/core';
import {
  IconChevronDown, IconChevronUp, IconCheck, IconUser,
  IconAlertTriangle, IconCash, IconCreditCard, IconDeviceMobile,
  IconBuildingStore,
} from '@tabler/icons-react';
import type { ShiftPtsSaleDto, ShiftAttendantDto } from '../api/stationShifts.api';

// ─── Types ──────────────────────────────────────────────────────

interface TagGroup {
  tag: string | null;
  attendant_id: string | null;
  attendant_name: string | null;
  transactions: ShiftPtsSaleDto[];
  pts_total: number;
  pts_volume: number;
  pts_count: number;
}

interface AttendantDeclaration {
  tag: string | null;
  attendant_id: string | null;
  attendant_name: string | null;
  pts_total: number;
  pts_volume: number;
  pts_count: number;
  declared_cash: number;
  declared_mobile: number;
  declared_card: number;
  declared_account: number;
  notes: string;
}

export interface AttendantBalancingSubmitValues {
  attendants: AttendantDeclaration[];
  grand_pts_total: number;
  grand_declared_total: number;
  grand_variance: number;
}

interface AttendantBalancingModalProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (values: AttendantBalancingSubmitValues) => Promise<void>;
  transactions: ShiftPtsSaleDto[];
  /** Assigned attendants to resolve names for known tags */
  attendants: ShiftAttendantDto[];
  isLoading?: boolean;
}

// ─── Helpers ────────────────────────────────────────────────────

function fmt(v: number) {
  return `${stationCurrency.symbol} ${v.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function groupByTag(transactions: ShiftPtsSaleDto[]): TagGroup[] {
  const map = new Map<string, TagGroup>();

  for (const t of transactions) {
    const tag = t.Tag ?? t.tag ?? null;
    const key = tag ?? '__untagged__';
    const volume = Number(t.Volume ?? t.volume ?? 0);
    const amount = Number(t.Amount ?? t.amount ?? 0);

    const existing = map.get(key);
    if (existing) {
      existing.transactions.push(t);
      existing.pts_total += amount;
      existing.pts_volume += volume;
      existing.pts_count += 1;
    } else {
      map.set(key, {
        tag,
        attendant_id: t.attendant_id ?? null,
        attendant_name: t.attendant_name ?? null,
        transactions: [t],
        pts_total: amount,
        pts_volume: volume,
        pts_count: 1,
      });
    }
  }

  // Sort: tagged first (alphabetically), then untagged
  return Array.from(map.values()).sort((a, b) => {
    if (a.tag === null && b.tag !== null) return 1;
    if (a.tag !== null && b.tag === null) return -1;
    return (a.tag ?? '').localeCompare(b.tag ?? '');
  });
}

function varianceColor(v: number) {
  if (Math.abs(v) < 0.01) return 'green';
  return v > 0 ? 'blue' : 'red';
}

// ─── Row state per attendant ─────────────────────────────────────

interface RowState {
  cash: number;
  mobile: number;
  card: number;
  account: number;
  notes: string;
  expanded: boolean;
}

const emptyRow = (): RowState => ({
  cash: 0, mobile: 0, card: 0, account: 0, notes: '', expanded: false,
});

// ════════════════════════════════════════════════════════════════

export function AttendantBalancingModal({
  opened,
  onClose,
  onSubmit,
  transactions,
  attendants,
  isLoading,
}: AttendantBalancingModalProps) {
  const { t } = useTranslation();
  const groups = groupByTag(transactions);

  const [rows, setRows] = useState<Map<string, RowState>>(new Map());
  const [submitting, setSubmitting] = useState(false);

  // Build initial state whenever groups change / modal opens
  useEffect(() => {
    if (opened) {
      const m = new Map<string, RowState>();
      for (const g of groups) {
        m.set(g.tag ?? '__untagged__', emptyRow());
      }
      setRows(m);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  const updateRow = useCallback((key: string, patch: Partial<RowState>) => {
    setRows((prev) => {
      const next = new Map(prev);
      next.set(key, { ...(next.get(key) ?? emptyRow()), ...patch });
      return next;
    });
  }, []);

  // Resolve attendant name: prefer tag group name, then lookup via attendant list
  const resolveName = (g: TagGroup): string => {
    if (g.attendant_name) return g.attendant_name;
    if (g.tag) {
      const match = attendants.find(
        (a) => a.attendant_id === g.attendant_id,
      );
      if (match) return match.full_name;
    }
    return g.tag ? `Tag: ${g.tag}` : 'Untagged / Walk-in';
  };

  // ── Grand totals ──

  const grandPts = groups.reduce((s, g) => s + g.pts_total, 0);
  const grandDeclared = groups.reduce((s, g) => {
    const r = rows.get(g.tag ?? '__untagged__');
    if (!r) return s;
    return s + r.cash + r.mobile + r.card + r.account;
  }, 0);
  const grandVariance = grandDeclared - grandPts;

  // ── Submit ──

  const handleSubmit = async () => {
    const balancedAttendants: AttendantDeclaration[] = groups.map((g) => {
      const r = rows.get(g.tag ?? '__untagged__') ?? emptyRow();
      return {
        tag: g.tag,
        attendant_id: g.attendant_id,
        attendant_name: resolveName(g),
        pts_total: g.pts_total,
        pts_volume: g.pts_volume,
        pts_count: g.pts_count,
        declared_cash: r.cash,
        declared_mobile: r.mobile,
        declared_card: r.card,
        declared_account: r.account,
        notes: r.notes,
      };
    });

    setSubmitting(true);
    try {
      await onSubmit({
        attendants: balancedAttendants,
        grand_pts_total: grandPts,
        grand_declared_total: grandDeclared,
        grand_variance: grandVariance,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || isLoading;

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Stack gap={2}>
          <Text fw={800} size="lg">{t('shifts.attendantBalancing.title')}</Text>
          <Text size="xs" c="dimmed">{t('shifts.attendantBalancing.subtitle')}</Text>
        </Stack>
      }
      size="960px"
      radius="lg"
      scrollAreaComponent={ScrollArea.Autosize}
    >
      <Stack gap="md" pb="md">

        {groups.length === 0 && (
          <Alert icon={<IconAlertTriangle size={16} />} color="yellow" title={t('shifts.attendantBalancing.noTagsTitle')}>
            {t('shifts.attendantBalancing.noTagsMsg')}
          </Alert>
        )}

        {/* ── Per-attendant cards ── */}
        {groups.map((g) => {
          const key = g.tag ?? '__untagged__';
          const row = rows.get(key) ?? emptyRow();
          const declared = row.cash + row.mobile + row.card + row.account;
          const variance = declared - g.pts_total;
          const isUntagged = g.tag === null;

          return (
            <Paper key={key} withBorder radius="md" p="md"
              style={{
                borderColor: isUntagged
                  ? 'var(--mantine-color-yellow-4)'
                  : 'var(--mantine-color-blue-3)',
              }}
            >
              {/* ── Header row ── */}
              <Group justify="space-between" mb="sm" wrap="wrap">
                <Group gap="sm">
                  <ThemeIcon
                    size={36} radius="xl"
                    variant="light"
                    color={isUntagged ? 'yellow' : 'blue'}
                  >
                    <IconUser size={18} />
                  </ThemeIcon>
                  <Stack gap={2}>
                    <Text fw={700} size="sm">{resolveName(g)}</Text>
                    {g.tag && (
                      <Badge variant="outline" color="blue" size="xs">
                        {t('shifts.attendantBalancing.tag', { tag: g.tag })}
                      </Badge>
                    )}
                    {isUntagged && (
                      <Badge variant="light" color="yellow" size="xs">
                        {t('shifts.attendantBalancing.untagged')}
                      </Badge>
                    )}
                  </Stack>
                </Group>

                <Group gap="lg" wrap="wrap">
                  <Stack gap={0} align="flex-end">
                    <Text size="xs" c="dimmed">{t('shifts.attendantBalancing.systemTotal')}</Text>
                    <Text fw={700} size="sm">{fmt(g.pts_total)}</Text>
                  </Stack>
                  <Stack gap={0} align="flex-end">
                    <Text size="xs" c="dimmed">{t('common.volume')}</Text>
                    <Text fw={600} size="sm">
                      {g.pts_volume.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L
                    </Text>
                  </Stack>
                  <Stack gap={0} align="flex-end">
                    <Text size="xs" c="dimmed">{t('shifts.attendantBalancing.txCount')}</Text>
                    <Text fw={600} size="sm">{g.pts_count}</Text>
                  </Stack>
                  <Stack gap={0} align="flex-end">
                    <Text size="xs" c="dimmed">{t('shifts.variancePanel.variance')}</Text>
                    <Badge color={varianceColor(variance)} variant="light" size="md">
                      {variance >= 0 ? '+' : ''}{fmt(variance)}
                    </Badge>
                  </Stack>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    onClick={() => updateRow(key, { expanded: !row.expanded })}
                    title={row.expanded ? uiText('ui.Hide_transactions') : uiText('ui.Show_transactions')}
                  >
                    {row.expanded ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
                  </ActionIcon>
                </Group>
              </Group>

              {/* ── Declaration inputs ── */}
              <Box
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                  gap: '0.75rem',
                }}
              >
                <NumberInput
                  label={
                    <Group gap={4}>
                      <IconCash size={14} color="var(--mantine-color-green-7)" />
                      <Text size="xs">{t('common.cash')}</Text>
                    </Group>
                  }
                  placeholder="0.00"
                  prefix={`${stationCurrency.symbol} `}
                  decimalScale={2}
                  min={0}
                  value={row.cash}
                  onChange={(v) => updateRow(key, { cash: Number(v) || 0 })}
                  size="sm"
                  styles={{ input: { textAlign: 'right' } }}
                />
                <NumberInput
                  label={
                    <Group gap={4}>
                      <IconDeviceMobile size={14} color="var(--mantine-color-orange-6)" />
                      <Text size="xs">{t('common.mobileMoney')}</Text>
                    </Group>
                  }
                  placeholder="0.00"
                  prefix={`${stationCurrency.symbol} `}
                  decimalScale={2}
                  min={0}
                  value={row.mobile}
                  onChange={(v) => updateRow(key, { mobile: Number(v) || 0 })}
                  size="sm"
                  styles={{ input: { textAlign: 'right' } }}
                />
                <NumberInput
                  label={
                    <Group gap={4}>
                      <IconCreditCard size={14} color="var(--mantine-color-blue-6)" />
                      <Text size="xs">{t('shifts.cashUp.cardPos')}</Text>
                    </Group>
                  }
                  placeholder="0.00"
                  prefix={`${stationCurrency.symbol} `}
                  decimalScale={2}
                  min={0}
                  value={row.card}
                  onChange={(v) => updateRow(key, { card: Number(v) || 0 })}
                  size="sm"
                  styles={{ input: { textAlign: 'right' } }}
                />
                <NumberInput
                  label={
                    <Group gap={4}>
                      <IconBuildingStore size={14} color="var(--mantine-color-grape-6)" />
                      <Text size="xs">{t('shifts.attendantBalancing.accountDebtor')}</Text>
                    </Group>
                  }
                  placeholder="0.00"
                  prefix={`${stationCurrency.symbol} `}
                  decimalScale={2}
                  min={0}
                  value={row.account}
                  onChange={(v) => updateRow(key, { account: Number(v) || 0 })}
                  size="sm"
                  styles={{ input: { textAlign: 'right' } }}
                />
              </Box>

              {/* Declared total vs PTS */}
              <Group justify="flex-end" mt="xs" gap="md">
                <Text size="xs" c="dimmed">{t('shifts.attendantBalancing.declaredTotal')}</Text>
                <Text fw={700} size="sm" c={varianceColor(variance)}>{fmt(declared)}</Text>
                <Text size="xs" c="dimmed">{t('shifts.attendantBalancing.of')}</Text>
                <Text fw={700} size="sm">{fmt(g.pts_total)}</Text>
              </Group>

              {/* Notes */}
              <Textarea
                label={t('shifts.endShiftModal.notesLabel')}
                placeholder={t('shifts.attendantBalancing.notesPlaceholder')}
                size="xs"
                mt="xs"
                value={row.notes}
                onChange={(e) => updateRow(key, { notes: e.currentTarget.value })}
                autosize
                minRows={1}
                maxRows={3}
              />

              {/* Expandable transaction drill-down */}
              <Collapse in={row.expanded} mt="sm">
                <Divider mb="xs" label={t('shifts.attendantBalancing.taggedTransactions')} labelPosition="left" />
                <Box style={{ maxHeight: 220, overflowY: 'auto' }}>
                  <Table withTableBorder withColumnBorders fz="xs" striped>
                    <Table.Thead bg="var(--mantine-color-gray-0)">
                      <Table.Tr>
                        <Table.Th>{t('common.time')}</Table.Th>
                        <Table.Th>{t('common.pump')}</Table.Th>
                        <Table.Th>{t('common.fuel')}</Table.Th>
                        <Table.Th ta="right">{t('common.litres')}</Table.Th>
                        <Table.Th ta="right">{t('common.amount')}</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {g.transactions.map((t, idx) => {
                        const dt = t.DateTime ?? t.date_time ?? '';
                        const pump = t.Pump ?? t.pump ?? '';
                        const fuel = t.FuelGradeName ?? t.fuel_grade ?? '-';
                        const vol = Number(t.Volume ?? t.volume ?? 0);
                        const amt = Number(t.Amount ?? t.amount ?? 0);
                        return (
                          <Table.Tr key={idx}>
                            <Table.Td>{dt ? new Date(dt).toLocaleTimeString() : '-'}</Table.Td>
                            <Table.Td>
                              <Badge size="xs" variant="light">P{pump}</Badge>
                            </Table.Td>
                            <Table.Td>{fuel}</Table.Td>
                            <Table.Td ta="right">{vol.toFixed(2)} L</Table.Td>
                            <Table.Td ta="right" fw={600}>{fmt(amt)}</Table.Td>
                          </Table.Tr>
                        );
                      })}
                    </Table.Tbody>
                  </Table>
                </Box>
              </Collapse>
            </Paper>
          );
        })}

        {/* ── Grand Summary ── */}
        {groups.length > 0 && (
          <Paper
            withBorder radius="md" p="md"
            style={{ borderColor: 'var(--mantine-color-green-4)', background: 'var(--mantine-color-green-0)' }}
          >
            <Text fw={700} mb="sm" size="sm" tt="uppercase" c="dimmed">{t('shifts.attendantBalancing.grandSummary')}</Text>
            <Box maw={380} ml="auto">
              <Table fz="sm">
                <Table.Tbody>
                  <Table.Tr>
                    <Table.Td c="dimmed">{t('shifts.attendantBalancing.totalSystemSales')}</Table.Td>
                    <Table.Td ta="right" fw={600}>{fmt(grandPts)}</Table.Td>
                  </Table.Tr>
                  <Table.Tr>
                    <Table.Td c="dimmed">{t('shifts.attendantBalancing.totalDeclared')}</Table.Td>
                    <Table.Td ta="right" fw={600}>{fmt(grandDeclared)}</Table.Td>
                  </Table.Tr>
                  <Table.Tr>
                    <Table.Td colSpan={2}><Divider /></Table.Td>
                  </Table.Tr>
                  <Table.Tr>
                    <Table.Td fw={800} fz="md">{t('shifts.attendantBalancing.netVariance')}</Table.Td>
                    <Table.Td ta="right" fw={800} fz="md" c={varianceColor(grandVariance)}>
                      {grandVariance >= 0 ? '+' : ''}{fmt(grandVariance)}
                    </Table.Td>
                  </Table.Tr>
                </Table.Tbody>
              </Table>
            </Box>
          </Paper>
        )}

        {/* ── Actions ── */}
        <Group justify="flex-end" gap="sm" pt="xs">
          <Button variant="default" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button
            color="green"
            leftSection={<IconCheck size={16} />}
            loading={busy}
            onClick={handleSubmit}
          >
            {t('shifts.attendantBalancing.confirm')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
