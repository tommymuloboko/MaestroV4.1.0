/**
 * AdvancedShiftDetailsScreen — view live transactions grouped by attendant, cash-up per attendant.
 */

import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Badge, Card, Group, Loader, Center, Stack, Table, Text, Tabs, Button,
  SimpleGrid, Paper,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import {
  useRfidShift,
  useShiftTransactions,
  useShiftCashups,
  useCloseRfidShift,
} from '../api/rfidShifts.hooks';
import type { AttendantGroup, ShiftTransaction } from '../api/rfidShifts.api';
import { CashUpModal } from '../components/CashUpModal';

function fmtDT(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short' });
}

function statusBadge(status: string) {
  const map: Record<string, { label: string; color: string }> = {
    open: { label: 'OPEN', color: 'blue' },
    closed: { label: 'CLOSED', color: 'orange' },
    reconciled: { label: 'RECONCILED', color: 'green' },
  };
  const m = map[status] ?? { label: status.toUpperCase(), color: 'gray' };
  return <Badge color={m.color} variant="light" size="lg">{m.label}</Badge>;
}

export function AdvancedShiftDetailsScreen() {
  const { id } = useParams<{ id: string }>();
  const { data: shift, isLoading: shiftLoading } = useRfidShift(id);
  const { data: txData, isLoading: txLoading } = useShiftTransactions(id);
  const { data: cashups } = useShiftCashups(id);
  const closeMut = useCloseRfidShift();

  const [cashupTarget, setCashupTarget] = useState<AttendantGroup | null>(null);

  if (shiftLoading) return <Center h={300}><Loader size="lg" /></Center>;
  if (!shift) return <Center h={300}><Text c="dimmed">Shift not found</Text></Center>;

  const attendants = txData?.attendants ?? [];
  const allTx = txData?.transactions ?? [];
  const cashedUpIds = new Set((cashups ?? []).map(c => c.attendant_id));

  const handleClose = async () => {
    if (!confirm('End this shift?')) return;
    try {
      await closeMut.mutateAsync(shift.id);
      notifications.show({ color: 'green', title: 'Shift Ended', message: 'Shift has been closed.' });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Unknown error' });
    }
  };

  // Summary stats
  const totalAmount = allTx.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const totalVolume = allTx.reduce((s, t) => s + (Number(t.volume) || 0), 0);
  const taggedCount = allTx.filter(t => t.tag).length;
  const untaggedCount = allTx.length - taggedCount;

  return (
    <Screen
      title={`Advanced Shift`}
      actions={
        shift.status === 'open' ? (
          <Button color="orange" variant="light" onClick={handleClose} loading={closeMut.isPending}>
            End Shift
          </Button>
        ) : undefined
      }
    >
      {/* Shift info bar */}
      <Group gap="lg" mb="md">
        {statusBadge(shift.status)}
        <Text size="sm" c="dimmed">Started: {fmtDT(shift.start_datetime)}</Text>
        {shift.end_datetime && <Text size="sm" c="dimmed">Ended: {fmtDT(shift.end_datetime)}</Text>}
      </Group>

      {/* Summary cards */}
      <SimpleGrid cols={{ base: 2, sm: 4 }} mb="md">
        <Paper withBorder p="md" radius="md">
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Transactions</Text>
          <Text size="xl" fw={700}>{allTx.length}</Text>
        </Paper>
        <Paper withBorder p="md" radius="md">
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Total Sales</Text>
          <Text size="xl" fw={700}>{formatMoney(totalAmount)}</Text>
        </Paper>
        <Paper withBorder p="md" radius="md">
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Total Volume</Text>
          <Text size="xl" fw={700}>{formatVolume(totalVolume)}</Text>
        </Paper>
        <Paper withBorder p="md" radius="md">
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Tagged / Untagged</Text>
          <Text size="xl" fw={700}>{taggedCount} / {untaggedCount}</Text>
        </Paper>
      </SimpleGrid>

      <Tabs defaultValue="attendants">
        <Tabs.List>
          <Tabs.Tab value="attendants">By Attendant ({attendants.length})</Tabs.Tab>
          <Tabs.Tab value="transactions">All Transactions ({allTx.length})</Tabs.Tab>
          {(cashups ?? []).length > 0 && <Tabs.Tab value="cashup">Cash-Up Summary</Tabs.Tab>}
        </Tabs.List>

        {/* ─── BY ATTENDANT TAB ─── */}
        <Tabs.Panel value="attendants" pt="md">
          {txLoading ? (
            <Center h={200}><Loader /></Center>
          ) : attendants.length === 0 ? (
            <Text c="dimmed" ta="center" py="xl">No transactions yet. They will appear here as attendants dispense fuel.</Text>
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
                          {att.attendant_name ?? <Text span c="dimmed">UNTAGGED</Text>}
                        </Text>
                        {att.tag && (
                          <Badge variant="light" color="violet" size="sm" ff="monospace">{att.tag}</Badge>
                        )}
                        {isCashedUp && <Badge color="green" variant="light">Cashed Up</Badge>}
                      </Group>
                      <Group gap="sm">
                        <Text size="sm" c="dimmed">{att.count} txns</Text>
                        <Text fw={600}>{formatMoney(att.total_amount)}</Text>
                        <Text size="sm" c="dimmed">{formatVolume(att.total_volume)}</Text>
                        {(shift.status === 'closed' || shift.status === 'open') && !isCashedUp && (
                          <Button size="xs" variant="light" onClick={() => setCashupTarget(att)}>
                            Cash Up
                          </Button>
                        )}
                      </Group>
                    </Group>

                    {/* Transaction rows for this attendant */}
                    <Table striped highlightOnHover fz="sm">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Time</Table.Th>
                          <Table.Th>Pump</Table.Th>
                          <Table.Th>Fuel</Table.Th>
                          <Table.Th>Volume</Table.Th>
                          <Table.Th>Amount</Table.Th>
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
                  <Table.Th>Time</Table.Th>
                  <Table.Th>Pump</Table.Th>
                  <Table.Th>Fuel</Table.Th>
                  <Table.Th>Attendant</Table.Th>
                  <Table.Th>Tag</Table.Th>
                  <Table.Th>Volume</Table.Th>
                  <Table.Th>Amount</Table.Th>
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
                  <Table.Th>Attendant</Table.Th>
                  <Table.Th>Tag</Table.Th>
                  <Table.Th>PTS Total</Table.Th>
                  <Table.Th>Cash</Table.Th>
                  <Table.Th>Card</Table.Th>
                  <Table.Th>Mobile</Table.Th>
                  <Table.Th>Debtor</Table.Th>
                  <Table.Th>Declared</Table.Th>
                  <Table.Th>Variance</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {(cashups ?? []).map((c) => (
                  <Table.Tr key={c.id}>
                    <Table.Td fw={500}>{c.attendant_name ?? 'UNTAGGED'}</Table.Td>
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
  );
}
