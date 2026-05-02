/**
 * StationShiftsScreen — manage station-level shifts.
 *
 * Lifecycle:  Open → Assign Attendants → Close → Cash-up → Summary
 * Uses the /api/shifts backend endpoints.
 */

import { useMemo, useState } from 'react';
import { Button, Badge, Loader, Center, Group, Text } from '@mantine/core';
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
import { ShiftCashUpModal, type ShiftCashUpSubmitValues } from '../components/ShiftCashUpModal';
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
  const user = getStoredUser();
  const stationId = user?.stationId || getStoredStationId() || '';
  const companyId = user?.companyId || '';

  const { data: shifts, isLoading } = useStationShifts({ station_id: stationId });
  const openShiftMut = useOpenShift();

  const navigate = useNavigate();

  // Demo mode state
  const [demoShiftCashupOpen, setDemoShiftCashupOpen] = useState(false);
  const [demoBalancingOpen, setDemoBalancingOpen] = useState(false);

  const handleDemoDraft = async (_values: ShiftCashUpSubmitValues) => {
    notifications.show({ color: 'blue', title: 'Draft Saved (Demo)', message: 'Opening attendant balancing…' });
    setDemoShiftCashupOpen(false);
    setDemoBalancingOpen(true);
  };

  const handleDemoSubmitCashup = async (_values: ShiftCashUpSubmitValues) => {
    notifications.show({ color: 'green', title: 'Cash-Up Submitted (Demo)', message: 'This was a demo — nothing was saved.' });
    setDemoShiftCashupOpen(false);
  };

  const handleDemoBalancingSubmit = async (values: AttendantBalancingSubmitValues) => {
    notifications.show({
      color: 'green',
      title: 'Balances Confirmed (Demo)',
      message: `${values.attendants.length} attendants balanced. Variance: K ${values.grand_variance.toFixed(2)}`,
    });
    setDemoBalancingOpen(false);
  };

  const handleOpenShift = async () => {
    if (!companyId || !stationId) {
      notifications.show({ color: 'red', title: 'Missing context', message: 'Could not determine company or station.' });
      return;
    }
    try {
      await openShiftMut.mutateAsync({ company_id: companyId, station_id: stationId });
      notifications.show({ color: 'green', title: 'Shift Opened', message: 'A new shift has been started.' });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Failed', message: getErrorMessage(e) });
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
            <Button
              size="xs"
              variant="subtle"
              onClick={(e) => { e.stopPropagation(); navigate(paths.stationShiftDetails(s.id)); }}
            >
              Details
            </Button>
            {s.status === 'open' && (
              <Button
                size="xs"
                color="orange"
                variant="light"
                onClick={(e) => { e.stopPropagation(); navigate(paths.shiftCashup(s.id)); }}
              >
                End Shift
              </Button>
            )}
            {(s.status === 'closed' || s.status === 'reconciled') && (
              <Button
                size="xs"
                color="violet"
                variant="light"
                onClick={(e) => { e.stopPropagation(); navigate(paths.shiftXRead(s.id)); }}
              >
                X-Read
              </Button>
            )}
          </Group>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigate],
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
      <Screen title="Station Shifts">
        <Center h={300}><Loader size="lg" /></Center>
      </Screen>
    );
  }

  return (
    <Screen
      title="Station Shifts"
      actions={
        <Group gap="sm">
          <Button
            variant="light"
            color="violet"
            leftSection={<IconPlayerPlay size={16} />}
            onClick={() => setDemoShiftCashupOpen(true)}
          >
            Demo Cash-Up
          </Button>
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={handleOpenShift}
            loading={openShiftMut.isPending}
            disabled={hasOpenShift}
          >
            {hasOpenShift ? 'Shift Already Open' : 'Open Shift'}
          </Button>
        </Group>
      }
    >
      {(shifts ?? []).length === 0 ? (
        <Text size="sm" c="dimmed" py="md">
          No shifts found. Click "Open Shift" to start one.
        </Text>
      ) : null}

      <DataTable
        data={shifts ?? []}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(s) => s.id}
        emptyMessage="No shifts found"
        onRowClick={(s) => navigate(paths.stationShiftDetails(s.id))}
        csvColumns={csvColumns}
        exportFilename="station-shifts"
        printTitle="Station Shifts"
      />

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
