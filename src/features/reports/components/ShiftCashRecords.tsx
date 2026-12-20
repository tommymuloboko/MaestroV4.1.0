import { useState } from 'react';
import { DENOMINATIONS } from '@/features/banking/denominations';
import { formatMoney } from '@/lib/utils/money';
import { countCash, type CashBook, type Movement } from '../shiftData';

export function ShiftCashRecords({book,save,denominations,safeOnly,cashier}:{
  book:CashBook;save:(book:CashBook)=>boolean;denominations:boolean;safeOnly:boolean;cashier:string;
}) {
  const [counts,setCounts]=useState(book.counts??{});
  const [kind,setKind]=useState<Movement['kind']>(safeOnly?'Safe drop':'Received');
  const [amount,setAmount]=useState('');
  const [reference,setReference]=useState('');
  const [name,setName]=useState(cashier);
  return <details className="fr-box no-print sr-entry">
    <summary>{denominations?'Enter physical count':'Record '+(safeOnly?'a safe drop':'a cash movement')}</summary>
    <p>Saved for this shift on this device only. This does not transfer funds, change cash-up balances or close the shift.</p>
    {denominations ? <form onSubmit={event=>{event.preventDefault();save({...book,counts});}}>
      <div className="sr-counts">{DENOMINATIONS.map(d=><label key={d.label}>{d.label}
        <input type="number" min="0" step="1" value={counts[d.label]??''} placeholder="0"
          onChange={e=>setCounts({...counts,[d.label]:Number(e.target.value)})}/>
      </label>)}</div>
      <div className="fr-tools"><b>{formatMoney(countCash(counts))}</b>
        <button className="fr-primary" disabled={!Object.keys(counts).length}>{book.counts?'Update local count':'Save local count'}</button></div>
    </form> : <form className="fr-tools" onSubmit={event=>{
      event.preventDefault();
      if(!name.trim() || !reference.trim()) return;
      const entry={kind,amount:Number(amount),cashier:name.trim(),reference:reference.trim(),time:new Date().toISOString()};
      if(save({...book,movements:[entry,...book.movements]})){setAmount('');setReference('');}
    }}>
      {!safeOnly && <label>Movement<select value={kind} onChange={e=>setKind(e.target.value as Movement['kind'])}>
        {['Received','Withdrawn','Transfer','Safe drop'].map(k=><option key={k}>{k}</option>)}</select></label>}
      <label>Cashier<input required value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Amount (ZMW)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label>Reference<input required value={reference} onChange={e=>setReference(e.target.value)}/></label>
      <button className="fr-primary" disabled={!name.trim() || !reference.trim()}>Save local record</button>
    </form>}
  </details>;
}
