import { useEffect, useRef } from 'react';
import { useAlertNavigation } from './useStationAlerts';
import { notifications } from '@mantine/notifications';
import type { Pump } from '@/types/pumps';
import { paths } from '@/routes/paths';
import { PumpOfflineAlert } from './PumpOfflineAlert';
import { takeUnshown } from './shownAlerts';

export function usePumpOfflineAlert(data:{reported:Pump[];total:number;unknown:number}|undefined,station:string,navigationLocked:boolean){
  const navigate=useAlertNavigation(navigationLocked);
  const id='pump-offline-'+station;
  const previous=useRef<number[]>([]);
  const numbers=data?.reported.filter(p=>p.status==='offline').map(p=>p.number).sort((a,b)=>a-b).join(',');
  const total=data?.total;
  const unknown=data?.unknown??0;
  useEffect(()=>{
    if(numbers===undefined || total===undefined){previous.current=[];notifications.hide(id);return;}
    const offline=numbers?numbers.split(',').map(Number):[];
    // Pop up only for pumps not already reported today; the bell keeps the list.
    const fresh=takeUnshown(station,offline.filter(number=>!previous.current.includes(number)).map(n=>'offline-pump:'+n)).length>0;
    previous.current=offline;
    const dismiss=()=>notifications.hide(id);
    if(!offline.length){dismiss();return;}
    const view=()=>{
      dismiss();
      navigate(paths.monitoringPumps+'?status=offline');
    };
    const message=<PumpOfflineAlert total={total} unknown={unknown} offline={offline} view={view} dismiss={dismiss}/>;
    const options={id,message,position:'bottom-right' as const,autoClose:12000,withCloseButton:false,
      className:'pump-outage-toast',color:'#f00062',radius:'lg'};
    if(fresh){
      dismiss();
      notifications.show(options);
    }
  },[id,navigate,numbers,total,unknown,station]);
  useEffect(()=>()=>{previous.current=[];notifications.hide(id);},[id]);
}
