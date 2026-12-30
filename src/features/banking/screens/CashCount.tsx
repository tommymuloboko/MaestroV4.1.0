import type {ReactNode} from 'react'
import {useTranslation} from 'react-i18next'
import {
 IconAlertTriangle,IconArrowLeft,IconArrowRight,IconCalendarEvent,IconCheck,IconCircleCheck,
 IconDatabase,IconInfoCircle,IconMinus,IconPlus,IconScale,IconTag,IconTargetArrow,IconUser
} from '@tabler/icons-react'
import {amount,count,maxQuantity,signed,variance,type Counts,type Denomination,type Shift} from '../cashPreparation'

type CountProps = {
 faces:Denomination[]
 currency:string
 values:Counts
 update?:(values:Counts)=>void
 disabled?:boolean
}

// The printed copy and the entry form use the same denomination order and values.
export function CashCountTable({faces,currency,values,update,disabled}:CountProps){
 const {t}=useTranslation()
 function setQuantity(label:string,quantity:number){
  if(!update||disabled||!Number.isInteger(quantity)||quantity<0||quantity>maxQuantity)return
  const next={...values}
  if(quantity)next[label]=quantity
  else delete next[label]
  update(next)
 }
 return <table className="plain-table bp-denominations">
  <thead><tr>
   <th>{t('banking.colDenomination')}</th><th>{t('banking.colValue',{currency})}</th>
   <th>{t('banking.colCountedQty')}</th><th>{t('banking.colTotal',{currency})}</th>
  </tr></thead>
  <tbody>{faces.map(({label,value})=>{
   const qty=values[label]??0
   return <tr key={label}>
    <td>{label}</td><td>{amount(value)}</td>
    <td>{update?<div className="bp-stepper">
     <button type="button" disabled={disabled||!qty} aria-label={'− '+label} onClick={()=>setQuantity(label,qty-1)}><IconMinus/></button>
     <input type="text" inputMode="numeric" role="spinbutton" aria-valuemin={0} aria-valuemax={maxQuantity}
      aria-valuenow={qty} aria-label={label} placeholder="0" value={qty||''} disabled={disabled}
      onFocus={e=>e.currentTarget.select()}
      onChange={e=>{if(/^\d*$/.test(e.target.value))setQuantity(label,Number(e.target.value))}}
      onKeyDown={e=>{
       if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault()
        setQuantity(label,qty+(e.key==='ArrowUp'?1:-1))
       }
       if(e.key==='Enter'){
        e.preventDefault()
        e.currentTarget.closest('tr')?.nextElementSibling?.querySelector('input')?.focus()
       }
      }}/>
     <button type="button" disabled={disabled||qty>=maxQuantity} aria-label={'+ '+label} onClick={()=>setQuantity(label,qty+1)}><IconPlus/></button>
    </div>:qty}</td>
    <td>{amount(Math.round(value*100)*qty/100)}</td>
   </tr>
  })}</tbody>
 </table>
}

type Props = CountProps & {
 shifts:Shift[]
 index:number
 symbol:string
 back:()=>void
 select:(index:number)=>void
 save:()=>void
 update:(values:Counts)=>void
 printButton:ReactNode
}

const timestamp=(iso:string)=>new Date(iso).toLocaleString('en-GB',{
 day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false
})

export function CashCount({shifts,index,faces,currency,symbol,values,disabled,back,select,save,update,printButton}:Props){
 const {t}=useTranslation()
 const shift=shifts[index]
 const {notes,coins,total}=count(faces,values)
 const delta=variance(shift)
 const money=(value:number|null)=>value===null?'—':symbol+amount(value)
 const expected=money(shift.expected)
 const next=index<shifts.length-1
 const state=delta===0?'matched':delta!=null&&delta>0?'over':'short'
 const reconciled=shift.status==='reconciled'
 return <>
  <div className="bp-count-heading">
   <button type="button" aria-label={t('common.back','Back')} onClick={back}><IconArrowLeft/></button>
   <h2>{shift.number} – {t('banking.stepCountCash')}</h2>
   {shifts.length>1&&<div className="bp-tabs">{shifts.map((s,i)=><button key={s.id} aria-pressed={i===index} onClick={()=>select(i)}>
    {!!s.counted&&<IconCheck/>}{s.number} · {amount(s.counted)}</button>)}</div>}
  </div>
  <section className="bp-panel bp-shift-strip">
   <div><IconCalendarEvent/><span>{t('banking.colStart')}<b>{timestamp(shift.start)}</b></span></div>
   <div><IconCalendarEvent/><span>{t('banking.colEnd')}<b>{timestamp(shift.end)}</b></span></div>
   <div><IconUser/><span>{t('banking.colManager')}<b>{shift.manager}</b></span></div>
   <div><IconDatabase/><span>{t('banking.colTotalSales')}<b>{money(shift.sales)}</b></span></div>
   <div><IconTargetArrow/><span>{t('banking.colExpectedCash')}<b className="bp-expected-money">{expected}</b></span></div>
   <div><IconTag/><span>{t('banking.colStatus')}
    <b className="bp-shift-status">{reconciled&&<IconCircleCheck/>}{reconciled?t('banking.reconciled','Reconciled'):t('banking.closed','Closed')}</b>
   </span></div>
  </section>
  <div className="bp-count-layout">
   <section className="bp-panel bp-count-table">
    <h2><IconDatabase/>{t('banking.cashCountTitle',{currency})}</h2>
    <CashCountTable faces={faces} currency={currency} values={values} update={update} disabled={disabled}/>
    <div className="bp-subtotals">
     <div className="bp-subtotal"><span>{t('banking.subtotalNotes')}</span><b>{amount(notes)}</b></div>
     {coins>0&&<div className="bp-subtotal"><span>{t('banking.coins')}</span><b>{amount(coins)}</b></div>}
    </div>
    <div className="bp-grand"><span>{t('banking.grandTotal')}</span><b>{money(total)}</b></div>
   </section>
   <aside className="bp-reconcile" data-variance={state}>
    <section className="bp-panel">
     <h2><IconScale/>{t('banking.reconciliationSummary','Reconciliation Summary')}</h2>
     <div><IconDatabase/>{t('banking.colExpectedCash')}<b>{expected}</b></div>
     <div><IconDatabase/>{t('banking.colCashCounted')}<b>{money(total)}</b></div>
     <div className="bp-difference" aria-live="polite" aria-atomic="true">
      {state==='matched'?<IconCircleCheck/>:<IconAlertTriangle/>}
      {t('banking.colVariance')}<b>{delta===null?'—':symbol+signed(delta)}</b>
     </div>
    </section>
    <div className="bp-panel bp-comparison">
     <div><IconInfoCircle/><span><strong>{t('banking.varianceLabel')}</strong>
      <span>{t('banking.expected')} {expected}</span><span>{t('banking.counted')} {money(total)}</span>
     </span></div>
    </div>
    <div className="bp-buttons">
     <button disabled={disabled||!total} onClick={()=>update({})}>{t('banking.reset')}</button>
     <button onClick={back}>{t('common.back','Back')}</button>
     {printButton}
    </div>
    {next?<button className="bp-primary" onClick={()=>select(index+1)}>{t('banking.nextShift','Next Shift')}<IconArrowRight/></button>:
     <button className="bp-primary" disabled={disabled||!total} onClick={save}><IconCheck/>{t('banking.saveContinue')}</button>}
   </aside>
  </div>
 </>
}
