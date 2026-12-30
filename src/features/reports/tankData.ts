import type { Tank, PtsTankMeasurement as Reading } from '@/types/tanks';
import type { DetectedDelivery } from '../tanks/deliveryData';
import type { PtsLiveTransaction } from './api/ptsLiveReports.api';
import type { Sheet,Cell } from './fuelData';
import type { TankReport } from './tankLibrary';
import type { ClosingStockRecord } from '../advancedShift/closingStock';

export type TankHistory={tank:Tank; readings:Reading[]; deliveries:DetectedDelivery[]; shared:boolean; scanned:boolean};
export type Receipt={note:number;meter:number;dip:number};
export const deliveryKey=(d:DetectedDelivery)=>d.tank+'/'+d.startTime;
export const grade=(s:string)=>s.trim().toLowerCase();
const round=(n:number)=>Math.round(n*1000)/1000;
const time=Date.parse;
const volume=(m:Reading)=>m.ProductVolume!=null && Number.isFinite(Number(m.ProductVolume)) && Number(m.ProductVolume)>=0;
const source=(d:DetectedDelivery)=>d.source==='pts-scan'?'Estimated rise':'PTS delivery';
const deliveryNote='PTS deliveries are used where available. Otherwise, continuous ATG increases of at least 200 L are estimated receipts and can miss smaller deliveries or concurrent sales.';

export function dipSheet(compare:boolean,dips:ClosingStockRecord[]):Sheet {
  return {
    headers:['Recorded','Shift','Tank','Manual (mm)','Manual (L)',...(compare?['ATG (mm)','ATG (L)','ATG − dip (L)']:[])],
    rows:dips.flatMap(d=>d.tanks.map(t=>{
      const verified=t.measured===true;
      return [new Date(d.recorded_at).toLocaleString('en-GB'),d.shift_number,t.name,t.manual_height_mm,t.manual_volume_litres,
        ...(compare?[verified?t.atg_product_height_mm:null,verified?t.atg_volume_litres:null,verified?round(t.atg_volume_litres-t.manual_volume_litres):null]:[])];
    })),
    note:'Closing stock entries saved on this device. Unverified ATG readings are omitted.',
  };
}

export type Limits=[number,number,number];
export const defaultLimits:Limits=[0.2,0.5,1];
export const levels=[
  ['Normal','Acceptable operational variance'],
  ['Warning','Supervisor review'],
  ['Critical','Investigate immediately'],
  ['Severe','Escalate to management'],
] as const;

export function validLimits(values:unknown):values is Limits{
  return Array.isArray(values) && values.length===3 &&
    values.every(v=>Number.isFinite(v) && v>=0 && v<=100 && Number(v.toFixed(2))===v) &&
    values[0]<values[1] && values[1]<values[2];
}

export function rateVariance(variance:number|null,sold:number|null,limits:Limits=defaultLimits):Cell[]{
  if(variance===null || sold===null || sold<=0 || !Number.isFinite(variance) || !Number.isFinite(sold))
    return [null,'Unrated','Check stock readings and pump sales'];
  // Compare millilitres and hundredths of a percent before rounding for display.
  const difference=Math.round(Math.abs(variance)*1000);
  const sales=Math.round(sold*1000);
  const index=limits.findIndex(limit=>difference*10000<=sales*Math.round(limit*100));
  const percent=difference*100/sales;
  const display=percent.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6,useGrouping:false});
  const crossed=limits.concat(0).find(limit=>percent>limit && Number(display)===limit);
  return [crossed===undefined?display+'%':'> '+crossed.toFixed(2)+'%',...levels[index<0?3:index]];
}

function windowTotals(tank:Tank,shared:boolean,first:Reading,last:Reading,sales:PtsLiveTransaction[]){
    const from=time(first.DateTime),to=time(last.DateTime);
    const span=to-from;
    const product=grade(tank.fuelType);
    const matched=sales.filter(t=>time(t.date_time)>from && time(t.date_time)<=to && grade(t.fuel_grade||'')===product);
    const sold=shared || !product || product==='unknown' || span<=0 || (!matched.length && sales.length>0)?null:round(matched.reduce((sum,t)=>sum+Number(t.volume),0));
    const closing=Number(last.ProductVolume);

    return {from,to,span,sold,closing,matched};
}

