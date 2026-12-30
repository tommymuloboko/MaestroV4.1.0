import {useQuery} from '@tanstack/react-query';
import {getStoredUser,getStoredStationId} from '@/lib/storage/secureStore';
import {stationShifts} from '@/features/reports/stationShifts';
import {shiftLabels} from './shiftLabels';

const fallback=shiftLabels([]);
export function useShiftLabels(){
  const station=getStoredUser()?.stationId||getStoredStationId()||'';
  const query=useQuery({
    queryKey:['stationShifts','list',station,'management'],
    queryFn:()=>stationShifts(station),
    enabled:!!station,staleTime:30000,select:shiftLabels,
  });
  return query.data??fallback;
}
