import type { Tank, TankAlert } from '@/types/tanks';
import type { Pump } from '@/types/pumps';
import type { EnrollmentReaderDto } from '../enrollment/api/enrollment.api';
import type { PtsLiveTransaction } from '../reports/api/ptsLiveReports.api';
import { pumpSheet } from '../reports/pumpData';
import { forecast,tankSheet,type TankHistory,type Receipt } from '../reports/tankData';
import { paths } from '@/routes/paths';

export type Notice={id:string;title:string;message:string;to:string;reminder?:boolean;facts?:[string,string][];guidance?:string};
export type Schedule={start:string;end:string}[];
export type Delivery=Receipt & {tank?:number;time?:string;atg?:number;estimated?:boolean};

export function reminders(now:Date,schedule:Schedule):Notice[]{
  const result=new Map<string,Notice>();
  for(const shift of schedule){
    for(const kind of ['start','end'] as const){
      const clock=shift[kind];
      if(!/^\d\d:\d\d$/.test(clock)) continue;
      const [hour,minute]=clock.split(':').map(Number);
      for(const offset of [-1,0,1]){
        const due=new Date(now);
        due.setDate(due.getDate()+offset);
        due.setHours(hour,minute,0,0);
        const ms=due.getTime()-now.getTime();
        const cash=kind==='start' && ms>0 && ms<=600000;
        if(!cash && (ms>0 || ms<=-600000)) continue;
        const id=(cash?'cash':kind)+due.getTime();
        result.set(id,{id,reminder:true,facts:[['Opens',shift.start],['Closes',shift.end],['Cash-up','10 min prior']],title:cash?'Cash-up reminder':kind==='start'?'Open shift reminder':'Close shift reminder',
          message:cash?'Prepare cash-up before the '+clock+' shift starts.':kind==='start'?'Check that the '+clock+' shift is open.':'Check that the shift ending at '+clock+' is closed.',
          to:paths.stationShifts});
      }
    }
  }
  return [...result.values()];
}

export function equipment(tanks:Tank[],pumps:Pump[],reader?:EnrollmentReaderDto|null,exceptions:TankAlert[]=[]):Notice[]{
  const out:Notice[]=[];
  for(const t of tanks){
    const add=(type:string,title:string,detail:string)=>out.push({id:type+t.number,title,facts:[['Tank',String(t.number)],['Product',t.fuelType],['Status',t.status]],message:t.name+' · '+t.fuelType+' · '+detail,to:paths.monitoringTanks});
    if(t.status==='offline'||t.status==='sensor_fault'){
      add('atg',t.status==='sensor_fault'?'ATG sensor fault':'ATG offline','Check the tank gauge connection.');
      continue;
    }
    if(t.status==='low'||t.status==='critical'||t.currentLevel<t.lowThreshold)
      add('stock','Low stock',Number(t.currentLevel).toFixed(1)+'% remaining');
    if(t.status==='water_detected'||t.waterHeight>0)
      add('water','Abnormal water level',t.waterHeight>0?t.waterHeight+' mm of water':'Water detected by ATG');
    if(t.status==='overfill') add('overfill','Tank exception','High fuel level');
  }
  for(const pump of pumps){
    if(pump.status==='offline'||pump.status==='error')
      out.push({id:pump.status+'-pump:'+pump.number,title:pump.status==='offline'?'Pump offline':'Pump exception',message:pump.name+' · Check equipment status.',to:pump.status==='offline'?paths.monitoringPumps+'?status=offline':paths.monitoringPumps});
  }
  if(reader?.is_active && reader.connected===false)
    out.push({id:'reader'+reader.reader_id,title:'Tag reader offline',message:reader.reader_name+' · '+reader.location,to:paths.tagEnrollment});
  for(const e of exceptions) if(!e.isAcknowledged)
    out.push({id:'exception'+e.id,title:'Tank exception',message:e.message,to:paths.monitoringTanks});
  return out;
}

