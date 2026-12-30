import { uiText, useUiLanguage } from '@/lib/i18n';
import {useQuery} from '@tanstack/react-query'
import {Alert,Button,Group,Select,Switch,TextInput} from '@mantine/core'
import {IconCreditCard,IconNfc,IconPlus,IconRefresh,IconUser,IconWifi,IconWifiOff} from '@tabler/icons-react'
import {getEnrollmentAttendants,getEnrollmentReader,getPendingTags} from '../enrollment/api/enrollment.api'
import {getRfidTags} from '../rfidTags/api/rfidTags.api'
import {numberOf,sameStation,scannedHere,usable,type CardSetup} from './employeeRfid'
import {env} from '@/config/env'

export type PracticeCards={
 people:Awaited<ReturnType<typeof getEnrollmentAttendants>>['attendants']
 tags:Awaited<ReturnType<typeof getRfidTags>>
 scans:Awaited<ReturnType<typeof getPendingTags>>['pending']
}
type Props={
 pumpOnly?:boolean
 practice?:PracticeCards
 name:string,stationName:string,station:string,company:string,country:string,
 disabledReason:string,plan?:CardSetup,change:(value:CardSetup|undefined)=>void,linked:string[]
}

export function EmployeeCardStep({name,stationName,station,company,country,disabledReason,plan,change,linked,practice,pumpOnly}:Props){
  useUiLanguage();
 const enabled=!!plan&&!disabledReason
 const key=practice?['training-card']:['employee-card',env.apiUrl,company,station]
 const online=enabled&&!practice
 const roster=useQuery({queryKey:[...key,'attendants'],queryFn:getEnrollmentAttendants,enabled:online,retry:false})
 const cards=useQuery({queryKey:[...key,'tags'],queryFn:()=>getRfidTags(),enabled:online,retry:false,refetchInterval:10000})
 const scanning=online&&plan.source==='scan'
 const reader=useQuery({queryKey:[...key,'reader'],queryFn:getEnrollmentReader,enabled:scanning,refetchInterval:10000,retry:false})
 const pending=useQuery({queryKey:[...key,'pending'],queryFn:getPendingTags,enabled:scanning,refetchInterval:2000,retry:false})
 const people=practice?.people??roster.data?.attendants??[]
 const tags=practice?.tags??cards.data??[]
 const available=plan?tags.filter(t=>sameStation(t,plan)&&usable(t)):[]
 const scans=plan?(practice?.scans??pending.data?.pending??[]).filter(s=>scannedHere(s,plan)):[]
 const selected=tags.find(t=>plan&&numberOf(t.tag_number)===numberOf(plan.number))
 const device=practice?{connected:true,reader_name:'Training reader'}:reader.data?.reader
 const update=(fields:Partial<CardSetup>)=>{if(plan)change({...plan,...fields})}
 const start=()=>change({station,company,attendantId:'',attendantName:'',country,phone:'',email:'',nrc:'',
  source:'scan',number:'',tagId:'',label:'',notes:''})
 const matching=people.filter(a=>a.full_name.trim().toLowerCase()===name.trim().toLowerCase())
 const modes=[
  {id:'scan',label:'Tag enrollment',icon:IconNfc},
  {id:'registered',label:'Available cards',icon:IconCreditCard},
  {id:'manual',label:'Register manually',icon:IconPlus},
 ] as const

 return <section className="ae-section ae-card">
  {!pumpOnly&&<><h3><IconCreditCard/>{uiText('ui.Attendant_RFID_card')}</h3>
  <div className="ae-card-intro">
   <div><strong>{name}</strong><small>{stationName}{' ' + uiText('ui.Optional_pump_access')}</small></div>
   <Switch label={uiText('ui.Set_up_RFID_card')} checked={enabled} disabled={!!disabledReason} color="pink"
    onChange={e=>e.currentTarget.checked?start():change(undefined)}/>
  </div></>}
  {disabledReason?<p>{disabledReason}</p>:!plan?<p>{uiText('ui.Turn_this_on_to_create_or_select_an_attendant_and_assign_a_card')}</p>:<>
   <div className="ae-card-section">
    <Group justify="space-between" gap="xs">
     <h4><IconUser/>{uiText('ui.Attendant_profile')}</h4>
     {practice?<small>{uiText('ui.Fictional_details_only')}</small>:<Button variant="subtle" color="pink" size="compact-sm" leftSection={<IconRefresh size={15}/>}
      onClick={()=>{void roster.refetch();void cards.refetch();if(scanning){void pending.refetch();void reader.refetch()}}}>{uiText('common.refresh')}</Button>}
    </Group>
    {(roster.isError||cards.isError)&&<Alert color="red">{uiText('ui.Cannot_load_the_station_s_attendants_or_RFID_cards_Refresh_to_tr')}</Alert>}
    <div className="ae-fields">
     <Select label={uiText('settings.attendantsPanel.colAttendant')} searchable allowDeselect={false} value={plan.attendantId||'new'}
      data={[{value:'new',label:pumpOnly?'Create new fuel attendant':'Create new · '+name},...people.map(a=>({value:a.id,label:a.full_name+
       (a.tag_number||a.rfid_tag?' · Has card':linked.includes(a.id)?' · Linked':''),
       disabled:!!(a.tag_number||a.rfid_tag)||linked.includes(a.id)}))]}
      onChange={value=>{const a=people.find(s=>s.id===value); update({attendantId:a?.id??'',attendantName:a?.full_name??''})}}/>
     {!plan.attendantId?<TextInput label={uiText('settings.attendantsPanel.colPhone')} type="tel" placeholder={uiText('ui.Optional')} maxLength={80} value={plan.phone} onChange={e=>update({phone:e.currentTarget.value})}/>:
      <div className="ae-card-existing">{pumpOnly?'Assign tag to '+plan.attendantName:'Link '+plan.attendantName+' to '+name}{uiText('ui.The_existing_profile_will_be_kept')}</div>}
     {!plan.attendantId&&<>
      <TextInput label={uiText('ui.NRC_ID')} placeholder={uiText('ui.Optional')} maxLength={80} value={plan.nrc} onChange={e=>update({nrc:e.currentTarget.value})}/>
      <TextInput label={uiText('attendants.country')} maxLength={80} value={plan.country} onChange={e=>update({country:e.currentTarget.value})}/>
      <TextInput label={uiText('attendants.email')} type="email" maxLength={100} placeholder={uiText('ui.Optional')} value={plan.email} onChange={e=>update({email:e.currentTarget.value})}/>
     </>}
    </div>
    {!plan.attendantId&&matching.length>0&&<Alert color="orange">{uiText('ui.An_attendant_with_this_name_exists_Select_their_profile_above_if')}</Alert>}
   </div>
   <div className="ae-card-section">
    <h4><IconNfc/>{uiText('ui.RFID_card_2')}</h4>
    <div className="ae-card-modes">{modes.map(({id,label,icon:Icon})=>
     <button key={id} type="button" aria-pressed={plan.source===id} onClick={()=>{if(id!==plan.source)update({source:id,number:'',tagId:'',label:'',notes:''})}}>
      <Icon/>{label}
     </button>)}</div>
    {plan.source==='scan'?<>
     <div className="ae-reader" data-ready={!!device?.connected}>
      {device?.connected?<IconWifi/>:<IconWifiOff/>}
      {practice?uiText('ui.Simulated_reader_Select_a_practice_scan_below'):reader.isLoading?uiText('ui.Checking_reader'):reader.isError?uiText('ui.Reader_status_unavailable'):device?.connected?
       (device.reader_name||'Reader')+' connected · Tap the card, then select its number below.':
       uiText('ui.Reader_offline_Check_Tag_Enrollment_or_register_a_card_manually')}
     </div>
     <Select label={uiText('ui.Pending_scan')} placeholder={pending.isError?uiText('ui.Could_not_load_pending_scans'):scans.length?uiText('ui.Select_a_scanned_card'):uiText('ui.Waiting_for_a_card')}
      value={plan.number||null} searchable data={scans.map(s=>({value:s.tag_number,label:s.tag_number+' · '+new Date(s.scanned_at).toLocaleTimeString()}))}
      onChange={value=>update({number:value??''})}/>
    </>:plan.source==='registered'?
     <Select label={uiText('ui.Available_RFID_card')} searchable placeholder={cards.isLoading?uiText('ui.Loading_cards'):available.length?uiText('ui.Search_by_number_or_label'):uiText('ui.No_unassigned_active_cards')}
      value={plan.tagId||null} data={available.map(t=>({value:String(t.id),label:t.tag_number+(t.label?' · '+t.label:'')}))}
      onChange={value=>{const t=available.find(item=>String(item.id)===value);update({tagId:value??'',number:t?.tag_number??''})}}/>:
     <div className="ae-fields">
      <TextInput label={uiText('ui.Card_number')} required autoComplete="off" placeholder={uiText('ui.Scan_or_type_card_number')} maxLength={100} value={plan.number}
       error={selected?(usable(selected)?uiText('ui.Already_registered_Choose_Available_cards'):uiText('ui.Card_is_assigned_or_inactive')):undefined}
       onChange={e=>update({number:e.currentTarget.value.toUpperCase()})}/>
      <TextInput label={uiText('ui.Card_label')} placeholder={uiText('ui.Optional')} maxLength={100} value={plan.label} onChange={e=>update({label:e.currentTarget.value})}/>
      <TextInput label={uiText('common.notes')} placeholder={uiText('ui.Optional')} maxLength={100} value={plan.notes} onChange={e=>update({notes:e.currentTarget.value})}/>
     </div>}
   </div>
  </>}
 </section>
}
