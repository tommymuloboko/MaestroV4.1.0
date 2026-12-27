import {groupSales} from '../model/cashSheet';
import {saleTeam} from '../model/saleAttendants';
import {ApiError} from '@/lib/api/errors';
import {ShiftDialog} from '../components/ShiftDialog';
import {StationShiftsScreen} from './ShiftManagement';
import {ShiftHeader,Readings,number} from '../components/Reconciliation';
import {reconcilePumps} from '../model/reconciliation';
import {useStationConfig} from '@/hooks/useStationConfig';
import { GridActions } from '@/components/common/GridActions';
import { useAccess } from '@/features/access/useAccess';
/**
 * StationShiftDetailsScreen — view a shift's full details,
 * summarize attendant sales, do per-pump cash-ups, and view summary.
 */

import { useState } from 'react';
import {
  Paper, Group, Text, Badge, Button, Stack, Table, Tabs, Loader, Center,
  Divider,
} from '@mantine/core';
import { EndShift,useHandovers } from '../components/Handover';
import { useParams } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import {
  useStationShift,
  useShiftPtsSales,
  useShiftCashups,
  useSubmitCashup,

} from '../api/stationShifts.hooks';
import { useDebtors } from '@/features/debtors/api/debtors.hooks';
import { CashUpModal, type CashUpValues } from '../components/CashUpModal';
import { ShiftCashUpModal, type ShiftCashUpSubmitValues } from '../components/ShiftCashUpModal';
import { AttendantBalancingModal, type AttendantBalancingSubmitValues } from '../components/AttendantBalancingModal';

