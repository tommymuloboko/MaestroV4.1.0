import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState} from 'react'
import {Alert,Button,Modal,Text,TextInput} from '@mantine/core'
import {notifications} from '@mantine/notifications'
import {useQueryClient} from '@tanstack/react-query'
import {EmployeeCardStep} from './EmployeeCardStep'
import {assignAttendantCard,type CardSetup,type SetupProgress} from './employeeRfid'

type Props={station:string,stationName:string,company:string,country:string,linked:string[],onClose:()=>void}

export function FuelAttendantDialog({station,stationName,company,country,linked,onClose}:Props){
  useUiLanguage();
 const client=useQueryClient()
 const [name,setName]=useState('')
 const [plan,setPlan]=useState<CardSetup>({station,company,country,attendantId:'',attendantName:'',
  phone:'',email:'',nrc:'',source:'scan',number:'',tagId:'',label:'',notes:''})
 const progress=useRef<SetupProgress>({})
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const retry=!!(progress.current.registering||progress.current.attendantId||progress.current.creatingProfile)
 async function save(){
  if(busy)return
  setBusy(true)
  setError('')
  try{
   await assignAttendantCard(plan,progress.current,name)
   notifications.show({color:'green',message:'RFID tag assigned to '+(plan.attendantName||name.trim())+'. View the profile in Attendants.'})
   onClose()
  }catch(e){
   setError(e instanceof Error?e.message:'Could not assign the RFID tag.')
  }finally{
   setBusy(false)
   for(const area of ['attendants','rfidTags','enrollment','employee-card'])void client.invalidateQueries({queryKey:[area]})
  }
 }
 return <Modal opened title={uiText('ui.Add_Fuel_Attendant')} size="xl" centered onClose={()=>{if(!busy)onClose()}}>
  <Text size="sm" mb="md">{stationName}{' ' + uiText('ui.Pump_sales_only_The_attendant_uses_their_RFID_tag_at_the_pump_N')}</Text>
  <fieldset disabled={busy||retry} style={{border:0,padding:0,margin:0,minWidth:0}}>
   {!plan.attendantId&&<TextInput label={uiText('settings.attendantsPanel.namePlaceholder')} required maxLength={100} value={name} onChange={e=>setName(e.currentTarget.value)}/>}
   <EmployeeCardStep pumpOnly name={name} stationName={stationName} station={station} company={company} country={country}
    disabledReason="" plan={plan} linked={linked} change={next=>{if(next&&!busy&&!retry)setPlan(next)}}/>
  </fieldset>
  {error&&<Alert color="red" mb="sm">{error}{retry&&' ' + uiText('ui.Check_Attendants_and_RFID_Tags_before_starting_a_new_assignment')}</Alert>}
  <Button fullWidth color="pink" loading={busy} disabled={!plan.attendantId&&!name.trim()} onClick={save}>
   {retry?uiText('ui.Retry_tag_assignment'):uiText('ui.Assign_RFID_tag')}
  </Button>
 </Modal>
}
