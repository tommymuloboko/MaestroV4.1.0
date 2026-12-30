import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {
  Card,
  Group,
  Text,
  Badge,
  Loader,
  Center,
  SimpleGrid,
  Stack,
  ThemeIcon,
  Button,
  Alert,
} from '@mantine/core';
import { IconDroplet, IconRefresh, IconAlertCircle } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { useFuelPrices } from '../api/forecourt.hooks';

export function FuelPricesScreen() {
  useUiLanguage();
  const { data, isLoading, isError, error, refetch, isFetching } = useFuelPrices();

  if (isLoading) {
    return (
      <Screen title={uiText('nav.fuelPrices')}>
        <Center h={300}>
          <Loader size="lg" />
        </Center>
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title={uiText('nav.fuelPrices')}>
        <Alert icon={<IconAlertCircle size={16} />} color="red" title={uiText('forecourt.fuelPrices.errorLoading')}>
          {(error as Error)?.message || uiText('forecourt.fuelPrices.couldNotConnect')}
        </Alert>
      </Screen>
    );
  }

  const fuelGrades = data?.fuel_grades ?? [];

  return (
    <Screen
      title={uiText('nav.fuelPrices')}
      actions={
        <Button
          variant="light"
          leftSection={<IconRefresh size={16} />}
          onClick={() => refetch()}
          loading={isFetching}
        >{uiText('common.refresh')}</Button>
      }
    >
      <Stack gap="md">
        <Group gap="xs">
          <Text size="sm" c="dimmed">{uiText('forecourt.fuelPrices.liveFromPts')}</Text>
          {data?.timestamp && (
            <Badge size="sm" variant="light" color="blue">{uiText('forecourt.fuelPrices.updated') + ' '}{new Date(data.timestamp).toLocaleTimeString()}
            </Badge>
          )}
          <Badge size="sm" variant="light" color="gray">{uiText('forecourt.fuelPrices.autoRefresh')}</Badge>
        </Group>

        {fuelGrades.length === 0 ? (
          <Alert icon={<IconAlertCircle size={16} />} color="yellow">{uiText('forecourt.fuelPrices.noGrades')}</Alert>
        ) : (
          <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 4 }} spacing="md">
            {fuelGrades.map((fg) => (
              <Card key={fg.Id} shadow="sm" padding="lg" radius="md" withBorder>
                <Group justify="space-between" mb="sm">
                  <Group gap="sm">
                    <ThemeIcon
                      size={40}
                      radius="md"
                      variant="light"
                      color={getGradeColor(fg.Id)}
                    >
                      <IconDroplet size={22} />
                    </ThemeIcon>
                    <div>
                      <Text fw={600} size="md">
                        {fg.Name || `Grade ${fg.Id}`}
                      </Text>
                      <Text size="xs" c="dimmed">{uiText('ui.ID') + ' '}{fg.Id}
                      </Text>
                    </div>
                  </Group>
                </Group>

                <Card.Section withBorder inheritPadding py="sm">
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">{uiText('forecourt.fuelPrices.pricePerLitre')}</Text>
                    <Text size="xl" fw={700} c={getGradeColor(fg.Id)}>
                      {stationCurrency.symbol}{Number(fg.Price).toFixed(2)}
                    </Text>
                  </Group>
                </Card.Section>
              </Card>
            ))}
          </SimpleGrid>
        )}
      </Stack>
    </Screen>
  );
}

function getGradeColor(id: number): string {
  const colors = ['blue', 'green', 'orange', 'grape', 'teal', 'red', 'cyan', 'pink', 'indigo', 'yellow'];
  return colors[(id - 1) % colors.length];
}
