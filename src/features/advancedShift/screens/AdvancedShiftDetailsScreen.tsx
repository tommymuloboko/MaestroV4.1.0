import { uiText } from '@/lib/i18n';
import { ShiftViews } from '@/features/shifts/components/ShiftViews';
import { useAccess } from '@/features/access/useAccess';
/**
 * AdvancedShiftDetailsScreen - view live transactions grouped by attendant, cash-up per attendant.
 * Night shift (start ≥15:30, end ≤07:30): auto Z-Read banner when all attendants are cashed up.
 */

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Badge, Card, Group, Loader, Center, Stack, Table, Text, Tabs, Button,
  SimpleGrid, Paper, Alert,
} from '@mantine/core';
import { IconMoon, IconFileReport } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { ClosingStockModal } from '../components/ClosingStockModal';
import { loadRecords } from '../closingStock';
import { paymentKeys, paymentLabels } from '../closingValues';
import { paths } from '@/routes/paths';
import {
  useRfidShift,
  useShiftTransactions,
  useShiftCashups,
} from '../api/rfidShifts.hooks';
import type { AttendantGroup, ShiftTransaction } from '../api/rfidShifts.api';
import { CashUpModal } from '../components/CashUpModal';

// ── Night shift: starts ≥15:30, ends ≤07:30 ─────────────────────
function isNightShiftFn(startIso: string, endIso: string | null): boolean {
  const start = new Date(startIso);
  const startMins = start.getHours() * 60 + start.getMinutes();
  if (startMins < 15 * 60 + 30) return false; // started before 15:30 → not night
  if (!endIso) return true;                    // still open, qualifies by start time
  const end = new Date(endIso);
  const endMins = end.getHours() * 60 + end.getMinutes();
  return endMins <= 7 * 60 + 30;              // ended at or before 07:30
}

function fmtDT(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short' });
}

function statusBadge(status: string, t: (key: string) => string) {
  const map: Record<string, { label: string; color: string }> = {
    open: { label: t('manageShifts.open'), color: 'blue' },
    closed: { label: t('manageShifts.closed'), color: 'orange' },
    reconciled: { label: t('manageShifts.reconciled'), color: 'green' },
  };
  const m = map[status] ?? { label: status.toUpperCase(), color: 'gray' };
  return <Badge color={m.color} variant="light" size="lg">{m.label}</Badge>;
}

