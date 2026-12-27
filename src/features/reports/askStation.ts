import {api} from '@/lib/api/client'
import {ApiError} from '@/lib/api/errors'
import {getApiService} from '@/lib/api/apiAdapter'
import {getPtsLiveTransactions} from './api/ptsLiveReports.api'
import {catStamp,catTime,liveRows} from './liveRows'
import {stationShifts} from './stationShifts'
import {interpret,respond,tankAnswer,tankQuestion,type Answer,type TankReading} from './questions'

const message=(answer:string):Answer=>({...respond(null,[]),answer})

export async function askStation(question:string,station:string):Promise<Answer>{
  const tank=tankQuestion(question)
  const plan=interpret(question)
  if(!plan&&!tank)return respond(null,[])
  if(plan?.journal||tank?.shift){
    try{
      return await api.post<Answer>('/smart-questions',{question})
    }catch(error){
      if(!ApiError.isNotFound(error))throw error
      return message('This station server does not support cashier journal or closed shift questions. Try sales by pump, attendant or fuel grade, or current tank stock.')
    }
  }
  const dates=(tank??plan)!.dates
  let from=dates.from+'T00:00:00'
  const to=dates.to+'T23:59:59'
  if(dates.label==='current shift'){
    const open=(await stationShifts(station)).filter(s=>s.status==='open'&&!s.end_datetime)
    if(open.length!==1)return message('A single open station shift is required for this question.')
    from=catStamp(catTime(open[0].start_datetime))
    dates.from=from.slice(0,10)
  }
  if(tank){
    const service=await getApiService()
    const tanks=(await service.getTanks()).filter(t=>!tank.tank||t.number===tank.tank)
    const readings=await Promise.all(tanks.map(async(t):Promise<TankReading>=>{
      const base={number:t.number,grade:t.fuelType,capacity:t.capacity}
      if(!dates.from){
        if(t.status==='offline'||t.status==='sensor_fault')return base
        return {...base,litres:t.currentVolume,temperature:t.temperature,water:t.waterHeight,
          height:t.productHeight,ullage:t.ullage,percent:t.currentLevel,alarms:t.alarms?.length,status:t.status,
          time:Number.isFinite(catTime(t.lastUpdated))?new Date(catTime(t.lastUpdated)).toISOString():undefined}
      }
      const samples=await service.getTankMeasurements(t.number,from,to)
      const last=samples.filter(m=>Number(m.Tank)===t.number&&catTime(m.DateTime)>=catTime(from)&&catTime(m.DateTime)<=catTime(to))
        .sort((a,b)=>catTime(b.DateTime)-catTime(a.DateTime))[0]
      if(!last)return base
      return {...base,time:new Date(catTime(last.DateTime)).toISOString(),litres:last.ProductVolume,
        temperature:last.Temperature,water:last.WaterHeight,waterVolume:last.WaterVolume,
        height:last.ProductHeight,ullage:last.ProductUllage,percent:last.TankFillingPercentage,
        alarms:Array.isArray(last.Alarms)?last.Alarms.length:undefined,status:last.Status}
    }))
    return tankAnswer(tank,readings)
  }
  if(!plan)return respond(null,[])
  const result=await getPtsLiveTransactions({from,to})
  if(!result.success)throw Error('Sales unavailable')
  const groups=new Map<string,number>()
  const tickets=result.transactions.filter(t=>(!plan.paid||t.is_paid===true)&&(!plan.unpaid||t.is_paid===false))
  for(const row of liveRows(tickets,[],catTime(from),Math.min(Date.now(),catTime(to)+999))){
    if(row.status!=='Completed'||(plan.pump&&Number(row.pump)!==plan.pump))continue
    if(plan.fuel&&!row.fuel.toLowerCase().includes(plan.fuel))continue
    const label=plan.group==='day'?catStamp(catTime(row.time)).slice(0,10):
      plan.group==='attendant'?row.attendant||'Unassigned':plan.group==='pump'?'Pump '+row.pump:row.fuel||'Unspecified'
    const value=plan.metric==='litres'?row.volume:plan.metric==='transactions'?1:row.amount
    if(value!=null&&Number.isFinite(Number(value)))groups.set(label,(groups.get(label)??0)+Number(value))
  }
  return respond(plan,Array.from(groups,([label,value])=>({label,value})))
}
