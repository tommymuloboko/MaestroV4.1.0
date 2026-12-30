import { uiText, useUiLanguage } from '@/lib/i18n';
import { Stack, TextInput, Button, Alert, Paper, Group, Text, ThemeIcon, SimpleGrid } from '@mantine/core';
import { useForm } from '@mantine/form';
import { IconInfoCircle, IconBuilding, IconId, IconDeviceFloppy, IconCheck } from '@tabler/icons-react';
import { useStationConfig } from '@/hooks/useStationConfig';
import { notifications } from '@mantine/notifications';
import { RegionPanel } from './RegionPanel';

interface StationConfigFormData {
  stationId: string;
  stationName: string;
}

export function StationConfigPanel() {
  useUiLanguage();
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
      title: uiText('ui.Settings_Saved'),
      message: uiText('ui.Station_configuration_has_been_updated_successfully'),
      color: 'green',
      icon: <IconCheck size={16} />,
    });
  };

  return (
    <Stack gap="lg">
    <RegionPanel />
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <Stack gap="lg">
        <Alert
          icon={<IconInfoCircle size={18} />}
          color="blue"
          variant="light"
          radius="md"
        >{uiText('ui.Configure_your_station_identification_To_change_the_server_conne')}</Alert>

        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          <Paper p="md" radius="md" withBorder bg="var(--grey-50)">
            <Stack gap="md">
              <Group gap="sm">
                <ThemeIcon size={32} radius="md" color="blue" variant="light">
                  <IconId size={16} stroke={1.5} />
                </ThemeIcon>
                <Text fw={600} size="sm">{uiText('ui.Station_Identification')}</Text>
              </Group>

              <TextInput
                label={uiText('settings.stationPanel.stationId')}
                description={uiText('settings.stationPanel.stationIdDesc')}
                placeholder={uiText('settings.stationPanel.stationIdPlaceholder')}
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
                <Text fw={600} size="sm">{uiText('ui.Station_Details')}</Text>
              </Group>

              <TextInput
                label={uiText('settings.stationPanel.stationName')}
                description={uiText('settings.stationPanel.stationNameDesc')}
                placeholder={uiText('settings.stationPanel.stationNamePlaceholder')}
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
          >{uiText('settings.stationPanel.saveConfig')}</Button>
        </Group>
      </Stack>
    </form>
    </Stack>
  );
}
