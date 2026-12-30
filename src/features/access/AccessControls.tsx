import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useState} from 'react'
import {Badge,Button,Checkbox,Group,MultiSelect,NumberInput,Select,SimpleGrid,Stack,TagsInput,Text,TextInput} from '@mantine/core'
import {IconSearch} from '@tabler/icons-react'
import {actions,modules,type Conditions} from './policy'
import {tillId} from './activity'

type MatrixProps={value:string[],base?:string[],disabled?:boolean,onChange:(grants:string[])=>void}
export function PermissionMatrix({value,base,disabled,onChange}:MatrixProps){
  useUiLanguage();
  const [query,search]=useState('')
  const visible=actions.filter(a=>(a.title+' '+a.id+' '+a.label).toLowerCase().includes(query.trim().toLowerCase()))
  const toggle=(ids:string[],allow:boolean)=>{
    const next=new Set(value)
    for(const id of ids)if(allow)next.add(id);else next.delete(id)
    onChange([...next])
  }
  return <Stack gap="sm">
    <Group justify="space-between">
      <TextInput leftSection={<IconSearch size={16}/>} aria-label={uiText('ui.Filter_permissions')} placeholder={uiText('ui.Find_a_permission')} value={query} onChange={e=>search(e.currentTarget.value)}/>
      <Badge size="lg" variant="light" color="pink">{value.length}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{actions.length}{' ' + uiText('ui.allowed')}</Badge>
      {base&&<Button size="xs" variant="light" disabled={disabled} onClick={()=>onChange(base)}>{uiText('ui.Use_role_defaults')}</Button>}
    </Group>
    {!visible.length&&<Text size="sm">{uiText('ui.No_matching_permissions')}</Text>}
    <div className="access-matrix">{modules.map(([title,prefix])=>{
      const group=visible.filter(a=>a.title===title)
      if(!group.length)return null
      const count=group.filter(a=>value.includes(a.id)).length
      return <section key={prefix}>
        <Checkbox color="pink" label={title+' · '+count+'/'+group.length} fw={700}
          disabled={disabled} checked={count===group.length} indeterminate={!!count&&count<group.length}
          onChange={e=>toggle(group.map(item=>item.id),e.currentTarget.checked)}/>
        {group.map(({id,label})=>{
          const allowed=value.includes(id),changed=base&&base.includes(id)!==allowed
          return <Checkbox key={id} size="sm" color="pink" disabled={disabled} checked={allowed}
            onChange={e=>toggle([id],e.currentTarget.checked)}
            label={<>{label} {changed&&<Badge variant="light" size="xs" color={allowed?'teal':'red'}>{allowed?uiText('ui.Added'):uiText('ui.Removed')}</Badge>}</>}/>
        })}
      </section>
    })}</div>
  </Stack>
}
type RuleProps={value?:Conditions,base?:Conditions,stations:{label:string,value:string}[],disabled?:boolean,till?:string,onChange:(v:Conditions)=>void}
export function ConditionsEditor({value={},base,stations,disabled,till,onChange}:RuleProps){
  useUiLanguage();
  const update=(fields:Partial<Conditions>)=>onChange({...value,...fields})
  const choices=[['maxDiscountPct','Shop discount (%)'],['maxPriceDropPct','Price reduction (%)'],['maxRefund',`Recorded refund (${stationCurrency.symbol})`]] as const
  const tips=base?'Blank fields inherit the role. Choose all seven days to override a restricted week.':'Leave fields empty for no restriction. Overnight shifts belong to the day they start.'
  const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
  return <Stack gap="sm" className="access-limits">
    <Group justify="space-between">
      <Text size="sm" c="dimmed">{tips}</Text>
      <Button variant="subtle" disabled={disabled} size="xs" onClick={()=>onChange({})}>{base?uiText('ui.Use_role_conditions'):uiText('ui.Clear_limits')}</Button>
    </Group>
    <Text fw={650} size="sm">{uiText('ui.Working_days')}</Text>
    <Group gap="md">{weekdays.map((day,i)=>{
      const days=value.days??base?.days??[]
      return <Checkbox key={day} disabled={disabled} color="pink" label={day} checked={days.includes(i)}
        onChange={e=>{const next=e.currentTarget.checked?[...days,i]:days.filter(n=>n!==i);update({days:next.length?next:undefined})}}/>
    })}</Group>
    <SimpleGrid cols={{base:1,sm:2}}>
      {(['from','to'] as const).map(k=><TextInput key={k} type="time" disabled={disabled}
        label={k==='from'?uiText('ui.Start_time'):uiText('ui.End_time')} value={value.hours?.[k]??''}
        description={base?.hours?'Role default '+base.hours[k]:undefined}
        onChange={e=>{const hours={from:'',to:'',...value.hours,[k]:e.currentTarget.value};update({hours:hours.from||hours.to?hours:undefined})}}/>)}
      <MultiSelect label={uiText('ui.Allowed_stations')} description={uiText('ui.Within_the_employee_s_assigned_stations')} disabled={disabled} data={stations}
        placeholder={base?.branches?.map(id=>stations.find(s=>s.value===id)?.label??id).join(', ')||uiText('ui.All_assigned_stations')}
        value={value.branches??[]} onChange={list=>update({branches:list.length?list:undefined})}/>
      <TagsInput label={uiText('ui.Allowed_tills')} description={'This till · '+(till??tillId())} disabled={disabled} placeholder={base?.terminals?.join(', ')||uiText('ui.All_tills')}
        value={value.terminals??[]} onChange={list=>update({terminals:list.length?list:undefined})}/>
    </SimpleGrid>
    <SimpleGrid cols={{base:1,sm:3}}>
      {choices.map(([key,label])=><NumberInput key={key} label={label} min={0} max={key==='maxRefund'?999999999:100} decimalScale={2}
        value={value[key]??''} disabled={disabled} placeholder={String(base?.[key]??'No limit')}
        onChange={v=>update({[key]:v===''?undefined:Number(v)})}/>)}
    </SimpleGrid>
    <Select label={uiText('ui.Over_a_limit')} disabled={disabled} value={value.onExceed??null} placeholder={base?.onExceed==='DENY'?uiText('ui.Refuse'):uiText('ui.Request_supervisor_approval')}
      data={[{value:'APPROVAL',label:'Request supervisor approval'},{value:'DENY',label:'Refuse'}]}
      onChange={v=>update({onExceed:v==='DENY'||v==='APPROVAL'?v:undefined})}/>
    <Text c="dimmed" size="xs">{uiText('ui.Station_approval_requires_a_different_authorised_employee_and_a')}</Text>
  </Stack>
}
