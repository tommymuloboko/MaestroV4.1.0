import { useState, useEffect } from 'react';
import { Center, Loader, Text } from '@mantine/core';
import { FuelDeliveryReport } from '@/features/tanks/components/FuelDeliveryReport';
import { getApiService } from '@/lib/api/apiAdapter';
import type { Tank } from '@/types/tanks';

export function FuelDeliveryReportView() {
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const api = await getApiService();
        const data = await api.getTanks();
        if (mounted) setTanks(Array.isArray(data) ? data : []);
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load tanks');
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  if (isLoading) {
    return <Center h={120}><Loader size="md" /></Center>;
  }

  if (error) {
    return <Text c="red" size="sm">{error}</Text>;
  }

  return <FuelDeliveryReport tanks={tanks} />;
}
