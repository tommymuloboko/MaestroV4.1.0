import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState,type KeyboardEvent} from 'react'
import {IconDatabase,IconScale,IconRefresh,IconCalculator,IconMessage} from '@tabler/icons-react'
import {cashNotes,type StationRegion} from '@/config/stationDefaults'
import {faces,faceLabel} from '../../shifts/model/cashSheet'
import {amount,cents} from './register'
import './count.css'

export type Counts=Record<number,number>
type Props={practice?:boolean,total:number,received:number,counts:Counts,update:(next:Counts)=>void,notes:string,note:(s:string)=>void,
 region:StationRegion,otherCash:string,setOtherCash:(value:string)=>void}

export function CashCounter({practice,total,received,counts,update,notes,note,region,otherCash,setOtherCash}:Props){
  useUiLanguage();
 const {currency}=region
 const zambia=currency.code==='ZMW'
 const denominations=zambia?faces:cashNotes(region.country)
 const label=(face:number)=>zambia?faceLabel(face):currency.symbol+' '+(face/100).toLocaleString('en-GB')
 const noteIndex=denominations.length+(zambia?0:1)
 const [target,setTarget]=useState('')
 const entries=useRef<(HTMLInputElement|null)[]>([])
 const balance=received-total
 function moveEntry(e:KeyboardEvent<HTMLInputElement>,index:number){
   if(e.key!=='Enter'||e.nativeEvent.isComposing||e.ctrlKey||e.altKey||e.metaKey)return
   e.preventDefault()
   if(e.repeat)return
   const next=index+(e.shiftKey?-1:1)
   const entry=entries.current[next]
   entry?.focus()
   if(next<noteIndex)entry?.select()
 }
 function fill(){
   // For an automatic training tender, count enough coins to cover a fractional fuel price.
   // A typed amount always represents the trainee's actual count.
   const coin=practice&&zambia?Math.min(...denominations):1
   let remaining=target?cents(target):Math.ceil(total/coin)*coin
   const next:Counts={}
   for(const face of denominations){
     const qty=Math.floor(remaining/face)
     if(qty)next[face]=qty
     remaining%=face
   }
   setOtherCash(!zambia&&remaining?(remaining/100).toFixed(2):'')
   update(next)
 }
 return <>
  <h3><IconDatabase/>{uiText('ui.Count_Cash') + ' '}{currency.name} ({currency.code})</h3>
  <div className="cc-main">
   <div className="cc-table">
    <table>
     <thead><tr><th>{uiText('banking.colDenomination')}</th><th>{uiText('common.type')}</th><th>{uiText('ui.Count')}</th><th>{uiText('ui.Amount')}{currency.code})</th></tr></thead>
     <tbody>{denominations.map((face,index)=><tr key={face}>
      <th>{label(face)}</th><td>{face>=1000?uiText('ui.Note'):uiText('ui.Coin')}</td>
      <td><input aria-label={label(face)+' count'} value={counts[face]||''} inputMode="numeric" placeholder="0"
       ref={input=>{entries.current[index]=input}} data-autofocus={index===0||undefined}
       onKeyDown={e=>moveEntry(e,index)}
       onFocus={e=>e.target.select()} onChange={e=>{
        if(!/^\d{0,7}$/.test(e.target.value))return
        const next={...counts}
        if(+e.target.value)next[face]=+e.target.value
        else delete next[face]
        update(next)
       }}/></td>
      <td>{currency.symbol} {amount(face*(counts[face]||0))}</td>
     </tr>)}
     {!zambia&&<tr><th>{uiText('ui.Other_cash')}</th><td>{uiText('common.amount')}</td>
       <td><input aria-label={'Other notes and coins in '+currency.code} inputMode="decimal" placeholder="0.00" value={otherCash}
         ref={input=>{entries.current[denominations.length]=input}} onKeyDown={e=>moveEntry(e,denominations.length)}
         onChange={e=>{if(/^\d{0,9}(\.\d{0,2})?$/.test(e.target.value))setOtherCash(e.target.value)}}/></td>
       <td>{currency.symbol} {amount(cents(otherCash))}</td></tr>}
     </tbody>
    </table>
   </div>
   <aside>
    <div><IconDatabase/><span>{uiText('ui.Cash_Received')}<b>{currency.symbol} {amount(received)}</b></span></div>
    <div aria-live="polite" data-short={balance<0}><IconScale/><span>{balance<0?uiText('ui.Shortfall'):balance?uiText('receipt.change'):uiText('ui.Exact_payment')}<b>{currency.symbol} {amount(Math.abs(balance))}</b></span></div>
    <button onClick={()=>{update({});setTarget('');setOtherCash('')}}><IconRefresh/>{uiText('ui.Clear_All')}</button>
    <label>{uiText('ui.Amount_to_count')}{currency.symbol})<input inputMode="decimal" value={target} placeholder={(total/100).toFixed(2)} onChange={e=>setTarget(e.target.value)}/></label>
    <button disabled={!!target&&!cents(target)} onClick={fill}><IconCalculator/>{uiText('ui.Auto_Fill_from_Amount')}</button>
   </aside>
  </div>
  <label className="cc-notes"><IconMessage/>{uiText('ui.Notes_Optional')}<input maxLength={250} value={notes}
   ref={input=>{entries.current[noteIndex]=input}} onKeyDown={e=>moveEntry(e,noteIndex)}
   onChange={e=>note(e.target.value)}/></label>
 </>
}
