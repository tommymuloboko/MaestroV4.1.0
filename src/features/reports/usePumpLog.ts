import { useEffect } from 'react';
import { useLivePumps } from '@/hooks/useLivePumps';
import { useWebSocket } from '@/context/WebSocketContext';
import { useAuth } from '@/hooks/useAuth';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { observe,type Observation } from './pumpData';
import { shiftDay } from './fuelData';

export const logKey=(station:string,day:string)=>'maestro_pump_log_'+station+'_'+day;

export function usePumpLog(){
  const {user}=useAuth();
  const station=user?.stationId || getStoredStationId();
  const {wsStatus}=useWebSocket();
  const {data,dataUpdatedAt,isError,errorUpdatedAt}=useLivePumps();
  useEffect(()=>{
    if(!station) return;
    const now=Date.now();
    const day=getLocalDayKey(new Date(now));
    const key=logKey(station,day);
    try {
      const raw=localStorage.getItem(key);
      if(!raw){
        const prefix=logKey(station,'');
        const cutoff=shiftDay(day,-6);
        for(const item of Object.keys(localStorage)){
          if(item.startsWith(prefix) && item.slice(prefix.length)<cutoff) localStorage.removeItem(item);
        }
      }
      const log:Observation[]=raw?JSON.parse(raw):[];
      observe(log,null,wsStatus,now);
      if(!isError && now-dataUpdatedAt<5000){
        for(const pump of data??[]) observe(log,pump.number,pump.status,dataUpdatedAt);
      }
      localStorage.setItem(key,JSON.stringify(log.slice(0,3000)));
      window.dispatchEvent(new Event('pump-log-update'));
    } catch {
      window.dispatchEvent(new Event('pump-log-error'));
    }
  },[station,wsStatus,data,dataUpdatedAt,isError,errorUpdatedAt]);
}
