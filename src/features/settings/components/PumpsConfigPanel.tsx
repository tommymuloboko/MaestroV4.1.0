import {
  Stack,
  Text,
  Alert,
  Badge,
  Group,
  ThemeIcon,
  Paper,
  SimpleGrid,
  Loader,
  Center,
  Table,
} from '@mantine/core';
import {
  IconInfoCircle,
  IconAlertTriangle,
  IconGasStation,
  IconCircleCheck,
  IconCircleX,
} from '@tabler/icons-react';
import { usePumps } from '@/features/pumps/api/pumps.hooks';
import type { PumpStatus } from '@/types/pumps';

const statusColor: Record<PumpStatus, string> = {
  idle: 'green',
  calling: 'blue',
  authorized: 'cyan',
  fueling: 'teal',
  offline: 'gray',
  error: 'red',
};

const statusLabel: Record<PumpStatus, string> = {
  idle: 'Idle',
  calling: 'Calling',
  authorized: 'Authorized',
  fueling: 'Fueling',
  offline: 'Offline',
  error: 'Error',
};

export function PumpsConfigPanel() {
  const { data: pumps, isLoading, error } = usePumps();

  if (isLoading) {
    return (
      <Center py="xl">
        <Loader size="md" />
      </Center>
    );
  }

  if (error) {
    return (
      <Alert icon={<IconAlertTriangle size={18} />} color="red" variant="light" radius="md">
        Failed to load pump configuration. Please check your server connection.
      </Alert>
    );
  }

  if (!pumps || pumps.length === 0) {
    return (
      <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">
        No pumps found. Pumps will appear here once the PTS controller is connected.
      </Alert>
    );
  }

  return (
    <Stack gap="lg">
      <Alert
        icon={<IconInfoCircle size={18} />}
        color="blue"
        variant="light"
        radius="md"
      >
        Pump configuration is managed by the PTS controller. The values below reflect the current live configuration.
      </Alert>

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {pumps.map((pump) => {
          const isOnline = pump.status !== 'offline' && pump.status !== 'error';

          return (
            <Paper key={pump.id} p="md" radius="md" withBorder>
              <Stack gap="sm">
                {/* Header */}
                <Group justify="space-between" wrap="nowrap">
                  <Group gap="sm" wrap="nowrap">
                    <ThemeIcon
                      size={36}
                      radius="md"
                      color={isOnline ? 'green' : 'gray'}
                      variant="light"
                    >
                      <IconGasStation size={18} stroke={1.5} />
                    </ThemeIcon>
                    <div>
                      <Text fw={600} size="sm" lineClamp={1}>{pump.name}</Text>
                      <Text size="xs" c="dimmed">Pump #{pump.number}</Text>
                    </div>
                  </Group>
                  <Badge color={statusColor[pump.status]} variant="light" size="sm">
                    {statusLabel[pump.status]}
                  </Badge>
                </Group>

                {/* Config fields */}
                <Table withRowBorders={false} verticalSpacing={2} fz="xs">
                  <Table.Tbody>
                    <Table.Tr>
                      <Table.Td c="dimmed" style={{ width: '50%' }}>Pump ID</Table.Td>
                      <Table.Td fw={500}>{pump.id}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">PTS Pump #</Table.Td>
                      <Table.Td fw={500}>{pump.number}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">Nozzles</Table.Td>
                      <Table.Td fw={500}>{pump.nozzles.length}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">Active</Table.Td>
                      <Table.Td>
                        {isOnline ? (
                          <Group gap={4}>
                            <IconCircleCheck size={14} color="var(--mantine-color-green-6)" />
                            <Text size="xs" fw={500} c="green">Yes</Text>
                          </Group>
                        ) : (
                          <Group gap={4}>
                            <IconCircleX size={14} color="var(--mantine-color-gray-5)" />
                            <Text size="xs" fw={500} c="dimmed">Offline</Text>
                          </Group>
                        )}
                      </Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">Last Updated</Table.Td>
                      <Table.Td fw={500}>
                        {pump.lastUpdated
                          ? new Date(pump.lastUpdated).toLocaleTimeString()
                          : '—'}
                      </Table.Td>
                    </Table.Tr>
                  </Table.Tbody>
                </Table>

                {/* Nozzles breakdown */}
                {pump.nozzles.length > 0 && (
                  <div>
                    <Text size="xs" c="dimmed" fw={500} mb={4}>Nozzles</Text>
                    <Group gap={4} wrap="wrap">
                      {pump.nozzles.map((nozzle) => (
                        <Badge key={nozzle.id} variant="outline" size="xs" color="blue">
                          N{nozzle.number}: {nozzle.fuelType}
                        </Badge>
                      ))}
                    </Group>
                  </div>
                )}
              </Stack>
            </Paper>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}
