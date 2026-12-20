import { useState } from 'react';
import { IconBell, IconCircleCheck, IconCircleX, IconGasStation, IconInfoCircle, IconTool, IconX } from '@tabler/icons-react';
import './pumpOfflineAlert.css';

export function PumpOfflineAlert({total,unknown,offline,view,dismiss}:{
  total:number;unknown:number;offline:number[];view:()=>void;dismiss:()=>void;
}){
  const [help,setHelp]=useState(false);
  const count=offline.length;
  return <div className="pump-outage">
    <div className="po-heading">
      <span><IconGasStation/></span>
      <div><strong>Pump Offline Alert</strong>
        {count} {count===1?'pump is':'pumps are'} currently offline.
      </div>
      <button aria-label="Close pump alert" onClick={dismiss}><IconX size={18}/></button>
    </div>
    <div className="po-counts">
      <div><IconGasStation/><div>Total Pumps<b>{total}</b></div></div>
      <div><IconCircleX/><div>Offline<b>{count}</b></div></div>
      <div><IconCircleCheck/><div>Online<b>{total-count-unknown}</b></div></div>
    </div>
    <div className="po-info"><IconInfoCircle size={20}/>
      <div>Pump {offline[0]} is offline. Check the controller, power and network connection.
        {help && <ol>
          <li>Review the pump communication log for the last reported status.</li>
          <li>Check whether other pumps on the same controller are offline.</li>
          <li>If the outage persists, contact the station technician with the affected pump numbers.</li>
        </ol>}
      </div>
    </div>
    <div className="po-actions">
      <button onClick={view}><IconBell/>View Offline Pumps</button>
      <button aria-expanded={help} onClick={()=>setHelp(!help)}><IconTool/>{help?'Hide steps':'Troubleshoot'}</button>
      <button onClick={dismiss}>Dismiss</button>
    </div>
  </div>;
}

