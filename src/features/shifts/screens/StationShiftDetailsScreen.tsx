import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useShiftOpeners} from '../model/useShiftOpeners';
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
  return `${stationCurrency.symbol} ${v.toFixed(2)}`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

export function StationShiftDetailsScreen() {
  useUiLanguage();
  const {can,session}=useAccess();
  const {stationName,stationId}=useStationConfig();
  const { id } = useParams<{ id: string }>();
  const shiftId = id ?? '';

  const { data: shiftData, isLoading: loadingShift } = useStationShift(shiftId);
  const sales=useShiftPtsSales(shiftData?.shift?.id,shiftData?.shift?.status==='open'&&shiftData.shift.station_id===stationId?shiftData.shift.start_datetime:undefined);
  const openedBy=useShiftOpeners(shiftData?.shift?[shiftData.shift]:[]);
  const ptsSalesData=sales.data;
  const cashups = useShiftCashups(shiftId);
  const cashupsData = cashups.data;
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
      title: uiText('ui.Cash_Up_Recorded'),
      message: `Net cash: ${stationCurrency.symbol} ${values.net_cash.toFixed(2)}`,
    });
    setShiftCashupOpen(false);
  };

  const handleShiftCashUpDraft = async (values: ShiftCashUpSubmitValues) => {
    console.info('[ShiftCashUp] Draft saved:', values);
    notifications.show({
      color: 'blue',
      title: uiText('shiftCashup.draftSaved'),
      message: uiText('ui.You_can_now_balance_individual_attendants'),
    });
    setShiftCashupOpen(false);
    setAttendantBalancingOpen(true);
  };

  const handleAttendantBalancingSubmit = async (values: AttendantBalancingSubmitValues) => {
    console.info('[AttendantBalancing] Submitted:', values);
    notifications.show({
      color: 'green',
      title: uiText('ui.Attendant_Balances_Confirmed'),
      message: `${values.attendants.length} attendant(s) balanced. Variance: ${stationCurrency.symbol} ${values.grand_variance.toFixed(2)}`,
    });
    setAttendantBalancingOpen(false);
  };

  if (loadingShift) {
    return (
      <Screen title={uiText('reports.shiftSummary.shiftDetails')}>
        <Center h={300}><Loader size="lg" /></Center>
      </Screen>
    );
  }

  if (!shift) {
    return (
      <Screen title={uiText('reports.shiftSummary.shiftDetails')}>
        <Text c="dimmed">{uiText('ui.Shift_not_found')}</Text>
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
    <ShiftDialog openedBy={openedBy(shift)} accounts={debtorOptions.map(d=>d.label)} key={item.id+String(!!receipt)} item={item} report={report} sales={complete}
      station={(stationId===shift.station_id&&stationName)||session.data?.stations.find(s=>s.id===shift.station_id)?.name||shift.station_id}
      onDetails={()=>setDetailed(true)}/>
  </>;
  return (
    <Screen
      title={uiText('reports.shiftSummary.shiftDetails')}
      actions={
        <Group gap="sm">
          {item&&<Button onClick={()=>setDetailed(false)}>{uiText('ui.Shift_Reconciliation')}</Button>}
          {isOpen && (
            <>
              <Button
                color="orange"
                variant="light"
                disabled={!can('shifts.close')} onClick={()=>setEnding(true)}
              >{uiText('shifts.endShift')}</Button>
            </>
          )}
        </Group>
      }
    >
      {ending&&<EndShift id={shiftId} onClose={()=>setEnding(false)}/>}
      {sales.isError ? <Group role="alert"><Text c="red">{ptsSalesData?uiText('ui.Sales_refresh_failed_Showing_the_last_available_figures'):uiText('ui.Unable_to_load_pump_transactions_for_this_shift')}</Text><Button variant="light" loading={sales.isFetching} onClick={()=>sales.refetch()}>{uiText('ui.Retry_sales')}</Button></Group>
        : sales.isLoading ? <Text role="status">{uiText('ui.Loading_pump_transactions')}</Text>
        : ptsSalesData?.stored ? <Text size="sm" c="teal">{uiText('ui.Showing_saved_transactions_for_this_shift')}</Text> : ptsSalesData?.liveReport && <Text size="sm" c="teal">{transactions?.length?uiText('ui.Showing_live_pump_report'):uiText('ui.No_pump_sales_reported')}{' ' + uiText('ui.since_shift_opening_at') + ' '}{new Date(shift.start_datetime).toLocaleString('en-GB')}.</Text>}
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
            <Text fw={700} mb="xs">{uiText('ui.Fuel_reconciliation')}</Text>
            <Group gap="xl">
              <Text size="sm">{uiText('ui.System_volume') + ' '}{number(count===0?0:report.system)} L</Text>
              {isOpen ? <Text size="sm" c="dimmed">{uiText('ui.Metered_volume_and_variance_are_calculated_at_closing')}</Text> : <>
              <Text size="sm">{uiText('ui.Metered_volume') + ' '}{number(report.metered)} L</Text>
              <Text size="sm" fw={700}>{uiText('ui.Meter_variance_2') + ' '}{number(report.variance)} L</Text></>}
            </Group>
            <Divider my="sm"/>
            <Text size="sm">{isOpen?uiText('ui.Closing_readings_are_captured_at_End_Shift'):history.isError?uiText('ui.Unable_to_load_handover_readings'):receipt?'Reconciled by '+receipt.by:item?uiText('ui.Continue_in_Shift_Reconciliation_to_complete_cash_up_and_approva'):uiText('ui.No_recorded_handover_available_for_this_account')}</Text>
            {snap&&!complete&&<Text size="sm">{uiText('ui.Waiting_for_the_complete_system_transaction_list')}</Text>}
          </Paper>
        </Tabs.Panel>
        <Readings item={item} report={report}/>
        {item&&!receipt?<>
          {['cashup','approval'].map(key=><Tabs.Panel key={key} value={key}>
            <Button onClick={()=>setDetailed(false)}>{uiText('ui.Continue_guided_reconciliation')}</Button>
          </Tabs.Panel>)}
        </>:
        <Tabs.Panel value="approval">
          {!can('shifts.reconcile')?<Text>{uiText('ui.Reconciliation_permission_required')}</Text>:isOpen?<Text>{uiText('ui.End_the_shift_before_approval')}</Text>:
          history.isLoading?<Loader/>:history.isError&&!perPump?<Text>{uiText('ui.Unable_to_load_handover') + ' '}<Button onClick={()=>history.refetch()}>{uiText('common.retry')}</Button></Text>:
          item?<Paper withBorder radius="md" p="md">
            <Text fw={700}>{uiText('ui.Reconciliation_approval') + ' '}{stationCurrency.symbol}{number(item.snapshot.total)}</Text>
            {receipt?<Text>{uiText('ui.Reconciled_by') + ' '}{receipt.by}{' ' + uiText('ui.Variance_2') + ' '}{stationCurrency.symbol}{number(receipt.variance)} {receipt.notes}</Text>:null}
          </Paper>:<Text>{uiText('ui.No_handover_available_Check_per_pump_cash_ups_in_System_Sales')}</Text>}
        </Tabs.Panel>}
        {/* Attendants */}
        <Tabs.Panel value="attendants">
          <Paper p="md" withBorder radius="md">
            {people.length === 0 ? (
              <Text c="dimmed" size="sm">
                {sales.isError?uiText('ui.Sales_unavailable_2'):sales.isLoading?uiText('ui.Loading_sales_2'):uiText('ui.Attendants_appear_automatically_after_their_first_recorded_sale')}
              </Text>
            ) : (
              <>
              <GridActions title={uiText('ui.Station_Shift_Details_Attendant_sales')}/>
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{uiText('common.pump')}</Table.Th>
                    <Table.Th>{uiText('settings.attendantsPanel.colAttendant')}</Table.Th>
                    <Table.Th>{uiText('nav.transactions')}</Table.Th><Table.Th>{uiText('common.litres')}</Table.Th><Table.Th>{uiText('dashboard.sales')}</Table.Th>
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
                  <Badge color="green" variant="light" mb="sm" size="lg">{uiText('ui.Live_from_PTS_auto_refreshes')}</Badge>
                )}
                <Text fw={600} mb="sm">{uiText('ui.Totals_per_Pump')}</Text>
                <>
                <GridActions title={uiText('ui.Station_Shift_Details_Pump_totals')}/>
                <Table striped mb="md">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{uiText('common.pump')}</Table.Th>
                      <Table.Th ta="right">{uiText('nav.transactions')}</Table.Th>
                      <Table.Th ta="right">{uiText('reports.pumpTotals.volumeL')}</Table.Th>
                      <Table.Th ta="right">{uiText('common.amount')}</Table.Th>
                      {perPump && <Table.Th ta="center">{uiText('ui.Cash_Up')}</Table.Th>}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {ptsSalesData.pump_totals.map((p) => (
                      <Table.Tr key={p.pump}>
                        <Table.Td><Badge variant="light">{uiText('common.pump') + ' '}{p.pump}</Badge></Table.Td>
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
                            >{uiText('ui.Cash_Up')}</Button>
                          </Table.Td>
                        )}
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table></>

                <Divider my="md" />
                <Text fw={600} mb="sm">{uiText('debtors.transactions.detailTitle')}</Text>
                <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                  <>
                  <GridActions title={uiText('ui.Station_Shift_Details_Transactions')}/>
                  <Table striped highlightOnHover>
                    <Table.Thead style={{ position: 'sticky', top: 0, background: 'var(--mantine-color-body)' }}>
                      <Table.Tr>
                        <Table.Th>{uiText('common.time')}</Table.Th>
                        <Table.Th>{uiText('common.pump')}</Table.Th>
                        <Table.Th>{uiText('reports.pumpTotals.nozzle')}</Table.Th>
                        <Table.Th>{uiText('common.fuel')}</Table.Th>
                        <Table.Th ta="right">{uiText('reports.pumpTotals.volumeL')}</Table.Th>
                        <Table.Th ta="right">{uiText('common.price')}</Table.Th>
                        <Table.Th ta="right">{uiText('common.amount')}</Table.Th>
                        <Table.Th>{uiText('shifts.tag')}</Table.Th>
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
                {sales.isLoading?uiText('debtors.transactions.loading'):sales.isError?uiText('ui.Sales_unavailable_Retry_above'):count===0?uiText('ui.No_transactions_recorded_for_this_shift'):uiText('ui.Pump_totals_unavailable')}
              </Text>
            )}
          </Paper>
        </Tabs.Panel>

        {/* ── Cash-Up Tab ── */}
        {(!item||receipt)&&<Tabs.Panel value="cashup">
          <Paper p="md" withBorder radius="md">
            {receipt&&<Text>{uiText('common.cash') + ' '}{stationCurrency.symbol}{number(receipt.cash)}{' ' + uiText('ui.Card') + ' '}{stationCurrency.symbol}{number(receipt.card)}{' ' + uiText('ui.Mobile_2') + ' '}{stationCurrency.symbol}{number(receipt.mobile)}{' ' + uiText('ui.Account_2') + ' '}{stationCurrency.symbol}{number(receipt.account)}{' ' + uiText('ui.Variance_2') + ' '}{stationCurrency.symbol}{number(receipt.variance)}</Text>}
            {!receipt&&<>
            {cashups.isError ? <Group role="alert"><Text c="red">{uiText('ui.The_station_could_not_load_cash_ups_for_this_shift')}</Text>
              <Button variant="light" loading={cashups.isFetching} onClick={()=>cashups.refetch()}>{uiText('ui.Retry_cash_ups')}</Button></Group>
              : cashups.isLoading ? <Text>{uiText('ui.Loading_cash_ups')}</Text> : (cashupsData?.cashups ?? []).length > 0 ? (
              <>
                <>
                <GridActions title={uiText('ui.Station_Shift_Details_Attendant_reconciliation')}/>
                <Table striped>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{uiText('common.pump')}</Table.Th>
                      <Table.Th>{uiText('settings.attendantsPanel.colAttendant')}</Table.Th>
                      <Table.Th ta="right">{uiText('shifts.attendantBalancing.systemTotal')}</Table.Th>
                      <Table.Th ta="right">{uiText('common.cash')}</Table.Th>
                      <Table.Th ta="right">{uiText('shifts.cashUpModal.card')}</Table.Th>
                      <Table.Th ta="right">{uiText('ui.Mobile')}</Table.Th>
                      <Table.Th ta="right">{uiText('debtors.transactions.colDebtor')}</Table.Th>
                      <Table.Th ta="right">{uiText('shifts.variancePanel.declared')}</Table.Th>
                      <Table.Th ta="right">{uiText('dashboard.variance')}</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {cashupsData!.cashups.map((c) => (
                      <Table.Tr key={c.id??c.pump_id}>
                        <Table.Td><Badge variant="light">{uiText('common.pump') + ' '}{c.pump_id}</Badge></Table.Td>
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
                        <Text size="xs" c="dimmed">{uiText('shifts.attendantBalancing.systemTotal')}</Text>
                        <Text fw={700}>{formatCurrency(Number(cashupsData.totals.total_pts))}</Text>
                      </Stack>
                      <Stack gap={2} align="center">
                        <Text size="xs" c="dimmed">{uiText('shifts.closeDeclaration.declaredTotal')}</Text>
                        <Text fw={700}>{formatCurrency(Number(cashupsData.totals.total_declared))}</Text>
                      </Stack>
                      <Stack gap={2} align="center">
                        <Text size="xs" c="dimmed">{uiText('ui.Total_Variance')}</Text>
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
                {managed?uiText('ui.Enter_cash_card_mobile_and_account_amounts_in_Approval'):isClosed
                  ? uiText('ui.No_cash_ups_submitted_yet_Go_to_System_Sales_tab_to_cash_up_per')
                  : uiText('ui.Cash_up_available_after_closing_the_shift')}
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
              title: uiText('shiftCashup.submitted'),
              message: `Declared: ${formatCurrency(res.summary.declared_total)} | PTS: ${formatCurrency(res.summary.pts_total)} | Variance: ${formatCurrency(res.summary.variance)}`,
            });
            setCashupOpen(false);
            setCashupPumpId(null);
          } catch (e) {
            notifications.show({ color: 'red', title: uiText('debtors.failed'), message: getErrorMessage(e) });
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
