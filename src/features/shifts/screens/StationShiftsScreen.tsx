import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useAccess } from '@/features/access/useAccess';
/**
 * StationShiftsScreen - manage station-level shifts.
 *
 * Lifecycle:  Open → Assign Attendants → Close → Cash-up → Summary
 * Uses the /api/shifts backend endpoints.
 */

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Badge, Loader, Center, Group } from '@mantine/core';
import './stationShifts.css';
import { IconPlus, IconPlayerPlay } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import type { CsvColumnDef } from '@/components/common/DataTable';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import { useStationShifts, useOpenShift } from '../api/stationShifts.hooks';
import type { StationShiftDto } from '../api/stationShifts.api';
import { useNavigate } from 'react-router-dom';
import { paths } from '@/routes/paths';
import { ShiftCashUpModal } from '../components/ShiftCashUpModal';
import { AttendantBalancingModal, type AttendantBalancingSubmitValues } from '../components/AttendantBalancingModal';

function formatDateTime(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-ZM', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function statusBadge(status: string) {
  const map: Record<string, { label: string; color: string }> = {
    open: { label: 'OPEN', color: 'blue' },
    closed: { label: 'CLOSED', color: 'orange' },
    reconciled: { label: 'RECONCILED', color: 'green' },
  };
  const m = map[status] ?? { label: status.toUpperCase(), color: 'gray' };
  return <Badge color={m.color} variant="light">{m.label}</Badge>;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

// ── Mock PTS data for demo ──────────────────────────────────────
const MOCK_SHIFT: StationShiftDto = {
  id: 'demo-shift-001',
  company_id: 'demo-co',
  station_id: 'demo-st',
  start_datetime: new Date(Date.now() - 8 * 3600_000).toISOString(),
  end_datetime: new Date().toISOString(),
  status: 'closed',
  created_by: null,
  created_at: new Date(Date.now() - 8 * 3600_000).toISOString(),
};

const MOCK_TRANSACTIONS = [
  { Pump: 1, Nozzle: 1, Transaction: 101, FuelGradeName: 'Diesel', Volume: 45.2, Amount: 3616.0,  Price: 80.0, DateTime: new Date(Date.now() - 7 * 3600_000).toISOString(), Tag: 'RFID-001' },
  { Pump: 1, Nozzle: 1, Transaction: 102, FuelGradeName: 'Diesel', Volume: 30.0, Amount: 2400.0,  Price: 80.0, DateTime: new Date(Date.now() - 6 * 3600_000).toISOString(), Tag: 'RFID-001' },
  { Pump: 2, Nozzle: 2, Transaction: 103, FuelGradeName: 'Petrol', Volume: 25.5, Amount: 2167.5,  Price: 85.0, DateTime: new Date(Date.now() - 5 * 3600_000).toISOString(), Tag: 'RFID-002', attendant_name: 'James Banda' },
  { Pump: 2, Nozzle: 2, Transaction: 104, FuelGradeName: 'Petrol', Volume: 40.0, Amount: 3400.0,  Price: 85.0, DateTime: new Date(Date.now() - 4 * 3600_000).toISOString(), Tag: 'RFID-002', attendant_name: 'James Banda' },
  { Pump: 3, Nozzle: 3, Transaction: 105, FuelGradeName: 'Diesel', Volume: 60.0, Amount: 4800.0,  Price: 80.0, DateTime: new Date(Date.now() - 3 * 3600_000).toISOString(), Tag: undefined },
  { Pump: 1, Nozzle: 1, Transaction: 106, FuelGradeName: 'Diesel', Volume: 20.0, Amount: 1600.0,  Price: 80.0, DateTime: new Date(Date.now() - 2 * 3600_000).toISOString(), Tag: 'RFID-001' },
  { Pump: 2, Nozzle: 2, Transaction: 107, FuelGradeName: 'Petrol', Volume: 15.0, Amount: 1275.0,  Price: 85.0, DateTime: new Date(Date.now() - 1 * 3600_000).toISOString(), Tag: 'RFID-003', attendant_name: 'Mary Phiri' },
];

const MOCK_PUMP_TOTALS = [
  { pump: 1, txn_count: 3, total_volume: 95.2,  total_amount: 7616.0 },
  { pump: 2, txn_count: 3, total_volume: 80.5,  total_amount: 6842.5 },
  { pump: 3, txn_count: 1, total_volume: 60.0,  total_amount: 4800.0 },
];

export function StationShiftsScreen() {
  useUiLanguage();
  const {can}=useAccess();
  const user = getStoredUser();
  const stationId = user?.stationId || getStoredStationId() || '';
  const companyId = user?.companyId || '';

  const { data: shifts, isLoading } = useStationShifts({ station_id: stationId });
  const tableArea = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState(1);
  const [firstRow, setFirstRow] = useState(0);
  const count = shifts?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const page = Math.min(totalPages, Math.floor(firstRow / pageSize) + 1);

  useLayoutEffect(() => {
    const area = tableArea.current;
    const body = area?.querySelector('tbody');
    if (!area || !body) return;

    const fitRows = () => {
      const main = area.closest('main');
      const padding = main ? parseFloat(getComputedStyle(main).paddingBottom) : 0;
      const available = window.innerHeight - body.getBoundingClientRect().top - window.scrollY - padding - 2;
      const rowHeight = body.rows[0]?.getBoundingClientRect().height;
      if (!rowHeight) return;
      const pagerHeight = count * rowHeight > available ? 48 : 0;
      setPageSize(Math.max(1, Math.floor((available - pagerHeight) / rowHeight)));
    };

    fitRows();
    const observer = new ResizeObserver(fitRows);
    observer.observe(area);
    observer.observe(body);
    window.addEventListener('resize', fitRows);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fitRows);
    };
  }, [count, isLoading]);
  const openShiftMut = useOpenShift();

  const navigate = useNavigate();

  // Demo mode state
  const [demoShiftCashupOpen, setDemoShiftCashupOpen] = useState(false);
  const [demoBalancingOpen, setDemoBalancingOpen] = useState(false);

  const handleDemoDraft = async () => {
    notifications.show({ color: 'blue', title: uiText('ui.Draft_Saved_Demo'), message: uiText('ui.Opening_attendant_balancing') });
    setDemoShiftCashupOpen(false);
    setDemoBalancingOpen(true);
  };

  const handleDemoSubmitCashup = async () => {
    notifications.show({ color: 'green', title: uiText('ui.Cash_Up_Submitted_Demo'), message: uiText('ui.This_was_a_demo_nothing_was_saved') });
    setDemoShiftCashupOpen(false);
  };

  const handleDemoBalancingSubmit = async (values: AttendantBalancingSubmitValues) => {
    notifications.show({
      color: 'green',
      title: uiText('ui.Balances_Confirmed_Demo'),
      message: `${values.attendants.length} attendants balanced. Variance: ${stationCurrency.symbol} ${values.grand_variance.toFixed(2)}`,
    });
    setDemoBalancingOpen(false);
  };

  const handleOpenShift = async () => {
    if (!companyId || !stationId) {
      notifications.show({ color: 'red', title: uiText('manageShifts.missingContext'), message: uiText('manageShifts.missingContextMsg') });
      return;
    }
    try {
      await openShiftMut.mutateAsync({ company_id: companyId, station_id: stationId });
      notifications.show({ color: 'green', title: uiText('stationShifts.shiftOpened'), message: uiText('stationShifts.shiftOpenedMsg') });
    } catch (e) {
      notifications.show({ color: 'red', title: uiText('debtors.failed'), message: getErrorMessage(e) });
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'start',
        header: 'Started',
        render: (s: StationShiftDto) => formatDateTime(s.start_datetime),
      },
      {
        key: 'end',
        header: 'Ended',
        render: (s: StationShiftDto) => formatDateTime(s.end_datetime),
      },
      {
        key: 'status',
        header: 'Status',
        render: (s: StationShiftDto) => statusBadge(s.status),
      },
      {
        key: 'actions',
        header: '',
        render: (s: StationShiftDto) => (
          <Group gap="xs" justify="flex-end">
            {s.status === 'open' && can('shifts.close') && (
              <Button
                size="xs"
                color="orange"
                variant="light"
                onClick={(e) => { e.stopPropagation(); navigate(paths.shiftCashup(s.id)); }}
              >{uiText('shifts.endShift')}</Button>
            )}
            {(s.status === 'closed' || s.status === 'reconciled') && (
              <Button
                size="xs"
                color="violet"
                variant="light"
                onClick={(e) => { e.stopPropagation(); navigate(paths.shiftXRead(s.id)); }}
              >{uiText('stationShifts.xRead')}</Button>
            )}
          </Group>
        ),
      },
    ],
    [navigate,can],
  );

  const csvColumns: CsvColumnDef<StationShiftDto>[] = useMemo(
    () => [
      { header: 'Started', accessor: (s) => formatDateTime(s.start_datetime) },
      { header: 'Ended', accessor: (s) => formatDateTime(s.end_datetime) },
      { header: 'Status', accessor: 'status' },
    ],
    [],
  );

  // Check if there's already an open shift
  const hasOpenShift = (shifts ?? []).some((s) => s.status === 'open');

  if (isLoading) {
    return (
      <Screen title={uiText('nav.stationShifts')}>
        <Center h={300}><Loader size="lg" /></Center>
      </Screen>
    );
  }

  return (
    <Screen
      title={uiText('nav.stationShifts')}
      actions={
        <Group gap="sm">
          <Button
            variant="light"
            color="violet"
            leftSection={<IconPlayerPlay size={16} />}
            onClick={() => setDemoShiftCashupOpen(true)}
          >{uiText('ui.Demo_Cash_Up')}</Button>
          {can('shifts.open')&&<Button
            leftSection={<IconPlus size={16} />}
            onClick={handleOpenShift}
            loading={openShiftMut.isPending}
            disabled={hasOpenShift}
          >
            {hasOpenShift ? uiText('ui.Shift_Already_Open') : uiText('stationShifts.openShift')}
          </Button>}
        </Group>
      }
    >
      <div className="station-shifts-table" ref={tableArea}>
        <DataTable
          data={shifts ?? []}
          columns={columns}
          page={page}
          pageSize={pageSize}
          totalPages={totalPages}
          onPageChange={(next) => setFirstRow((next - 1) * pageSize)}
          getRowKey={(s) => s.id}
          emptyMessage={uiText('shifts.noShiftsFound')}
          csvColumns={csvColumns}
          exportFilename="station-shifts"
          printTitle="Station Shifts"
        />
      </div>

      {/* ── Demo: Shift Cash-Up Modal ── */}
      <ShiftCashUpModal
        opened={demoShiftCashupOpen}
        onClose={() => setDemoShiftCashupOpen(false)}
        onSubmit={handleDemoSubmitCashup}
        onSaveDraft={handleDemoDraft}
        shift={MOCK_SHIFT}
        transactions={MOCK_TRANSACTIONS}
        pumpTotals={MOCK_PUMP_TOTALS}
      />

      {/* ── Demo: Attendant Balancing Modal ── */}
      <AttendantBalancingModal
        opened={demoBalancingOpen}
        onClose={() => setDemoBalancingOpen(false)}
        onSubmit={handleDemoBalancingSubmit}
        transactions={MOCK_TRANSACTIONS}
        attendants={[]}
      />
    </Screen>
  );
}
