import { uiText, useUiLanguage } from '@/lib/i18n';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, Navigate } from 'react-router-dom';
import { Alert, Button, Center, Group, Loader, Modal, PasswordInput, Stack, TextInput } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useAccess } from './useAccess';
import { pages, workspace, actions } from './policy';
import {record} from './activity';


type Challenge={action:string; finish:(value?:{username:string;pin:string})=>void};
function ApprovalPrompt() {
  useUiLanguage();
  const [request,setRequest]=useState<Challenge>();
  const [username,setUsername]=useState('');
  const [pin,setPin]=useState('');
  useEffect(()=>{
    const listener=(event:Event)=>{
      const next=(event as CustomEvent<Challenge>).detail;
      if(request) next.finish(); else setRequest(next);
    };
    window.addEventListener('maestro:approval',listener);
    return ()=>window.removeEventListener('maestro:approval',listener);
  },[request]);
  function finish(accept=false){
    if(request)record('Supervisor approval',request.action,accept?'submitted':'cancelled');
    request?.finish(accept?{username,pin}:undefined);
    setPin(''); setUsername(''); setRequest(undefined);
  }
  const action=actions.find(a=>a.id===request?.action);
  return <Modal opened={!!request} onClose={()=>finish()} title={uiText('ui.Supervisor_approval')} centered zIndex={1000}>
    <form onSubmit={e=>{e.preventDefault();finish(true);}}><Stack>
      <strong>{action?.title} · {action?.label}</strong>
      <TextInput required label={uiText('ui.Supervisor_username')} autoComplete="off" value={username} onChange={e=>setUsername(e.currentTarget.value)}/>
      <PasswordInput required label={uiText('ui.Supervisor_PIN')} autoComplete="off" inputMode="numeric" value={pin} onChange={e=>setPin(e.currentTarget.value)}/>
      <Button type="submit" color="pink" disabled={!username.trim()||!/^\d{6,12}$/.test(pin)}>{uiText('ui.Authorize_action')}</Button>
    </Stack></form>
  </Modal>;
}

export function AccessGate({children}:{children:ReactNode}) {
  useUiLanguage();
  const {session,allows,blocked}=useAccess(true);
  const {logout}=useAuth();
  const {pathname}=useLocation();
  const denied=!session.isPending&&!allows(pathname);
  useEffect(()=>{
    if(session.isPending)return;
    record(denied?'Access denied':'Page opened',pathname,denied?'denied':'opened');
  },[pathname,denied,session.isPending]);
  if(session.isPending) return <Center h="100vh"><Loader color="pink"/></Center>;
  if(session.isError || !allows(pathname)) {
    const home=['/dashboard',...workspace.map(([key])=>'/me/'+key),'/pos-terminal','/fuel-pos/transactions','/tank-stock/charts','/tank-stock/manual','/tank-stock/history','/monitoring/tanks','/monitoring/pumps',
      '/station-shifts','/reports','/reports/revenue-summary','/reports/shift-summary','/fuel-pos/accounts','/fuel-deliveries',
      '/inventory','/attendants','/security','/forecourt/unit-master','/forecourt/fuel-prices','/settings',...pages.map(([key])=>'/settings/'+key)].find(allows);
    if(home) return <Navigate to={home} replace/>;
    return <Center h="100vh"><Alert color="pink" title={uiText('ui.Station_access_unavailable')}>
      {blocked||session.error?.message||uiText('ui.Ask_the_station_administrator_to_assign_a_role')}
      <Group mt="md"><Button onClick={()=>void session.refetch()}>{uiText('common.retry')}</Button><Button variant="default" onClick={logout}>{uiText('ui.Sign_out')}</Button></Group>
    </Alert></Center>;
  }
  return <>{children}<ApprovalPrompt/></>;
}
