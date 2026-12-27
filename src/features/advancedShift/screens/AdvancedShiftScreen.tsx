import { useAccess } from '@/features/access/useAccess';
/**
 * AdvancedShiftScreen - RFID-driven shift management.
 *
 * Simple lifecycle:  Start Shift → Transactions stream in → End Shift → Cash-up per attendant
 */

import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Badge, Group } from '@mantine/core';
import { IconPlus, IconFlag, IconArrowRight } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { ShiftViews } from '@/features/shifts/components/ShiftViews';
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

  const { data: shifts, isLoading, isError, refetch } = useRfidShifts({ station_id: stationId });
  const current = shifts?.find(s => s.status === 'open');
  const pending = shifts?.filter(s => s.status === 'closed') ?? [];
  const [review, setReview] = useState(false);
  const openMut = useOpenRfidShift();

  const navigate = useNavigate();
  const [target, setTarget] = useState<RfidShiftDto | null>(null);
  const handleEndAndReopen = () => {
    if (!shifts) return;
    if (!companyId || !stationId) {
      notifications.show({ color: 'red', title: t('manageShifts.missingContext'), message: t('manageShifts.missingContextMsg') });
      return;
    }
    const openShift = current;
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
        header: 'Actions',
        render: (s: RfidShiftDto) => (
          <Group gap="xs" justify="flex-end">
            <Button
              size="xs"
              variant="subtle"
              onClick={(e) => { e.stopPropagation(); navigate(paths.advancedShiftDetails(s.id)); }}
            >
              {s.status==='closed' && can('shifts.reconcile') ? 'Review cash-up' : t('manageShifts.details')}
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
    <section className="rfid-workspace">
      <ShiftViews/>
      <div className="rfid-body">
        <Group justify="space-between">
          <h1>Manage Shifts</h1>
          <DataSourceToggle/>
        </Group>
        <div className="rfid-current no-print">
          <div>
            <strong>RFID &middot; {current ? 'Shift open' : 'Station shifts'}</strong>
            <h2>{isError ? 'Unable to load shifts' : isLoading ? 'Loading shifts...' : current ? 'Started '+formatDateTime(current.start_datetime) : 'No open RFID shift'}</h2>
            <span>{current ? 'Review attendant sales, then capture closing stock and payments.' : 'Start a shift to track RFID transactions by attendant.'}</span>
          </div>
          <Group gap="sm">
            {isError ? <Button onClick={()=>refetch()}>Retry</Button> : <>
              {current && <Button variant="white" color="dark" onClick={()=>navigate(paths.advancedShiftDetails(current.id))}>View transactions</Button>}
              {can(current?'shifts.close':'shifts.open') && <Button color="#ce0050" leftSection={current?<IconFlag size={17}/>:<IconPlus size={17}/>} onClick={handleEndAndReopen} disabled={!shifts} loading={openMut.isPending}>
                {current ? t('manageShifts.endShift') : 'Start Shift'}
              </Button>}
            </>}
          </Group>
        </div>
        <Group justify="space-between" className="no-print">
          <h2>Shift history</h2>
          <Group gap="xs">
            <Button variant={!review?'filled':'default'} onClick={()=>setReview(false)} aria-pressed={!review}>All shifts ({shifts?.length??0})</Button>
            <Button variant={review?'filled':'default'} onClick={()=>setReview(true)} aria-pressed={review} rightSection={<IconArrowRight size={16}/>}>Awaiting reconciliation ({pending.length})</Button>
          </Group>
        </Group>
      <DataTable
        key={String(review)} data={review ? pending : shifts ?? []}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(s) => s.id}
        onRowClick={(s) => navigate(paths.advancedShiftDetails(s.id))}
        emptyMessage={isError?'Shift history unavailable':review?'No shifts awaiting reconciliation':t('manageShifts.noShifts')}
        csvColumns={csvColumns}
        exportFilename="advanced-shifts"
        printTitle={t('manageShifts.title')}
      />

      {target && <ClosingStockModal shift={target} onClose={()=>setTarget(null)}/>}
    </div>
    </section>
  );
}
