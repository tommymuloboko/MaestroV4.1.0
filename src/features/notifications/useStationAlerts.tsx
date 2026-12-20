import { useEffect,useRef } from 'react';
import { notifications } from '@mantine/notifications';
import { useNavigate } from 'react-router-dom';
import type { Notice } from './alerts';
import { StationAlert } from './StationAlert';

export function useStationAlerts(items:Notice[],station:string){
  const navigate=useNavigate();
  const prior=useRef(new Map<string,Notice[]>());
  useEffect(()=>{
    const groups=new Map<string,Notice[]>();
    for(const item of items){
      if(item.id.startsWith('offline-pump:')) continue;
      const id=station+'/'+item.title+'/'+item.to;
      const list=groups.get(id)??[];
      list.push(item);
      groups.set(id,list);
    }
    for(const id of prior.current.keys()) if(!groups.has(id)) notifications.hide(id);
    for(const [id,notices] of groups){
      const previous=prior.current.get(id)??[];
      if(JSON.stringify(previous)===JSON.stringify(notices)) continue;
      const dismiss=()=>notifications.hide(id);
      const view=()=>{dismiss();navigate(notices[0].to);};
      const options={id,position:'bottom-right' as const,autoClose:12000,withCloseButton:false,
        className:'pump-outage-toast',color:'#f00062',radius:'lg',
        message:<StationAlert notices={notices} view={view} dismiss={dismiss}/>};
      if(notices.some(item=>!previous.some(n=>n.id===item.id))){
        notifications.show(options);
      }
      if(previous.length) notifications.update(options);
    }
    prior.current=groups;
  },[items,station,navigate]);
  useEffect(()=>()=>{for(const id of prior.current.keys()) notifications.hide(id);prior.current.clear();},[station]);
}
