import {useRef,useState,type ReactNode} from 'react'
import {useNavigate} from 'react-router-dom'
import {useQuery} from '@tanstack/react-query'
import {useTranslation} from 'react-i18next'
import {Menu,Modal} from '@mantine/core'
import {DatePickerInput} from '@mantine/dates'
import {notifications} from '@mantine/notifications'
import {
 IconArrowLeft,IconArrowRight,IconBuildingBank,IconCalendarEvent,IconCash,IconCheck,
 IconChevronDown,IconClipboardCheck,IconCoins,IconDots,IconEye,IconHistory,IconPencil,
 IconPlus,IconPrinter,IconSearch,IconWallet,
} from '@tabler/icons-react'
import {useAccess} from '@/features/access/useAccess'
import {StationSelector} from '@/features/access/StationSelector'
import {useAuth} from '@/hooks/useAuth'
import {usePrint} from '@/hooks/usePrint'
import {useStationConfig} from '@/hooks/useStationConfig'
import {getLocalDayKey} from '@/lib/utils/dayKey'
import {getStoredStationId} from '@/lib/storage/secureStore'
import {completedShifts} from '../bankingData'
import {denominations} from '../denominations'
import {
 amount,count,deposited,deposits,filterShifts,readCount,recordDeposit,saveCount,signed,stage,totals,variance,
 type Counts,type Deposit,type Filters,type Shift
} from '../cashPreparation'
import {CashCount,CashCountTable} from './CashCount'
import './banking.css'

const banks=['Zanaco','FNB Zambia','Stanbic','Absa','Atlas Mara','Indo Zambia Bank']
const date=(iso:string)=>new Date(iso).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
const time=(iso:string)=>new Date(iso).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false})
const errorText=(e:unknown)=>e instanceof Error?e.message:'Unable to load banking records.'
const training=document.documentElement.dataset.training==='true'
const statusText={ready:'Ready',variance:'Variance',uncounted:'Not counted',unreconciled:'Awaiting cash-up',prepared:'Prepared'}
const statuses={completed:'Completed',closed:'Closed',reconciled:'Reconciled',...statusText}
const steps=[['stepSelectShift','stepSelectShiftDesc'],['stepCountCash','stepCountCashDesc'],['stepPrepareDeposit','stepPrepareDepositDesc']]

function startFilters():Filters{
 const now=new Date(),start=new Date(now)
 start.setDate(start.getDate()-6)
 return {from:training?'2026-05-01':getLocalDayKey(start),to:training?'2026-05-02':getLocalDayKey(now),status:'completed',station:''}
}
function moneyClass(n:number|null){return n==null?'':n<0?'bp-minus':'bp-plus'}
function Summary({rows,currency,children}:{rows:Shift[],currency:string,children:ReactNode}){
 const {t}=useTranslation(),v=totals(rows)
 const fmt=(value:number|null)=>value===null?'—':currency+' '+amount(value)
 return <footer className="bp-summary">
  <div className="bp-selected"><span className={rows.length?'bp-checked':''}>{!!rows.length&&<IconCheck/>}</span>
   {t('banking.selected',{count:rows.length,defaultValue:rows.length===1?'1 shift selected':'{{count}} shifts selected'})}</div>
  <div className="bp-totals" aria-live="polite">
   <span><IconCoins/>{t('banking.colTotalSales')} <strong>{fmt(v.sales)}</strong></span>
   <span><IconCash/>{t('banking.colExpectedCash')} <strong>{fmt(v.expected)}</strong></span>
   <span><IconWallet/>{t('banking.colCashCounted')} <strong>{fmt(v.counted)}</strong></span>
   <span>{t('banking.colVariance')} <strong className={moneyClass(v.variance)}>{v.variance==null?'—':currency+' '+signed(v.variance)}</strong></span>
  </div>
  {children}
 </footer>
}

export function BankingScreen(){
 const {user}=useAuth()
 const station=user?.stationId||getStoredStationId()||''
 const {regional:{region:{currency}}}=useStationConfig()
 return <Preparation key={[user?.companyId,station,currency.code].join(':')} station={station} currency={currency.code} symbol={currency.symbol}/>
}

