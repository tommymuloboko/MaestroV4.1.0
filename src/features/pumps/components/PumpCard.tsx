import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import { useEffect, useId, useState } from 'react';
import { Menu } from '@mantine/core';
import { IconCoins, IconGasStation, IconCircleCheck, IconClock, IconDotsVertical, IconDroplet, IconHistory, IconUser, IconCar } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import type { Pump } from '@/types/pumps';
import type { PumpTransactionRecord } from '@/features/dashboard/api/dashboard.types';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { paths } from '@/routes/paths';

import {deliveryStyle,fuelPalette,phaseLabels,pumpDisplay} from '../api/pumpDisplay';
import {usePumpMeter} from './usePumpMeter';
import {useNozzlePhase} from './useNozzlePhase';
function fuelColor(name:string){
  return /diesel/i.test(name)?'#8c00bd':/unleaded|petrol|gasoline/i.test(name)?'#009718':'#657081';
}
export function Grade({name}:{name:string}){
  return <span className="ps-grade" style={{color:fuelColor(name)}}>{name&&<IconDroplet/>}{name||'-'}</span>;
}
export function PumpTime({value}:{value?:string}){
  return value && Number.isFinite(Date.parse(value))?new Date(value).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'}):'-';
}
function Timer({start}:{start:string}){
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(timer);},[]);
  const seconds=Math.floor((now-Date.parse(start))/1000);
  if(!Number.isFinite(seconds)||seconds<0)return null;
  return <time>{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</time>;
}

function Dispenser({number,color}:{number:number;color:string}){
  const id=useId().replaceAll(':','');
  const metal='url(#'+id+'m)';
  return <svg className="ps-dispenser" viewBox="0 0 92 136" aria-hidden="true">
    <defs>
      <linearGradient id={id+'m'}>
        {['#767983','#f7f9fd','#abadb5','#e1e3e8','#fafafa','#858993'].map((c,i)=><stop key={i} offset={i/5} stopColor={c}/>)}
      </linearGradient>
      <linearGradient id={id+'p'} x2=".85" y2="1"><stop stopColor="#ff0074"/><stop offset="1" stopColor="#ac003f"/></linearGradient>
      <radialGradient id={id+'s'}><stop stopOpacity=".32"/><stop offset="1" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="39" cy="130" rx="47" ry="5" fill={'url(#'+id+'s)'}/>
    <path d="M59 42Q74 47 77 65L82 103C84 125 70 121 70 108V90Q70 82 58 85" fill="none" stroke="#151519" strokeWidth="4"/>
    <path d="M62 44L71 52" stroke="#46434a" strokeWidth="4"/>
    <path d="M70 49l9 7 4 11-3 2 2 11-12 1-2-14-4-3z" fill={color}/>
    <path d="M71 68l5-1 2 10h-5z" fill="white"/><path d="M72 68l3 7" stroke="#26252b" strokeWidth="2"/>
    <rect x="11" y="8" width="49" height="118" fill="#202128" rx="2"/>
    <path d="M15 20H56V124H15Z" fill="#f8f7fa"/>
    <path d="M15 99L56 79V123H15Z" fill={'url(#'+id+'p)'}/>
    <path d="M15 100L54 82L39 123H15Z" fill="white" opacity=".09"/>
    {[10,55].map(x=><rect key={x} x={x} y="9" width="6" height="116" fill={metal}/>)}
    <rect x="7" y="3" width="57" height="11" rx="2" fill={metal} stroke="#9496a0"/>
    <rect x="9" y="14" width="53" height="2" fill="#37353c"/>
    <rect x="17" y="33" width="37" height="32" rx="4" fill="#232329" stroke={metal} strokeWidth="3"/>
    <text x="35.5" y="57" fill="white" fontSize={number>99?14:22} fontWeight="800" textAnchor="middle">{number}</text>
    <circle cx="35" cy="107" r="3" fill="none" stroke="white"/>
    <text x="35" y="117" fill="white" textAnchor="middle" fontWeight="700" fontSize="6">Maestro</text>
    <rect x="5" y="124" width="61" height="6" rx="1" fill={metal} stroke="#9298a2"/>
  </svg>;
}

