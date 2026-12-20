import { useAccess } from '@/features/access/useAccess';
/**
 * StationShiftDetailsScreen — view a shift's full details,
 * assign attendants, do per-pump cash-ups, and view summary.
 */

import { useState } from 'react';
import {
  Paper, Group, Text, Badge, Button, Stack, Table, Tabs, Loader, Center,
  Divider,
} from '@mantine/core';
import {
  IconCash, IconUsers, IconGasStation, IconReportAnalytics,
} from '@tabler/icons-react';
import { useParams } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import {
  useStationShift,
  useShiftAttendants,
  useShiftPtsSales,
  useShiftCashups,
  useAssignAttendants,
  useSubmitCashup,
  useCloseShift,
} from '../api/stationShifts.hooks';
import { useAttendants } from '@/features/attendants/api/attendants.hooks';
import { useDebtors } from '@/features/debtors/api/debtors.hooks';
import { AssignAttendantsModal } from '../components/AssignAttendantsModal';
import { CashUpModal, type CashUpValues } from '../components/CashUpModal';
import { ShiftCashUpModal, type ShiftCashUpSubmitValues } from '../components/ShiftCashUpModal';
import { AttendantBalancingModal, type AttendantBalancingSubmitValues } from '../components/AttendantBalancingModal';

function formatDateTime(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatCurrency(v: number): string {
  return `K ${v.toFixed(2)}`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

export function StationShiftDetailsScreen() {
  const {can}=useAccess();
  const { id } = useParams<{ id: string }>();
  const shiftId = id ?? '';

  const { data: shiftData, isLoading: loadingShift } = useStationShift(shiftId);
  const { data: attendants, isLoading: loadingAttendants } = useShiftAttendants(shiftId);
  const { data: ptsSalesData } = useShiftPtsSales(shiftId);
  const { data: cashupsData } = useShiftCashups(shiftId);
  const { data: allAttendants } = useAttendants();
  const { data: allDebtors } = useDebtors();

  const assignMut = useAssignAttendants();
  const cashupMut = useSubmitCashup();
  const closeMut = useCloseShift();

  const [assignOpen, setAssignOpen] = useState(false);
  const [cashupOpen, setCashupOpen] = useState(false);
  const [cashupPumpId, setCashupPumpId] = useState<number | null>(null);
  const [shiftCashupOpen, setShiftCashupOpen] = useState(false);
  const [attendantBalancingOpen, setAttendantBalancingOpen] = useState(false);

  const shift = shiftData?.shift;
  const isOpen = shift?.status === 'open';
  const isClosed = shift?.status === 'closed';

  const debtorOptions = (allDebtors ?? []).map((d) => ({
    value: d.id,
    label: `${d.accountNumber} — ${d.companyName}`,
  }));

  const openCashupForPump = (pumpId: number) => {
    setCashupPumpId(pumpId);
    setCashupOpen(true);
  };

  const handleCloseShift = async () => {
    if (!confirm('Close this shift? PTS transactions will be pulled.')) return;
    try {
      await closeMut.mutateAsync(shiftId);
      notifications.show({ color: 'green', title: 'Shift Closed', message: 'PTS transactions pulled. Please complete the cash-up.' });
      setShiftCashupOpen(true);
    } catch (e) {
      notifications.show({ color: 'red', title: 'Failed', message: getErrorMessage(e) });
    }
  };

  const handleShiftCashUpSubmit = async (values: ShiftCashUpSubmitValues) => {
    console.info('[ShiftCashUp] Submitted:', values);
    notifications.show({
      color: 'green',
      title: 'Cash-Up Recorded',
      message: `Net cash: K ${values.net_cash.toFixed(2)}`,
    });
    setShiftCashupOpen(false);
  };

  const handleShiftCashUpDraft = async (values: ShiftCashUpSubmitValues) => {
    console.info('[ShiftCashUp] Draft saved:', values);
    notifications.show({
      color: 'blue',
      title: 'Draft Saved',
      message: 'You can now balance individual attendants.',
    });
    setShiftCashupOpen(false);
    setAttendantBalancingOpen(true);
  };

  const handleAttendantBalancingSubmit = async (values: AttendantBalancingSubmitValues) => {
    console.info('[AttendantBalancing] Submitted:', values);
    notifications.show({
      color: 'green',
      title: 'Attendant Balances Confirmed',
      message: `${values.attendants.length} attendant(s) balanced. Variance: K ${values.grand_variance.toFixed(2)}`,
    });
    setAttendantBalancingOpen(false);
  };

  if (loadingShift || loadingAttendants) {
    return (
      <Screen title="Shift Details">
        <Center h={300}><Loader size="lg" /></Center>
      </Screen>
    );
  }

  if (!shift) {
    return (
      <Screen title="Shift Details">
        <Text c="dimmed">Shift not found.</Text>
      </Screen>
    );
  }

  return (
    <Screen
      title="Shift Details"
      actions={
        <Group gap="sm">
          {isOpen && (
            <>
              <Button
                variant="light"
                leftSection={<IconUsers size={16} />}
                disabled={!can('attendants.assign')} onClick={() => setAssignOpen(true)}
              >
                Assign Attendants
              </Button>
              <Button
                color="orange"
                variant="light"
                disabled={!can('shifts.close')} onClick={handleCloseShift}
                loading={closeMut.isPending}
              >
                Close Shift
              </Button>
            </>
          )}
        </Group>
      }
    >
      {/* ── Shift Info Header ── */}
      <Paper p="md" withBorder radius="md" mb="md">
        <Group justify="space-between" wrap="wrap">
          <Stack gap={4}>
            <Text size="sm" c="dimmed">Shift ID</Text>
            <Text size="xs" ff="monospace">{shift.id}</Text>
          </Stack>
          <Stack gap={4}>
            <Text size="sm" c="dimmed">Started</Text>
            <Text fw={600}>{formatDateTime(shift.start_datetime)}</Text>
          </Stack>
          <Stack gap={4}>
            <Text size="sm" c="dimmed">Ended</Text>
            <Text fw={600}>{formatDateTime(shift.end_datetime)}</Text>
          </Stack>
          <Stack gap={4}>
            <Text size="sm" c="dimmed">Status</Text>
            <Badge
              color={isOpen ? 'blue' : isClosed ? 'orange' : 'green'}
              variant="light"
              size="lg"
            >
              {shift.status.toUpperCase()}
            </Badge>
          </Stack>
        </Group>
      </Paper>

      {/* ── Tabbed Sections ── */}
      <Tabs defaultValue="attendants">
        <Tabs.List mb="md">
          <Tabs.Tab value="attendants" leftSection={<IconUsers size={16} />}>
            Attendants
          </Tabs.Tab>
          <Tabs.Tab value="pts-sales" leftSection={<IconGasStation size={16} />}>
            System Sales
          </Tabs.Tab>
          <Tabs.Tab value="cashup" leftSection={<IconCash size={16} />}>
            Cash-Up
          </Tabs.Tab>
          <Tabs.Tab value="summary" leftSection={<IconReportAnalytics size={16} />}>
            Summary
          </Tabs.Tab>
        </Tabs.List>

        {/* ── Attendants Tab ── */}
        <Tabs.Panel value="attendants">
          <Paper p="md" withBorder radius="md">
            {(attendants ?? []).length === 0 ? (
              <Text c="dimmed" size="sm">
                No attendants assigned yet.
                {isOpen && ' Click "Assign Attendants" above.'}
              </Text>
            ) : (
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Pump</Table.Th>
                    <Table.Th>Attendant</Table.Th>
                    <Table.Th>Phone</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {(attendants ?? []).map((a) => (
                    <Table.Tr key={a.id}>
                      <Table.Td><Badge variant="light">Pump {a.pump_id}</Badge></Table.Td>
                      <Table.Td fw={600}>{a.full_name}</Table.Td>
                      <Table.Td>{a.phone ?? '-'}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </Paper>
        </Tabs.Panel>

        {/* ── System Sales Tab ── */}
        <Tabs.Panel value="pts-sales">
          <Paper p="md" withBorder radius="md">
            {ptsSalesData?.pump_totals && ptsSalesData.pump_totals.length > 0 ? (
              <>
                {isOpen && (
                  <Badge color="green" variant="light" mb="sm" size="lg">
                    Live from PTS — auto-refreshes
                  </Badge>
                )}
                <Text fw={600} mb="sm">Totals per Pump</Text>
                <Table striped mb="md">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Pump</Table.Th>
                      <Table.Th ta="right">Transactions</Table.Th>
                      <Table.Th ta="right">Volume (L)</Table.Th>
                      <Table.Th ta="right">Amount</Table.Th>
                      {isClosed && <Table.Th ta="center">Cash-Up</Table.Th>}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {ptsSalesData.pump_totals.map((p) => (
                      <Table.Tr key={p.pump}>
                        <Table.Td><Badge variant="light">Pump {p.pump}</Badge></Table.Td>
                        <Table.Td ta="right">{p.txn_count}</Table.Td>
                        <Table.Td ta="right">{Number(p.total_volume).toFixed(2)} L</Table.Td>
                        <Table.Td ta="right" fw={600}>{formatCurrency(Number(p.total_amount))}</Table.Td>
                        {isClosed && (
                          <Table.Td ta="center">
                            <Button
                              size="xs"
                              variant="light"
                              color="green"
                              disabled={!can('shifts.reconcile')} onClick={() => openCashupForPump(p.pump)}
                            >
                              Cash-Up
                            </Button>
                          </Table.Td>
                        )}
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>

                <Divider my="md" />
                <Text fw={600} mb="sm">Transaction Details</Text>
                <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                  <Table striped highlightOnHover>
                    <Table.Thead style={{ position: 'sticky', top: 0, background: 'var(--mantine-color-body)' }}>
                      <Table.Tr>
                        <Table.Th>Time</Table.Th>
                        <Table.Th>Pump</Table.Th>
                        <Table.Th>Nozzle</Table.Th>
                        <Table.Th>Fuel</Table.Th>
                        <Table.Th ta="right">Volume (L)</Table.Th>
                        <Table.Th ta="right">Price</Table.Th>
                        <Table.Th ta="right">Amount</Table.Th>
                        <Table.Th>Tag</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {(ptsSalesData.transactions ?? []).map((txn, idx) => {
                        const pump = txn.Pump ?? txn.pump ?? 0;
                        const nozzle = txn.Nozzle ?? txn.nozzle ?? 0;
                        const volume = txn.Volume ?? txn.volume ?? 0;
                        const price = txn.Price ?? txn.price ?? 0;
                        const amount = txn.Amount ?? txn.amount ?? 0;
                        const fuel = txn.FuelGradeName ?? '-';
                        const tag = txn.Tag ?? txn.tag ?? '';
                        const dt = txn.DateTime ?? txn.date_time ?? '';
                        return (
                          <Table.Tr key={idx}>
                            <Table.Td>{dt ? new Date(dt).toLocaleTimeString() : '-'}</Table.Td>
                            <Table.Td><Badge variant="light" size="sm">P{pump}</Badge></Table.Td>
                            <Table.Td>{nozzle}</Table.Td>
                            <Table.Td>{fuel}</Table.Td>
                            <Table.Td ta="right">{Number(volume).toFixed(2)}</Table.Td>
                            <Table.Td ta="right">{formatCurrency(Number(price))}</Table.Td>
                            <Table.Td ta="right" fw={600}>{formatCurrency(Number(amount))}</Table.Td>
                            <Table.Td>{tag || '-'}</Table.Td>
                          </Table.Tr>
                        );
                      })}
                    </Table.Tbody>
                  </Table>
                </div>
              </>
            ) : (
              <Text c="dimmed" size="sm">
                No system sales data available yet.
              </Text>
            )}
          </Paper>
        </Tabs.Panel>

        {/* ── Cash-Up Tab ── */}
        <Tabs.Panel value="cashup">
          <Paper p="md" withBorder radius="md">
            {(cashupsData?.cashups ?? []).length > 0 ? (
              <>
                <Table striped>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Pump</Table.Th>
                      <Table.Th>Attendant</Table.Th>
                      <Table.Th ta="right">System Total</Table.Th>
                      <Table.Th ta="right">Cash</Table.Th>
                      <Table.Th ta="right">Card</Table.Th>
                      <Table.Th ta="right">Mobile</Table.Th>
                      <Table.Th ta="right">Debtor</Table.Th>
                      <Table.Th ta="right">Declared</Table.Th>
                      <Table.Th ta="right">Variance</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {cashupsData!.cashups.map((c) => (
                      <Table.Tr key={c.id}>
                        <Table.Td><Badge variant="light">Pump {c.pump_id}</Badge></Table.Td>
                        <Table.Td>{c.attendant_name ?? '-'}</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(c.pts_total))}</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(c.declared_cash))}</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(c.declared_card))}</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(c.declared_mobile))}</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(c.declared_debtor))}</Table.Td>
                        <Table.Td ta="right" fw={600}>{formatCurrency(Number(c.declared_total))}</Table.Td>
                        <Table.Td ta="right">
                          <Badge
                            color={Number(c.variance) === 0 ? 'green' : Number(c.variance) > 0 ? 'blue' : 'red'}
                            variant="light"
                          >
                            {Number(c.variance) > 0 ? '+' : ''}{formatCurrency(Number(c.variance))}
                          </Badge>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>

                {cashupsData?.totals && (
                  <>
                    <Divider my="md" />
                    <Group justify="space-around" wrap="wrap">
                      <Stack gap={2} align="center">
                        <Text size="xs" c="dimmed">System Total</Text>
                        <Text fw={700}>{formatCurrency(Number(cashupsData.totals.total_pts))}</Text>
                      </Stack>
                      <Stack gap={2} align="center">
                        <Text size="xs" c="dimmed">Declared Total</Text>
                        <Text fw={700}>{formatCurrency(Number(cashupsData.totals.total_declared))}</Text>
                      </Stack>
                      <Stack gap={2} align="center">
                        <Text size="xs" c="dimmed">Total Variance</Text>
                        <Badge
                          size="lg"
                          color={Number(cashupsData.totals.total_variance) === 0 ? 'green' : 'red'}
                          variant="light"
                        >
                          {formatCurrency(Number(cashupsData.totals.total_variance))}
                        </Badge>
                      </Stack>
                    </Group>
                  </>
                )}
              </>
            ) : (
              <Text c="dimmed" size="sm">
                {isClosed
                  ? 'No cash-ups submitted yet. Go to System Sales tab to cash-up per pump.'
                  : 'Cash-up available after closing the shift.'}
              </Text>
            )}
          </Paper>
        </Tabs.Panel>

        {/* ── Summary Tab ── */}
        <Tabs.Panel value="summary">
          <Paper p="md" withBorder radius="md">
            {isClosed || shift.status === 'reconciled' ? (
              <Stack gap="md">
                <Text fw={600} size="lg">Shift Reconciliation Summary</Text>
                <Text size="sm" c="dimmed">
                  View System Sales and Cash-Up tabs for detailed breakdowns.
                </Text>

                {cashupsData?.totals && (
                  <Table withTableBorder>
                    <Table.Tbody>
                      <Table.Tr>
                        <Table.Td fw={600}>Total System Sales</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(cashupsData.totals.total_pts))}</Table.Td>
                      </Table.Tr>
                      <Table.Tr>
                        <Table.Td fw={600}>Total Cash</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(cashupsData.totals.total_cash))}</Table.Td>
                      </Table.Tr>
                      <Table.Tr>
                        <Table.Td fw={600}>Total Card</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(cashupsData.totals.total_card))}</Table.Td>
                      </Table.Tr>
                      <Table.Tr>
                        <Table.Td fw={600}>Total Mobile</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(cashupsData.totals.total_mobile))}</Table.Td>
                      </Table.Tr>
                      <Table.Tr>
                        <Table.Td fw={600}>Total Debtor</Table.Td>
                        <Table.Td ta="right">{formatCurrency(Number(cashupsData.totals.total_debtor))}</Table.Td>
                      </Table.Tr>
                      <Table.Tr>
                        <Table.Td fw={700}>Declared Total</Table.Td>
                        <Table.Td ta="right" fw={700}>{formatCurrency(Number(cashupsData.totals.total_declared))}</Table.Td>
                      </Table.Tr>
                      <Table.Tr>
                        <Table.Td fw={700} c={Number(cashupsData.totals.total_variance) === 0 ? 'green' : 'red'}>
                          Variance
                        </Table.Td>
                        <Table.Td ta="right" fw={700} c={Number(cashupsData.totals.total_variance) === 0 ? 'green' : 'red'}>
                          {formatCurrency(Number(cashupsData.totals.total_variance))}
                        </Table.Td>
                      </Table.Tr>
                    </Table.Tbody>
                  </Table>
                )}
              </Stack>
            ) : (
              <Text c="dimmed" size="sm">
                Summary available after shift is closed and cash-ups are submitted.
              </Text>
            )}
          </Paper>
        </Tabs.Panel>
      </Tabs>

      {/* ── Assign Attendants Modal ── */}
      <AssignAttendantsModal
        opened={assignOpen}
        onClose={() => setAssignOpen(false)}
        attendants={allAttendants ?? []}
        isLoading={assignMut.isPending}
        onSubmit={async (assignments) => {
          try {
            await assignMut.mutateAsync({ shiftId, assignments });
            notifications.show({ color: 'green', title: 'Assigned', message: `${assignments.length} attendant(s) assigned.` });
            setAssignOpen(false);
          } catch (e) {
            notifications.show({ color: 'red', title: 'Failed', message: getErrorMessage(e) });
          }
        }}
      />

      {/* ── Cash-Up Modal ── */}
      <CashUpModal
        opened={cashupOpen}
        onClose={() => { setCashupOpen(false); setCashupPumpId(null); }}
        pumpId={cashupPumpId}
        attendants={attendants ?? []}
        debtors={debtorOptions}
        ptsTransactions={ptsSalesData?.transactions ?? []}
        isLoading={cashupMut.isPending}
        onSubmit={async (values: CashUpValues) => {
          try {
            const res = await cashupMut.mutateAsync({ shiftId, data: values });
            const status = res.summary.status;
            notifications.show({
              color: status === 'matched' ? 'green' : status === 'over' ? 'blue' : 'red',
              title: 'Cash-Up Submitted',
              message: `Declared: ${formatCurrency(res.summary.declared_total)} | PTS: ${formatCurrency(res.summary.pts_total)} | Variance: ${formatCurrency(res.summary.variance)}`,
            });
            setCashupOpen(false);
            setCashupPumpId(null);
          } catch (e) {
            notifications.show({ color: 'red', title: 'Failed', message: getErrorMessage(e) });
          }
        }}
      />

      {/* ── Shift Cash-Up Modal (opens after shift close) ── */}
      <ShiftCashUpModal
        opened={shiftCashupOpen}
        onClose={() => setShiftCashupOpen(false)}
        onSubmit={handleShiftCashUpSubmit}
        onSaveDraft={handleShiftCashUpDraft}
        shift={shift ?? null}
        transactions={ptsSalesData?.transactions ?? []}
        pumpTotals={ptsSalesData?.pump_totals ?? []}
      />

      {/* ── Attendant Balancing Modal (opens after draft saved) ── */}
      <AttendantBalancingModal
        opened={attendantBalancingOpen}
        onClose={() => setAttendantBalancingOpen(false)}
        onSubmit={handleAttendantBalancingSubmit}
        transactions={ptsSalesData?.transactions ?? []}
        attendants={attendants ?? []}
      />
    </Screen>
  );
}
