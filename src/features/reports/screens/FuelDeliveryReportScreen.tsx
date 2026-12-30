import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, useEffect } from 'react';
import { Center, Loader, Text, Stack } from '@mantine/core';
import { IconTruckDelivery } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { FuelDeliveryReport } from '@/features/tanks/components/FuelDeliveryReport';
import { getApiService } from '@/lib/api/apiAdapter';
import type { Tank } from '@/types/tanks';

export function FuelDeliveryReportScreen() {
  useUiLanguage();
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const api = await getApiService();
        const data = await api.getTanks();
        if (mounted) {
          setTanks(
            Array.isArray(data)
              ? data.map((tank) => ({
                  ...tank,
                  deliveries: Array.isArray(tank.deliveries) ? tank.deliveries : [],
                  alarms: Array.isArray(tank.alarms) ? tank.alarms : [],
                }))
              : []
          );
        }
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load tanks');
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  return (
    <Screen
      title={uiText('reports.fuelDelivery.title')}
      actions={
        <Text size="xs" c="dimmed">{uiText('reports.fuelDelivery.autoDetected')}</Text>
      }
    >
      {isLoading && (
        <Center h={200}>
          <Loader size="lg" />
        </Center>
      )}

      {!isLoading && error && (
        <Center h={200}>
          <Stack align="center" gap="xs">
            <IconTruckDelivery size={36} color="#cbd5e1" />
            <Text c="red" size="sm">{error}</Text>
          </Stack>
        </Center>
      )}

      {!isLoading && !error && tanks.length === 0 && (
        <Center h={200}>
          <Stack align="center" gap="xs">
            <IconTruckDelivery size={36} color="#cbd5e1" />
            <Text c="dimmed" size="sm">{uiText('tanks.noTanks')}</Text>
          </Stack>
        </Center>
      )}

      {!isLoading && !error && tanks.length > 0 && (
        <FuelDeliveryReport tanks={tanks} />
      )}
    </Screen>
  );
}
