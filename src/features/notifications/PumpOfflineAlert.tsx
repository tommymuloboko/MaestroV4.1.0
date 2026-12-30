import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react';
import { IconBell, IconCircleCheck, IconCircleX, IconGasStation, IconInfoCircle, IconTool, IconX } from '@tabler/icons-react';
import './pumpOfflineAlert.css';

export function PumpOfflineAlert({total,unknown,offline,view,dismiss}:{
  total:number;unknown:number;offline:number[];view:()=>void;dismiss:()=>void;
}){
  useUiLanguage();
  const [help,setHelp]=useState(false);
  const count=offline.length;
  return <div className="pump-outage">
    <div className="po-heading">
      <span><IconGasStation/></span>
      <div><strong>{uiText('ui.Pump_Offline_Alert')}</strong>
        {count} {count===1?uiText('ui.pump_is'):uiText('ui.pumps_are')}{' ' + uiText('ui.currently_offline')}</div>
      <button aria-label={uiText('ui.Close_pump_alert')} onClick={dismiss}><IconX size={18}/></button>
    </div>
    <div className="po-counts">
      <div><IconGasStation/><div>{uiText('ui.Total_Pumps')}<b>{total}</b></div></div>
      <div><IconCircleX/><div>{uiText('pumps.status.offline')}<b>{count}</b></div></div>
      <div><IconCircleCheck/><div>{uiText('ui.Online')}<b>{total-count-unknown}</b></div></div>
    </div>
    <div className="po-info"><IconInfoCircle size={20}/>
      <div>{uiText('common.pump') + ' '}{offline[0]}{' ' + uiText('ui.is_offline_Check_the_controller_power_and_network_connection')}{help && <ol>
          <li>{uiText('ui.Review_the_pump_communication_log_for_the_last_reported_status')}</li>
          <li>{uiText('ui.Check_whether_other_pumps_on_the_same_controller_are_offline')}</li>
          <li>{uiText('ui.If_the_outage_persists_contact_the_station_technician_with_the_a')}</li>
        </ol>}
      </div>
    </div>
    <div className="po-actions">
      <button onClick={view}><IconBell/>{uiText('ui.View_Offline_Pumps')}</button>
      <button aria-expanded={help} onClick={()=>setHelp(!help)}><IconTool/>{help?uiText('ui.Hide_steps'):uiText('ui.Troubleshoot')}</button>
      <button onClick={dismiss}>{uiText('enrollment.dismiss')}</button>
    </div>
  </div>;
}

