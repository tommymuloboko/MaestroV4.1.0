import { useState } from 'react';
import { defaultLimits, levels, validLimits, type Limits } from '../tankData';

export function VarianceLimits({limits,storageKey,onSave}:{
  limits:Limits;storageKey:string;onSave:(value:Limits)=>void;
}){
  const [draft,setDraft]=useState(limits.map(v=>v.toFixed(2)));
  const [message,setMessage]=useState('');
  const values=draft.map(Number);
  const valid=draft.every(v=>v.trim()!=='') && validLimits(values);
  return <section className="fr-box variance-settings">
    <h2>Operational tolerances</h2>
    <p>Variance = absolute stock difference ÷ recorded pump sales × 100. Losses and gains use the same limits. Zero or missing pump sales are unrated.</p>
    <div className="variance-bands">
      {levels.map(([label,action],i)=><div key={label} data-rating={label}>
        <strong>{label}</strong>
        <b>{i===0?'0–'+limits[0].toFixed(2)+'%':i===3?'Above '+limits[2].toFixed(2)+'%':
          'Above '+limits[i-1].toFixed(2)+'% to '+limits[i].toFixed(2)+'%'}</b>
        <span>{action}</span>
      </div>)}
    </div>
    <p>These are station operating guidelines. They have not been verified as Zambian ERB statutory limits.</p>
    <details className="no-print">
      <summary>Configure tolerances</summary>
      <p>Set the inclusive upper limit for each status. Saved for both reports at this station on this device.</p>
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
        <button className="fr-primary" disabled={!valid}>Save limits</button>
        <button type="button" onClick={()=>{setDraft(defaultLimits.map(v=>v.toFixed(2)));setMessage('Save to apply the proposed defaults.');}}>Reset to defaults</button>
      </form>
      <p role="status">{valid?message:'Enter increasing limits from 0 to 100 with up to two decimal places.'}</p>
    </details>
  </section>;
}