function Preparation({station,currency,symbol}:{station:string,currency:string,symbol:string}){
 const {t}=useTranslation(),navigate=useNavigate(),{can,session}=useAccess(),{user}=useAuth()
 const {isPrinting,printContent}=usePrint()
 const printer=useRef<HTMLDivElement>(null)
 const name=session.data?.stations.find(s=>s.id===station)?.name||station
 const allowPost=can('accounts.post'),allowApprove=can('accounts.approve'),history=can('shifts.reconcile')
 const [filters,setFilters]=useState(startFilters),[applied,apply]=useState(filters)
 const [selected,select]=useState<string[]>(training?['shft-20260502-001']:[])
 const [step,move]=useState(0),[batch,setBatch]=useState<Shift[]>([]),[index,focus]=useState(0)
 const [drafts,setDrafts]=useState<Record<string,Counts>>({})
 const [detail,inspect]=useState<Shift>(),[showRecords,toggleRecords]=useState(false)
 const [error,warn]=useState(''),[bank,setBank]=useState(''),[reference,setReference]=useState(''),[depositor,setDepositor]=useState('')
 const [busy,wait]=useState(false)
 const faces=denominations().sort((a,b)=>a.value-b.value)
 const query=useQuery({
  queryKey:['bank-preparation',station,user?.companyId,user?.id,currency,applied.from,applied.to,history],enabled:!!station&&step===0,
  refetchOnWindowFocus:false,retry:false,staleTime:0,
  queryFn:async()=>{
   const raw=await completedShifts(station,user??null,applied.from,applied.to,training,history)
   const saved=deposits()
   const rows=raw.map(s=>{
    const savedCount=readCount(s.id)
    return {...s,counted:savedCount?count(faces,savedCount).total:s.counted,deposit:deposited(s,saved,station)}
   })
   const records=saved.filter(d=>d.station===station||(!d.station&&training))
   for(const row of rows)if(row.deposit&&!records.some(d=>d.id===row.deposit?.id))records.push(row.deposit)
   return {rows,records}
  }
 })
 const records=query.data?.records||[]
 const rows=filterShifts(query.data?.rows||[],applied,station)
 const eligible=rows.filter(s=>!s.deposit&&s.expected!==null)
 const picked=eligible.filter(s=>selected.includes(s.id))
 const all=!!eligible.length&&eligible.length===picked.length
 const changed=Object.keys(filters).some(key=>filters[key as keyof Filters]!==applied[key as keyof Filters])
 const blocked=query.isError||query.isFetching||changed
 const current=batch[index]
 const counted=batch.map(s=>({...s,counted:count(faces,drafts[s.id]||{}).total}))
 const calculated=totals(counted)
 const countedTotal=calculated.counted??0
 const fmt=(n:number|null)=>n===null?'—':currency+' '+amount(n)
 const caption=(s:Shift)=>t('banking.'+stage(s),statusText[stage(s)])
 const title=t('banking.title')
 const statusBadge=(s:Shift)=><span className={'bp-status bp-'+stage(s)}>{caption(s)}</span>
 function back(){
  warn('')
  if(step===2)move(1)
  else if(step===1)move(0)
  else navigate(-1)
 }
 function search(){
  if(!filters.from||!filters.to||filters.from>filters.to)return warn(t('banking.invalidRange','Choose a valid date range.'))
  warn('');apply(filters);select([])
  if(filters.from===applied.from&&filters.to===applied.to)void query.refetch()
 }
 function toggle(s:Shift){
  warn('');select(ids=>ids.includes(s.id)?ids.filter(id=>id!==s.id):[...ids,s.id])
 }
 function begin(shifts:Shift[]){
  if(blocked)return warn(t('banking.refresh','Find shifts to apply your filters.'))
  if(!shifts.length)return warn(t('banking.selectShiftIntro'))
  try{
   const prepared=Object.fromEntries(shifts.map(s=>[s.id,drafts[s.id]??readCount(s.id)??{}]))
   setDrafts(prepared);select(shifts.map(s=>s.id));setBatch(shifts);focus(0);warn('');move(1)
   setReference(shifts.length===1?shifts[0].number+'-'+getLocalDayKey(new Date(shifts[0].start)).replaceAll('-',''):'DEP-'+getLocalDayKey(new Date()).replaceAll('-','')+'-'+crypto.randomUUID().slice(0,6).toUpperCase())
   setBank('');setDepositor('')
  }catch(e){warn(errorText(e))}
 }
 function update(values:Counts){setDrafts(old=>({...old,[current.id]:values}));warn('')}
 function save(){
  if(!allowPost||!batch.length)return
  const missing=counted.findIndex(s=>!s.counted)
  if(missing>=0){focus(missing);warn(t('banking.missingCount','Enter a positive cash count for each selected shift.'));return}
  try{
   for(const s of batch)saveCount(s.id,drafts[s.id],faces)
   warn('');move(2)
  }catch(e){warn(errorText(e))}
 }
 async function submit(){
  if(!allowApprove||busy||!bank||!reference.trim()||!depositor.trim())return warn(t('banking.fillAllFields'))
  wait(true)
  try{
   const record:Deposit={id:crypto.randomUUID(),shiftIds:batch.map(s=>s.id),shift_number:batch.map(s=>s.number).join(', '),
    shift_date:[...new Set(batch.map(s=>date(s.start)))].join(', '),station,currency,amount:countedTotal,bank,reference:reference.trim(),
    depositedBy:depositor.trim(),status:'pending',recorded_at:new Date().toISOString()}
   const store=()=>recordDeposit(record,counted)
   if(navigator.locks)await navigator.locks.request('maestro-banking-deposits',store)
   else store()
   notifications.show({color:'green',title:t('banking.depositPrepared'),message:t('banking.depositPreparedMsg',{amount:fmt(record.amount),shift:record.shift_number,bank})})
   warn('');setBatch([]);setDrafts({});select([]);move(0);toggleRecords(true)
   await query.refetch()
  }catch(e){warn(errorText(e))}finally{wait(false)}
 }
 async function print(){
  if(!printer.current)return
  try{await printContent('<style>body{font:14px Arial;color:#142039}section{break-after:page}section:last-child{break-after:auto}table{width:100%;border-collapse:collapse}td,th{padding:7px;text-align:right;border-bottom:1px solid #ddd}th:first-child,td:first-child{text-align:left}h2{color:#ba0045}</style>'+printer.current.innerHTML)}
  catch(e){warn(errorText(e))}
 }
 const printButton=<button type="button" disabled={isPrinting||!can('reports.print')} onClick={print}><IconPrinter/>{t('banking.printCashCount')}</button>
 const dayInput=(key:'from'|'to',label:string)=><DatePickerInput value={filters[key]} label={label} valueFormat="DD MMM YYYY"
  leftSection={<IconCalendarEvent/>} rightSection={<IconChevronDown/>} rightSectionPointerEvents="none" allowDeselect={false}
  onChange={day=>{if(day)setFilters({...filters,[key]:day})}} popoverProps={{position:'bottom-start',shadow:'sm'}}
  classNames={{root:'bp-date',label:'bp-label',input:'bp-date-field'}}/>
 const entry=(s:Shift)=><div className="bp-info">
  <span>{t('banking.colShift')}<b>{s.number}</b></span><span>{t('banking.colStart')}<b>{date(s.start)} · {time(s.start)}</b></span>
  <span>{t('banking.colEnd')}<b>{date(s.end)} · {time(s.end)}</b></span><span>{t('banking.colManager')}<b>{s.manager}</b></span>
  <span>{t('banking.colExpectedCash')}<b>{fmt(s.expected)}</b></span>
 </div>
 return <div className={'bank-prep'+(training?' bp-training':'')+(step===1?' bp-counting':'')}>
  <div className="bp-header">
   {step!==1&&<button className="bp-back" aria-label={t('common.back','Back')} onClick={back} disabled={busy}><IconArrowLeft/></button>}
   <IconBuildingBank className="bp-logo"/>
   <div><h1>{title}</h1><p>{step===1?t('banking.countCaption','Count shift cash, reconcile with the expected amount, and prepare the bank deposit.'):
    t('banking.caption','Bundle completed shifts, count cash by denomination, and prepare the bank deposit.')}</p></div>
  </div>
  <ol className="bp-steps" aria-label={title}>{steps.map(([label,desc],i)=>
   <li key={label} className={step>i?'bp-done':''} aria-current={i===step?'step':undefined}>
    <button disabled={i>=step||busy} onClick={()=>{move(i);warn('')}}><b>{i<step?<IconCheck/>:i+1}</b>
    <span><strong>{t('banking.'+label)}</strong><small>{t('banking.'+desc)}</small></span></button>
   </li>)}</ol>
  {error&&<div role="alert" className="bp-error">{error}</div>}
  {step===0&&<>
   <form className="bp-panel bp-filters" onSubmit={e=>{e.preventDefault();search()}}>
    {dayInput('from',t('banking.from','From'))}{dayInput('to',t('banking.to','To'))}
    {(session.data?.stations.length??0)>1?
     <div className="bp-active-station" title={t('banking.switchStation','Changing station switches the active session and reloads the app.')}>
      <span className="bp-label">{t('banking.activeStation','Active station')}</span><StationSelector/>
     </div>:
     <label>{t('banking.station','Station')}<span className="bp-input"><select value={filters.station} onChange={e=>setFilters({...filters,station:e.target.value})}>
     <option value="">{t('banking.allStations','All Stations')}</option><option value={station}>{name}</option>
    </select><IconChevronDown/></span></label>}
    <label>{t('banking.shiftStatus','Shift Status')}<span className="bp-input"><select value={filters.status} onChange={e=>setFilters({...filters,status:e.target.value})}>
     {Object.entries(statuses).map(([value,text])=><option value={value} key={value}>{t('banking.'+value,text)}</option>)}
    </select><IconChevronDown/></span></label>
    <button type="submit" disabled={query.isFetching} className="bp-primary"><IconSearch/>{t('banking.findShifts','Find Shifts')}</button>
   </form>
   <section className="bp-panel bp-list">
    <div className="bp-title"><h2><IconClipboardCheck/>{t('banking.completedShifts','Completed Shifts')} ({rows.length})</h2>
     <div className="bp-buttons">{!!records.length&&<button aria-label={t('banking.recentDeposits')} title={t('banking.recentDeposits')} onClick={()=>toggleRecords(true)}><IconHistory/></button>}
      <button className="bp-outline" disabled={blocked||!eligible.length} onClick={()=>begin(picked.length?picked:eligible.length===1?eligible:[])}><IconPlus/>{t('banking.newPreparation','New Cash Preparation')}</button></div>
    </div>
    <div className="bp-grid">
     <table className="plain-table">
      <thead><tr>
       <th><label><input type="checkbox" aria-label={t('banking.selectAll','Select all eligible shifts')} checked={all} disabled={blocked||!eligible.length} ref={node=>{if(node)node.indeterminate=picked.length>0&&!all}} onChange={()=>{select(all?[]:eligible.map(s=>s.id));warn('')}}/><span className="bp-mobile">{t('banking.selectAll','Select all eligible shifts')}</span></label></th>
       <th>{t('banking.colShift')}</th><th>{t('banking.dateTime','Date & Time')}</th><th>{t('banking.colManager')}</th><th>{t('banking.colTotalSales')}<br/>({currency})</th>
       <th>{t('banking.cash','Cash')}</th><th>{t('banking.colCard')}</th><th>{t('banking.colMobileMoney')}</th><th>{t('banking.colAccount')}</th>
       <th>{t('banking.colExpectedCash')}</th><th>{t('banking.colCashCounted')}</th><th>{t('banking.colVariance')}</th><th>{t('banking.colStatus')}</th><th>{t('banking.actions','Actions')}</th>
      </tr></thead>
      <tbody>{rows.map(s=>{
       const selected=picked.includes(s),delta=variance(s),disabled=blocked||!!s.deposit||s.expected==null
       return <tr key={s.id} aria-selected={selected} onClick={()=>{if(!disabled)toggle(s)}}>
        <td><input type="checkbox" aria-label={s.number} disabled={disabled} checked={selected} onClick={e=>e.stopPropagation()} onChange={()=>toggle(s)}/></td>
        <td>{s.number}</td><td title={date(s.start)+' – '+date(s.end)}>{date(s.start)}<br/>{time(s.start)} – {time(s.end)}</td>
        <td>{s.manager}</td><td><span className="bp-mobile">{t('banking.colTotalSales')} ({currency})</span><b>{amount(s.sales)}</b></td><td>{amount(s.cash)}</td><td>{amount(s.card)}</td><td>{amount(s.mobile)}</td><td>{amount(s.account)}</td>
        <td className="bp-expected"><span className="bp-mobile">{t('banking.colExpectedCash')}</span><b>{amount(s.expected)}</b></td>
        <td><span className="bp-mobile">{t('banking.colCashCounted')}</span>{amount(s.counted)}</td>
        <td><span className="bp-mobile">{t('banking.colVariance')}</span><span className={'bp-delta '+moneyClass(delta)}>{signed(delta)}</span></td><td>{statusBadge(s)}</td>
        <td onClick={e=>e.stopPropagation()}><div className="bp-actions">
         <button disabled={disabled} aria-label={t('banking.countCashTooltip')+' '+s.number} title={t('banking.countCashTooltip')} onClick={()=>begin([s])}><IconPencil/></button>
         <Menu position="bottom-end" shadow="md" width={210}><Menu.Target><button aria-label={t('banking.actions','Actions')+' '+s.number}><IconDots/></button></Menu.Target>
          <Menu.Dropdown><Menu.Item leftSection={<IconEye size={17}/>} onClick={()=>inspect(s)}>{t('banking.viewShift','View shift details')}</Menu.Item>
           <Menu.Item leftSection={<IconHistory size={17}/>} onClick={()=>toggleRecords(true)}>{t('banking.recentDeposits')}</Menu.Item>
          </Menu.Dropdown></Menu>
        </div></td>
       </tr>
      })}</tbody>
     </table>
     {query.isError?<div className="bp-empty" role="alert">{errorText(query.error)} <button onClick={()=>query.refetch()}>{t('banking.retry','Retry')}</button></div>:
      !rows.length&&<div className="bp-empty">{query.isFetching?t('banking.loading','Loading shifts…'):t('banking.noShifts','No completed shifts match these filters.')}</div>}
    </div>
    <Summary rows={picked} currency={currency}>
     <button className="bp-primary" disabled={blocked||!picked.length} onClick={()=>begin(picked)}>{t('banking.continueCount','Continue to Count Cash')}<IconArrowRight/></button>
    </Summary>
   </section>
  </>}
  {step===1&&current&&<CashCount shifts={counted} index={index} select={i=>{focus(i);warn('')}}
   values={drafts[current.id]} faces={faces} currency={currency} symbol={symbol} disabled={!allowPost}
   update={update} back={back} save={save} printButton={printButton}/>}
  {step===2&&<section className="bp-panel bp-count">
   <div className="bp-title"><h2><IconBuildingBank/>{t('banking.bankDepositDetails')}</h2>{printButton}</div>
   <div className="bp-fields">
    <label>{t('banking.depositReference')}<input maxLength={150} value={reference} onChange={e=>setReference(e.target.value)}/></label>
    <label>{t('banking.colBank')}<span className="bp-input"><select value={bank} onChange={e=>setBank(e.target.value)}>
     <option value="">{t('banking.selectBank')}</option>{banks.map(b=><option key={b}>{b}</option>)}</select><IconChevronDown/></span></label>
    <label>{t('banking.colDepositedBy')}<input placeholder={t('banking.depositorPlaceholder')} maxLength={150} value={depositor} onChange={e=>setDepositor(e.target.value)}/></label>
    <label>{t('banking.cashToDeposit')}<output>{fmt(countedTotal)}</output></label>
   </div>
   <div className="bp-scroll"><table className="plain-table"><thead><tr>{['colShift','colManager','colTotalSales','colCard','colMobileMoney','colAccount','colExpectedCash','colCashCounted','colVariance'].map(k=><th key={k}>{t('banking.'+k)}</th>)}</tr></thead>
    <tbody>{counted.map(s=><tr key={s.id}><td>{s.number}</td><td>{s.manager}</td>
     {[s.sales,s.card,s.mobile,s.account,s.expected,s.counted].map((n,i)=><td key={i}>{amount(n)}</td>)}<td className={moneyClass(variance(s))}>{signed(variance(s))}</td></tr>)}</tbody>
   </table></div>
   <p>{t('banking.pendingNotice','This saves a pending deposit on this device. No money is transferred.')}</p>
   <div className="bp-bottom">
    <button disabled={busy} onClick={back}><IconArrowLeft/>{t('banking.backToCount')}</button>
    <strong>{t('banking.colVariance')} <span className={moneyClass(calculated.variance)}>{signed(calculated.variance)}</span></strong>
    <button disabled={busy||!allowApprove} className="bp-primary" onClick={submit}><IconCheck/>{t('banking.confirmDeposit')}</button>
   </div>
  </section>}
  {step>0&&<div hidden ref={printer}>
   {counted.map(s=><section key={s.id}><h2>{name} · {t('banking.stepCountCash')}</h2>
    <p>{s.number} · {date(s.start)} {time(s.start)} – {date(s.end)} {time(s.end)} · {s.manager}</p>
    <p>{t('banking.colTotalSales')} {fmt(s.sales)} · {t('banking.colExpectedCash')} {fmt(s.expected)}</p>
    <CashCountTable faces={faces} currency={currency} values={drafts[s.id]}/>
    <p>{t('banking.subtotalNotes')} {fmt(count(faces,drafts[s.id]).notes)} · {t('banking.coins','Coins & other cash')} {fmt(count(faces,drafts[s.id]).coins)}</p>
    <h3>{t('banking.grandTotal')} {fmt(s.counted)}</h3><p>{t('banking.colVariance')} {signed(variance(s))}</p>
    <p>{t('banking.colDepositedBy')} ____________________ &nbsp; {t('banking.colManager')} ____________________</p></section>)}
  </div>}
  <Modal opened={!!detail} onClose={()=>inspect(undefined)} title={detail?.number} centered size="lg">
   {detail&&<div className="bank-prep bp-modal">{entry(detail)}
    <div className="bp-info">{[detail.sales,detail.cash,detail.card,detail.mobile,detail.account,detail.counted,variance(detail)].map((n,i)=>
     <span key={i}>{t('banking.'+['colTotalSales','cash','colCard','colMobileMoney','colAccount','colCashCounted','colVariance'][i],i===1?'Cash':'')}<b>{fmt(n)}</b></span>)}</div>
    {statusBadge(detail)}{detail.deposit&&<p>{detail.deposit.bank} · {detail.deposit.reference} · {detail.deposit.depositedBy}</p>}
   </div>}
  </Modal>
  <Modal opened={showRecords} onClose={()=>toggleRecords(false)} centered size="xl" title={t('banking.recentDeposits')}>
   <div className="bank-prep bp-modal"><div className="bp-scroll"><table className="plain-table">
    <thead><tr>{['colShift','colReference','colBank','colDepositedBy','colAmount','colStatus'].map(k=><th key={k}>{t('banking.'+k)}</th>)}</tr></thead>
    <tbody>{records.map(d=><tr key={d.id}><td>{d.shift_number}<br/>{d.shift_date}</td><td>{d.reference}</td>
     <td>{d.bank}</td><td>{d.depositedBy}</td><td>{d.currency||currency} {amount(d.amount)}</td><td>{d.status}</td></tr>)}</tbody>
   </table></div>{!records.length&&<p>{t('banking.noDeposits','No deposits recorded yet.')}</p>}</div>
  </Modal>
 </div>
}
