/**
 * AdvancedShiftScreen — RFID-driven shift management.
 *
 * Simple lifecycle:  Start Shift → Transactions stream in → End Shift → Cash-up per attendant
 */

import { useState, useMemo } from 'react';
import { Button, Badge, Group, Modal, Stack, Text, ThemeIcon, Box, Divider, Paper } from '@mantine/core';
import { IconPlus, IconAlertTriangle, IconX, IconPlayerStop, IconRefresh } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataSourceToggle } from '@/components/DataSourceToggle';
import { DataTable } from '@/components/common/DataTable';
import type { CsvColumnDef } from '@/components/common/DataTable';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import { useRfidShifts, useOpenRfidShift, useCloseRfidShift } from '../api/rfidShifts.hooks';
import type { RfidShiftDto } from '../api/rfidShifts.api';
import { useNavigate } from 'react-router-dom';
import { paths } from '@/routes/paths';
import { ClosingStockModal } from '../components/ClosingStockModal';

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
  const [closingStockShift, setClosingStockShift] = useState<{ id: string; number: string } | null>(null);
  // confirm dialog state: null = hidden, 'main' = top button, otherwise shift id for row button
  const [confirmTarget, setConfirmTarget] = useState<string | null>(null);
  const [confirmExecuting, setConfirmExecuting] = useState(false);

  const confirmShift = confirmTarget === 'main'
    ? shifts?.find(s => s.status === 'open')
    : shifts?.find(s => s.id === confirmTarget);

  /** Shared: close `shiftId`, show closing-stock modal, then open new shift */
  const doEndShift = async (shiftToClose: RfidShiftDto) => {
    setConfirmExecuting(true);
    setClosing(shiftToClose.id);
    try {
      await closeMut.mutateAsync(shiftToClose.id);
      notifications.show({ color: 'orange', title: 'Shift Ended', message: 'The current shift has been closed. Opening a new shift…' });
      setClosingStockShift({
        id:     shiftToClose.id,
        number: `SFT-${new Date(shiftToClose.start_datetime).toLocaleDateString('en-ZM', { year: '2-digit', month: '2-digit', day: '2-digit' }).replace(/\//g, '')}`,
      });
      if (companyId && stationId) {
        await openMut.mutateAsync({ company_id: companyId, station_id: stationId });
        notifications.show({ color: 'green', title: 'New Shift Started', message: 'A new shift has been opened automatically.' });
      }
    } catch (e) {
      notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Unknown error' });
    } finally {
      setClosing(null);
      setConfirmExecuting(false);
      setConfirmTarget(null);
    }
  };

  const handleEndAndReopen = () => {
    if (!companyId || !stationId) {
      notifications.show({ color: 'red', title: 'Missing context', message: 'Could not determine company or station.' });
      return;
    }
    const openShift = shifts?.find(s => s.status === 'open');
    if (!openShift) {
      openMut.mutateAsync({ company_id: companyId, station_id: stationId })
        .then(() => notifications.show({ color: 'green', title: 'Shift Started', message: 'A new shift has been started.' }))
        .catch(e => notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Unknown error' }));
      return;
    }
    setConfirmTarget('main');
  };

  const handleClose = (id: string) => {
    setConfirmTarget(id);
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
      title="Manage Shifts"
      actions={
        <Group gap="sm">
          <DataSourceToggle />
          <Button leftSection={<IconPlus size={16} />} onClick={handleEndAndReopen} loading={openMut.isPending || closeMut.isPending} style={{ backgroundColor: '#FB7E14', border: 'none' }}>
            End Shift
          </Button>
        </Group>
      }
    >
      <DataTable
        data={shifts ?? []}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(s) => s.id}
        onRowClick={(s) => navigate(paths.advancedShiftDetails(s.id))}
        emptyMessage="No shifts yet. Click 'End Shift' to begin."
        csvColumns={csvColumns}
        exportFilename="advanced-shifts"
        printTitle="Manage Shifts"
      />

      {closingStockShift && (
        <ClosingStockModal
          opened={!!closingStockShift}
          shiftId={closingStockShift.id}
          shiftNumber={closingStockShift.number}
          onClose={() => setClosingStockShift(null)}
        />
      )}

      {/* ── End Shift Confirmation Dialog ── */}
      <Modal
        opened={!!confirmTarget}
        onClose={() => !confirmExecuting && setConfirmTarget(null)}
        withCloseButton={false}
        centered
        size="sm"
        radius="lg"
        padding={0}
        overlayProps={{ backgroundOpacity: 0.55, blur: 4 }}
        zIndex={300}
      >
        <Box
          style={{
            background: 'linear-gradient(135deg, #fff8f0 0%, #ffffff 60%)',
            borderRadius: 'var(--mantine-radius-lg)',
            overflow: 'hidden',
          }}
        >
          {/* Coloured top bar */}
          <Box style={{ background: '#FB7E14', height: 6 }} />

          <Stack gap={0} p="xl">
            {/* Icon + heading */}
            <Stack align="center" gap="sm" mb="md">
              <ThemeIcon
                size={72}
                radius="xl"
                style={{
                  background: 'linear-gradient(135deg, #FB7E14 0%, #e85d04 100%)',
                  boxShadow: '0 8px 24px rgba(251,126,20,0.35)',
                }}
              >
                <IconPlayerStop size={36} color="white" />
              </ThemeIcon>
              <Text fw={800} size="xl" ta="center" style={{ color: '#1a1a2e' }}>
                End Current Shift?
              </Text>
              <Text size="sm" c="dimmed" ta="center" maw={300}>
                You are about to end the active shift and automatically open a new one.
              </Text>
            </Stack>

            <Divider mb="md" />

            {/* Shift details card */}
            {confirmShift && (
              <Paper
                withBorder
                p="sm"
                radius="md"
                mb="lg"
                style={{ borderColor: '#FB7E14', backgroundColor: '#fff8f0' }}
              >
                <Stack gap={4}>
                  <Group justify="space-between">
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600}>Shift Started</Text>
                    <Text size="sm" fw={600}>{formatDateTime(confirmShift.start_datetime)}</Text>
                  </Group>
                  <Group justify="space-between">
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600}>Status</Text>
                    <Badge color="blue" variant="light" size="sm">OPEN</Badge>
                  </Group>
                </Stack>
              </Paper>
            )}

            {/* What will happen */}
            <Stack gap="xs" mb="xl">
              {[
                { icon: <IconPlayerStop size={14} />, text: 'Current shift will be closed', color: '#e85d04' },
                { icon: <IconRefresh size={14} />, text: 'A new shift will open automatically', color: '#2f9e44' },
                { icon: <IconAlertTriangle size={14} />, text: 'Closing stock report will be required', color: '#1971c2' },
              ].map((item, i) => (
                <Group gap="xs" key={i}>
                  <ThemeIcon size={24} radius="xl" color="gray" variant="light" style={{ color: item.color }}>
                    {item.icon}
                  </ThemeIcon>
                  <Text size="xs" c="dimmed">{item.text}</Text>
                </Group>
              ))}
            </Stack>

            {/* Action buttons */}
            <Group grow gap="sm">
              <Button
                variant="default"
                radius="md"
                leftSection={<IconX size={16} />}
                onClick={() => setConfirmTarget(null)}
                disabled={confirmExecuting}
              >
                Cancel
              </Button>
              <Button
                radius="md"
                leftSection={<IconPlayerStop size={16} />}
                loading={confirmExecuting}
                style={{ background: 'linear-gradient(135deg, #FB7E14 0%, #e85d04 100%)', border: 'none' }}
                onClick={() => confirmShift && doEndShift(confirmShift)}
              >
                Yes, End Shift
              </Button>
            </Group>
          </Stack>
        </Box>
      </Modal>
    </Screen>
  );
}
