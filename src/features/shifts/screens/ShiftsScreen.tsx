import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Badge, Loader, Center, Group, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import type { CsvColumnDef } from '@/components/common/DataTable';
import { FiltersBar } from '@/components/common/FiltersBar';
import { formatDateTime } from '@/lib/utils/dates';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import { StartShiftModal } from '../components/StartShiftModal';
import { EndShiftModal } from '../components/EndShiftModal';
import { CloseDeclarationModal } from '../components/CloseDeclarationModal';
import type { CloseDeclarationValues } from '../components/CloseDeclarationModal';
import { attendantShiftsApi } from '../api/attendantShiftsApi';
import type { Shift } from '../types/attendantShifts';
import { useNavigate } from 'react-router-dom';
import { paths } from '@/routes/paths';

function toUiStatus(s: Shift): { label: string; color: string } {
  if (s.is_open) return { label: 'ACTIVE', color: 'blue' };
  if (s.is_disputed) return { label: 'DISPUTED', color: 'red' };
  if (s.is_verified) return { label: 'VERIFIED', color: 'green' };
  if (s.is_pending_verification) return { label: 'PENDING', color: 'orange' };
  if (s.is_ended) return { label: 'ENDED', color: 'gray' };
  return { label: 'CLOSED', color: 'gray' };
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

export function ShiftsScreen() {
  const { t } = useTranslation();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [startShiftOpened, setStartShiftOpened] = useState(false);
  const [endShiftOpened, setEndShiftOpened] = useState(false);
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
  const [closeDeclarationOpened, setCloseDeclarationOpened] = useState(false);
  const [declarationShiftId, setDeclarationShiftId] = useState<string | null>(null);
  const [declarationAttendantName, setDeclarationAttendantName] = useState<string>('');

  const navigate = useNavigate();

  const loadShifts = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await attendantShiftsApi.listShifts({ limit: 100, offset: 0 });
      setShifts(res.shifts ?? []);
    } catch (error: unknown) {
      console.error('Failed to load shifts:', error);
      notifications.show({
        color: 'red',
        title: t('shifts.failedToLoad'),
        message: getErrorMessage(error),
      });
      setShifts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShifts();
  }, [loadShifts]);

  const columns = useMemo(
    () => [
      {
        key: 'attendant',
        header: t('shifts.attendant'),
        render: (shift: Shift) => shift.attendant_name ?? shift.attendant_no ?? 'Unknown',
      },
      {
        key: 'tag',
        header: t('shifts.tag'),
        render: (shift: Shift) => shift.tag_number,
      },
      {
        key: 'startTime',
        header: t('shifts.start'),
        render: (shift: Shift) => formatDateTime(shift.started_at),
      },
      {
        key: 'endTime',
        header: t('shifts.end'),
        render: (shift: Shift) => (shift.ended_at ? formatDateTime(shift.ended_at) : '-'),
      },
      {
        key: 'status',
        header: t('shifts.status'),
        render: (shift: Shift) => {
          const meta = toUiStatus(shift);
          return (
            <Badge color={meta.color} variant="light">
              {meta.label}
            </Badge>
          );
        },
      },
      {
        key: 'actions',
        header: '',
        render: (shift: Shift) => (
          <Group gap="xs" justify="flex-end">
            <Button
              size="xs"
              variant="subtle"
              onClick={(e) => {
                e.stopPropagation();
                navigate(paths.shiftDetails(shift.id));
              }}
            >
              {t('common.details')}
            </Button>
            {shift.is_open ? (
              <Button
                size="xs"
                color="orange"
                variant="light"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedShift(shift);
                  setEndShiftOpened(true);
                }}
              >
                {t('shifts.end')}
              </Button>
            ) : null}
            {shift.is_ended && !shift.is_verified && !shift.is_open ? (
              <Button
                size="xs"
                color="blue"
                variant="light"
                onClick={(e) => {
                  e.stopPropagation();
                  setDeclarationShiftId(shift.id);
                  setDeclarationAttendantName(shift.attendant_name ?? '');
                  setCloseDeclarationOpened(true);
                }}
              >
                {t('shifts.declare')}
              </Button>
            ) : null}
          </Group>
        ),
      },
    ],
    [navigate]
  );

  const csvColumns: CsvColumnDef<Shift>[] = useMemo(
    () => [
      { header: t('shifts.attendant'), accessor: (s) => s.attendant_name ?? s.attendant_no ?? 'Unknown' },
      { header: t('shifts.tag'), accessor: 'tag_number' },
      { header: t('shifts.start'), accessor: (s) => formatDateTime(s.started_at) },
      { header: t('shifts.end'), accessor: (s) => (s.ended_at ? formatDateTime(s.ended_at) : '-') },
      { header: t('shifts.status'), accessor: (s) => toUiStatus(s).label },
    ],
    [],
  );

  if (isLoading) {
    return (
      <Screen title={t('shifts.title')}>
        <Center h={300}>
          <Loader size="lg" />
        </Center>
      </Screen>
    );
  }

  return (
    <Screen
      title={t('shifts.title')}
      actions={
        <Button leftSection={<IconPlus size={16} />} onClick={() => setStartShiftOpened(true)}>
          {t('shifts.startShift')}
        </Button>
      }
    >
      <FiltersBar
        searchPlaceholder={t('shifts.searchPlaceholder')}
        filters={[]}
      />

      {shifts.length === 0 ? (
        <Text size="sm" c="dimmed" py="md">
          {t('shifts.noShiftsFound')}
        </Text>
      ) : null}

      <DataTable
        data={shifts}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(shift) => shift.id}
        emptyMessage={t('shifts.noShiftsFound')}
        onRowClick={(shift) => navigate(paths.shiftDetails(shift.id))}
        csvColumns={csvColumns}
        exportFilename="attendant-shifts"
        printTitle="Attendant Shifts"
      />

      <StartShiftModal
        opened={startShiftOpened}
        onClose={() => setStartShiftOpened(false)}
        onSubmit={async ({ attendantId, tagId }) => {
          const user = getStoredUser();
          const station_id = user?.stationId || getStoredStationId() || '';
          const company_id = user?.companyId || '';
          const opened_by_user_id = user?.id || '';

          if (!company_id || !station_id || !opened_by_user_id) {
            notifications.show({
              color: 'red',
              title: t('shifts.missingContext'),
              message: t('shifts.missingContextMsg'),
            });
            return;
          }

          try {
            // map tagId -> tag_number by calling tags (cheap enough for now)
            const tagsRes = await attendantShiftsApi.getAttendantTags();
            const tag = (tagsRes.data ?? []).find((t) => t.id === tagId);
            if (!tag) throw new Error('Selected tag not found');

            await attendantShiftsApi.openShift({
              company_id,
              station_id,
              attendant_id: attendantId,
              tag_number: tag.tag_number,
              opened_by_user_id,
            });

            notifications.show({
              color: 'green',
              title: t('shifts.shiftStarted'),
              message: t('shifts.shiftStartedMsg'),
            });

            setStartShiftOpened(false);
            await loadShifts();
          } catch (error: unknown) {
            notifications.show({
              color: 'red',
              title: t('shifts.failedToStart'),
              message: getErrorMessage(error),
            });
          }
        }}
      />

      <EndShiftModal
        opened={endShiftOpened}
        onClose={() => {
          setEndShiftOpened(false);
          setSelectedShift(null);
        }}
        onSubmit={async ({ notes }) => {
          if (!selectedShift) return;
          const user = getStoredUser();
          const ended_by_user_id = user?.id ?? '';
          if (!ended_by_user_id) {
            notifications.show({
              color: 'red',
              title: t('shifts.missingUser'),
              message: t('shifts.missingUserMsg'),
            });
            return;
          }

          try {
            await attendantShiftsApi.endShift(selectedShift.id, { ended_by_user_id, notes });
            notifications.show({
              color: 'green',
              title: t('shifts.shiftEnded'),
              message: t('shifts.shiftEndedMsg'),
            });
            // Store shift info for close-declaration, then open that modal
            setDeclarationShiftId(selectedShift.id);
            setDeclarationAttendantName(selectedShift.attendant_name ?? '');
            setEndShiftOpened(false);
            setSelectedShift(null);
            setCloseDeclarationOpened(true);
          } catch (error: unknown) {
            notifications.show({
              color: 'red',
              title: t('shifts.failedToEnd'),
              message: getErrorMessage(error),
            });
          }
        }}
      />

      <CloseDeclarationModal
        opened={closeDeclarationOpened}
        onClose={() => {
          setCloseDeclarationOpened(false);
          setDeclarationShiftId(null);
          void loadShifts();
        }}
        attendantName={declarationAttendantName}
        onSubmit={async (values: CloseDeclarationValues) => {
          if (!declarationShiftId) return;
          try {
            await attendantShiftsApi.submitCloseDeclaration(declarationShiftId, values);
            notifications.show({
              color: 'green',
              title: t('shifts.declarationSubmitted'),
              message: t('shifts.declarationSubmittedMsg'),
            });
            setCloseDeclarationOpened(false);
            setDeclarationShiftId(null);
            await loadShifts();
          } catch (error: unknown) {
            notifications.show({
              color: 'red',
              title: t('shifts.failedToSubmitDeclaration'),
              message: getErrorMessage(error),
            });
          }
        }}
      />
    </Screen>
  );
}
