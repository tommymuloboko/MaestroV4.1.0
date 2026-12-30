import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {Menu} from '@mantine/core'
import {IconArrowDown,IconArrowUp,IconCircleCheck,IconClock,IconDotsVertical,IconDroplet,
 IconDropletFilled,IconGasStation,IconGridDots,IconList,IconReceipt,IconSearch,IconUser,IconX} from '@tabler/icons-react'
import {Grade,PumpTime} from '@/features/pumps/components/PumpCard'
import {Refueling} from '@/features/pumps/components/Refueling'
import {deliveryStyle,phaseLabels} from '@/features/pumps/api/pumpDisplay'
import {usePumpMeter} from '@/features/pumps/components/usePumpMeter'
import {useClosingPhase} from '@/features/pumps/components/useNozzlePhase'
import {matchesPump,type CashierPump} from './cashierPumps'
import './cashierPumps.css'

type Actions={money:(value:number)=>string,openTickets:(pump:number)=>void}
function PumpButton({card,money,openTickets,byGrade}:Actions & {card:CashierPump,byGrade:(name:string)=>void}){
  useUiLanguage();
 const {n,nozzle,product,pending,reading,sale,current,started,lastUsed,offlineSince}=card
 const phase=useClosingPhase(card.phase)
 const meter=usePumpMeter(reading,sale)
 const Icon=phase==='Lifted'?IconArrowUp:phase==='Closed'?IconArrowDown:phase==='Fueling'?IconDropletFilled:phase==='Ready'?IconCircleCheck:null
 const label=uiLabel(phase==='Closed'?'Nozzle down · Closed':phaseLabels[phase])
 const name=uiLabel('Pump')+' '+n
 const stamp=offlineSince||lastUsed||started
 const timeLabel=offlineSince?'Offline since':lastUsed?'Last used':'Started'
 const dispensing=phase==='Fueling'||phase==='Paused'
 const attendant=card.attendant||uiLabel('Attendant unconfirmed')
 const time=stamp?<>{uiLabel(timeLabel)} <PumpTime value={stamp}/></>:uiLabel('No recent sale')
 const litres=meter?meter.volume.toFixed(2)+' L':'—'
 const price=meter?money(Math.round(meter.amount*100)):'—'
 return <div className="cp-pump-slot" data-status={phase} style={deliveryStyle(phase,product) as React.CSSProperties}>
  <button type="button" className="cp-pump-card" onClick={()=>openTickets(n)}
   title={[name,nozzle&&'Nozzle '+nozzle,product,label,dispensing&&attendant,litres,price,'View tickets'].filter(Boolean).join(' · ')}>
   <Refueling n={n} product={product} fueling={phase==='Fueling'} lifted={phase==='Lifted'||phase==='Paused'}/>
   <span className="cp-pump-info">
    <b className="cp-pump-name">{name}</b>
    <Grade name={product}/>
    <span className="cp-pump-state">{Icon?<Icon/>:<i/>}{label}</span>
    <span className="cp-pump-meter">
     <span><small>{current?uiText('debtors.enquiry.current'):uiText('ui.Last_Sale')}</small>{litres}</span>
     <span><small>{uiText('common.amount')}</small>{price}</span>
    </span>
   </span>
   <span className="cp-pump-time">
    {dispensing?<span className="cp-pump-attendant" title={card.attendant?'Attendant · '+card.attendant:attendant}>
     <IconUser aria-label={uiText('settings.attendantsPanel.colAttendant')}/><span>{attendant}</span>
    </span>:<><IconClock/><span>{time}</span></>}
    {pending>0&&<b>{pending}{' ' + uiText('ui.unpaid')}</b>}
   </span>
  </button>
  <Menu position="bottom-end" shadow="md" withinPortal>
   <Menu.Target><button type="button" className="cp-pump-more" aria-label={name+' actions'}><IconDotsVertical/></button></Menu.Target>
   <Menu.Dropdown>
    <Menu.Label>{[name,nozzle&&'Nozzle '+nozzle,card.attendant].filter(Boolean).join(' · ')}</Menu.Label>
    {dispensing&&stamp&&<Menu.Label>{time}</Menu.Label>}
    <Menu.Item leftSection={<IconReceipt size={16}/>} onClick={()=>openTickets(n)}>{uiText('ui.View_pump_tickets')}</Menu.Item>
    <Menu.Item leftSection={<IconDroplet size={16}/>} onClick={()=>byGrade(product)}>{uiText('ui.Show') + ' '}{product}{' ' + uiText('pumps.pumps')}</Menu.Item>
   </Menu.Dropdown>
  </Menu>
 </div>
}

