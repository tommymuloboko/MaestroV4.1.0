import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useState } from 'react';
import { denominations as stationDenominations } from '@/features/banking/denominations';
import { formatMoney } from '@/lib/utils/money';
import { useAccess } from '@/features/access/useAccess';
import { record } from '@/features/access/activity';
import { countCash, type CashBook, type Movement } from '../shiftData';

const permissions:Record<Movement['kind'],string>={
  'Safe drop':'pos.safeDrop',Received:'pos.payIn',Withdrawn:'pos.payOut',Transfer:'accounts.post'
};

export function ShiftCashRecords({book,save,denominations,safeOnly,cashier}:{
  book:CashBook;save:(book:CashBook)=>boolean;denominations:boolean;safeOnly:boolean;cashier:string;
}) {
  useUiLanguage();
  const [counts,setCounts]=useState(book.counts??{});
  const [kind,setKind]=useState<Movement['kind']>(safeOnly?'Safe drop':'Received');
  const [amount,setAmount]=useState('');
  const [reference,setReference]=useState('');
  const [name,setName]=useState(cashier);
  const {can,session}=useAccess();
  const choices=(Object.keys(permissions) as Movement['kind'][]).filter(k=>
    (!safeOnly||k==='Safe drop')&&can(permissions[k]));
  if(!denominations&&!choices.length)return null;
  const selected=choices.includes(kind)?kind:choices[0];
  const approval=session.data?.rules.some(rule=>rule==='accounts.post'||rule===permissions[selected]);
  return <details className="fr-box no-print sr-entry">
    <summary>{denominations?uiText('ui.Enter_physical_count'):'Record '+(safeOnly?'a safe drop':'a cash movement')}</summary>
    <p>{uiText('ui.Saved_for_this_shift_on_this_device_only_This_does_not_transfer')}</p>
    {denominations ? <form onSubmit={event=>{event.preventDefault();if(save({...book,counts}))record('Cash count','Shift report','saved on device');}}>
      <div className="sr-counts">{stationDenominations().map(d=><label key={d.label}>{d.label}
        <input type="number" min="0" step="1" value={counts[d.label]??''} placeholder="0"
          onChange={e=>setCounts({...counts,[d.label]:Number(e.target.value)})}/>
      </label>)}</div>
      <div className="fr-tools"><b>{formatMoney(countCash(counts))}</b>
        <button className="fr-primary" disabled={!Object.keys(counts).length}>{book.counts?uiText('ui.Update_local_count'):uiText('ui.Save_local_count')}</button></div>
    </form> : <form className="fr-tools" onSubmit={event=>{
      event.preventDefault();
      if(!name.trim() || !reference.trim() || approval || !can(permissions[selected])) return;
      const entry={kind:selected,amount:Number(amount),cashier:name.trim(),reference:reference.trim(),time:new Date().toISOString()};
      if(save({...book,movements:[entry,...book.movements]})){
        record('Cash movement',selected,'saved on device');setAmount('');setReference('');
      }
    }}>
      {!safeOnly && <label>{uiText('ui.Movement')}<select value={selected} onChange={e=>setKind(e.target.value as Movement['kind'])}>
        {choices.map(k=><option key={k}>{k}</option>)}</select></label>}
      <label>{uiText('ui.Cashier')}<input required value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>{uiText('ui.Amount')}{stationCurrency.code})<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label>{uiText('debtors.enquiry.colReference')}<input required value={reference} onChange={e=>setReference(e.target.value)}/></label>
      {approval&&<span>{uiText('ui.Supervisor_approval_is_required_This_local_report_cannot_request')}</span>}
      <button className="fr-primary" disabled={approval||!name.trim()||!reference.trim()}>{uiText('ui.Save_local_record')}</button>
    </form>}
  </details>;
}
