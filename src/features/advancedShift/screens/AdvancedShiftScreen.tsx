import { useAccess } from '@/features/access/useAccess';
/**
 * AdvancedShiftScreen - RFID-driven shift management.
 *
 * Simple lifecycle:  Start Shift → Transactions stream in → End Shift → Cash-up per attendant
 */

import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Badge, Group } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataSourceToggle } from '@/components/DataSourceToggle';
import { DataTable } from '@/components/common/DataTable';
import type { CsvColumnDef } from '@/components/common/DataTable';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import { useRfidShifts, useOpenRfidShift } from '../api/rfidShifts.hooks';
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

function statusBadge(status: string, t: (key: string) => string) {
  const map: Record<string, { label: string; color: string }> = {
    open: { label: t('manageShifts.open'), color: 'blue' },
    closed: { label: t('manageShifts.closed'), color: 'orange' },
    reconciled: { label: t('manageShifts.reconciled'), color: 'green' },
  };
  const m = map[status] ?? { label: status.toUpperCase(), color: 'gray' };
  return <Badge color={m.color} variant="light">{m.label}</Badge>;
}

export function AdvancedShiftScreen() {
  const {can}=useAccess();
  const { t } = useTranslation();
  const user = getStoredUser();
  const stationId = user?.stationId || getStoredStationId() || '';
  const companyId = user?.companyId || '';

  const { data: shifts, isLoading } = useRfidShifts({ station_id: stationId });
  const openMut = useOpenRfidShift();

  const navigate = useNavigate();
  const [target, setTarget] = useState<RfidShiftDto | null>(null);
  const handleEndAndReopen = () => {
    if (!shifts) return;
    if (!companyId || !stationId) {
      notifications.show({ color: 'red', title: t('manageShifts.missingContext'), message: t('manageShifts.missingContextMsg') });
      return;
    }
    const openShift = shifts?.find(s => s.status === 'open');
    if (!openShift) {
      openMut.mutateAsync({ company_id: companyId, station_id: stationId })
        .then(() => notifications.show({ color: 'green', title: t('manageShifts.shiftStarted'), message: t('manageShifts.newShiftStarted') }))
        .catch(e => notifications.show({ color: 'red', title: t('manageShifts.failed'), message: e instanceof Error ? e.message : 'Unknown error' }));
      return;
    }
    setTarget(openShift);
  };

  const columns = useMemo(
    () => [
      {
        key: 'start',
        header: t('manageShifts.started'),
        render: (s: RfidShiftDto) => formatDateTime(s.start_datetime),
      },
      {
        key: 'end',
        header: t('manageShifts.ended'),
        render: (s: RfidShiftDto) => formatDateTime(s.end_datetime),
      },
      {
        key: 'status',
        header: t('common.status'),
        render: (s: RfidShiftDto) => statusBadge(s.status, t),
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
              {t('manageShifts.details')}
            </Button>
            {s.status === 'open' && can('shifts.close') && (
              <Button
                size="xs"
                color="orange"
                variant="light"

                onClick={(e) => { e.stopPropagation(); setTarget(s); }}
              >
                {t('manageShifts.endShift')}
              </Button>
            )}
          </Group>
        ),
      },
    ],
    [navigate, t, can],
  );

  const csvColumns: CsvColumnDef<RfidShiftDto>[] = useMemo(
    () => [
      { header: t('manageShifts.started'), accessor: (s) => formatDateTime(s.start_datetime) },
      { header: t('manageShifts.ended'), accessor: (s) => formatDateTime(s.end_datetime) },
      { header: t('common.status'), accessor: 'status' },
    ],
    [t],
  );

  return (
    <Screen
      title={t('manageShifts.title')}
      actions={
        <Group gap="sm">
          <DataSourceToggle />
          {can(shifts?.some(s=>s.status==='open')?'shifts.close':'shifts.open')&&<Button leftSection={<IconPlus size={16} />} onClick={handleEndAndReopen} disabled={!shifts} loading={isLoading || openMut.isPending} style={{ backgroundColor: '#FB7E14', border: 'none' }}>
            {shifts?.some(s=>s.status === 'open') ? t('manageShifts.endShift') : 'Start Shift'}
          </Button>}
        </Group>
      }
    >
      <DataTable
        data={shifts ?? []}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(s) => s.id}
        onRowClick={(s) => navigate(paths.advancedShiftDetails(s.id))}
        emptyMessage={t('manageShifts.noShifts')}
        csvColumns={csvColumns}
        exportFilename="advanced-shifts"
        printTitle={t('manageShifts.title')}
      />

      {target && <ClosingStockModal shift={target} onClose={()=>setTarget(null)}/>}
    </Screen>
  );
}
