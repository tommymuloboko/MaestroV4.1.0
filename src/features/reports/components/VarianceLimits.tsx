import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react';
import { defaultLimits, levels, validLimits, type Limits } from '../tankData';

export function VarianceLimits({limits,storageKey,onSave}:{
  limits:Limits;storageKey:string;onSave:(value:Limits)=>void;
}){
  useUiLanguage();
  const [draft,setDraft]=useState(limits.map(v=>v.toFixed(2)));
  const [message,setMessage]=useState('');
  const values=draft.map(Number);
  const valid=draft.every(v=>v.trim()!=='') && validLimits(values);
  return <section className="fr-box variance-settings">
    <h2>{uiText('ui.Operational_tolerances')}</h2>
    <p>{uiText('ui.Variance_absolute_stock_difference_recorded_pump_sales_100_Losse')}</p>
    <div className="variance-bands">
      {levels.map(([label,action],i)=><div key={label} data-rating={label}>
        <strong>{label}</strong>
        <b>{i===0?'0-'+limits[0].toFixed(2)+'%':i===3?'Above '+limits[2].toFixed(2)+'%':
          'Above '+limits[i-1].toFixed(2)+'% to '+limits[i].toFixed(2)+'%'}</b>
        <span>{action}</span>
      </div>)}
    </div>
    <p>{uiText('ui.These_are_station_operating_guidelines_They_have_not_been_verifi')}</p>
    <details className="no-print">
      <summary>{uiText('ui.Configure_tolerances')}</summary>
      <p>{uiText('ui.Set_the_inclusive_upper_limit_for_each_status_Saved_for_both_rep')}</p>
      <form className="fr-tools" onSubmit={e=>{
        e.preventDefault();
        if(!valid || !validLimits(values))return;
        try{
          localStorage.setItem(storageKey,JSON.stringify(values));
          onSave(values);
          setMessage('Tolerances saved.');
        }catch{setMessage('Unable to save limits on this device.');}
      }}>
        {draft.map((value,i)=><label key={i}>{levels[i][0]} (%) <input required type="number" min="0" max="100" step="0.01" value={value}
          onChange={e=>{setMessage('');setDraft(draft.map((v,j)=>i===j?e.target.value:v));}}/></label>)}
        <button className="fr-primary" disabled={!valid}>{uiText('ui.Save_limits')}</button>
        <button type="button" onClick={()=>{setDraft(defaultLimits.map(v=>v.toFixed(2)));setMessage('Save to apply the proposed defaults.');}}>{uiText('ui.Reset_to_defaults')}</button>
      </form>
      <p role="status">{valid?message:uiText('ui.Enter_increasing_limits_from_0_to_100_with_up_to_two_decimal_pla')}</p>
    </details>
  </section>;
}
