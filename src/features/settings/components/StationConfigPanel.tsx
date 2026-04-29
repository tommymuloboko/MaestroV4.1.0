import { Stack, TextInput, Button, Alert, Paper, Group, Text, ThemeIcon, SimpleGrid } from '@mantine/core';
import { useForm } from '@mantine/form';
import { IconInfoCircle, IconBuilding, IconId, IconDeviceFloppy, IconCheck } from '@tabler/icons-react';
import { useStationConfig } from '@/hooks/useStationConfig';
import { notifications } from '@mantine/notifications';

interface StationConfigFormData {
  stationId: string;
  stationName: string;
}

export function StationConfigPanel() {
  const { stationId, stationName, updateConfig } = useStationConfig();

  const form = useForm<StationConfigFormData>({
    initialValues: {
      stationId: stationId ?? '',
      stationName: stationName ?? '',
    },
    validate: {
      stationId: (value) => (value ? null : 'Station ID is required'),
      stationName: (value) => (value ? null : 'Station name is required'),
    },
  });

  const handleSubmit = (values: StationConfigFormData) => {
    updateConfig(values);
    notifications.show({
      title: 'Settings Saved',
      message: 'Station configuration has been updated successfully.',
      color: 'green',
      icon: <IconCheck size={16} />,
    });
  };

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <Stack gap="lg">
        <Alert
          icon={<IconInfoCircle size={18} />}
          color="blue"
          variant="light"
          radius="md"
        >
          Configure your station identification. To change the server connection, use the Server Connection tab.
        </Alert>

        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          <Paper p="md" radius="md" withBorder bg="var(--grey-50)">
            <Stack gap="md">
              <Group gap="sm">
                <ThemeIcon size={32} radius="md" color="blue" variant="light">
                  <IconId size={16} stroke={1.5} />
                </ThemeIcon>
                <Text fw={600} size="sm">Station Identification</Text>
              </Group>

              <TextInput
                label="Station ID"
                description="Unique identifier for your station"
                placeholder="e.g., station-001"
                leftSection={<IconId size={16} />}
                {...form.getInputProps('stationId')}
              />
            </Stack>
          </Paper>

          <Paper p="md" radius="md" withBorder bg="var(--grey-50)">
            <Stack gap="md">
              <Group gap="sm">
                <ThemeIcon size={32} radius="md" color="green" variant="light">
                  <IconBuilding size={16} stroke={1.5} />
                </ThemeIcon>
                <Text fw={600} size="sm">Station Details</Text>
              </Group>

              <TextInput
                label="Station Name"
                description="Display name for your station"
                placeholder="e.g., Main Street Station"
                leftSection={<IconBuilding size={16} />}
                {...form.getInputProps('stationName')}
              />
            </Stack>
          </Paper>
        </SimpleGrid>

        <Group>
          <Button
            type="submit"
            leftSection={<IconDeviceFloppy size={16} />}
            color="brand"
          >
            Save Configuration
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