import {Refueling} from './Refueling'
export function PumpCard({pump,lastTransaction:last,today}:{pump:Pump;lastTransaction?:PumpTransactionRecord;today:boolean}){
  useUiLanguage();
  const navigate=useNavigate();
  const {phase:reported,reading,product,sale}=pumpDisplay(pump);
  const phase=useNozzlePhase(reported,pump.number);
  const active=phase==='Fueling';
  const lifted=phase==='Lifted'||phase==='Paused';
  const meter=usePumpMeter(reading,sale);
  const live=active||lifted||phase==='Authorized'||(today&&!!meter&&(reported==='Closed'||reported==='Finished'));
  const tx=live||today?pump.currentTransaction:undefined;
  const name=live?product:last?.FuelGradeName||tx?.fuelType||pump.nozzles[0]?.fuelType||'';
  const volume=live?meter?.volume:last?.Volume??tx?.volume;
  const amount=live?meter?.amount:last?.Amount??tx?.amount;
  const target=tx?.targetVolume;
  const progress=active && target && target>0 && volume!=null
    ? Math.max(0,Math.min(100,volume/target*100)):null;
  const state=phase==='Offline'?'offline':phase==='Ready'||phase==='Closed'?'idle':pump.statusUnknown?'unknown':lifted?'calling':pump.status;
  return <article className={'ps-panel ps-card '+state} style={deliveryStyle(phase,name) as React.CSSProperties}>
    {today||active||lifted?<Refueling n={pump.number} product={name} fueling={active} lifted={lifted}/>:<Dispenser number={pump.number} color={fuelPalette(name)?.colour??'#657081'}/>}
    <div className="ps-details">
      <div className="ps-row"><strong>{uiText('common.pump') + ' '}{pump.number}</strong>{active&&<Grade name={name}/>}
        <Menu position="bottom-end" shadow="md">
          <Menu.Target><button aria-label={'Pump '+pump.number+' actions'}><IconDotsVertical/></button></Menu.Target>
          <Menu.Dropdown><Menu.Item leftSection={<IconHistory size={16}/>} onClick={()=>navigate(paths.pumpTransactions(pump.id))}>{uiText('ui.View_transactions')}</Menu.Item>
            <Menu.Item leftSection={<IconClock size={16}/>} onClick={()=>navigate(paths.nozzleMonitoring)}>{uiText('ui.Nozzle_Monitoring')}</Menu.Item></Menu.Dropdown>
        </Menu>
      </div>
      {active?<div className="ps-delivery">
        <div className={progress===null?'ps-dial open-delivery':'ps-dial'} role="progressbar"
          aria-label={'Pump '+pump.number+' dispensing'} aria-valuenow={progress??undefined}
          aria-valuetext={progress===null?'Dispensing without a reported target':undefined}>
          <svg viewBox="0 0 110 110" aria-hidden="true">
            <circle cx="55" cy="55" r="49" stroke="#e3e6ee"/>
            {progress!==0&&<circle cx="55" cy="55" r="49" pathLength="100" stroke="var(--fuel-colour,#eb0060)"
              strokeDasharray={(progress??26)+' 100'} strokeLinecap="round" transform="rotate(-90 55 55)"/>}
          </svg>
          <strong>{progress===null?uiText('status.live'):Math.round(progress)+'%'}</strong>{uiText('pumps.status.fueling')}{tx&&<Timer start={tx.startTime}/>}
        </div>
        <div className="ps-readings">
          <div><IconGasStation/><span><b>{volume==null?'-':formatVolume(volume)}</b>{uiText('ui.Dispensed')}</span></div>
          {progress!==null&&target!=null&&<div><IconCircleCheck/><span><b>{formatVolume(target)}</b>{uiText('ui.Target')}</span></div>}
          <div><IconCoins/><span><b>{amount==null?'-':formatMoney(amount)}</b>{uiText('common.amount')}</span></div>
        </div>
      </div>:<>
        <Grade name={name}/>
        <span className="ps-state">{state==='idle'?<IconCircleCheck/>:<i/>}{phase==='Closed'?uiText('ui.Nozzle_down_Closed'):uiLabel(phaseLabels[phase])}</span>
        <div className="ps-sale">
          <span><small>{lifted||phase==='Authorized'?uiText('debtors.enquiry.current'):uiText('ui.Last_Sale')}</small>{volume==null?'-':formatVolume(volume)}</span>
          <span><small>{uiText('common.amount')}</small>{amount==null?'-':formatMoney(amount)}</span>
        </div>
      </>}
    </div>
    <footer>{active?<><span><IconUser/>{uiText('ui.Attendant') + ' '}{tx?.attendant||uiText('ui.Unconfirmed')}</span>{tx?.vehicle&&<span><IconCar/>{tx.vehicle}</span>}</>:
      <><IconClock/>{state==='offline'&&pump.offlineSince?<>{uiText('ui.Offline_since') + ' '}<PumpTime value={pump.offlineSince}/></>:last||tx?<>{uiText('ui.Last_used') + ' '}<PumpTime value={last?.DateTime||tx?.startTime}/></>:today?uiText('ui.No_sale_recorded'):uiText('ui.No_sale_on_selected_date')}</>}</footer>
  </article>;
}
