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
  Progress,
  Tooltip,
} from '@mantine/core';
import {
  IconInfoCircle,
  IconDroplet,
  IconAlertTriangle,
  IconTemperature,
  IconRulerMeasure,
} from '@tabler/icons-react';
import { useTanks } from '@/features/tanks/api/tanks.hooks';
import type { TankStatus } from '@/types/tanks';

const statusColor: Record<TankStatus, string> = {
  normal: 'green',
  low: 'yellow',
  critical: 'red',
  overfill: 'orange',
  offline: 'gray',
  sensor_fault: 'grape',
  water_detected: 'cyan',
};

const statusLabel: Record<TankStatus, string> = {
  normal: 'Normal',
  low: 'Low',
  critical: 'Critical',
  overfill: 'Overfill',
  offline: 'Offline',
  sensor_fault: 'Sensor Fault',
  water_detected: 'Water Detected',
};

export function TanksConfigPanel() {
  const { data: tanks, isLoading, error } = useTanks();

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
        Failed to load tank configuration. Please check your server connection.
      </Alert>
    );
  }

  if (!tanks || tanks.length === 0) {
    return (
      <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">
        No tanks found. Tanks will appear here once the PTS controller is connected.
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
        Tank configuration is managed by the PTS ATG controller. The values below reflect the current live configuration.
      </Alert>

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        {tanks.map((tank) => {
          const fillPct = tank.capacity > 0 ? Math.min(100, (tank.currentVolume / tank.capacity) * 100) : 0;
          const fillColor =
            tank.status === 'critical' ? 'red'
            : tank.status === 'low' ? 'yellow'
            : tank.status === 'overfill' ? 'orange'
            : 'green';

          return (
            <Paper key={tank.id} p="md" radius="md" withBorder>
              <Stack gap="sm">
                {/* Header */}
                <Group justify="space-between" wrap="nowrap">
                  <Group gap="sm" wrap="nowrap">
                    <ThemeIcon size={36} radius="md" color="cyan" variant="light">
                      <IconDroplet size={18} stroke={1.5} />
                    </ThemeIcon>
                    <div>
                      <Text fw={600} size="sm" lineClamp={1}>{tank.name}</Text>
                      <Text size="xs" c="dimmed">Tank #{tank.number}</Text>
                    </div>
                  </Group>
                  <Badge color={statusColor[tank.status]} variant="light" size="sm">
                    {statusLabel[tank.status]}
                  </Badge>
                </Group>

                {/* Fuel type */}
                <Group gap="xs">
                  <Text size="xs" c="dimmed" fw={500}>Fuel Type:</Text>
                  <Text size="xs" fw={600}>{tank.fuelType || '-'}</Text>
                </Group>

                {/* Fill level */}
                <div>
                  <Group justify="space-between" mb={4}>
                    <Text size="xs" c="dimmed">Fill Level</Text>
                    <Text size="xs" fw={600}>{fillPct.toFixed(1)}%</Text>
                  </Group>
                  <Progress value={fillPct} color={fillColor} size="sm" radius="xl" />
                  <Group justify="space-between" mt={4}>
                    <Text size="xs" c="dimmed">
                      {tank.currentVolume.toLocaleString()} L
                    </Text>
                    <Text size="xs" c="dimmed">
                      / {tank.capacity.toLocaleString()} L
                    </Text>
                  </Group>
                </div>

                {/* Config fields table */}
                <Table withRowBorders={false} verticalSpacing={2} fz="xs">
                  <Table.Tbody>
                    <Table.Tr>
                      <Table.Td c="dimmed" style={{ width: '50%' }}>
                        <Group gap={4} wrap="nowrap">
                          <IconRulerMeasure size={12} />
                          Capacity
                        </Group>
                      </Table.Td>
                      <Table.Td fw={500}>{tank.capacity.toLocaleString()} L</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">
                        <Group gap={4} wrap="nowrap">
                          <IconAlertTriangle size={12} />
                          Low Threshold
                        </Group>
                      </Table.Td>
                      <Table.Td fw={500}>
                        <Tooltip label={`${tank.lowThreshold} L`} withArrow>
                          <Badge color="yellow" variant="dot" size="xs">
                            {tank.lowThreshold.toLocaleString()} L
                          </Badge>
                        </Tooltip>
                      </Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">Critical Threshold</Table.Td>
                      <Table.Td fw={500}>
                        <Badge color="red" variant="dot" size="xs">
                          {tank.criticalThreshold.toLocaleString()} L
                        </Badge>
                      </Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">High Threshold</Table.Td>
                      <Table.Td fw={500}>
                        <Badge color="orange" variant="dot" size="xs">
                          {tank.highThreshold.toLocaleString()} L
                        </Badge>
                      </Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">
                        <Group gap={4} wrap="nowrap">
                          <IconTemperature size={12} />
                          Temperature
                        </Group>
                      </Table.Td>
                      <Table.Td fw={500}>
                        {tank.temperature !== undefined ? `${tank.temperature.toFixed(1)} °C` : '-'}
                      </Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">ATG Source</Table.Td>
                      <Table.Td fw={500}>{tank.atgSource || '-'}</Table.Td>
                    </Table.Tr>
                  </Table.Tbody>
                </Table>
              </Stack>
            </Paper>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}
