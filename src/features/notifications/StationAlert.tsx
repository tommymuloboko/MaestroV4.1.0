import { noticeText } from './noticeText'
import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react';
import { IconAlertTriangle, IconBell, IconClock, IconDatabase, IconInfoCircle, IconTool, IconX } from '@tabler/icons-react';
import type { Notice } from './alerts';
import { paths } from '@/routes/paths';
import './pumpOfflineAlert.css';

const actions:Record<string,[string,string]>={
  [paths.nozzleMonitoring]:['View nozzles','Check the pump and review the incident with the station manager.'],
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
  useUiLanguage();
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
      <div><strong>{uiLabel(first.title)}{multiple?' ('+notices.length+')':''}</strong>{noticeText(first)}</div>
      <button aria-label={uiText('ui.Close_notification')} onClick={dismiss}><IconX size={18}/></button>
    </div>
    <div className="po-counts">{facts.map(([key,value])=><div key={key}><div>{uiLabel(key)}<b>{key==='Status'?uiLabel(value):value}</b></div></div>)}</div>
    <div className="po-info"><IconInfoCircle size={20}/>
      <div>{uiLabel(first.guidance??steps)}
        {help && <ol>
          {first.guidance && <li>{uiLabel(steps)}</li>}
          {notices.slice(1).map(n=><li key={n.id}>{noticeText(n)} {n.guidance}</li>)}
          <li>{uiText('ui.Open_the_linked_screen_to_review_the_latest_records')}</li>
          <li>{uiText('ui.Use_the_notification_bell_to_revisit_active_alerts')}</li>
        </ol>}
      </div>
    </div>
    <div className="po-actions">
      <button onClick={view}><IconBell/>{uiLabel(label)}</button>
      <button aria-expanded={help} onClick={()=>setHelp(!help)}><IconTool/>{help?uiText('ui.Hide_steps'):first.reminder?uiText('ui.Checklist'):uiText('ui.Troubleshoot')}</button>
      <button onClick={dismiss}>{uiText('enrollment.dismiss')}</button>
    </div>
  </div>;
}
