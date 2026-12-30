import { getApiService } from '@/lib/api/apiAdapter';
import { detectDeliveries,deliveriesForTank } from '../tanks/deliveryData';
import { grade } from './tankData';

export async function loadTankHistory(range:{from:string;to:string},needsDelivery:boolean,balance:boolean){
  const api=await getApiService();
  const tanks=await api.getTanks();
  return Promise.all(tanks.map(async tank=>{
    const direct=needsDelivery?deliveriesForTank(await api.getTankDeliveries(tank.number,range.from,range.to),tank):[];
    const raw=direct.length && !balance?[]:await api.getTankMeasurements(tank.number,range.from,range.to);
    const readings=raw.filter(m=>Number(m.Tank)===tank.number && Number.isFinite(Date.parse(m.DateTime)))
      .sort((a,b)=>Date.parse(a.DateTime)-Date.parse(b.DateTime));
    const scanned=needsDelivery && !direct.length;
    const deliveries=scanned?detectDeliveries(readings):direct;
    const shared=tanks.some(other=>other.number!==tank.number && grade(other.fuelType)===grade(tank.fuelType));
    return {tank,readings,deliveries,shared,scanned};
  }));
}
