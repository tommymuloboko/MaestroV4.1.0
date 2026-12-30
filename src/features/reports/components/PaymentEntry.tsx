import {uiLabel} from '@/lib/i18n';
import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { assertOpenDay } from '@/features/dayEnd/lock';
import { useAccess } from '@/features/access/useAccess';
import { record } from '@/features/access/activity';
import { limitDecision } from '@/features/access/policy';
import { useState } from 'react';
import { methods,methodFor,readJournal,savePayment,saveRefund,sum,type Journal,type Method } from '../paymentData';
import type { PaymentReport } from '../paymentLibrary';

export function PaymentEntry({station,slug,storageKey,journal,operator,day,refresh}:{
  station:string;slug:PaymentReport['slug'];storageKey:string;journal:Journal;operator:string;day:string;refresh:()=>void;
}){
  useUiLanguage();
  const [error,setError]=useState('');
  const [parts,setParts]=useState<Method[]>(slug==='split-payments'?['Cash','Card']:[methodFor[slug]??'Cash']);
  const refund=slug==='refunds';
  const {can,session}=useAccess();
  if(refund&&!can('pos.refund'))return null;
  const settlement=slug==='payment-reconciliation';
  const failed=slug==='failed-payments';
  const paid=journal.payments.filter(p=>p.status==='Completed');
  const label=refund?'Record an approved refund':settlement?'Record provider settlement':failed?'Record failed or incomplete payment':'Record completed payment';
  return <details className="fr-box sr-entry pay-entry no-print">
    <summary>{label}</summary>
    <p>{uiText('ui.Local_reporting_only_This_does_not_collect_approve_settle_or_ref')}</p>
    <form onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const field=(key:string)=>String(data.get(key)??'').trim();
      const date=field('date'),reference=field('reference'),reason=field('reason');
      try{
        if(!settlement)assertOpenDay(station,date);
        if(!reference) throw new Error('Enter a reference.');
        const limit=refund&&limitDecision(session.data?.conditions??{},'maxRefund',Math.round(Number(field('amount'))*100));
        if(refund&&(session.data?.rules.includes('pos.refund')||limit)){
          record('Refund','Payment report','denied');
          throw Error(limit==='DENY'?'The refund exceeds your permitted amount.':'This refund requires supervisor approval. Device records cannot request approval.');
        }
        if(refund) saveRefund(storageKey,{date,original:field('original'),reference,amount:Number(field('amount')),reason,approvedBy:field('approver'),operator});
        else if(settlement){
          const [ref,index]=JSON.parse(field('part'));
          const latest=readJournal(storageKey);
          const sale=latest.payments.find(p=>p.ref===ref && p.status==='Completed');
          if(sale)assertOpenDay(station,sale.date);
          const tender=sale?.parts[index];
          if(!tender) throw new Error('Select an existing sale.');
          tender.settled=Number(field('amount'));
          tender.settlementRef=reference;
          localStorage.setItem(storageKey,JSON.stringify(latest));
        }else{
          if(slug==='split-payments' && new Set(parts).size<2) throw new Error('Choose at least two different payment methods.');
          if(failed&&!reason) throw new Error('Enter a reason.');
          savePayment(storageKey,{ref:reference,date,operator,reason,status:failed?(field('status')==='Failed'?'Failed':'Incomplete'):'Completed',
            parts:parts.map((method,i)=>({method,amount:Number(field('amount'+i)),provider:field('provider'+i)}))});
        }
        record(refund?'Refund':settlement?'Provider settlement':'Payment record','Payment report','saved on device');
        setError('');refresh();
      }catch(err){setError(err instanceof Error?err.message:'Could not save the record.');}
    }}>
      <div className="fr-tools">
        {!settlement && <label>{uiText('common.date')}<input type="date" name="date" defaultValue={day} max={day} required/></label>}
        {refund && <label>{uiText('ui.Original_sale')}<select name="original" required defaultValue=""><option disabled value="">{uiText('ui.Choose_payment')}</option>
          {paid.map(p=><option key={p.ref} value={p.ref}>{p.date} · {p.ref} · {stationCurrency.symbol}{sum(p.parts).toFixed(2)}</option>)}</select></label>}
        {settlement && <label>{uiText('ui.Sale_and_method')}<select name="part" required defaultValue=""><option disabled value="">{uiText('ui.Choose_payment')}</option>
          {paid.flatMap(p=>p.parts.map((t,i)=><option key={p.ref+'/'+i} value={JSON.stringify([p.ref,i])}>{p.date} · {p.ref} · {t.method} · {t.provider} · {stationCurrency.symbol}{t.amount.toFixed(2)} {t.settled!=null?uiText('ui.update'):''}</option>))}</select></label>}
        <label>{uiText('debtors.enquiry.colReference')}<input name="reference" required maxLength={64}/></label>
        {(refund||settlement)&&<label>{uiText('ui.Amount')}{stationCurrency.code})<input type="number" name="amount" required min={refund?0.01:0} step=".01"/></label>}
        {refund&&<label>{uiText('ui.Approved_by')}<input name="approver" required/></label>}
        {failed&&<label>{uiText('settings.attendantsPanel.colStatus')}<select name="status"><option>Failed</option><option>Incomplete</option></select></label>}
        {(refund||failed)&&<label>{uiText('rfidTags.statusModal.reason')}<input name="reason" required/></label>}
      </div>
      {!refund&&!settlement&&parts.map((method,i)=><div className="fr-tools" key={i}>
        <label>{uiText('pos.cart.method')}<select value={method} disabled={!!methodFor[slug]} onChange={e=>setParts(parts.map((m,j)=>i===j?e.target.value as Method:m))}>
          {methods.map(m=><option key={m}>{m}</option>)}</select></label>
        <label>{uiText('ui.Amount')}{stationCurrency.code})<input name={'amount'+i} type="number" required min=".01" step=".01"/></label>
        {method!=='Cash'&&<label key={method}>{method==='Account'?uiText('banking.colAccount'):uiText('ui.Provider')}<input name={'provider'+i} required={method==='Account'||method==='Mobile Money'} placeholder={method==='Mobile Money'?uiText('ui.Airtel_Money_MTN_MoMo'):method==='MaestroPay'?uiText('ui.MaestroPay'):''}/></label>}
      </div>)}
      <div className="fr-tools">
        {!refund&&!settlement&&!methodFor[slug]&&<button type="button" onClick={()=>setParts([...parts,'Card'])}>{uiText('ui.Add_method')}</button>}
        {parts.length>(slug==='split-payments'?2:1)&&<button type="button" onClick={()=>setParts(parts.slice(0,-1))}>{uiText('ui.Remove_last_method')}</button>}
        <button className="fr-primary">{uiText('ui.Save_local_record')}</button>
        {error&&<span role="alert">{uiLabel(error)}</span>}
      </div>
    </form>
  </details>;
}
