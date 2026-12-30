import { uiLabel, uiText } from '@/lib/i18n';
import {AttendantDialog} from './AttendantDialog'
import {useQuery} from '@tanstack/react-query'
import {getRfidTags} from '../../rfidTags/api/rfidTags.api'
import {env} from '@/config/env'
import { useAccess } from '@/features/access/useAccess';
/**
 * AttendantsScreen - full CRUD for attendants.
 * Lists all attendants with search, create, edit and delete.
 */

import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button, TextInput, Group, Badge, Loader, Center, Text,
  ActionIcon, Pagination, NativeSelect,
} from '@mantine/core';
import { IconPlus, IconSearch, IconEdit, IconTrash } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import {IconUsers,IconCircleCheck,IconClock,IconTag,IconWifi,IconHome,IconChevronRight,IconPhone,IconMail,IconId} from '@tabler/icons-react'
import {useStationConfig} from '@/hooks/useStationConfig'
import {getStationShift,getStationShifts} from '../../shifts/api/stationShifts.api'
import './attendantsList.css'
import { DataTable } from '@/components/common/DataTable';
import type { CsvColumnDef } from '@/components/common/DataTable';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import {
  useAttendants,
  useDeleteAttendant,
} from '../api/attendants.hooks';
import type { AttendantDto } from '../api/attendants.api';