export function AdvancedShiftDetailsScreen() {
  const {can}=useAccess();
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: shift, isLoading: shiftLoading } = useRfidShift(id);
  const { data: txData, isLoading: txLoading } = useShiftTransactions(id);
  const { data: cashups } = useShiftCashups(id);
  const [ending, setEnding] = useState(false);

  const [cashupTarget, setCashupTarget] = useState<AttendantGroup | null>(null);
  const [zReadDismissed, setZReadDismissed] = useState(false);
  const [countdown, setCountdown] = useState(5);

  // ── Derived values (computed before early returns so hooks stay stable) ──
  const attendants = txData?.attendants ?? [];
  const cashedUpIds = new Set((cashups ?? []).map(c => c.attendant_id));
  const allCashedUp = attendants.length > 0 && attendants.every(a => cashedUpIds.has(a.attendant_id));
  const isNightShift = shift ? isNightShiftFn(shift.start_datetime, shift.end_datetime) : false;
  const showZReadBanner = isNightShift && allCashedUp && shift?.status === 'closed' && !zReadDismissed;

  // ── Notification fired once when banner first appears ────────────────────
  useEffect(() => {
    if (!showZReadBanner) return;
    notifications.show({
      id: 'zread-ready',
      color: 'violet',
      title: t('manageShifts.nightShiftComplete'),
      message: t('manageShifts.nightShiftCompleteMsg'),
      autoClose: 6000,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showZReadBanner]);

  // ── Countdown + auto-navigate ─────────────────────────────────────────────
  useEffect(() => {
    if (!showZReadBanner) return;
    if (countdown <= 0) { navigate(paths.reportZRead); return; }
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [showZReadBanner, countdown, navigate]);

  if (shiftLoading) return <Center h={300}><Loader size="lg" /></Center>;
  if (!shift) return <Center h={300}><Text c="dimmed">{t('manageShifts.shiftNotFound')}</Text></Center>;

  const allTx = txData?.transactions ?? [];

  const closing = shift.status === 'open' ? undefined : loadRecords().find(record =>
    record.station_id === shift.station_id && record.shift_id === shift.id);

  // Summary stats
  const totalAmount = allTx.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const totalVolume = allTx.reduce((s, t) => s + (Number(t.volume) || 0), 0);
  const taggedCount = allTx.filter(t => t.tag).length;
  const untaggedCount = allTx.length - taggedCount;

  return (
    <section className="rfid-workspace">
      <ShiftViews/>
      <div className="rfid-body">
    <Screen
      title={uiText('ui.RFID_shift_details')}
      actions={
        shift.status === 'open' && can('shifts.close') ? (
          <Button color="orange" variant="light" onClick={()=>setEnding(true)}>
            {t('manageShifts.endShift')}
          </Button>
        ) : undefined
      }
    >
      {ending && <ClosingStockModal shift={shift} onClose={()=>setEnding(false)}/>}
      {closing && <Paper withBorder p="md" mb="md">
        <Text fw={700}>{uiText('ui.Shift_closing')}</Text>
        <Group my="xs">{paymentKeys.map(key=>closing.payments &&
          <Text key={key}>{paymentLabels[key]} {formatMoney(closing.payments[key])}</Text>)}</Group>
        {closing.tanks.map((tank,index)=><Text key={index}>
          {tank.name} - {tank.manual_height_mm}{' ' + uiText('ui.mm') + ' '}{formatVolume(tank.manual_volume_litres)}
        </Text>)}
        {closing.atgReadings?.map(reading=><Text key={reading.tank_id}>{uiText('ui.ATG') + ' '}{reading.name}: {reading.product_height_mm}{' ' + uiText('ui.mm') + ' '}{formatVolume(reading.volume_litres)}
          · {reading.temperature_c}°C · {reading.source}
          {reading.measured ? '' : ` · ${reading.status}`}
        </Text>)}
        {closing.pumpReadings?.map(reading=><Text key={reading.nozzle_id}>{uiText('common.pump') + ' '}{reading.pump_number}{' ' + uiText('ui.Nozzle') + ' '}{reading.nozzle_number} · {reading.fuel_type}: {formatVolume(reading.totalizer)}
        </Text>)}
      </Paper>}
      {/* Shift info bar */}
      <Group gap="lg" mb="md">
        {statusBadge(shift.status, t)}
        {isNightShift && (
          <Badge color="violet" variant="light" leftSection={<IconMoon size={12} />}>
            {t('manageShifts.nightShift')}
          </Badge>
        )}
        <Text size="sm" c="dimmed">{uiText('stationShifts.shiftDetails.started') + ' '}{fmtDT(shift.start_datetime)}</Text>
        {shift.end_datetime && <Text size="sm" c="dimmed">{uiText('stationShifts.shiftDetails.ended') + ' '}{fmtDT(shift.end_datetime)}</Text>}
      </Group>

      {/* ── Z-Read Banner ── */}
      {showZReadBanner && (
        <Alert
          color="violet"
          variant="filled"
          title={t('manageShifts.zReadRedirecting')}
          icon={<IconFileReport size={20} />}
          mb="md"
          withCloseButton
          onClose={() => { setZReadDismissed(true); setCountdown(5); }}
        >
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Text size="sm" c="white">
              {t('manageShifts.nightShiftCompleteMsg')}
            </Text>
            <Group gap="sm">
              <Text size="sm" fw={700} c="white">{t('manageShifts.goNow', { n: countdown })}</Text>
              <Button
                size="xs"
                color="white"
                variant="white"
                c="violet"
                onClick={() => navigate(paths.reportZRead)}
              >
                {t('manageShifts.goNow')}
              </Button>
            </Group>
          </Group>
        </Alert>
      )}

      {/* Summary cards */}
      <SimpleGrid cols={{ base: 2, sm: 4 }} mb="md">
        <Paper withBorder p="md" radius="md">
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>{t('manageShifts.transactions')}</Text>
          <Text size="xl" fw={700}>{allTx.length}</Text>
        </Paper>
        <Paper withBorder p="md" radius="md">
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>{t('manageShifts.totalSales')}</Text>
          <Text size="xl" fw={700}>{formatMoney(totalAmount)}</Text>
        </Paper>
        <Paper withBorder p="md" radius="md">
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>{t('manageShifts.totalVolume')}</Text>
          <Text size="xl" fw={700}>{formatVolume(totalVolume)}</Text>
        </Paper>
        <Paper withBorder p="md" radius="md">
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>{t('manageShifts.taggedUntagged')}</Text>
          <Text size="xl" fw={700}>{taggedCount} / {untaggedCount}</Text>
        </Paper>
      </SimpleGrid>

      <Tabs defaultValue="attendants">
        <Tabs.List>
          <Tabs.Tab value="attendants">{t('manageShifts.byAttendant', { n: attendants.length })}</Tabs.Tab>
          <Tabs.Tab value="transactions">{t('manageShifts.allTransactions', { n: allTx.length })}</Tabs.Tab>
          {(cashups ?? []).length > 0 && <Tabs.Tab value="cashup">{t('manageShifts.cashUpSummary')}</Tabs.Tab>}
        </Tabs.List>

        {/* ─── BY ATTENDANT TAB ─── */}
        <Tabs.Panel value="attendants" pt="md">
          {txLoading ? (
            <Center h={200}><Loader /></Center>
          ) : attendants.length === 0 ? (
            <Text c="dimmed" ta="center" py="xl">{t('manageShifts.noTransactions')}</Text>
          ) : (
            <Stack gap="md">
              {attendants.map((att) => {
                const key = att.attendant_id ?? '__untagged__';
                const isCashedUp = cashedUpIds.has(att.attendant_id);
                return (
                  <Card key={key} withBorder padding="md" radius="md">
                    <Group justify="space-between" mb="xs">
                      <Group gap="sm">
                        <Text fw={600} size="lg">
                          {att.attendant_name ?? <Text span c="dimmed">{t('manageShifts.untagged')}</Text>}
                        </Text>
                        {att.tag && (
                          <Badge variant="light" color="violet" size="sm" ff="monospace">{att.tag}</Badge>
                        )}
                        {isCashedUp && <Badge color="green" variant="light">{t('manageShifts.cashedUp')}</Badge>}
                      </Group>
                      <Group gap="sm">
                        <Text size="sm" c="dimmed">{att.count}{' ' + uiText('ui.txns')}</Text>
                        <Text fw={600}>{formatMoney(att.total_amount)}</Text>
                        <Text size="sm" c="dimmed">{formatVolume(att.total_volume)}</Text>
                        {(shift.status === 'closed' || shift.status === 'open') && !isCashedUp && (
                          <Button size="xs" variant="light" onClick={() => setCashupTarget(att)}>
                            {t('manageShifts.cashUp')}
                          </Button>
                        )}
                      </Group>
                    </Group>

                    {/* Transaction rows for this attendant */}
                    <Table striped highlightOnHover fz="sm">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>{t('common.time')}</Table.Th>
                          <Table.Th>{t('common.pump')}</Table.Th>
                          <Table.Th>{t('common.fuel')}</Table.Th>
                          <Table.Th>{t('common.volume')}</Table.Th>
                          <Table.Th>{t('common.amount')}</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {att.transactions.map((tx: ShiftTransaction, i: number) => (
                          <Table.Tr key={`${tx.transaction_no}-${i}`}>
                            <Table.Td>{fmtDT(tx.date_time)}</Table.Td>
                            <Table.Td>{tx.pump}</Table.Td>
                            <Table.Td>{tx.fuel_grade}</Table.Td>
                            <Table.Td>{formatVolume(Number(tx.volume))}</Table.Td>
                            <Table.Td fw={600}>{formatMoney(Number(tx.amount))}</Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Card>
                );
              })}
            </Stack>
          )}
        </Tabs.Panel>

        {/* ─── ALL TRANSACTIONS TAB ─── */}
        <Tabs.Panel value="transactions" pt="md">
          {txLoading ? (
            <Center h={200}><Loader /></Center>
          ) : (
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('common.time')}</Table.Th>
                  <Table.Th>{t('common.pump')}</Table.Th>
                  <Table.Th>{t('common.fuel')}</Table.Th>
                  <Table.Th>{t('common.attendant')}</Table.Th>
                  <Table.Th>{t('rfidTags.tagNumber')}</Table.Th>
                  <Table.Th>{t('common.volume')}</Table.Th>
                  <Table.Th>{t('common.amount')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {allTx.map((tx, i) => (
                  <Table.Tr key={`${tx.transaction_no}-${i}`}>
                    <Table.Td>{fmtDT(tx.date_time)}</Table.Td>
                    <Table.Td>{tx.pump}</Table.Td>
                    <Table.Td>{tx.fuel_grade}</Table.Td>
                    <Table.Td>{tx.attendant_name ?? <Text span c="dimmed">-</Text>}</Table.Td>
                    <Table.Td ff="monospace" fz="xs">{tx.tag ?? '-'}</Table.Td>
                    <Table.Td>{formatVolume(Number(tx.volume))}</Table.Td>
                    <Table.Td fw={600}>{formatMoney(Number(tx.amount))}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Tabs.Panel>

        {/* ─── CASHUP SUMMARY TAB ─── */}
        {(cashups ?? []).length > 0 && (
          <Tabs.Panel value="cashup" pt="md">
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{uiText('settings.attendantsPanel.colAttendant')}</Table.Th>
                  <Table.Th>{uiText('shifts.tag')}</Table.Th>
                  <Table.Th>{uiText('shifts.attendantBalancing.systemTotal')}</Table.Th>
                  <Table.Th>{uiText('common.cash')}</Table.Th>
                  <Table.Th>{uiText('shifts.cashUpModal.card')}</Table.Th>
                  <Table.Th>{uiText('ui.Mobile')}</Table.Th>
                  <Table.Th>{uiText('debtors.transactions.colDebtor')}</Table.Th>
                  <Table.Th>{uiText('shifts.variancePanel.declared')}</Table.Th>
                  <Table.Th>{uiText('dashboard.variance')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {(cashups ?? []).map((c) => (
                  <Table.Tr key={c.id}>
                    <Table.Td fw={500}>{c.attendant_name ?? uiText('manageShifts.untagged')}</Table.Td>
                    <Table.Td ff="monospace" fz="xs">{c.tag_number ?? '-'}</Table.Td>
                    <Table.Td>{formatMoney(Number(c.pts_total))}</Table.Td>
                    <Table.Td>{formatMoney(Number(c.declared_cash))}</Table.Td>
                    <Table.Td>{formatMoney(Number(c.declared_card))}</Table.Td>
                    <Table.Td>{formatMoney(Number(c.declared_mobile))}</Table.Td>
                    <Table.Td>{formatMoney(Number(c.declared_debtor))}</Table.Td>
                    <Table.Td fw={600}>{formatMoney(Number(c.declared_total))}</Table.Td>
                    <Table.Td fw={600} c={Number(c.variance) < 0 ? 'red' : Number(c.variance) > 0 ? 'green' : undefined}>
                      {formatMoney(Number(c.variance))}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Tabs.Panel>
        )}
      </Tabs>

      {/* Cash-Up Modal */}
      {cashupTarget && id && (
        <CashUpModal
          shiftId={id}
          attendant={cashupTarget}
          opened={!!cashupTarget}
          onClose={() => setCashupTarget(null)}
        />
      )}
    </Screen>
      </div>
    </section>
  );
}
