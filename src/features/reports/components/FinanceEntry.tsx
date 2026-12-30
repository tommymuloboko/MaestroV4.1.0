import {uiLabel} from '@/lib/i18n';
import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { assertOpenDay } from '@/features/dayEnd/lock';
import { useState } from 'react';
import { addEntry,type DocumentType,type Entry } from '../financeData';

export function FinanceEntry({type,entries,station,day,operator,refresh,customer}:{
  type:DocumentType;entries:Entry[];station:string;day:string;operator:string;refresh:()=>void;customer:string;
}){
  useUiLanguage();
  const [error,setError]=useState('');
  const [status,setStatus]=useState('Issued');
  const fiscal=type==='Fiscal status';
  const credit=type==='Credit note';
  const linked=credit||fiscal;
  const invoices=entries.filter(e=>e.type==='Invoice'&&(!customer||e.customer===customer));
  return <details className="fr-box sr-entry pay-entry no-print">
    <summary>{uiText('ui.Record') + ' '}{type.toLowerCase()}</summary>
    <p>{uiText('ui.Enter_an_existing_document_in') + ' '}{stationCurrency.code}{' ' + uiText('ui.for_local_reporting_Saving_does_not_issue_a_document_approve_a_d')}</p>
    <form className="fr-tools" onSubmit={event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      const value=(key:string)=>String(form.get(key)??'').trim();
      const original=value('original');
      const taxable=Number(value('taxable')),other=Number(value('other')),vat=Number(value('vat'));
      const amount=type==='Invoice'||credit?Math.round((taxable+other+vat)*100)/100:Number(value('amount'));
      try{
        assertOpenDay(station,value('date'));
        addEntry(station,{type,date:value('date'),ref:value('ref'),original,operator,
          customer:linked?invoices.find(i=>i.ref===original)?.customer??'':value('customer'),
          taxable,other,vat,amount,detail:value('detail'),approver:value('approver'),status:value('status')});
        refresh();
      }catch(err){setError(err instanceof Error?err.message:'Could not save the document.');}
    }}>
      <label>{uiText('common.date')}<input name="date" type="date" defaultValue={day} max={day} required/></label>
      <label>{fiscal?uiText('ui.External_reference'):uiText('debtors.enquiry.colReference')}<input name="ref" required/></label>
      {linked?<label>{uiText('ui.Original_invoice')}<select name="original" defaultValue="" required>
        <option value="" disabled>{uiText('ui.Choose_invoice')}</option>
        {invoices.map(i=><option key={i.ref} value={i.ref}>{i.ref} · {i.customer} · {stationCurrency.symbol}{i.amount.toFixed(2)}</option>)}
      </select></label>:<label>{uiText('ui.Customer_account_ID')}<input name="customer" list="finance-customers" defaultValue={customer} required/>
        <datalist id="finance-customers">{[...new Set(entries.map(e=>e.customer))].map(name=><option value={name} key={name}/>)}</datalist>
      </label>}
      {type==='Invoice'||credit?<>{['taxable','other','vat'].map((key,i)=><label key={key}>{['Taxable excl. VAT','Other sales','VAT amount'][i]}
        <input name={key} type="number" step=".01" min="0" required defaultValue="0"/></label>)}</>:
        !fiscal&&<label>{uiText('common.amount')}<input name="amount" type="number" min=".01" step=".01" required/></label>}
      {fiscal&&<label>{uiText('ui.External_status')}<select name="status">{['Submitted','Pending','Accepted','Rejected','Failed','Cancelled'].map(s=><option key={s}>{s}</option>)}</select></label>}
      {type==='Discount'&&<>
        <label>{uiText('settings.attendantsPanel.colStatus')}<select name="status" value={status} onChange={e=>setStatus(e.target.value)}><option>Issued</option><option>Approved</option></select></label>
        {status==='Approved'&&<label>{uiText('ui.Approved_by')}<input name="approver" required/></label>}
      </>}
      {(linked||type==='Discount')&&<label>{fiscal?uiText('ui.Status_details'):uiText('rfidTags.statusModal.reason')}<input name="detail" required={!fiscal}/></label>}
      <button className="fr-primary">{uiText('ui.Save_local_record')}</button>
      {error&&<span role="alert">{uiLabel(error)}</span>}
    </form>
  </details>;
}