export function tankSales(histories:TankHistory[],sales:PtsLiveTransaction[]) {
  return histories.flatMap(({tank,shared,readings})=>{
    const samples=usable(readings);
    const first=samples[0],last=samples.at(-1);
    if(!first||!last)return [];
    const {matched,sold}=windowTotals(tank,shared,first,last,sales);
    return sold===null?[]:matched;
  });
}

export function forecast(history:TankHistory,sales:PtsLiveTransaction[]){
  const {tank,shared}=history;
  const samples=usable(history.readings);
  const first=samples[0],last=samples.at(-1);
  if(!first||!last) return null;
  const {to,span,sold,closing}=windowTotals(tank,shared,first,last,sales);
  const rate=sold && sold>0?sold*86400000/span:null;
  const threshold=tank.capacity>0 && tank.lowThreshold!=null?round(tank.capacity*tank.lowThreshold/100):null;
  const estimate=(litres:number)=>rate?to+Math.max(0,litres)/rate*86400000:null;
  return {to,closing,rate,threshold,replenish:threshold===null?null:estimate(closing-threshold),empty:estimate(closing)};
}

const usable=(readings:Reading[])=>readings.filter(m=>volume(m) && !/offline|fault/i.test(m.Status));

export function tankSheet(slug:TankReport['slug'],histories:TankHistory[],sales:PtsLiveTransaction[],receipts:Record<string,Receipt>,limits:Limits=defaultLimits):Sheet{
  const rows:Cell[][]=[];
  const headings:Record<string,string[]>={
    'atg-readings':['Time','Level (mm)','Stock (L)','Temp (°C)','Water (mm)','Water (L)','Ullage (L)','Fill (%)','Status'],
    'tank-temperature':['Time','Temperature (°C)','Change (°C)'],
    'water-detection':['Time','Water (mm)','Water (L)','Detection','Controller alerts'],
    'fuel-deliveries':['Start','End','Before (L)','After (L)','Received (L)','Source'],
    'offloading-reconciliation':['Start','Source','Note (L)','ATG (L)','Meter (L)','Dip (L)','ATG − note','Meter − note','Dip − note'],
    'tank-stock-movement':['Time','Event','Change (L)','Measured stock (L)'],
    'stock-forecast':['Last reading','Stock (L)','Sales (L/day)','Low level (L)','Replenish by','Estimated empty'],
    'tank-stock-summary':['Opening (L)','Received (L)','Sales (L)','Closing (L)'],
    'wet-stock-reconciliation':['Expected (L)','Measured (L)','Variance (L)'],
    'tank-pump-sales':['Tank outflow (L)','Pump sales (L)','Outflow − sales (L)','Variance %','Status','Action'],
    'fuel-loss-gain':['Expected (L)','Measured (L)','Loss (L)','Gain (L)','Pump sales (L)','Variance %','Status','Action'],
  };
  const notes=new Set<string>();
  for(const {tank,readings,deliveries,shared,scanned} of histories){
    const id=[tank.number,tank.fuelType];
    const add=(...cells:Cell[])=>rows.push([...id,...cells]);
    const samples=usable(readings);
    const first=samples[0],last=samples.at(-1);
    if(slug==='fuel-deliveries'||slug==='offloading-reconciliation'){
      notes.add(deliveryNote);
      for(const d of deliveries){
        const r=receipts[deliveryKey(d)];
        if(slug==='fuel-deliveries') add(d.startTime,d.endTime,d.volumeBefore,d.volumeAfter,round(d.volumeDelivered),source(d));
        else add(d.startTime,source(d),r?.note??null,round(d.volumeDelivered),r?.meter??null,r?.dip??null,
          r?round(d.volumeDelivered-r.note):null,r?round(r.meter-r.note):null,r?round(r.dip-r.note):null);
      }
      continue;
    }
    if(slug==='atg-readings'||slug==='tank-temperature'||slug==='water-detection'||slug==='tank-stock-movement'){
      for(const [i,m] of readings.entries()){
        const prior=readings[i-1];
        if(slug==='atg-readings') add(m.DateTime,m.ProductHeight,m.ProductVolume,m.Temperature,m.WaterHeight,m.WaterVolume,m.ProductUllage,m.TankFillingPercentage,m.Status);
        if(slug==='tank-temperature') add(m.DateTime,m.Temperature,prior?.Temperature!=null && m.Temperature!=null?round(m.Temperature-prior.Temperature):null);
        if(slug==='water-detection'){
          const alerts=(Array.isArray(m.Alarms)?m.Alarms:[String(m.Alarms??'')]).filter(a=>/water|contamin/i.test(a)).join(', ');
          add(m.DateTime,m.WaterHeight,m.WaterVolume,alerts?'Alert':m.WaterHeight>0||m.WaterVolume>0?'Water detected':
            m.WaterHeight==null && m.WaterVolume==null?'Unknown':'None detected',alerts||null);
        }
        if(slug==='tank-stock-movement'){
          const delta=prior && volume(prior) && volume(m)?round(m.ProductVolume-prior.ProductVolume):null;
          add(m.DateTime,delta===null?'Reading':delta>0?'Increase':delta<0?'Decrease':'Unchanged',delta,m.ProductVolume);
        }
      }
      continue;
    }
    if(!first || !last){notes.add(tank.name+' has no usable volume readings.');continue;}
    const {from,to,span,sold,closing}=windowTotals(tank,shared,first,last,sales);
    if(sold===null) notes.add('Sales require distinct reading times and a unique matching fuel grade. Shared tanks and unmatched grades are left blank.');
    if(slug==='stock-forecast'){
      const projection=forecast({tank,shared,readings,scanned,deliveries},sales);
      if(!projection) continue;
      const {rate,threshold,replenish,empty}=projection;
      const stamp=(ms:number|null)=>ms===null?null:new Date(ms).toLocaleString('en-GB');
      add(last.DateTime,closing,rate?round(rate):null,threshold,stamp(replenish),stamp(empty));
      notes.add('Projection from the last reading using average pump sales between readings. Replenish by the configured low level. Assumes steady demand and no deliveries. Short periods are less reliable.');
      continue;
    }
    notes.add(tank.name+' · '+first.DateTime+' to '+last.DateTime+(scanned?' · Estimated receipts':''));
    if(scanned) notes.add(deliveryNote);
    const partial=deliveries.some(d=>time(d.startTime)<to && time(d.endTime)>from && (time(d.startTime)<from || time(d.endTime)>to));
    const received=partial || span<=0?null:round(deliveries.reduce((n,d)=>time(d.startTime)>=from && time(d.endTime)<=to?n+Number(d.volumeDelivered):n,0));
    if(partial) notes.add('A delivery overlaps the reading boundary. Select a wider period.');
    const available=received===null?null:Number(first.ProductVolume)+received;
    const expected=available!==null && sold!==null?round(available-sold):null;
    const variance=expected!==null?round(closing-expected):null;
    if(slug==='tank-stock-summary') add(first.ProductVolume,received,sold,closing);
    if(slug==='wet-stock-reconciliation') add(expected,closing,variance);
    if(slug==='tank-pump-sales') add(available===null?null:round(available-closing),sold,variance===null?null:-variance,...rateVariance(variance,sold,limits));
    if(slug==='fuel-loss-gain') add(expected,closing,variance===null?null:Math.max(0,-variance),variance===null?null:Math.max(0,variance),sold,...rateVariance(variance,sold,limits));
  }
  return {headers:['Tank','Product',...headings[slug]],rows,note:[...notes].join('\n')};
}

export function readLimits(key:string):Limits{
  try{
    const values=JSON.parse(localStorage.getItem(key)??'null');
    if(validLimits(values)) return values;
  }catch{ return defaultLimits; }
  return defaultLimits;
}

