import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useAccess } from '@/features/access/useAccess';
import { useNozzles } from '@/features/security/nozzleContext';
import {
  Card,
  Group,
  Text,
  Badge,
  Loader,
  Center,
  Stack,
  SimpleGrid,
  Button,
  Alert,
  ThemeIcon,
  Tooltip,
  ActionIcon,
  Divider,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import {
  IconAlertTriangle,
  IconRefresh,
  IconAlertCircle,
  IconPlayerStop,
  IconPlayerPause,
  IconPlayerPlay,
  IconLock,
  IconLockOpen,
  IconGasStation,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import {
  usePumps,
  useLockPump,
  useUnlockPump,
  useStopPump,
  useSuspendPump,
  useResumePump,
  useEmergencyStopPump,
  useEmergencyStopAll,
} from '../api/forecourt.hooks';

const STATE_COLORS: Record<string, string> = {
  Idle: 'green',
  Calling: 'yellow',
  Authorized: 'blue',
  Busy: 'orange',
  Stopped: 'red',
  Locked: 'gray',
  Closed: 'gray',
  Suspended: 'red',
};

export function UnitMasterScreen() {
  useUiLanguage();
  const {can}=useAccess();
  const monitor=useNozzles();
  const { data, isLoading, isError, error, refetch, isFetching } = usePumps();
  const lockMut = useLockPump();
  const unlockMut = useUnlockPump();
  const stopMut = useStopPump();
  const suspendMut = useSuspendPump();
  const resumeMut = useResumePump();
  const emergencyMut = useEmergencyStopPump();
  const emergencyAllMut = useEmergencyStopAll();

  const pumps = data?.data ?? [];

  const handleEmergencyStopAll = () => {
    modals.openConfirmModal({
      title: '🚨 EMERGENCY STOP ALL PUMPS',
      children: (
        <Text size="sm">{uiText('ui.This_will_immediately_stop_ALL_pumps_on_the_forecourt_Are_you_su')}</Text>
      ),
      labels: { confirm: 'EMERGENCY STOP ALL', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await emergencyAllMut.mutateAsync();
          notifications.show({
            title: uiText('forecourt.unitMaster.emergencyStopPump'),
            message: uiText('ui.Emergency_stop_sent_to_all_pumps'),
            color: 'red',
            icon: <IconAlertTriangle size={16} />,
          });
        } catch (err) {
          notifications.show({
            title: uiText('attendants.missingContextTitle'),
            message: (err as Error).message,
            color: 'red',
          });
        }
      },
    });
  };

  const handleEmergencyStop = (pump: number) => {
    modals.openConfirmModal({
      title: `Emergency Stop Pump ${pump}`,
      children: <Text size="sm">{uiText('ui.Are_you_sure_you_want_to_emergency_stop_Pump') + ' '}{pump}?</Text>,
      labels: { confirm: 'Emergency Stop', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await emergencyMut.mutateAsync(pump);
          notifications.show({
            title: uiText('forecourt.unitMaster.emergencyStopPump'),
            message: `Pump ${pump} emergency stopped`,
            color: 'red',
          });
        } catch (err) {
          notifications.show({ title: uiText('attendants.missingContextTitle'), message: (err as Error).message, color: 'red' });
        }
      },
    });
  };

  const handleLock = async (pump: number) => {
    try {
      await lockMut.mutateAsync(pump);
      notifications.show({ title: uiText('forecourt.unitMaster.pumpLocked'), message: `Pump ${pump} locked`, color: 'yellow' });
    } catch (err) {
      notifications.show({ title: uiText('attendants.missingContextTitle'), message: (err as Error).message, color: 'red' });
    }
  };

  const handleUnlock = async (pump: number) => {
    try {
      const row=monitor?.rows.find(r=>r.pump===pump);
      if(row?.blocked||row?.offline)throw Error('Wait for the pump to reconnect and the previous transaction to close.');
      await unlockMut.mutateAsync(pump);
      notifications.show({ title: uiText('forecourt.unitMaster.pumpUnlocked'), message: `Pump ${pump} unlocked`, color: 'green' });
    } catch (err) {
      notifications.show({ title: uiText('attendants.missingContextTitle'), message: (err as Error).message, color: 'red' });
    }
  };

  const handleStop = (pump: number) => {
    modals.openConfirmModal({
      title: `Stop Pump ${pump}`,
      children: <Text size="sm">{uiText('ui.Stop_dispensing_on_Pump') + ' '}{pump}?</Text>,
      labels: { confirm: 'Stop', cancel: 'Cancel' },
      confirmProps: { color: 'orange' },
      onConfirm: async () => {
        try {
          await stopMut.mutateAsync(pump);
          notifications.show({ title: uiText('forecourt.unitMaster.pumpStopped'), message: `Pump ${pump} stopped`, color: 'orange' });
        } catch (err) {
          notifications.show({ title: uiText('attendants.missingContextTitle'), message: (err as Error).message, color: 'red' });
        }
      },
    });
  };

  const handleSuspend = async (pump: number) => {
    try {
      await suspendMut.mutateAsync(pump);
      notifications.show({ title: uiText('forecourt.unitMaster.pumpSuspended'), message: `Pump ${pump} filling paused`, color: 'violet' });
    } catch (err) {
      notifications.show({ title: uiText('attendants.missingContextTitle'), message: (err as Error).message, color: 'red' });
    }
  };

  const handleResume = async (pump: number) => {
    try {
      await resumeMut.mutateAsync(pump);
      notifications.show({ title: uiText('forecourt.unitMaster.pumpResumed'), message: `Pump ${pump} filling resumed`, color: 'green' });
    } catch (err) {
      notifications.show({ title: uiText('attendants.missingContextTitle'), message: (err as Error).message, color: 'red' });
    }
  };

  if (isLoading) {
    return (
      <Screen title={uiText('forecourt.unitMaster.title')}>
        <Center h={300}>
          <Loader size="lg" />
        </Center>
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title={uiText('forecourt.unitMaster.title')}>
        <Alert icon={<IconAlertCircle size={16} />} color="red" title={uiText('attendants.missingContextTitle')}>
          {(error as Error)?.message || uiText('forecourt.fuelPrices.couldNotConnect')}
        </Alert>
      </Screen>
    );
  }

  return (
    <Screen
      title={uiText('forecourt.unitMaster.title')}
      actions={
        <Group gap="xs">
          <Button
            variant="light"
            leftSection={<IconRefresh size={16} />}
            onClick={() => refetch()}
            loading={isFetching}
          >{uiText('common.refresh')}</Button>
          <Button
            color="red"
            variant="filled"
            leftSection={<IconAlertTriangle size={16} />}
            disabled={!can('pumps.stop')} onClick={handleEmergencyStopAll}
            loading={emergencyAllMut.isPending}
          >{uiText('forecourt.unitMaster.emergencyStop')}</Button>
        </Group>
      }
    >
      <Stack gap="lg">
        <Group gap="xs">
          <Text size="sm" c="dimmed">{uiText('forecourt.unitMaster.liveStatus')}</Text>
          <Badge size="sm" variant="light" color="blue">
            {pumps.length}{' ' + uiText('ui.pump')}{pumps.length !== 1 ? 's' : ''}
          </Badge>
        </Group>

        {pumps.length === 0 ? (
          <Alert icon={<IconAlertCircle size={16} />} color="yellow">{uiText('forecourt.unitMaster.noPumps')}</Alert>
        ) : (
          <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 4 }} spacing="md">
            {pumps.map((pump) => {
              const raw=pump as {Pump?:number;State?:string;Data?:{Pump?:number;State?:string}};
              const pumpNum = pump.number ?? raw.Pump ?? raw.Data?.Pump ?? 0;
              const state = pump.state ?? raw.State ?? raw.Data?.State ?? 'Unknown';
              const color = STATE_COLORS[state] ?? 'gray';

              return (
                <Card key={pumpNum} shadow="sm" padding="lg" radius="md" withBorder>
                  <Group justify="space-between" mb="sm">
                    <Group gap="sm">
                      <ThemeIcon size={40} radius="md" variant="light" color={color}>
                        <IconGasStation size={22} />
                      </ThemeIcon>
                      <div>
                        <Text fw={700} size="md">{uiText('common.pump') + ' '}{pumpNum}
                        </Text>
                        <Badge color={color} size="sm" variant="filled">
                          {state}
                        </Badge>
                      </div>
                    </Group>
                  </Group>

                  {/* Pump info */}
                  {pump.fuelGrade && (
                    <Text size="sm" c="dimmed" mb={4}>{uiText('forecourt.unitMaster.grade') + ' '}{pump.fuelGrade}
                    </Text>
                  )}
                  {pump.volume != null && pump.volume > 0 && (
                    <Text size="sm" c="dimmed" mb={4}>{uiText('forecourt.unitMaster.volume') + ' '}{Number(pump.volume).toFixed(2)}L
                    </Text>
                  )}
                  {pump.amount != null && pump.amount > 0 && (
                    <Text size="sm" c="dimmed" mb={4}>{uiText('forecourt.unitMaster.amount') + ' '}{stationCurrency.symbol}{Number(pump.amount).toFixed(2)}
                    </Text>
                  )}

                  <Divider my="sm" />

                  {/* Control buttons */}
                  <Group gap="xs" justify="center">
                    <Tooltip label={uiText('forecourt.unitMaster.lockPump')}>
                      <ActionIcon
                        variant="light"
                        color="yellow"
                        size="lg"
                        disabled={!can('pumps.stop')} onClick={() => handleLock(pumpNum)}
                        loading={lockMut.isPending}
                      >
                        <IconLock size={18} />
                      </ActionIcon>
                    </Tooltip>

                    <Tooltip label={uiText('forecourt.unitMaster.unlockPump')}>
                      <ActionIcon
                        variant="light"
                        color="green"
                        size="lg"
                        disabled={!can('pumps.authorize')} onClick={() => handleUnlock(pumpNum)}
                        loading={unlockMut.isPending}
                      >
                        <IconLockOpen size={18} />
                      </ActionIcon>
                    </Tooltip>

                    <Tooltip label={uiText('forecourt.unitMaster.suspend')}>
                      <ActionIcon
                        variant="light"
                        color="violet"
                        size="lg"
                        disabled={!can('pumps.stop')} onClick={() => handleSuspend(pumpNum)}
                        loading={suspendMut.isPending}
                      >
                        <IconPlayerPause size={18} />
                      </ActionIcon>
                    </Tooltip>

                    <Tooltip label={uiText('forecourt.unitMaster.resume')}>
                      <ActionIcon
                        variant="light"
                        color="teal"
                        size="lg"
                        disabled={!can('pumps.authorize')} onClick={() => handleResume(pumpNum)}
                        loading={resumeMut.isPending}
                      >
                        <IconPlayerPlay size={18} />
                      </ActionIcon>
                    </Tooltip>

                    <Tooltip label={uiText('forecourt.unitMaster.stopPump')}>
                      <ActionIcon
                        variant="light"
                        color="orange"
                        size="lg"
                        disabled={!can('pumps.stop')} onClick={() => handleStop(pumpNum)}
                      >
                        <IconPlayerStop size={18} />
                      </ActionIcon>
                    </Tooltip>

                    <Tooltip label={uiText('forecourt.unitMaster.emergencyStopPump')}>
                      <ActionIcon
                        variant="filled"
                        color="red"
                        size="lg"
                        disabled={!can('pumps.stop')} onClick={() => handleEmergencyStop(pumpNum)}
                      >
                        <IconAlertTriangle size={18} />
                      </ActionIcon>
                    </Tooltip>
                  </Group>
                </Card>
              );
            })}
          </SimpleGrid>
        )}
      </Stack>
    </Screen>
  );
}
