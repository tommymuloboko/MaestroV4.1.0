import { uiText, useUiLanguage } from '@/lib/i18n';
import { Alert, Loader, Paper, Stack, Text, Title } from '@mantine/core';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api/client';
import { workspace } from './policy';

export function PersonalScreen(){
  useUiLanguage();
  const {section}=useParams();
  const {user}=useAuth();
  const query=useQuery({queryKey:['personal',user?.id,user?.stationId,section],
    queryFn:()=>api.get<{title:string;detail:string;value:string}[]>('/access/self/'+section),
    retry:false,refetchInterval:30000});
  return <Stack><Title order={2}>{workspace.find(([id])=>id===section)?.[1]}</Title>
    <Text c="dimmed">{user?.name}</Text>
    {query.isPending?<Loader/>:query.isError?<Alert color="orange">{uiText('ui.Personal_records_are_unavailable_Check_the_station_access_servic')}</Alert>:
      !query.data.length?<Text>{uiText('ui.No_records_for_this_station')}</Text>:query.data.map((row,i)=>
        <Paper withBorder key={i} radius="md" p="md"><Text fw={700}>{row.title}</Text><Text>{row.detail}</Text><b>{row.value}</b></Paper>)}
  </Stack>;
}