const tabs:Record<string,string>={All:'All Pumps',Ready:'Idle',Lifted:phaseLabels.Lifted,Error:'Fault'}
type PanelProps=Actions & {cards:CashierPump[],loading:boolean,filter:string,filterBy:(value:string)=>void}
export function CashierPumpPanel({cards,loading,filter,filterBy,money,openTickets}:PanelProps){
  useUiLanguage();
 const [list,setList]=useState(false)
 const [search,setSearch]=useState(false)
 const [text,setText]=useState('')
 const [grade,setGrade]=useState('')
 const grades=[...new Set(cards.map(c=>c.product).concat(grade).filter(Boolean))]
 const filters=['All','Ready','Fueling','Unpaid','Offline',
  ...['Lifted','Paused','Finished','Authorized','Error','Unknown'].filter(s=>s===filter||cards.some(c=>c.phase===s))]
 const term=text.trim().toLowerCase()
 const visible=cards.filter(c=>matchesPump(c,filter)&&(!grade||grade===c.product)&&
  (!term||['Pump '+c.n,'Pump '+String(c.n).padStart(2,'0'),c.product,c.attendant].some(s=>s?.toLowerCase().includes(term))))
 function closeSearch(){setSearch(false);setText('');setGrade('')}
 function byGrade(name:string){filterBy('All');setSearch(true);setText('');setGrade(name)}
 return <section className="cp-pumps" aria-label={uiText('monitoring.pumps')}>
  <div className="cp-pump-toolbar">
   {search?<div className="cp-pump-search" onKeyDown={e=>{if(e.key==='Escape')closeSearch()}}>
    <input autoFocus aria-label={uiText('ui.Search_pumps')} placeholder={uiText('ui.Search_by_pump_attendant_or_fuel')} value={text} onChange={e=>setText(e.target.value)}/>
    <select aria-label={uiText('ui.Fuel_grade')} value={grade} onChange={e=>setGrade(e.target.value)}>
     <option value="">{uiText('ui.All_fuel_grades')}</option>{grades.map(g=><option key={g}>{g}</option>)}
    </select>
    <span>{visible.length}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{cards.length}</span>
   </div>:<div className="cp-pump-tabs" role="group" aria-label={uiText('ui.Pump_status')}>
    {filters.map(s=><button type="button" key={s} data-status={s} aria-pressed={filter===s} onClick={()=>filterBy(s)}>
     {s==='All'?<IconGasStation/>:<i/>}{uiLabel(tabs[s]??s)} ({cards.filter(c=>matchesPump(c,s)).length})
    </button>)}
   </div>}
   <button className="cp-pump-find" type="button" aria-label={search?uiText('ui.Clear_and_close_pump_search'):uiText('ui.Search_pumps')}
    onClick={()=>{if(search)closeSearch();else{filterBy('All');setSearch(true)}}}>{search?<IconX/>:<IconSearch/>}</button>
   <div className="cp-pump-views">
    <button type="button" aria-label={uiText('ui.Pump_grid')} aria-pressed={!list} onClick={()=>setList(false)}><IconGridDots/></button>
    <button type="button" aria-label={uiText('ui.Pump_list')} aria-pressed={list} onClick={()=>setList(true)}><IconList/></button>
   </div>
  </div>
  <div className="cp-grid" data-list={list} data-many={cards.length>6}>
   {visible.map(c=><PumpButton key={c.n} card={c} money={money} openTickets={openTickets} byGrade={byGrade}/>)}
   {!visible.length&&<p>{loading?uiText('ui.Loading_pumps'):uiText('ui.No_matching_pumps')}</p>}
  </div>
 </section>
}