function formatDate(iso: string): string {
  if(!iso||!Number.isFinite(Date.parse(iso)))return '—';
  return new Date(iso).toLocaleDateString('en-ZM', {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

export function AttendantsScreen() {
  const {can}=useAccess();
  const { t } = useTranslation();
  const user=getStoredUser()
  const station=user?.stationId||getStoredStationId()||''
  const company=user?.companyId||''
  const {data:attendants,isLoading,isError,refetch}=useAttendants({station_id:station})
  const tags=useQuery({queryKey:['rfidTags','attendants',env.apiUrl,company,station],queryFn:()=>getRfidTags(),enabled:!!station,retry:false})
  const cards=useMemo(()=>(tags.data||[]).filter(t=>(!t.station_id||t.station_id===station)&&(!t.company_id||t.company_id===company)),[tags.data,company,station])
  const byPerson=useMemo(()=>new Map(cards.map(t=>[t.attendant_id,t])),[cards])
  const deleteMut=useDeleteAttendant()
  const [search,setSearch]=useState('')
  const [target,edit]=useState<AttendantDto|null|undefined>(undefined)
  const {stationName}=useStationConfig()
  const shifts=useQuery({
    queryKey:['attendantRoster',env.apiUrl,company,station],enabled:!!station,retry:false,refetchInterval:60000,
    queryFn:async()=>{
      const open=(await getStationShifts({station_id:station,status:'open'}))
        .filter(s=>s.status==='open'&&s.station_id===station)
      const details=await Promise.all(open.map(s=>getStationShift(s.id)))
      return details.flatMap(s=>s.attendants.map(a=>a.attendant_id))
    }
  })
  const duty=new Set(shifts.data)
  const [access,setAccess]=useState('')
  const [shift,setShift]=useState('')
  const [assignment,setAssignment]=useState('')
  const [page,setPage]=useState(1)
  const ready=tags.isSuccess
  const roster=(attendants||[]).map(a=>{
    const card=byPerson.get(a.id)
    const tag=card?.tag_number||a.tag_number||''
    const active=card?.is_active&&!card.deactivated_at&&!a.blocked&&a.is_active!==false
    const status=!ready?'Unavailable':active?'Active':tag?'Inactive':'No tag'
    return {...a,tag,status,duty:!shifts.isSuccess?'Unavailable':duty.has(a.id)?'On shift':'Off shift'}
  }).sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0))
  type Row=typeof roster[number]
  const q=search.trim().toLowerCase()
  const filtered=roster.filter(a=>
    (!access||a.status===access)&&(!shift||a.duty===shift)&&
    (!assignment||!!a.tag===(assignment==='Assigned'))&&
    [a.full_name,a.phone,a.nrc,a.email,a.tag].some(v=>v?.toLowerCase().includes(q)))
  const pages=Math.max(1,Math.ceil(filtered.length/6))
  const current=Math.min(page,pages)
  const stats=[
    {title:'Total Attendants',value:roster.length,icon:IconUsers},
    {title:'Active',value:ready?roster.filter(a=>a.status==='Active').length:'—',icon:IconCircleCheck},
    {title:'On Shift',value:shifts.isSuccess?roster.filter(a=>a.duty==='On shift').length:'—',icon:IconClock},
    {title:'Assigned Tags',value:ready?roster.filter(a=>a.tag).length:'—',icon:IconTag}
  ]

  const handleDelete = async (a: AttendantDto) => {
    if (!confirm(t('attendants.deleteConfirm', { name: a.full_name }))) return;
    try {
      await deleteMut.mutateAsync(a.id);void tags.refetch();
      notifications.show({ color: 'green', title: t('attendants.deleted'), message: t('attendants.removed', { name: a.full_name }) });
    } catch (e) {
      notifications.show({
        color: 'red',
        title: t('attendants.failed'),
        message: e instanceof Error ? e.message : t('common.error'),
      });
    }
  };

  const columns = [
      {key:'number',header:'#',render:(a:Row)=>filtered.indexOf(a)+1},
      { key: 'full_name', header: t('attendants.fullName'), render: (a: AttendantDto) => <div className="at-person"><span>{(a.full_name||'').trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span>{a.full_name}</div> },
      {key:'phone',header:'Phone',render:(a:Row)=>a.phone?<span><IconPhone/>{a.phone}</span>:'—'},
      {key:'email',header:'Email',render:(a:Row)=>a.email?<span title={a.email}><IconMail/><i>{a.email}</i></span>:'—'},
      {key:'nrc',header:'NRC',render:(a:Row)=>a.nrc?<span><IconId/>{a.nrc}</span>:'—'},
      {key:'rfid',header:'Access Tag (RFID)',render:(a:Row)=>a.tag?<span className="at-chip"><IconWifi/>{a.tag}</span>:'—'},
      {key:'status',header:'Pump Access',render:(a:Row)=><div>
        <Badge variant="light" color={a.status==='Active'?'green':'gray'}>{a.status}</Badge>
        {a.duty==='On shift'&&<small className="at-duty">{uiText('ui.On_shift')}</small>}
      </div>},
      {
        key: 'created_at',
        header: t('attendants.created'),
        render: (a: AttendantDto) => formatDate(a.created_at),
      },
      {
        key: 'actions',
        header: 'Actions',
        render: (a: AttendantDto) => (
          <Group gap="xs" justify="flex-end">
            <ActionIcon
              aria-label={'Edit '+a.full_name}
              variant="default"
              color="blue"
              size="sm"
              disabled={!can('attendants.manage')} onClick={(e: React.MouseEvent) => { e.stopPropagation(); edit(a); }}
            >
              <IconEdit size={16} />
            </ActionIcon>
            <ActionIcon
              aria-label={'Delete '+a.full_name}
              variant="default"
              color="red"
              size="sm"
              disabled={!can('attendants.manage')} onClick={(e: React.MouseEvent) => { e.stopPropagation(); handleDelete(a); }}
            >
              <IconTrash color="crimson" size={16} />
            </ActionIcon>
          </Group>
        ),
      },
    ];

  const csvColumns: CsvColumnDef<Row>[] = useMemo(
    () => [
      { header: t('attendants.fullName'), accessor: 'full_name' },
      { header: t('attendants.phone'), accessor: (a) => a.phone ?? '-' },
      { header: t('attendants.email'), accessor: (a) => a.email ?? '-' },
      { header: t('attendants.nrc'), accessor: (a) => a.nrc ?? '-' },
      {header:'RFID',accessor:'tag'},
      {header:'Pump Access',accessor:'status'},
      {header:'Shift',accessor:'duty'},
      { header: t('attendants.country'), accessor: 'country' },
      { header: t('attendants.created'), accessor: (a) => formatDate(a.created_at) },
    ],
    [t],
  );

  if(isLoading)return <Center h={300}><Loader/></Center>
  if(isError)return <Center><Button onClick={()=>void refetch()}>{uiText('ui.Could_not_load_attendants_Retry')}</Button></Center>
  const filter=(label:string,options:string[],value:string,set:(v:string)=>void,disabled=false)=>
    <NativeSelect aria-label={uiLabel(label)} disabled={disabled} value={value} data={[{value:'',label:uiLabel(label)},...options.map(v=>({value:v,label:v}))]}
      onChange={e=>{set(e.currentTarget.value);setPage(1)}}/>

  return (
    <section className="at-list">
      <div className="at-crumb"><IconHome size={17}/>{stationName||uiText('ui.Current_station')}<IconChevronRight size={15}/>{t('attendants.title')}</div>
      <Group justify="space-between">
        <div><h1>{t('attendants.title')}</h1><Text size="sm">{uiText('ui.Manage_fuel_attendants_pump_access_and_RFID_tags')}</Text></div>
        <Button className="at-new" disabled={!can('attendants.register')} leftSection={<IconPlus size={19}/>} onClick={()=>edit(null)}>
          {t('attendants.newAttendant')}
        </Button>
      </Group>
      <div className="at-stats">{stats.map(({title,value,icon:Icon})=>
        <div key={title}><span><Icon size={29}/></span><div>{uiLabel(title)}<strong>{value}</strong></div></div>)}</div>
      {(tags.isError||shifts.isError)&&<Text size="sm" c="orange" role="alert">
        {tags.isError?uiText('ui.RFID_status_unavailable') + ' ':''}{shifts.isError?uiText('ui.Shift_assignments_unavailable') + ' ':''}
        <Button variant="subtle" size="xs" onClick={()=>{void tags.refetch();void shifts.refetch()}}>{uiText('common.retry')}</Button>
      </Text>}
      <div className="at-results">
        <div className="at-filters">
          <TextInput aria-label={uiText('ui.Search_attendants')} placeholder={uiText('ui.Search_by_name_NRC_tag_or_phone')} leftSection={<IconSearch size={17}/>}
            value={search} onChange={e=>{setSearch(e.currentTarget.value);setPage(1)}}/>
          {filter('All Tags',['Assigned','Unassigned'],assignment,setAssignment,!ready&&!assignment)}
          {filter('All Statuses',['Active','Inactive','No tag'],access,setAccess,!ready&&!access)}
          {filter('All Shifts',['On shift','Off shift'],shift,setShift,!shifts.isSuccess&&!shift)}
        </div>
      <DataTable<Row>
        page={current} pageSize={6}
        data={filtered}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(a) => a.id}
        emptyMessage={roster.length?t('attendants.noMatching'):t('attendants.noAttendants')}
        csvColumns={csvColumns}
        exportFilename="attendants"
        printTitle={t('attendants.listTitle')}
      />

      </div>
      {!!filtered.length&&<div className="at-footer">{uiText('ui.Showing') + ' '}{(current-1)*6+1} – {Math.min(current*6,filtered.length)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{filtered.length}{' ' + uiText('ui.attendants')}<Pagination withEdges total={pages} value={current} onChange={setPage} color="pink" size="sm"/>
      </div>}
      {target!==undefined&&<AttendantDialog key={station} person={target||undefined} station={station} company={company}
       tags={cards} failed={tags.isError} loading={tags.isLoading} refresh={()=>void tags.refetch()} close={()=>edit(undefined)}/>}
    </section>
  )
}
