import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useState } from 'react';
import {
  Card,
  Group,
  Text,
  Badge,
  Loader,
  Center,
  Stack,
  NumberInput,
  Button,
  Alert,
  Table,
  Divider,
  Switch,
  Select,
  Checkbox,
  TextInput,
  Tabs,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconCalendarEvent,
  IconRefresh,
  IconAlertCircle,
  IconCheck,
  IconPlus,
  IconClock,
  IconHistory,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import {
  useFuelPrices,
  useSchedules,
  useSetSchedules,
  usePriceLog,
} from '../api/forecourt.hooks';
import type { PriceSchedule } from '../api/forecourt.types';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
const DAY_KEYS = DAYS.map((d) => `Every${d}` as keyof PriceSchedule);

function emptySchedule(id: number): PriceSchedule {
  return {
    Id: id,
    Enabled: true,
    FuelGradeId: 1,
    Price: 0,
    DateTime: new Date().toISOString().slice(0, 19),
    EveryMonday: false,
    EveryTuesday: false,
    EveryWednesday: false,
    EveryThursday: false,
    EveryFriday: false,
    EverySaturday: false,
    EverySunday: false,
  };
}

export function PriceSchedulerScreen() {
  useUiLanguage();
  const { data: pricesData } = useFuelPrices();
  const { data: schedulesData, isLoading, isError, error, refetch, isFetching } = useSchedules();
  const { data: logData, isLoading: logLoading } = usePriceLog(100);
  const setMutation = useSetSchedules();

  const [editSchedules, setEditSchedules] = useState<PriceSchedule[]>([]);
  const [initialized, setInitialized] = useState(false);

  const fuelGrades = pricesData?.fuel_grades ?? [];
  const fuelGradeOptions = fuelGrades.map((fg) => ({
    value: String(fg.Id),
    label: fg.Name || `Grade ${fg.Id}`,
  }));

  // Initialize from server data
  if (schedulesData && !initialized) {
    const schedules = Array.isArray(schedulesData.schedules) ? schedulesData.schedules : [];
    setEditSchedules(schedules.length > 0 ? schedules : []);
    setInitialized(true);
  }

  const addSlot = () => {
    if (editSchedules.length >= 10) {
      notifications.show({ title: uiText('forecourt.priceScheduler.limitReached'), message: uiText('forecourt.priceScheduler.maxSlots'), color: 'orange' });
      return;
    }
    const nextId = editSchedules.length > 0 ? Math.max(...editSchedules.map((s) => s.Id)) + 1 : 1;
    setEditSchedules([...editSchedules, emptySchedule(nextId)]);
  };

  const removeSlot = (id: number) => {
    setEditSchedules(editSchedules.filter((s) => s.Id !== id));
  };

  const updateSlot = (id: number, patch: Partial<PriceSchedule>) => {
    setEditSchedules(
      editSchedules.map((s) => (s.Id === id ? { ...s, ...patch } : s))
    );
  };

  const handleSave = async () => {
    // Validate
    for (const s of editSchedules.filter((s) => s.Enabled)) {
      if (!s.DateTime || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s.DateTime)) {
        notifications.show({
          title: uiText('debtors.cashup.validationError'),
          message: `Schedule ${s.Id}: DateTime must be YYYY-MM-DDThh:mm:ss`,
          color: 'red',
        });
        return;
      }
    }

    try {
      await setMutation.mutateAsync(editSchedules);
      notifications.show({
        title: uiText('forecourt.priceScheduler.schedulesSaved'),
        message: `${editSchedules.length} schedule(s) pushed to PTS-2`,
        color: 'green',
        icon: <IconCheck size={16} />,
      });
      setInitialized(false);
    } catch (err) {
      notifications.show({
        title: uiText('attendants.missingContextTitle'),
        message: (err as Error).message || uiText('forecourt.priceScheduler.errorSaving'),
        color: 'red',
      });
    }
  };

  if (isLoading) {
    return (
      <Screen title={uiText('nav.priceScheduler')}>
        <Center h={300}>
          <Loader size="lg" />
        </Center>
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title={uiText('nav.priceScheduler')}>
        <Alert icon={<IconAlertCircle size={16} />} color="red" title={uiText('attendants.missingContextTitle')}>
          {(error as Error)?.message || uiText('forecourt.priceScheduler.errorLoading')}
        </Alert>
      </Screen>
    );
  }

  const logEntries = logData?.log ?? [];
  const ptsOffline = schedulesData?.pts_offline === true;

  return (
    <Screen
      title={uiText('nav.priceScheduler')}
      actions={
        <Button
          variant="light"
          leftSection={<IconRefresh size={16} />}
          onClick={() => {
            setInitialized(false);
            refetch();
          }}
          loading={isFetching}
        >{uiText('common.refresh')}</Button>
      }
    >
      <Tabs defaultValue="schedules">
        <Tabs.List mb="md">
          <Tabs.Tab value="schedules" leftSection={<IconClock size={16} />}>{uiText('forecourt.priceScheduler.tabSchedules')}</Tabs.Tab>
          <Tabs.Tab value="log" leftSection={<IconHistory size={16} />}>{uiText('forecourt.priceScheduler.tabLog')}{logEntries.length > 0 && (
              <Badge size="xs" variant="filled" color="blue" ml={6}>
                {logEntries.length}
              </Badge>
            )}
          </Tabs.Tab>
        </Tabs.List>

        {/* ── Schedules Tab ── */}
        <Tabs.Panel value="schedules">
          <Stack gap="lg">
            {ptsOffline && (
              <Alert icon={<IconAlertCircle size={16} />} color="orange" title={uiText('forecourt.priceScheduler.ptsOffline')}>{uiText('forecourt.priceScheduler.ptsOfflineMsg')}</Alert>
            )}
            <Card shadow="sm" padding="lg" radius="md" withBorder>
              <Group justify="space-between" mb="md">
                <div>
                  <Text fw={600} size="lg">
                    <IconCalendarEvent size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />{uiText('forecourt.priceScheduler.priceSchedules')}</Text>
                  <Text size="sm" c="dimmed">{uiText('forecourt.priceScheduler.priceSchedulesDesc')}</Text>
                </div>
                <Group gap="xs">
                  <Badge size="md" variant="light" color="blue">
                    {editSchedules.filter((s) => s.Enabled).length}{' ' + uiText('ui.10_active')}</Badge>
                  <Button
                    size="xs"
                    variant="light"
                    leftSection={<IconPlus size={14} />}
                    onClick={addSlot}
                    disabled={editSchedules.length >= 10}
                  >{uiText('forecourt.priceScheduler.addSlot')}</Button>
                </Group>
              </Group>

              {editSchedules.length === 0 ? (
                <Alert color="gray" icon={<IconAlertCircle size={16} />}>{uiText('forecourt.priceScheduler.noSchedules')}</Alert>
              ) : (
                <Stack gap="md">
                  {editSchedules.map((schedule) => (
                    <Card key={schedule.Id} padding="md" radius="sm" withBorder>
                      <Group justify="space-between" mb="sm">
                        <Group gap="sm">
                          <Badge color={schedule.Enabled ? 'green' : 'gray'} variant="filled" size="sm">{uiText('forecourt.priceScheduler.slot') + ' '}{schedule.Id}
                          </Badge>
                          <Switch
                            label={uiText('debtors.settingsTab.enabled')}
                            checked={schedule.Enabled}
                            onChange={(e) =>
                              updateSlot(schedule.Id, { Enabled: e.currentTarget.checked })
                            }
                            size="sm"
                          />
                        </Group>
                        <Button
                          size="xs"
                          color="red"
                          variant="subtle"
                          onClick={() => removeSlot(schedule.Id)}
                        >{uiText('forecourt.priceScheduler.remove')}</Button>
                      </Group>

                      {schedule.Enabled && (
                        <Stack gap="sm">
                          <Group grow>
                            <Select
                              label={uiText('settings.fuelPrice.colGrade')}
                              data={fuelGradeOptions}
                              value={String(schedule.FuelGradeId)}
                              onChange={(val) =>
                                updateSlot(schedule.Id, { FuelGradeId: Number(val) })
                              }
                              size="sm"
                            />
                            <NumberInput
                              label={`New Price (${stationCurrency.symbol})`}
                              value={schedule.Price}
                              onChange={(val) =>
                                updateSlot(schedule.Id, { Price: (val as number) ?? 0 })
                              }
                              min={0}
                              step={0.01}
                              decimalScale={2}
                              fixedDecimalScale
                              prefix={stationCurrency.symbol}
                              size="sm"
                            />
                            <TextInput
                              label={uiText('debtors.transactions.colDate')}
                              placeholder={uiText('ui.YYYY_MM_DDThh_mm_ss')}
                              value={schedule.DateTime}
                              onChange={(e) =>
                                updateSlot(schedule.Id, { DateTime: e.currentTarget.value })
                              }
                              size="sm"
                            />
                          </Group>

                          <Divider label={uiText('forecourt.priceScheduler.recurring')} labelPosition="left" />

                          <Group gap="md">
                            {DAYS.map((day, i) => (
                              <Checkbox
                                key={day}
                                label={day.slice(0, 3)}
                                checked={!!schedule[DAY_KEYS[i]]}
                                onChange={(e) =>
                                  updateSlot(schedule.Id, {
                                    [DAY_KEYS[i]]: e.currentTarget.checked,
                                  } as unknown as Partial<PriceSchedule>)
                                }
                                size="sm"
                              />
                            ))}
                          </Group>
                        </Stack>
                      )}
                    </Card>
                  ))}
                </Stack>
              )}

              <Group justify="flex-end" mt="lg">
                <Button
                  variant="light"
                  onClick={() => {
                    setInitialized(false);
                    refetch();
                  }}
                >{uiText('common.reset')}</Button>
                <Button
                  color="green"
                  onClick={handleSave}
                  loading={setMutation.isPending}
                  leftSection={<IconCheck size={16} />}
                >{uiText('forecourt.priceScheduler.saveSchedules')}</Button>
              </Group>
            </Card>
          </Stack>
        </Tabs.Panel>

        {/* ── Log Tab ── */}
        <Tabs.Panel value="log">
          <Card shadow="sm" padding="lg" radius="md" withBorder>
            <Text fw={600} size="lg" mb="md">
              <IconHistory size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />{uiText('forecourt.priceScheduler.logTitle')}</Text>

            {logLoading ? (
              <Center h={200}>
                <Loader />
              </Center>
            ) : logEntries.length === 0 ? (
              <Alert color="gray">{uiText('forecourt.priceScheduler.noLog')}</Alert>
            ) : (
              <Table striped highlightOnHover withTableBorder withColumnBorders>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{uiText('common.date')}</Table.Th>
                    <Table.Th>{uiText('common.type')}</Table.Th>
                    <Table.Th>{uiText('settings.fuelPrice.colGrade')}</Table.Th>
                    <Table.Th>{uiText('forecourt.priceScheduler.colNewPrice')}</Table.Th>
                    <Table.Th>{uiText('settings.fuelPrice.colChangedBy')}</Table.Th>
                    <Table.Th>{uiText('forecourt.priceScheduler.colScheduledAt')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {logEntries.map((entry) => (
                    <Table.Tr key={entry.id}>
                      <Table.Td>{new Date(entry.created_at).toLocaleString()}</Table.Td>
                      <Table.Td>
                        <Badge
                          size="sm"
                          color={
                            entry.change_type === 'immediate'
                              ? 'blue'
                              : entry.change_type === 'recurring'
                              ? 'violet'
                              : 'orange'
                          }
                        >
                          {entry.change_type}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        {entry.fuel_grade_name || `Grade ${entry.fuel_grade_id}`}
                      </Table.Td>
                      <Table.Td fw={600}>{stationCurrency.symbol}{Number(entry.new_price).toFixed(2)}</Table.Td>
                      <Table.Td>{entry.changed_by}</Table.Td>
                      <Table.Td>
                        {entry.scheduled_at
                          ? new Date(entry.scheduled_at).toLocaleString()
                          : '-'}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </Card>
        </Tabs.Panel>
      </Tabs>
    </Screen>
  );
}
