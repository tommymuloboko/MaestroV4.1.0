import { useQuery } from '@tanstack/react-query';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getAttendants } from '@/features/attendants/api/attendants.api';
import { getRfidTags } from '@/features/rfidTags/api/rfidTags.api';
import { getRfidTransactions } from '@/features/rfidTags/api/rfidTransactions.api';
import { dispensingAttendant } from './dispensingAttendant';
import { useLivePumps } from '@/hooks/useLivePumps';

export function useMonitoredPumps(){
  const live=useLivePumps();
  const {stationId}=useStationConfig();
  const source=live.data??[];
  const pending=source.filter(p=>p.status==='fueling'&&p.currentTransaction&&!p.currentTransaction.attendant);
  const enabled=!!stationId && pending.length>0;
  const staff=useQuery({
    queryKey:['attendants','list',stationId,'pump-monitor'],enabled,
    queryFn:()=>getAttendants({station_id:stationId??undefined}),staleTime:60000,retry:1,
  });
  const tags=useQuery({
    queryKey:['rfid-tags','list',stationId,'pump-monitor'],enabled,
    queryFn:()=>getRfidTags({is_active:true,assigned:true}),staleTime:30000,refetchInterval:60000,retry:1,
  });
  const rfid=useQuery({
    queryKey:['pump-monitor','rfid-transactions',stationId],
    enabled:enabled&&pending.some(p=>p.currentTransaction?.transactionNumber||p.currentTransaction?.startTime),
    queryFn:()=>getRfidTransactions({limit:100}),refetchInterval:10000,retry:1,
  });
  const pumps=source.map(p=>{
    if(p.status!=='fueling'||!p.currentTransaction)return p;
    const attendant=dispensingAttendant(p,staff.data??[],tags.data??[],rfid.data??[]);
    return {...p,currentTransaction:{...p.currentTransaction,attendant}};
  });
  return {live,pumps};
}
