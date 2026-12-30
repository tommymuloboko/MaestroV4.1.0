import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useState} from 'react'
import {IconShoppingCart,IconDroplet,IconDatabase,IconReceipt,IconSearch,IconUser,IconClock,IconCircleCheckFilled,IconGasStation} from '@tabler/icons-react'
import {amount,gross,key,type Line} from './register'

type Props={
 pump:number
 unpaid:Line[]
 paid:Line[]
 cart:Line[]
 active:boolean
 onAdd:(lines:Line[])=>void
}

const volume=(lines:Line[])=>lines.reduce((s,l)=>s+(l.litres||0),0).toFixed(2)
export function PumpTickets({pump,unpaid,paid,cart,active,onAdd}:Props){
  useUiLanguage();
 const [attendant,filter]=useState('')
 const [search,setSearch]=useState('')
 const [selected,setSelected]=useState<string[]>([])
 const outstanding=unpaid.filter(l=>l.pump===pump)
 const rows=[...outstanding,...paid.filter(l=>l.pump===pump)]
 const query=search.trim().replace(/^k\s*/i,'').replace(/[,#]/g,'').toLowerCase()
 const visible=rows.filter(l=>(!attendant||l.attendant===attendant)&&
   [l.ticket,l.litres?.toFixed(2),(l.price/100).toFixed(2)].some(v=>v?.toLowerCase().includes(query)))
 const inCart=new Set(cart.map(key))
 const available=visible.filter(l=>!l.paid&&!inCart.has(key(l)))
 const chosen=available.filter(l=>selected.includes(key(l)))
 const all=available.length>0&&chosen.length===available.length
 return <section className="cp-picker">
  <div className="cp-metrics">
   <div><IconDroplet/><span>{uiText('ui.Unpaid_Volume')}<b>{volume(outstanding)} L</b></span></div>
   <div><IconDatabase/><span>{uiText('ui.Unpaid_Amount')}<b>{stationCurrency.symbol} {amount(gross(outstanding))}</b></span></div>
   <div><IconReceipt/><span>{uiText('nav.transactions')}<b>{rows.length}</b></span></div>
  </div>
  <header>
   <b>{uiText('ui.Shift_Transactions')}{visible.length})</b>
   <label><IconUser/><select aria-label={uiText('ui.Filter_by_attendant')} value={attendant} onChange={e=>{filter(e.target.value);setSelected([])}}>
    <option value="">{uiText('ui.All_attendants')}</option>
    {[...new Set(rows.map(l=>l.attendant))].map(a=><option key={a}>{a}</option>)}
   </select></label>
   <label><IconSearch/><input type="search" aria-label={uiText('ui.Search_ticket_litres_or_amount')} placeholder={uiText('ui.Search_ticket_litres_or_amount_2')} value={search} onChange={e=>{setSearch(e.target.value);setSelected([])}}/></label>
  </header>
  <div className="cp-ledger">
   <table>
    <thead><tr>
     <th><input type="checkbox" title={uiText('ui.Select_all_unpaid_tickets_shown')} aria-label={uiText('ui.Select_all_unpaid_tickets_shown')} checked={all} disabled={!active||!available.length}
      ref={el=>{if(el)el.indeterminate=chosen.length>0&&!all}}
      onChange={()=>setSelected(all?[]:available.map(key))}/></th>
     <th>{uiText('settings.attendantsPanel.colStatus')}</th><th>{uiText('ui.Ticket')}</th><th>{uiText('common.time')}</th><th>{uiText('settings.attendantsPanel.colAttendant')}</th><th>{uiText('common.fuel')}</th><th>{uiText('ui.Litres_L')}</th><th>{uiText('ui.Amount')}{stationCurrency.symbol})</th>
    </tr></thead>
    <tbody>{visible.map(l=>{
     const id=key(l),added=inCart.has(id),checked=selected.includes(id)&&!added&&!l.paid
     const status=l.paid?'Paid':added?'In cart':'Unpaid'
     const Icon=l.paid?IconCircleCheckFilled:added?IconShoppingCart:IconClock
     const selectable=active&&!l.paid&&!added
     const toggle=()=>setSelected(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])
     return <tr key={id} data-selected={checked} data-selectable={selectable} onClick={selectable?toggle:undefined}>
      <td><input type="checkbox" checked={checked} disabled={!selectable}
       aria-label={'Select ticket '+l.ticket}
       onClick={e=>e.stopPropagation()} onChange={toggle}/></td>
      <td><span data-payment={status}><Icon/>{status}</span></td>
      <td>#{l.ticket}</td><td>{l.time?new Date(l.time).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'—'}</td>
      <td>{l.attendant}</td><td>{l.name}</td><td>{l.litres?.toFixed(2)}</td><td>{amount(l.price)}</td>
     </tr>
    })}</tbody>
   </table>
   {!visible.length&&<p>{uiText('ui.No_transactions_for_this_selection')}</p>}
  </div>
  <footer>
   <b>{chosen.length}{' ' + uiText('ui.Selected')}</b><b><IconGasStation/>{volume(chosen)} L</b><b><IconDatabase/>{stationCurrency.symbol} {amount(gross(chosen))}</b>
   <button className="cp-primary" disabled={!active||!chosen.length} onClick={()=>onAdd(chosen)}><IconShoppingCart/>{uiText('ui.Add_to_Cart')}</button>
  </footer>
 </section>
}
