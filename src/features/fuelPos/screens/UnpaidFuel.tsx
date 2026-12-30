import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useState,type ReactNode} from 'react'
import {useViewportSize} from '@mantine/hooks'
import {Modal} from '@mantine/core'
import {IconGasStation,IconDroplet,IconDatabase,IconSearch,IconUser,IconArrowsSort,IconReceipt,IconTrash,IconShoppingCart,IconSquareCheckFilled} from '@tabler/icons-react'
import {amount,gross,key,type Line} from './register'
import './unpaid.css'

const pumpNo=(l:Line)=>String(l.pump).padStart(2,'0')
const litres=(rows:Line[])=>rows.reduce((sum,l)=>sum+(l.litres??0),0).toFixed(2)
export function TicketDetails({ticket}:{ticket?:Line}){
  useUiLanguage();
 if(!ticket)return <>{uiText('ui.Ticket_no_longer_outstanding')}</>
 return <div className="uf-detail"><b>#{ticket.ticket}{' ' + uiText('ui.Pump') + ' '}{pumpNo(ticket)} · {ticket.name}</b>
  <p>{ticket.attendant}</p><p>{ticket.time&&new Date(ticket.time).toLocaleString()}</p>
  <strong>{ticket.litres?.toFixed(2)} L · {stationCurrency.symbol} {amount(ticket.price)}</strong></div>
}
type Props={rows:Line[],cart:Line[],active:boolean,onClose:()=>void,onAdd:(lines:Line[])=>void}

function useTicketPages(rows:Line[],size:number){
  useUiLanguage();
 const [requested,go]=useState(1)
 const pages=Math.max(1,Math.ceil(rows.length/size))
 const page=Math.min(requested,pages)
 if(requested>pages)go(pages)
 const start=Math.max(1,Math.min(page-1,pages-2))
 const numbers=Array.from({length:Math.min(3,pages)},(_,i)=>start+i)
 const pager=pages>1&&<div className="uf-pages" role="group" aria-label={uiText('ui.Unpaid_fuel_pages')}>
   <button aria-label={uiText('ui.Previous_page')} disabled={page===1} onClick={()=>go(page-1)}>‹</button>
   {numbers.map(n=><button key={n} aria-label={'Page '+n} aria-current={page===n?'page':undefined} onClick={()=>go(n)}>{n}</button>)}
   <button aria-label={uiText('ui.Next_page')} disabled={page===pages} onClick={()=>go(page+1)}>›</button>
   <span>{page} / {pages}</span>
 </div>
 return {items:rows.slice((page-1)*size,page*size),pager,go}
}

export function UnpaidPanel({rows,active,render}:{rows:Line[],active:boolean,render:(l:Line)=>ReactNode}){
  useUiLanguage();
 const {height}=useViewportSize()
 const {items,pager}=useTicketPages(rows,height>=850?4:height>=675?3:2)
 return <div className="uf-panel">
  <div>{items.map(render)}{!rows.length&&<p>{active?uiText('ui.No_unpaid_tickets'):uiText('ui.Waiting_for_station_data')}</p>}</div>
  {pager}
 </div>
}

const employee=(l:Line)=>l.attendantId||l.attendant||'Unassigned'
export function UnpaidFuel({byAttendant=false,...props}:Props & {byAttendant?:boolean}){
 const [picked,pick]=useState('')
 if(!byAttendant)return <TicketList {...props}/>
 const ordered=[...props.rows].sort((a,b)=>{
   const x=a.attendantNo,y=b.attendantNo
   if(x&&y)return x.localeCompare(y,'en',{numeric:true})||employee(a).localeCompare(employee(b))
   if(x||y)return x?-1:1
   return (a.pump??0)-(b.pump??0)||employee(a).localeCompare(employee(b))
 })
 const team=ordered.filter((l,i)=>ordered.findIndex(t=>employee(t)===employee(l))===i)
 const index=Math.max(0,team.findIndex(l=>employee(l)===picked))
 const current=team[index]
 const id=current?employee(current):''
 return <TicketList key={id} {...props} rows={props.rows.filter(l=>employee(l)===id)}
   roster={{team,index,pick}}/>
}