function formatCurrency(v: number): string {
  return `K ${v.toFixed(2)}`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

export function StationShiftDetailsScreen() {
  const {can,session}=useAccess();
  const {stationName,stationId}=useStationConfig();
  const { id } = useParams<{ id: string }>();
  const shiftId = id ?? '';

  const { data: shiftData, isLoading: loadingShift } = useStationShift(shiftId);
  const sales=useShiftPtsSales(shiftData?.shift?.id,shiftData?.shift?.status==='open'&&shiftData.shift.station_id===stationId?shiftData.shift.start_datetime:undefined);
  const ptsSalesData=sales.data;
  const { data: cashupsData } = useShiftCashups(shiftId);
  const { data: allDebtors } = useDebtors();

  const cashupMut = useSubmitCashup();
  const [detailed,setDetailed]=useState(false);
  const [ending,setEnding]=useState(false);

  const [cashupOpen, setCashupOpen] = useState(false);
  const [cashupPumpId, setCashupPumpId] = useState<number | null>(null);
  const [shiftCashupOpen, setShiftCashupOpen] = useState(false);
  const [attendantBalancingOpen, setAttendantBalancingOpen] = useState(false);

  const shift = shiftData?.shift;
  const isOpen = shift?.status === 'open';
  const isClosed = shift?.status === 'closed';
  const history=useHandovers(!isOpen&&!!shift&&can('shifts.reconcile'));
  const managed=history.data?.items.some(item=>item.id===shiftId);
  const perPump=isClosed&&(history.isSuccess||ApiError.isNotFound(history.error))&&!managed;

  const debtorOptions = (allDebtors ?? []).map((d) => ({
    value: d.id,
    label: `${d.accountNumber} — ${d.companyName}`,
  }));

  const openCashupForPump = (pumpId: number) => {
    setCashupPumpId(pumpId);
    setCashupOpen(true);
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

  if (loadingShift) {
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

  const item=can('shifts.reconcile')?history.data?.items.find(row=>row.id===shiftId):undefined;
  const snap=item?.snapshot;
  const transactions=ptsSalesData?.transactions;
  const attendants=saleTeam(transactions??[],shiftId);
  const people=groupSales(transactions??[],[]);
  const complete=snap&&transactions?.length!==snap.transactions?undefined:transactions;
  const report=reconcilePumps(snap?.pumps??[],complete,attendants);
  const total=snap?.total??report.amount??(transactions?.length===0?0:undefined);
  const count=snap?.transactions??transactions?.length;
  const receipt=item?.reconciliation;
  if(item&&!detailed)return <>
    <StationShiftsScreen/>
    <ShiftDialog accounts={debtorOptions.map(d=>d.label)} key={item.id+String(!!receipt)} item={item} report={report} sales={complete}
      station={(stationId===shift.station_id&&stationName)||session.data?.stations.find(s=>s.id===shift.station_id)?.name||shift.station_id}
      onDetails={()=>setDetailed(true)}/>
  </>;
  return (
    <Screen
      title="Shift Details"
      actions={
        <Group gap="sm">
          {item&&<Button onClick={()=>setDetailed(false)}>Shift Reconciliation</Button>}
          {isOpen && (
            <>
              <Button
                color="orange"
                variant="light"
                disabled={!can('shifts.close')} onClick={()=>setEnding(true)}
              >
                End Shift
              </Button>
            </>
          )}
        </Group>
      }
    >
      {ending&&<EndShift id={shiftId} onClose={()=>setEnding(false)}/>}
      {sales.isError ? <Group role="alert"><Text c="red">{ptsSalesData?'Sales refresh failed. Showing the last available figures.':'Unable to load pump transactions for this shift.'}</Text><Button variant="light" loading={sales.isFetching} onClick={()=>sales.refetch()}>Retry sales</Button></Group>
        : sales.isLoading ? <Text role="status">Loading pump transactions...</Text>
        : ptsSalesData?.stored ? <Text size="sm" c="teal">Showing saved transactions for this shift.</Text> : ptsSalesData?.liveReport && <Text size="sm" c="teal">Showing live pump report since shift opening.</Text>}
      <ShiftHeader shift={shift} station={(stationId===shift.station_id&&stationName)||session.data?.stations.find(s=>s.id===shift.station_id)?.name||shift.station_id}
        item={item} report={report} count={count} total={total}/>
      <Tabs key={shiftId} defaultValue="overview" color="pink" keepMounted={false}>
        <Tabs.List mb="sm">
          {Object.entries({overview:'Overview',attendants:'Attendants',pumps:'Pump Readings',tanks:'Tank Readings',
            'pts-sales':'System Sales',cashup:'Cash-Up',approval:'Approval'}).map(([key,label])=>
            <Tabs.Tab key={key} value={key} px="sm">{label}</Tabs.Tab>)}
        </Tabs.List>
        <Tabs.Panel value="overview">
          <Paper withBorder p="md" radius="md">
            <Text fw={700} mb="xs">Fuel reconciliation</Text>
            <Group gap="xl">
              <Text size="sm">System volume · {number(count===0?0:report.system)} L</Text>
              {isOpen ? <Text size="sm" c="dimmed">Metered volume and variance are calculated at closing.</Text> : <>
              <Text size="sm">Metered volume · {number(report.metered)} L</Text>
              <Text size="sm" fw={700}>Meter variance · {number(report.variance)} L</Text></>}
            </Group>
            <Divider my="sm"/>
            <Text size="sm">{isOpen?'Closing readings are captured at End Shift.':history.isError?'Unable to load handover readings.':receipt?'Reconciled by '+receipt.by:item?'Continue in Shift Reconciliation to complete cash-up and approval.':'No recorded handover available for this account.'}</Text>
            {snap&&!complete&&<Text size="sm">Waiting for the complete system transaction list.</Text>}
          </Paper>
        </Tabs.Panel>
        <Readings item={item} report={report}/>
        {item&&!receipt?<>
          {['cashup','approval'].map(key=><Tabs.Panel key={key} value={key}>
            <Button onClick={()=>setDetailed(false)}>Continue guided reconciliation</Button>
          </Tabs.Panel>)}
        </>:
        <Tabs.Panel value="approval">
          {!can('shifts.reconcile')?<Text>Reconciliation permission required.</Text>:isOpen?<Text>End the shift before approval.</Text>:
          history.isLoading?<Loader/>:history.isError&&!perPump?<Text>Unable to load handover. <Button onClick={()=>history.refetch()}>Retry</Button></Text>:
          item?<Paper withBorder radius="md" p="md">
            <Text fw={700}>Reconciliation approval · K{number(item.snapshot.total)}</Text>
            {receipt?<Text>Reconciled by {receipt.by} · Variance K{number(receipt.variance)} {receipt.notes}</Text>:null}
          </Paper>:<Text>No handover available. Check per-pump cash-ups in System Sales.</Text>}
        </Tabs.Panel>}
        {/* Attendants */}
        <Tabs.Panel value="attendants">
          <Paper p="md" withBorder radius="md">
            {people.length === 0 ? (
              <Text c="dimmed" size="sm">
                {sales.isError?'Sales unavailable.':sales.isLoading?'Loading sales...':'Attendants appear automatically after their first recorded sale.'}
              </Text>
            ) : (
              <>
              <GridActions title="Station Shift Details - Attendant sales"/>
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Pump</Table.Th>
                    <Table.Th>Attendant</Table.Th>
                    <Table.Th>Transactions</Table.Th><Table.Th>Litres</Table.Th><Table.Th>Sales</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {people.map((a) => (
                    <Table.Tr key={a.id}>
                      <Table.Td><Badge variant="light">{[...a.pumps].join(', ')}</Badge></Table.Td>
                      <Table.Td fw={600}>{a.name}</Table.Td>
                      <Table.Td>{a.count}</Table.Td><Table.Td>{number(a.volume)}</Table.Td><Table.Td>{formatCurrency(a.sales)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table></>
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
                <>
                <GridActions title="Station Shift Details - Pump totals"/>
                <Table striped mb="md">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Pump</Table.Th>
                      <Table.Th ta="right">Transactions</Table.Th>
                      <Table.Th ta="right">Volume (L)</Table.Th>
                      <Table.Th ta="right">Amount</Table.Th>
                      {perPump && <Table.Th ta="center">Cash-Up</Table.Th>}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {ptsSalesData.pump_totals.map((p) => (
                      <Table.Tr key={p.pump}>
                        <Table.Td><Badge variant="light">Pump {p.pump}</Badge></Table.Td>
                        <Table.Td ta="right">{p.txn_count}</Table.Td>
                        <Table.Td ta="right">{Number(p.total_volume).toFixed(2)} L</Table.Td>
                        <Table.Td ta="right" fw={600}>{formatCurrency(Number(p.total_amount))}</Table.Td>
                        {perPump && (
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
                </Table></>

                <Divider my="md" />
                <Text fw={600} mb="sm">Transaction Details</Text>
                <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                  <>
                  <GridActions title="Station Shift Details - Transactions"/>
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
                        const fuel = txn.FuelGradeName ?? txn.fuel_grade ?? '-';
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
                  </Table></>
                </div>
              </>
            ) : (
              <Text c="dimmed" size="sm">
                {sales.isLoading?'Loading transactions...':sales.isError?'Sales unavailable. Retry above.':count===0?'No transactions recorded for this shift.':'Pump totals unavailable.'}
              </Text>
            )}
          </Paper>
        </Tabs.Panel>

        {/* ── Cash-Up Tab ── */}
        {(!item||receipt)&&<Tabs.Panel value="cashup">
          <Paper p="md" withBorder radius="md">
            {receipt&&<Text>Cash K{number(receipt.cash)} · Card K{number(receipt.card)} · Mobile K{number(receipt.mobile)} · Account K{number(receipt.account)} · Variance K{number(receipt.variance)}</Text>}
            {!receipt&&<>
            {(cashupsData?.cashups ?? []).length > 0 ? (
              <>
                <>
                <GridActions title="Station Shift Details - Attendant reconciliation"/>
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
                </Table></>

                {!managed&&cashupsData?.totals && (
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
                {managed?'Enter cash, card, mobile and account amounts in Approval.':isClosed
                  ? 'No cash-ups submitted yet. Go to System Sales tab to cash-up per pump.'
                  : 'Cash-up available after closing the shift.'}
              </Text>
            )}
            </>}
          </Paper>
        </Tabs.Panel>}
      </Tabs>


      {/* ── Cash-Up Modal ── */}
      <CashUpModal
        opened={cashupOpen}
        onClose={() => { setCashupOpen(false); setCashupPumpId(null); }}
        pumpId={cashupPumpId}
        attendants={attendants}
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
        attendants={attendants}
      />
    </Screen>
  );
}
