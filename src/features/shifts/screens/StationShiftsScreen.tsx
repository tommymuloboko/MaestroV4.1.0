/**
 * StationShiftsScreen — manage station-level shifts.
 *
 * Lifecycle:  Open → Assign Attendants → Close → Cash-up → Summary
 * Uses the /api/shifts backend endpoints.
 */

import { useState, useMemo } from 'react';
import { Button, Badge, Loader, Center, Group, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import type { CsvColumnDef } from '@/components/common/DataTable';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import { useStationShifts, useOpenShift, useCloseShift } from '../api/stationShifts.hooks';
import type { StationShiftDto } from '../api/stationShifts.api';
import { useNavigate } from 'react-router-dom';
import { paths } from '@/routes/paths';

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

export function StationShiftsScreen() {
  const user = getStoredUser();
  const stationId = user?.stationId || getStoredStationId() || '';
  const companyId = user?.companyId || '';

  const { data: shifts, isLoading } = useStationShifts({ station_id: stationId });
  const openShiftMut = useOpenShift();
  const closeShiftMut = useCloseShift();

  const navigate = useNavigate();
  const [closing, setClosing] = useState<string | null>(null);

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

  const handleCloseShift = async (id: string) => {
    if (!confirm('Close this shift? PTS transactions will be pulled for all pumps.')) return;
    setClosing(id);
    try {
      const res = await closeShiftMut.mutateAsync(id);
      notifications.show({
        color: 'green',
        title: 'Shift Closed',
        message: res.message ?? `${res.pts_records_stored ?? 0} PTS sales records stored.`,
      });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Failed', message: getErrorMessage(e) });
    } finally {
      setClosing(null);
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
                loading={closing === s.id}
                onClick={(e) => { e.stopPropagation(); handleCloseShift(s.id); }}
              >
                Close
              </Button>
            )}
          </Group>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigate, closing],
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
        <Button
          leftSection={<IconPlus size={16} />}
          onClick={handleOpenShift}
          loading={openShiftMut.isPending}
          disabled={hasOpenShift}
        >
          {hasOpenShift ? 'Shift Already Open' : 'Open Shift'}
        </Button>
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
    </Screen>
  );
}
