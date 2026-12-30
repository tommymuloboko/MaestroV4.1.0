import { uiText, useUiLanguage } from '@/lib/i18n';
import { useCallback,useEffect,useLayoutEffect,useRef } from 'react';
import { notifications } from '@mantine/notifications';
import { useNavigate } from 'react-router-dom';
import type { Notice } from './alerts';
import { StationAlert } from './StationAlert';
import { takeUnshown } from './shownAlerts';

export function useAlertNavigation(navigationLocked:boolean){
  useUiLanguage();
  const navigate=useNavigate();
  // A toast may have opened before the cashier added an item.
  const locked=useRef(navigationLocked);
  useLayoutEffect(()=>{locked.current=navigationLocked;},[navigationLocked]);
  return useCallback((path:string)=>{
    if(locked.current){
      notifications.show({message:uiText('ui.Hold_or_finish_the_current_sale_before_opening_another_page')});
      return;
    }
    navigate(path);
  },[navigate]);
}

export function useStationAlerts(items:Notice[],station:string,navigationLocked=false){
  const navigate=useAlertNavigation(navigationLocked);
  const visible=useRef(new Set<string>());
  useEffect(()=>{
    const groups=new Map<string,Notice[]>();
    for(const item of items){
      if(item.id.startsWith('offline-pump:')) continue;
      const id=station+'/'+item.title+'/'+item.to;
      const list=groups.get(id)??[];
      list.push(item);
      groups.set(id,list);
    }
    for(const id of visible.current) if(!groups.has(id)){notifications.hide(id);visible.current.delete(id);}
    for(const [id,notices] of groups){
      // Pop up only alerts not already shown today; the bell lists the rest.
      if(!takeUnshown(station,notices.map(n=>n.id)).length) continue;
      const dismiss=()=>{notifications.hide(id);visible.current.delete(id);};
      const view=()=>{dismiss();navigate(notices[0].to);};
      notifications.show({id,position:'bottom-right',autoClose:12000,withCloseButton:false,
        className:'pump-outage-toast',color:'#f00062',radius:'lg',
        message:<StationAlert notices={notices} view={view} dismiss={dismiss}/>});
      visible.current.add(id);
    }
  },[items,station,navigate]);
  useEffect(()=>{
    const shown=visible.current;
    return ()=>{for(const id of shown) notifications.hide(id);shown.clear();};
  },[station]);
}
