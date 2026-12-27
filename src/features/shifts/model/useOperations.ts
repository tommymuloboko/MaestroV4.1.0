import {getRfidTags} from '@/features/rfidTags/api/rfidTags.api';
import {identifySales} from './saleAttendants';
import {useQuery} from '@tanstack/react-query';
import {useLivePumps} from '@/hooks/useLivePumps';
import {getStoredStationId,getStoredUser} from '@/lib/storage/secureStore';
import {readSales} from '../api/stationShifts.hooks';
import {loadTankHistory} from '../../reports/loadTankHistory';
import {catStamp,catTime} from '../../reports/liveRows';
import {delivered,operationSections} from './shiftOperations';
import type {Item} from '../components/Handover';

export const operationStation=()=>getStoredUser()?.stationId||getStoredStationId()||'';
export async function shiftDeliveries(start:string,end?:string|null){
  const until=end||new Date().toISOString();
  const history=await loadTankHistory({from:catStamp(catTime(start)),to:catStamp(catTime(until))},true,false);
  if(!history.length||history.some(t=>t.scanned&&!t.deliveries.length&&t.readings.length<2))return null;
  return delivered(history.flatMap(h=>h.deliveries),start,until);
}
export function useShiftDeliveries(start?:string,end?:string|null){
  return useQuery({queryKey:['shift-deliveries',operationStation(),start,end],enabled:!!start,
    queryFn:()=>shiftDeliveries(start!,end),retry:false,refetchInterval:end?false:60000});
}
export function useLiveOperations(start?:string,end?:string|null){
  const delivery=useShiftDeliveries(start,end);
  const live=useLivePumps();
  return {pumps:end||live.isError?undefined:live.data,offload:delivery.data};
}
type RecordInput=Pick<Item,'id'|'start_datetime'|'end_datetime'|'reconciliation'> & {
  snapshot:Pick<Item['snapshot'],'transactions'|'attendants'>&{tanks:Parameters<typeof operationSections>[0]['tanks']}
};
export async function closingData(item:RecordInput){
  const {id,start_datetime:start,end_datetime:end,snapshot:s}=item;
  const [tx,offload,tags]=await Promise.all([
    readSales(id).then(response=>response.transactions).catch(()=>undefined),
    shiftDeliveries(start,end).catch(()=>null),
    getRfidTags().catch(()=>[])
  ]);
  const sales=tx?.length===s.transactions?identifySales(tx,tags):undefined;
  const operations=operationSections({station:operationStation(),id,start,end,sales,
    sheet:item.reconciliation?.sheet,tanks:s.tanks,attendants:s.attendants,offload});
  return {sales,operations};
}
export async function closedOperations(item:RecordInput){
  return (await closingData(item)).operations;
}
