import { getApiService } from '@/lib/api/apiAdapter';
import { detectDeliveries,mapPtsDelivery } from '../tanks/deliveryData';
import { grade } from './tankData';

export async function loadTankHistory(range:{from:string;to:string},needsDelivery:boolean,balance:boolean){
  const api=await getApiService();
  const tanks=await api.getTanks();
  return Promise.all(tanks.map(async tank=>{
    const direct=needsDelivery?await api.getTankDeliveries(tank.number,range.from,range.to):[];
    const raw=direct.length && !balance?[]:await api.getTankMeasurements(tank.number,range.from,range.to);
    const readings=raw.filter(m=>Number(m.Tank)===tank.number && Number.isFinite(Date.parse(m.DateTime)))
      .sort((a,b)=>Date.parse(a.DateTime)-Date.parse(b.DateTime));
    const scanned=needsDelivery && !direct.length;
    const deliveries=scanned?detectDeliveries(readings.filter(m=>m.ProductVolume!=null && Number.isFinite(Number(m.ProductVolume))).map(m=>({...m,ProductVolume:Number(m.ProductVolume)}))):
      direct.map(d=>mapPtsDelivery({...d,Tank:tank.number},tank.fuelType));
    const shared=tanks.some(other=>other.number!==tank.number && grade(other.fuelType)===grade(tank.fuelType));
    return {tank,readings,deliveries,shared,scanned};
  }));
}
