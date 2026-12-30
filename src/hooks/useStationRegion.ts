import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { useAccess } from '@/features/access/useAccess';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { env } from '@/config/env';
import { initialRegion, regionFor, type RegionChoice, type StationRegion } from '@/config/stationDefaults';

type Reply = StationRegion & { station: string };
const endpoint = '/handover/region';

function verify(data: Reply, station: string) {
  if (data?.station !== station) throw Error('The station changed. Reload settings.');
  const expected = regionFor(data);
  if (data.currency?.code !== expected.currency.code || data.vatRate !== expected.vatRate) {
    throw Error('Currency or VAT profiles differ. Update the station and desktop together.');
  }
  return expected;
}

function cached(key: string) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return regionFor(JSON.parse(raw));
  } catch { /* Ignore damaged device preferences. */ }
  return initialRegion;
}

export function useStationRegion() {
  const { user } = useAuth();
  const { session, can } = useAccess();
  const client = useQueryClient();
  const station = user?.stationId ?? '';
  const scope = JSON.stringify([env.apiUrl, user?.companyId, station]);
  const key = 'maestro.region.v1:' + scope;
  const queryKey = ['station-region', scope, user?.id];
  const query = useQuery({
    queryKey, enabled: !!station && !!session.data, retry: false, staleTime: 30000, refetchInterval: 60000,
    queryFn: async ({signal}) => {
      try {
        const region = verify(await api.get<Reply>(endpoint, {signal, cache:'no-store'}), station);
        try { localStorage.setItem(key, JSON.stringify(region)); } catch { /* Server remains authoritative. */ }
        return {region, local:false};
      } catch (error) {
        if (!session.data?.legacy || !ApiError.isNotFound(error)) throw error;
        return {region:cached(key), local:true};
      }
    }
  });
  const save = async (choice: RegionChoice) => {
    if (!station || !can('settings.stations') || !query.data || query.isError) throw Error('Station settings are unavailable.');
    const local = query.data.local;
    const region = local ? regionFor(choice) :
      verify(await api.post<Reply>(endpoint, {...choice, stationId:station}), station);
    await client.cancelQueries({queryKey});
    try { localStorage.setItem(key, JSON.stringify(region)); } catch {
      if (local) throw Error('Could not save settings on this PC.');
    }
    client.setQueryData(queryKey, {region, local});
    void client.invalidateQueries({queryKey:['cashier',env.apiUrl,station]});
    return region;
  };
  return {
    region:query.data?.region ?? cached(key), local:query.data?.local,
    error:query.error, loading:query.isPending, reload:query.refetch,
    save:can('settings.stations') && query.data && !query.isError ? save : undefined
  };
}
