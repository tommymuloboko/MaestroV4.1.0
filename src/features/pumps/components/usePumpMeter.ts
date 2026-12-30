import {useEffect,useRef,useState} from 'react'
import {meterAt,type Reading} from '../api/pumpDisplay'

// Interpolate only between confirmed samples from the same delivery.
export function usePumpMeter(reading:Reading|undefined,sale:string|undefined){
 const volume=reading?.volume,amount=reading?.amount
 const previous=useRef<{sale:string,time:number,display:Reading}|undefined>(undefined)
 const [frame,setFrame]=useState<{sale:string,display:Reading}>()
 useEffect(()=>{
  if(!sale||volume===undefined||amount===undefined){
   previous.current=undefined
   return
  }
  const id=sale,time=performance.now()
  const last=previous.current
  const target={volume,amount}
  const from=last?.sale===sale?last.display:target
  const duration=last&&last.sale===sale&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches
   ?Math.min(1750,(time-last.time)*.9):0
  let timer:number
  function tick(){
   const display=duration?meterAt(from,target,(performance.now()-time)/duration):target
   previous.current={sale:id,time,display}
   setFrame({sale:id,display})
   if(display!==target)timer=window.setTimeout(tick,33)
  }
  // Electron can suspend animation frames when a dialog covers the till.
  // Use elapsed time so the counter catches up without replaying stale ticks.
  timer=window.setTimeout(tick,0)
  return ()=>window.clearTimeout(timer)
 },[sale,volume,amount])
 if(!sale||!reading||frame?.sale!==sale||frame.display.volume>reading.volume||frame.display.amount>reading.amount)return reading
 return frame.display
}
