import { rememberOpenDay } from './lock';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api/client';
import type { Closing } from './closing';
import { catStamp,catTime } from '../reports/liveRows';
import type { Notice } from '../notifications/alerts';

export type Review={station:string;day:string;version:string;result:Closing;canClose:boolean};
export type Report=Review & {manager:string;approvals:string[];closedAt:string;next:string};
export type Status={station:string;day:string;closing:string;canClose:boolean;report:Report|null;syncedAt:string|null;pending:number};
export const localKey=(station:string)=>'maestro-day-end-schedule-'+station;
export function schedule(station:string){
  const value=localStorage.getItem(localKey(station));
  if(value){
    const [day,closing]=value.split('|');
    if(/^\d{4}-\d\d-\d\d$/.test(day)&&/^\d\d:\d\d$/.test(closing))return {day,closing};
  }
  return {day:catStamp(Date.now()).slice(0,10),closing:'23:59'};
}
export function useDayEnd(station:string,day=''){
  const {user}=useAuth();
  useEffect(()=>{
    if(!station||day)return;
    const key=localKey(station);
    if(!localStorage.getItem(key)){
      const first=schedule(station);
      localStorage.setItem(key,first.day+'|'+first.closing);
    }
  },[station,day]);
  return useQuery({queryKey:['day-end',station,day,user?.id,user?.role],enabled:!!station,retry:false,refetchInterval:60000,staleTime:30000,
    queryFn:async()=>{
      const status=await api.get<Status>('/day-end/status'+(day?'?day='+day:''),{signal:AbortSignal.timeout(10000)});
      if(status.station!==station||!status.day||!status.closing)throw new Error('Invalid station status');
      if(day&&status.report&&status.report.day!==day)throw new Error('Closing report date mismatch');
      rememberOpenDay(station,status.day);
      localStorage.setItem(localKey(station),status.day+'|'+status.closing);
      return status;
    }});
}
export function dayEndNotices(station:string,now:Date,status?:Status):Notice[]{
  if(!station)return [];
  const saved=schedule(station);
  const {day,closing}=status??saved;
  const due=catTime(day+'T'+closing+':00');
  const delta=now.getTime()-due;
  if(!Number.isFinite(delta)||delta< -600000)return [];
  const late=delta>=0;
  return [{id:'day-end-'+day+(late?'-late':''),title:late?(status?'Day End overdue':'Verify Day End status'):'Run Day End',
    reminder:true,message:day+' · Scheduled close '+closing+' CAT. '+(!status?'Station closure unconfirmed.':late?'Manager review required.':'Validate the business day before closing.'),
    to:'/run-day-end?day='+day}];
}
