import {useEffect,useState} from 'react'
import type {Phase} from '../api/pumpDisplay'
import {useNozzles} from '@/features/security/nozzleContext'
import {seconds} from '@/features/security/nozzleWatch'

// Share the monitored phase with the cashier's filters and the individual cards.
export function usePhaseResolver(){
 const monitor=useNozzles()
 return (reported:Phase,pump?:number):Phase=>{
  const row=monitor?.rows.find(r=>r.pump===pump)
  if(monitor?.feedLost||row?.offline)return 'Offline'
  if(reported==='Unknown'&&row?.position==='Down'&&!row.offline)return 'Closed'
  if(reported==='Fueling'&&monitor&&row?.flow==='No flow'&&row.quiet!==undefined&&
     !row.ended&&seconds(monitor.now,row.quiet)>=monitor.rules.gap)return 'Paused'
  return reported
 }
}

// A docked nozzle stays down across many controller packets. Only show the
// closing transition when this card actually observed the preceding delivery.
export function useClosingPhase(reported:Phase):Phase{
 const [previous,setPrevious]=useState(reported)
 const [closing,setClosing]=useState(false)
 const docked=reported==='Closed'||reported==='Ready'
 if(previous!==reported){
  setPrevious(reported)
  setClosing(docked&&(closing||['Lifted','Authorized','Fueling','Paused','Finished'].includes(previous)))
 }
 useEffect(()=>{
  if(!closing)return
  const timer=window.setTimeout(()=>setClosing(false),3000)
  return ()=>window.clearTimeout(timer)
 },[closing])
 return docked?(closing?'Closed':'Ready'):reported
}

export function useNozzlePhase(reported:Phase,pump?:number):Phase{
 const resolve=usePhaseResolver()
 return useClosingPhase(resolve(reported,pump))
}
