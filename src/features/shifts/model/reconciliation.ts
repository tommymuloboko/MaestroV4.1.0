import type {ShiftPtsSaleDto, ShiftAttendantDto} from '../api/stationShifts.api';

type Reading = {number:number;opening:number|null;total?:number;source?:string};
const round=(n:number)=>Math.round(n*1000)/1000;
const labels=(items:(string|number|null|undefined)[])=>[...new Set(items.filter(v=>v!=null&&v!==''))].join(', ')||'\u2014';

export function reconcilePumps(readings:Reading[],sales:ShiftPtsSaleDto[]|undefined,team:ShiftAttendantDto[]){
  const ids=new Set([...readings.map(p=>Number(p.number)),...(sales??[]).map(t=>Number(t.Pump??t.pump))]);
  const rows=[...ids].sort((a,b)=>a-b).map(id=>{
    const meter=readings.find(r=>Number(r.number)===id);
    const tx=sales?.filter(t=>Number(t.Pump??t.pump)===id);
    const opening=meter?.opening,closing=meter?.total;
    const sold=opening!=null&&closing!=null&&opening>=0&&closing>=opening?round(closing-opening):null;
    const system=tx?.every(t=>(t.Volume??t.volume)!=null)?round(tx.reduce((s,t)=>s+Number(t.Volume??t.volume),0)):null;
    const amount=tx?.every(t=>(t.Amount??t.amount)!=null)?tx.reduce((s,t)=>s+Number(t.Amount??t.amount),0):null;
    return {id,opening,closing,sold,system,amount,source:meter?.source,
      product:labels(tx?.map(t=>t.FuelGradeName??t.fuel_grade)??[]),
      nozzle:labels(tx?.map(t=>t.Nozzle??t.nozzle)??[]),
      attendant:labels([...(team.filter(a=>Number(a.pump_id)===id).map(a=>a.full_name)),...(tx?.map(t=>t.attendant_name??t.AttendantName)??[])]),
      price:labels(tx?.map(t=>t.Price??t.price).map(p=>p==null?null:Number(p).toFixed(2))??[]),
      variance:sold!=null&&system!=null?round(sold-system):null};
  });
  const sum=(key:'sold'|'system'|'amount'|'variance')=>rows.length&&rows.every(r=>Number.isFinite(r[key]))
    ?round(rows.reduce((s,r)=>s+Number(r[key]),0)):null;
  return {rows,metered:sum('sold'),system:sum('system'),amount:sum('amount'),variance:sum('variance')};
}
