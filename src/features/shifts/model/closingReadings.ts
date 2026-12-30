import {normalizePumpsResponse} from '../../pumps/api/pumps.normalizers';

type Packet=Record<string,unknown>;
function object(v:unknown):Packet {
  return v&&typeof v==='object'?v as Packet:{};
}
function measurement(v:unknown){
  if(typeof v!=='number'&&(typeof v!=='string'||!v.trim()))return;
  const n=Number(v);
  return Number.isFinite(n)&&n>=0?n:undefined;
}

// Read the raw packet. Normalized display nozzles may have a placeholder zero.
export function electronicMeters(payload:unknown){
  const root=object(payload),data=object(root.data);
  const rows=[payload,root.data,root.pumps,root.Pumps,data.pumps,data.Pumps,root.items].find(Array.isArray)??[];
  const status=normalizePumpsResponse(payload);
  const values=new Map<number,number>();
  for(const row of rows){
    const item=object(row);
    const raw={...item,...object(item.data),...object(item.Data)};
    const id=Number(raw.Pump??raw.pump??raw.number??raw.pumpNumber??raw.id);
    if(!status.some(p=>p.number===id&&p.status==='idle'))continue;
    const time=raw.lastUpdate??raw.lastUpdated;
    if(time&&!(Math.abs(Date.now()-Date.parse(String(time)))<=900000))continue;
    const nozzles=raw.nozzles??raw.Nozzles;
    const enabled=Array.isArray(raw.NozzlePrices)?raw.NozzlePrices.filter(v=>Number(v)>0).length:0;
    if(Array.isArray(nozzles)&&nozzles.length){
      const readings=nozzles.map(n=>measurement(object(n).totalizer??object(n).TotalVolume));
      if(enabled<=readings.length&&readings.every(n=>n!==undefined)){
        values.set(id,Number(readings.reduce((a,b)=>a+b,0).toFixed(3)));
      }
    }else if(enabled<=1){
      const total=measurement(raw.TotalVolume??raw.totalizer??(enabled===1?raw.LastTotalVolume:undefined));
      if(total!==undefined)values.set(id,total);
    }
  }
  return {values,status};
}

export function latestGauge(rows:unknown[],tank:number,opened:string,now=Date.now()){
  const recent=Math.max(Date.parse(opened),now-900000);
  const row=rows.map(object).filter(r=>Number(r.Tank??r.Probe)===tank)
    .map(r=>({...r,at:Date.parse(String(r.DateTime))} as Packet & {at:number}))
    .filter(r=>r.at>=recent&&r.at<=now).sort((a,b)=>b.at-a.at)[0];
  if(!row||/offline|fault|error|disconnected/i.test(String(row.Status)))return;
  const dip=measurement(row.ProductHeight),water=measurement(row.WaterHeight);
  if(dip===undefined||water===undefined||water>dip)return;
  const atgLitres=measurement(row.ProductVolume)
  if(atgLitres===undefined)return
  return {dip,water,atgLitres,source:'ATG',time:new Date(row.at).toISOString(),remarks:''};
}
