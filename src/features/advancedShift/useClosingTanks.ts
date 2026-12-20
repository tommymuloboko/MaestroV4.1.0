import { useState } from 'react';
import { useDataSource } from '@/context/DataSourceContext';
import { createInitialSimTanks } from '@/features/monitoring/simulators/tankSimulator';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { getTanks } from '@/features/tanks/api/tanks.api';

export function useClosingTanks() {
  const { useSimulator } = useDataSource();
  const [sim] = useState(createInitialSimTanks);
  const query = useQuery({queryKey:queryKeys.tanks.list(), queryFn:getTanks, enabled:!useSimulator});
  const tanks = useSimulator ? sim : query.data ?? [];
  return { tanks, loading: !useSimulator && query.isLoading, retry: query.refetch, simulated: useSimulator };
}