export function discrepancies(day:string,sales:PtsLiveTransaction[],histories:TankHistory[]):Notice[]{
  const out:Notice[]=[];
  const offline=sales.filter(t=>t.is_offline);
  if(offline.length) out.push({id:'offline-sales'+day,title:'Offline sales exception',message:offline.length+' offline transactions today.',to:paths.reportExceptionOfflineSales});
  for(const [pump,nozzle,,movement,sold,diff] of pumpSheet('pump-reconciliation',sales,day).rows){
    if(typeof diff!=='number'||!diff) continue;
    out.push({id:['meter',day,pump,nozzle,Math.sign(diff)].join('/'),title:'Totalizer difference',facts:[['Movement',movement+' L'],['Recorded',sold+' L'],['Difference',diff+' L']],
      message:'Pump '+pump+' · Nozzle '+nozzle+' · '+movement+' L movement vs '+sold+' L sales ('+diff+' L).',to:'/reports/pump-reconciliation'});
  }
  for(const [tank,product,expected,actual,variance] of tankSheet('wet-stock-reconciliation',histories,sales,{}).rows){
    if(typeof variance!=='number'||!variance) continue;
    out.push({id:['stock',day,tank,Math.sign(variance)].join('/'),facts:[['Expected',expected+' L'],['Measured',actual+' L'],['Difference',variance+' L']],title:variance<0?'Possible stock loss':'Possible stock gain',
      message:'Tank '+tank+' · '+product+' · '+Math.abs(variance)+' L '+(variance<0?'below':'above')+' expected stock.',to:'/reports/fuel-loss-gain'});
  }
  return out;
}

export function shortages(receipts:Record<string,Delivery>):Notice[]{
  const result:Notice[]=[];
  for(const [key,r] of Object.entries(receipts)){
    const differences:string[]=[];
    for(const [name,value] of [['ATG',r.atg],['Meter',r.meter],['Dip',r.dip]] as const){
      if(value!=null && Number.isFinite(value) && value<r.note) differences.push(name+' '+Number((r.note-value).toFixed(3))+' L short');
    }
    const [tank,time]=key.split('/');
    if(differences.length) result.push({id:'delivery'+key,title:'Offloading shortage',facts:[['Note',r.note+' L'],['Meter',r.meter+' L'],['Dip',r.dip+' L']],
      message:'Tank '+tank+' · '+time+' · '+differences.join(', ')+(r.estimated?' (estimated ATG)':''),
      to:'/reports/offloading-reconciliation?day='+encodeURIComponent(time?.slice(0,10)??'')});
  }
  return result;
}

const horizon=24*60*60*1000;
export function forecastNotices(histories:TankHistory[],sales:PtsLiveTransaction[],now:number):Notice[]{
  const notices:Notice[]=[];
  const stamp=(ms:number)=>new Date(ms).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const litres=(n:number)=>n.toLocaleString('en-GB',{maximumFractionDigits:2})+' L';
  for(const history of histories){
    const {tank}=history;
    if(tank.status==='offline'||tank.status==='sensor_fault') continue;
    const f=forecast(history,sales);
    if(!f || !f.rate || f.replenish===null || f.empty===null || f.threshold===null ||
      !Number.isFinite(f.empty) || now-f.to>horizon || f.to>now || f.replenish>now+horizon) continue;
    const due=f.replenish<=now;
    notices.push({
      id:'forecast-'+tank.number+(due?'-due':'-soon'),
      title:'Stock Forecast Alert',
      message:tank.name+' · '+tank.fuelType+' · '+(due?'Replenishment due':'Replenish by '+stamp(f.replenish)),
      facts:[['Stock',litres(f.closing)],['Sales / day',litres(f.rate)],['Low level',litres(f.threshold)]],
      guidance:'Low level estimated at '+stamp(f.replenish)+'. Estimated empty by '+stamp(f.empty)+'. Confirm the latest reading and incoming deliveries.',
      to:'/reports/stock-forecast',
    });
  }
  return notices;
}
