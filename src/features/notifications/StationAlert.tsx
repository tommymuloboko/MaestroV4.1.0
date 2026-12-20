import { useState } from 'react';
import { IconAlertTriangle, IconBell, IconClock, IconDatabase, IconInfoCircle, IconTool, IconX } from '@tabler/icons-react';
import type { Notice } from './alerts';
import { paths } from '@/routes/paths';
import './pumpOfflineAlert.css';

const actions:Record<string,[string,string]>={
  [paths.monitoringTanks]:['View Tanks','Review the current gauge status, water reading and recent tank activity.'],
  [paths.monitoringPumps]:['View Pumps','Check the controller connection and compare other pumps on the same network.'],
  [paths.stationShifts]:['View Shifts','Confirm the shift and cashier details. Review cash-up records before closing the shift.'],
  [paths.tagEnrollment]:['View Reader','Check the registered reader details and use the connection test.'],
  [paths.reportExceptionOfflineSales]:['View Exceptions','Compare offline sales with the recorded transactions before reconciliation.'],
  '/run-day-end':['Run Day End','Review mandatory checks and resolve outstanding items before confirming the close.'],
  '/reports/stock-forecast':['View Forecast','Review the seven-day sales rate and low-stock threshold. Confirm supplier lead times and schedule replenishment.'],
  '/reports/pump-reconciliation':['View Report','Compare opening and closing meter readings with sales for the affected nozzle.'],
  '/reports/fuel-loss-gain':['View Loss & Gain','Confirm the ATG readings, pump sales and deliveries for the same period. Review the applicable tolerance.'],
  '/reports/offloading-reconciliation':['View Offloading','Compare the delivery note with the meter, manual dip and ATG volumes.'],
};

export function StationAlert({notices,view,dismiss}:{notices:Notice[];view:()=>void;dismiss:()=>void}){
  const [help,setHelp]=useState(false);
  const first=notices[0];
  const path=first.to.split('?')[0];
  const [label,steps]=actions[path]??['View details','Review the affected records.'];
  const Icon=first.reminder?IconClock:path.includes('tank')||path.includes('forecast')?IconDatabase:IconAlertTriangle;
  const multiple=notices.length>1;
  const facts=first.facts??[['Alerts',String(notices.length)],['Status','Active'],['Area',label.replace('View ','')]];
  return <div className="pump-outage station-alert">
    <div className="po-heading">
      <span><Icon/></span>
      <div><strong>{first.title}{multiple?' ('+notices.length+')':''}</strong>{first.message}</div>
      <button aria-label="Close notification" onClick={dismiss}><IconX size={18}/></button>
    </div>
    <div className="po-counts">{facts.map(([key,value])=><div key={key}><div>{key}<b>{value}</b></div></div>)}</div>
    <div className="po-info"><IconInfoCircle size={20}/>
      <div>{first.guidance??steps}
        {help && <ol>
          {first.guidance && <li>{steps}</li>}
          {notices.slice(1).map(n=><li key={n.id}>{n.message} {n.guidance}</li>)}
          <li>Open the linked screen to review the latest records.</li>
          <li>Use the notification bell to revisit active alerts.</li>
        </ol>}
      </div>
    </div>
    <div className="po-actions">
      <button onClick={view}><IconBell/>{label}</button>
      <button aria-expanded={help} onClick={()=>setHelp(!help)}><IconTool/>{help?'Hide steps':first.reminder?'Checklist':'Troubleshoot'}</button>
      <button onClick={dismiss}>Dismiss</button>
    </div>
  </div>;
}
