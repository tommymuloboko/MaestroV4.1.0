import {uiLabel,useUiLanguage} from '../../lib/i18n'
import {useState,useEffect} from 'react'
import {useQueryClient} from '@tanstack/react-query'
import {Modal,Button,SimpleGrid} from '@mantine/core'
import {PumpExercise} from './TrainingSite'
import {loadDemo,saveDemo} from './station'
import {pumpsFor,grade} from './training'

export function DemoTools(){
 useUiLanguage()
 const [pump,setPump]=useState(null)
 const client=useQueryClient()
 useEffect(()=>{
  const show=()=>setPump(0)
  window.addEventListener('demo-pump',show)
  return ()=>window.removeEventListener('demo-pump',show)
 },[])
 if(pump===null)return null
 const d=loadDemo()
 const close=()=>setPump(null)
 d.people=d.people.filter(p=>p.tag_number&&!d.disabled.includes(p.tag_number)&&p.is_active!==false)
 if(!pump)return <Modal opened centered title={uiLabel('Simulate pump')} onClose={close}>
  {d.shifts[0].closed?uiLabel('Open a station shift first.'):!d.people.length?uiLabel('Assign an RFID tag to an attendant first.'):
   <SimpleGrid cols={2}>{pumpsFor(d).map(p=><Button key={p.id} disabled={!!d.locked?.[p.number]} onClick={()=>setPump(p.number)}>{p.name} · {grade(p.number)}</Button>)}</SimpleGrid>}
 </Modal>
 return <PumpExercise pump={pump} d={d} close={close} save={change=>{
  const draft=loadDemo()
  const ticket=change(draft)
  saveDemo(draft)
  void client.invalidateQueries()
  return ticket
 }}/>
}