type Roster={team:Line[],index:number,pick:(id:string)=>void}
function TicketList({rows,cart,active,onClose,onAdd,roster}:Props & {roster?:Roster}){
  useUiLanguage();
 const current=roster?.team[roster.index]
 const [search,setSearch]=useState('')
 const [pump,setPump]=useState('')
 const [person,setPerson]=useState('')
 const [reverse,flip]=useState(false)
 const [selection,setSelection]=useState<string[]>([])
 const [preview,inspect]=useState('')
 const query=search.trim().toLowerCase()
 const visible=rows.filter(l=>{
   if((pump&&pump!==String(l.pump))||(person&&person!==l.attendant))return false
   return [l.attendant,'#'+l.ticket,'P'+pumpNo(l),'Pump '+pumpNo(l),'Pump '+l.pump].some(s=>s?.toLowerCase().includes(query))
 }).sort((a,b)=>((a.pump??0)-(b.pump??0)||String(a.ticket).localeCompare(String(b.ticket),'en',{numeric:true}))*(reverse?-1:1))
 const {height,width}=useViewportSize()
 const size=Math.max(1,Math.min(10,Math.floor((height-365-(roster?75:0)-(width<880?100:0))/48)))
 const {items,pager,go}=useTicketPages(visible,size)
 const inCart=new Set(cart.map(key))
 const available=visible.filter(l=>!inCart.has(key(l)))
 const chosen=available.filter(l=>selection.includes(key(l)))
 const pageKeys=items.filter(l=>!inCart.has(key(l))).map(key)
 const checkedCount=pageKeys.filter(k=>selection.includes(k)).length
 const all=pageKeys.length>0&&checkedCount===pageKeys.length
 function togglePage(){
   setSelection(prev=>all?prev.filter(k=>!pageKeys.includes(k)):[...new Set([...prev,...pageKeys])])
 }
 const ticket=rows.find(l=>key(l)===preview)
 const clear=()=>setSelection([])
 return <Modal opened centered size={960} onClose={onClose} classNames={{content:'uf-modal'}} title={
   <span className="uf-heading">
    <span><IconGasStation/><span><b>{roster?current?.attendant||uiText('reports.dailySales.byAttendant'):uiText('ui.Unpaid_Fuel_2')}</b>{rows.length}{' ' + uiText('ui.unpaid') + ' '}{rows.length===1?uiText('ui.transaction'):uiText('ui.transactions')}</span></span>
    <span><IconDroplet/><span>{uiText('reports.dailySales.totalVolume')}<b>{litres(rows)} L</b></span></span>
    <span><IconDatabase/><span>{uiText('reports.debtorsTransactions.totalAmount')}<b>{stationCurrency.symbol} {amount(gross(rows))}</b></span></span>
   </span>}>
   {roster&&current&&<div className="uf-team">
     <button disabled={!roster.index} onClick={()=>roster.pick(employee(roster.team[roster.index-1]))}>{uiText('ui.Previous_2')}</button>
     <select aria-label={uiText('settings.attendantsPanel.colAttendant')} value={employee(current)} onChange={e=>roster.pick(e.target.value)}>
      {roster.team.map(t=><option key={employee(t)} value={employee(t)}>{t.attendantNo||'P'+pumpNo(t)} · {t.attendant}</option>)}
     </select>
     <span>{roster.index+1}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{roster.team.length}</span>
     <button disabled={roster.index===roster.team.length-1} onClick={()=>roster.pick(employee(roster.team[roster.index+1]))}>{uiText('ui.Next_3')}</button>
   </div>}
   <div className="uf-tools" data-team={!!roster}>
    <label><IconSearch/><input aria-label={uiText('ui.Search_unpaid_fuel')} type="search" placeholder={uiText('ui.Search_by_pump_attendant_or_ticket')} value={search} onChange={e=>{clear();go(1);setSearch(e.target.value)}}/></label>
    <label><IconGasStation/><select aria-label={uiText('ui.Filter_by_pump')} value={pump} onChange={e=>{clear();go(1);setPump(e.target.value)}}>
     <option value="">{uiText('reports.pumpTotals.allPumps')}</option>
     {[...new Set(rows.map(l=>l.pump))].sort((a,b)=>Number(a)-Number(b)).map(n=><option key={n} value={n}>{uiText('common.pump') + ' '}{String(n).padStart(2,'0')}</option>)}
    </select></label>
    {!roster&&<label><IconUser/><select aria-label={uiText('ui.Filter_by_attendant')} value={person} onChange={e=>{clear();go(1);setPerson(e.target.value)}}>
     <option value="">{uiText('ui.All_Attendants')}</option>
     {[...new Set(rows.map(l=>l.attendant))].sort().map(a=><option key={a}>{a}</option>)}
    </select></label>}
    <button aria-label={uiText('ui.Reverse_pump_and_ticket_order')} aria-pressed={reverse} title={uiText('ui.Reverse_pump_and_ticket_order')} onClick={()=>{go(1);flip(!reverse)}}><IconArrowsSort/></button>
   </div>
   <div className="uf-table">
    <table>
     <thead><tr><th><input type="checkbox" aria-label={uiText('ui.Select_all_available_tickets_shown')} checked={all} disabled={!pageKeys.length}
       ref={el=>{if(el)el.indeterminate=checkedCount>0&&!all}} onChange={togglePage}/></th>
      <th>{uiText('common.pump')}</th><th>{uiText('common.fuel')}</th><th>{uiText('settings.attendantsPanel.colAttendant')}</th><th>{uiText('ui.Ticket')}</th><th>{uiText('ui.Litres_L')}</th><th>{uiText('ui.Amount')}{stationCurrency.symbol})</th></tr></thead>
     <tbody>{items.map(l=>{
       const id=key(l),added=inCart.has(id),checked=!added&&selection.includes(id)
       const toggle=()=>setSelection(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])
       return <tr key={id} data-selected={checked} onClick={()=>added?inspect(id):toggle()}>
        <td>{added?<button className="uf-inspect" aria-label={'View ticket '+l.ticket} onClick={e=>{e.stopPropagation();inspect(id)}}><IconReceipt/></button>:
         <input type="checkbox" aria-label={'Select ticket '+l.ticket} checked={checked}
          onClick={e=>e.stopPropagation()} onChange={toggle}/>}</td>
        <td><b>P{pumpNo(l)}</b></td><td><IconDroplet/>{l.name}</td><td>{l.attendant}</td>
        <td>#{l.ticket}{added&&<small>{uiText('ui.In_cart')}</small>}</td><td>{l.litres?.toFixed(2)}</td><td>{stationCurrency.symbol} {amount(l.price)}</td>
       </tr>
     })}</tbody>
    </table>
    {!visible.length&&<p>{rows.length?uiText('ui.No_tickets_match_these_filters'):uiText('ui.No_unpaid_fuel_transactions_2')}</p>}
   </div>
   {pager}
   {!active&&<p role="status">{uiText('ui.You_can_inspect_tickets_Adding_them_requires_an_active_register')}</p>}
   <div className="uf-actions">
    <div aria-live="polite"><span><IconSquareCheckFilled/>{chosen.length}{' ' + uiText('pos.quickClearPopup.selected')}</span><span><IconDroplet/>{litres(chosen)} L</span><span><IconDatabase/>{stationCurrency.symbol} {amount(gross(chosen))}</span></div>
    <button disabled={chosen.length!==1} onClick={()=>inspect(key(chosen[0]))}><IconReceipt/>{uiText('ui.View_Ticket')}</button>
    <button disabled={!chosen.length} onClick={clear}><IconTrash/>{uiText('ui.Clear_Selected')}</button>
    <button className="cp-primary" disabled={!active||!chosen.length} onClick={()=>onAdd(chosen)}><IconShoppingCart/>{uiText('ui.Add_to_Cart')}</button>
   </div>
   <Modal opened={!!preview} onClose={()=>inspect('')} centered title={uiText('ui.Fuel_ticket')} size="sm">
    <TicketDetails ticket={ticket}/>
   </Modal>
 </Modal>
}
