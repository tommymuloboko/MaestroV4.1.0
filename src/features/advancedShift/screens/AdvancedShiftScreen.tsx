/**
 * AdvancedShiftScreen — RFID-driven shift management.
 *
 * Simple lifecycle:  Start Shift → Transactions stream in → End Shift → Cash-up per attendant
 */

import { useState, useMemo } from 'react';
import { Button, Badge, Group } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import type { CsvColumnDef } from '@/components/common/DataTable';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import { useRfidShifts, useOpenRfidShift, useCloseRfidShift } from '../api/rfidShifts.hooks';
import type { RfidShiftDto } from '../api/rfidShifts.api';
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

export function AdvancedShiftScreen() {
  const user = getStoredUser();
  const stationId = user?.stationId || getStoredStationId() || '';
  const companyId = user?.companyId || '';

  const { data: shifts, isLoading } = useRfidShifts({ station_id: stationId });
  const openMut = useOpenRfidShift();
  const closeMut = useCloseRfidShift();
  const navigate = useNavigate();
  const [closing, setClosing] = useState<string | null>(null);

  const handleOpen = async () => {
    if (!companyId || !stationId) {
      notifications.show({ color: 'red', title: 'Missing context', message: 'Could not determine company or station.' });
      return;
    }
    try {
      await openMut.mutateAsync({ company_id: companyId, station_id: stationId });
      notifications.show({ color: 'green', title: 'Shift Started', message: 'A new shift has been started.' });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Unknown error' });
    }
  };

  const handleClose = async (id: string) => {
    if (!confirm('End this shift?')) return;
    setClosing(id);
    try {
      await closeMut.mutateAsync(id);
      notifications.show({ color: 'green', title: 'Shift Ended', message: 'The shift has been closed.' });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Unknown error' });
    } finally {
      setClosing(null);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'start',
        header: 'Started',
        render: (s: RfidShiftDto) => formatDateTime(s.start_datetime),
      },
      {
        key: 'end',
        header: 'Ended',
        render: (s: RfidShiftDto) => formatDateTime(s.end_datetime),
      },
      {
        key: 'status',
        header: 'Status',
        render: (s: RfidShiftDto) => statusBadge(s.status),
      },
      {
        key: 'actions',
        header: '',
        render: (s: RfidShiftDto) => (
          <Group gap="xs" justify="flex-end">
            <Button
              size="xs"
              variant="subtle"
              onClick={(e) => { e.stopPropagation(); navigate(paths.advancedShiftDetails(s.id)); }}
            >
              Details
            </Button>
            {s.status === 'open' && (
              <Button
                size="xs"
                color="orange"
                variant="light"
                loading={closing === s.id}
                onClick={(e) => { e.stopPropagation(); handleClose(s.id); }}
              >
                End Shift
              </Button>
            )}
          </Group>
        ),
      },
    ],
    [closing, navigate],
  );

  const csvColumns: CsvColumnDef<RfidShiftDto>[] = useMemo(
    () => [
      { header: 'Started', accessor: (s) => formatDateTime(s.start_datetime) },
      { header: 'Ended', accessor: (s) => formatDateTime(s.end_datetime) },
      { header: 'Status', accessor: 'status' },
    ],
    [],
  );

  return (
    <Screen
      title="Advanced Shifts"
      actions={
        <Button leftSection={<IconPlus size={16} />} onClick={handleOpen} loading={openMut.isPending}>
          Start Shift
        </Button>
      }
    >
      <DataTable
        data={shifts ?? []}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(s) => s.id}
        onRowClick={(s) => navigate(paths.advancedShiftDetails(s.id))}
        emptyMessage="No shifts yet. Click 'Start Shift' to begin."
        csvColumns={csvColumns}
        exportFilename="advanced-shifts"
        printTitle="Advanced Shifts"
      />
    </Screen>
  );
}
