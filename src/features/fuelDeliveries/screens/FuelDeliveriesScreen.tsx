import { uiText, useUiLanguage } from '@/lib/i18n';
import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {Button,Modal} from '@mantine/core'
import {notifications} from '@mantine/notifications'
import {
 IconAlertTriangle,IconArrowRight,IconCheck,IconClipboardCheck,IconDroplet,IconEye,IconFileAnalytics,
 IconGasStation,IconLayersSubtract,IconLock,IconPlus,IconPrinter,IconRefresh,IconRulerMeasure,
 IconScale,IconSearch,IconShieldCheck,IconTrash,IconTruck,IconTruckDelivery
} from '@tabler/icons-react'
import {useAuth} from '@/hooks/useAuth'
import {useAccess} from '@/features/access/useAccess'
import {record,scopeOf} from '@/features/access/activity'
import {Screen} from '@/layouts/Screen'
import {api} from '@/lib/api/client'
import {ApiError} from '@/lib/api/errors'
import {getLocalDayKey} from '@/lib/utils/dayKey'
import {paths} from '@/routes/paths'
import {getTanks} from '@/features/tanks/api/tanks.api'
import {allocationIssue,blank,compare,compartment,detailsIssue,dipIssue,manual,qualityIssue,round,sum,
  type Delivery,type Dip,type Draft,type Gauge,type Receipt,type Register,type Tank} from '../delivery'
import './register.css'

const endpoint='/handover/deliveries'
const amount=(n:number)=>n.toLocaleString('en-GB',{maximumFractionDigits:3})
const litres=(n:number)=>amount(n)+' L'
const delta=(n:number)=>(n>0?'+':'')+amount(n)
const label=(t:Tank)=>t.grade+' · T'+String(t.number).padStart(2,'0')
const stamp=(at:number)=>new Date(at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'})
const phases=['Quality check','Opening dips','Allocate tanks','Offloading','Closing checks']
const state=(d:Delivery)=>d.closed?'Reconciled':d.finished?'Closing checks':'Offloading'
const gradeList=(f:Draft)=>[...new Set(f.loads.map(l=>l.grade))].join(', ')
const emptyDip=():Dip=>({mm:'',litres:''})
const initial=()=>{
  const now=new Date()
  return {...blank(),reference:'FD-'+getLocalDayKey(now).replaceAll('-','')+'-'+now.toTimeString().slice(0,8).replaceAll(':',''),scheduled:getLocalDayKey(now)+'T'+now.toTimeString().slice(0,5)}
}
function readDraft(key:string):Draft|null{
  try{
    const cached=JSON.parse(localStorage.getItem(key)??'null')
    return cached&&Array.isArray(cached.loads)&&cached.opening?cached:null
  }catch{return null}
}
async function register():Promise<Register & {legacy?:boolean}>{
  try{
    const data=await api.get<Register>(endpoint,{cache:'no-store'})
    if(!Array.isArray(data.tanks)||!Array.isArray(data.history))throw Error('Check the delivery service response.')
    return data
  }catch(e){
    if(!ApiError.isNotFound(e))throw e
    const live=await getTanks().catch(()=>[])
    const tanks=live.filter(t=>t.atgSource!=='SIMULATOR'&&t.fuelType&&t.fuelType!=='Unknown').map(t=>({
      id:String(t.id),number:t.number,grade:t.fuelType,capacity:t.capacity,
      gauge:!['offline','sensor_fault'].includes(t.status)&&Number.isFinite(t.productHeight)&&Number.isFinite(t.currentVolume)?
        {mm:t.productHeight,litres:t.currentVolume,temperature:t.temperature,at:0}:undefined
    }))
    return {tanks,legacy:true,active:null,history:[],serverTime:0,
      blocked:'Draft only on this PC. The station delivery update is required to verify ATG readings and pause sales.'}
  }
}
function Reading({data}:{data?:Gauge}){
  useUiLanguage();
  return data?<span className="fd-reading"><b>{amount(data.mm)}{' ' + uiText('ui.mm_2') + ' '}{litres(data.litres)}</b>
    <small>{data.at?stamp(data.at):uiText('ui.Unverified_preview')}{data.temperature!=null?' · '+data.temperature+' °C':''}</small>
  </span>:<span className="fd-wait">{uiText('ui.Waiting_for_ATG')}</span>
}
function DipInputs({tank,dip,onChange,closing=false}:{closing?:boolean;tank:Tank;dip:Dip;onChange:(next:Dip)=>void}){
  useUiLanguage();
  const value=manual(tank,dip,0)
  return <div className="fd-dips">
    <label>{uiText('ui.Manual_dip_mm')}<input aria-label={'Tank '+tank.number+' manual dip (mm)'} type="number" min={0} step="0.001" value={dip.mm}
      placeholder={uiText('ui.Enter_mm')} onChange={e=>onChange({...dip,version:tank.version,mm:e.target.value})}/></label>
    <label>{uiText('ui.Chart_volume_L') + ' '}{tank.version?'V'+tank.version:uiText('ui.No_active_chart')}<input aria-label={'Tank '+tank.number+' manual volume (L)'}
      readOnly style={{background:'#eef1f6',color:'#16223a'}} value={value?.litres??''} placeholder={dip.mm?uiText('ui.Check_dip_version'):uiText('ui.From_chart')}/></label>
    <label>{uiText('ui.Water_mm')}<input type="number" min={0} step="0.001" value={dip.water??''} onChange={e=>onChange({...dip,water:e.target.value})}/></label>
    {closing&&<label>{uiText('ui.Other_net_in_L')}<input type="number" step="0.001" placeholder={uiText('ui.transfers_returns')} value={dip.movement??''} onChange={e=>onChange({...dip,movement:e.target.value})}/></label>}
  </div>
}
function Quality({form:f,tanks,change}:{form:Draft;tanks:Tank[];change:(patch:Partial<Draft>)=>void}){
  useUiLanguage();
  const grades=[...new Set(tanks.map(t=>t.grade))]
  const input=(k:'supplier'|'scheduled'|'reference'|'truck'|'driver'|'registration'|'capacity'|'note',name:string,type='text')=>
    <label>{name}<input type={type} maxLength={120} value={f[k]} onChange={e=>change({[k]:e.target.value})}/></label>
  return <>
    <section><h3><IconShieldCheck/>{uiText('ui.Product_quality_by_compartment')}<button className="fd-mini" disabled={f.loads.length>=30} onClick={()=>change({loads:[...f.loads,compartment()]})}><IconPlus/>{' ' + uiText('ui.Add_compartment')}</button>
    </h3>
    <div className="fd-scroll"><table><thead><tr>{['Comp.','Product','Expected (L)','Density (kg/m³)','Temp. (°C)','Water test',''].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{f.loads.map((c,i)=>{
        const update=(patch:Partial<typeof c>)=>change({loads:f.loads.map((v,n)=>n===i?{...v,...patch}:v)})
        return <tr key={i}><td><b className="fd-tag">{String(i+1).padStart(2,'0')}</b></td>
          <td>{grades.length?<select aria-label={'Product '+(i+1)} value={c.grade} onChange={e=>update({grade:e.target.value,tank:''})}>
            <option value="">{uiText('ui.Select_fuel')}</option>{grades.map(g=><option key={g}>{g}</option>)}</select>:
            <input aria-label={'Product '+(i+1)} value={c.grade} placeholder={uiText('common.product')} onChange={e=>update({grade:e.target.value,tank:''})}/>}</td>
          {(['expected','density','temperature'] as const).map(k=><td key={k}><input type="number" aria-label={k+' '+(i+1)} step="0.001"
            min={k==='temperature'?undefined:0} value={c[k]} placeholder="—" onChange={e=>update({[k]:e.target.value})}/></td>)}
          <td><select aria-label={'Water test '+(i+1)} className={c.water==='Detected'?'fd-failed':''} value={c.water} onChange={e=>update({water:e.target.value})}>
            <option value="">{uiText('ui.Test_result')}</option><option value="Clear">{uiText('ui.No_water')}</option><option value="Detected">{uiText('reports.tankInventory.waterDetected')}</option></select></td>
          <td><button className="fd-icon" aria-label={'Remove compartment '+(i+1)} disabled={f.loads.length===1}
            onClick={()=>change({loads:f.loads.filter((_,n)=>i!==n)})}><IconTrash/></button></td></tr>
      })}</tbody></table></div>
      <div className="fd-sub"><span>{f.loads.some(l=>l.water==='Detected')?<strong className="fd-wait">{uiText('ui.Water_detected_Offloading_blocked')}</strong>:uiText('ui.Record_the_measured_density_and_temperature_for_each_sample')}</span><b>{uiText('ui.Expected') + ' '}{litres(sum(f.loads))}</b></div>
    </section>
    <section><h3><IconClipboardCheck/>{uiText('ui.Delivery_details')}</h3><div className="fd-fields">
      {input('reference','Delivery reference *')}{input('scheduled','Delivery date & time *','datetime-local')}
      {input('supplier','Supplier *')}{input('note','Delivery note (D/Note)')}
    </div></section>
    <section><h3><IconTruck/>{uiText('ui.Transport_details')}</h3><div className="fd-fields">
      {input('truck','Truck / tanker *')}{input('driver','Driver *')}{input('registration','Registration no. *')}{input('capacity','Capacity (L)','number')}
    </div><label className="fd-remarks">{uiText('ui.Quality_notes_seals_remarks')}<input maxLength={1000} value={f.remarks} placeholder={uiText('ui.Optional')} onChange={e=>change({remarks:e.target.value})}/></label></section>
  </>
}
function Opening({form,tanks,change}:{form:Draft;tanks:Tank[];change:(patch:Partial<Draft>)=>void}){
  useUiLanguage();
  const options=tanks.filter(t=>form.loads.some(l=>l.grade===t.grade))
  function update(id:string,dip?:Dip){
    const opening={...form.opening}
    if(dip)opening[id]=dip
    else delete opening[id]
    change({opening,loads:form.loads.map(l=>opening[l.tank]?l:{...l,tank:''})})
  }
  return <section><h3><IconRulerMeasure/>{uiText('ui.Opening_manual_dips')}</h3>
    <p>{uiText('ui.Select_the_receiving_tanks_Enter_a_dip_for_each_tank_before_assi')}</p>
    {!options.length&&<div className="fd-alert">{uiText('ui.No_matching_site_tanks_Check_tank_configuration_and_connection')}</div>}
    {options.map(t=>{
      const dip=form.opening[t.id]
      return <div className="fd-tank" data-picked={!!dip} key={t.id}>
        <label className="fd-pick"><input type="checkbox" checked={!!dip} onChange={e=>update(t.id,e.target.checked?emptyDip():undefined)}/>
          <span><b>{label(t)}</b><small>{uiText('ui.Capacity') + ' '}{litres(t.capacity)}</small></span></label>
        {dip?<DipInputs tank={t} dip={dip} onChange={value=>update(t.id,value)}/>:<span>{uiText('ui.Select_to_enter_dip')}</span>}
        <div><small>{uiText('ui.Automatic_ATG')}</small><Reading data={t.gauge}/></div>
      </div>
    })}
  </section>
}
function Allocate({form:f,tanks,change}:{form:Draft;tanks:Tank[];change:(patch:Partial<Draft>)=>void}){
  useUiLanguage();
  const selected=tanks.filter(t=>f.opening[t.id])
  return <>
    <section><h3><IconLayersSubtract/>{uiText('ui.Allocate_compartments') + ' '}<span>{litres(sum(f.loads))}{' ' + uiText('ui.expected')}</span></h3>
      <div className="fd-scroll"><table><thead><tr><th>{uiText('ui.Comp')}</th><th>{uiText('common.product')}</th><th>{uiText('banking.expected')}</th><th>{uiText('ui.Water_test')}</th><th>{uiText('ui.Receiving_tank')}</th></tr></thead>
        <tbody>{f.loads.map((c,i)=><tr key={i}><td><b className="fd-tag">{i+1}</b></td><td>{c.grade}</td><td>{c.expected} L</td><td className="fd-good"><IconCheck/>{' ' + uiText('ui.Clear')}</td>
          <td><select value={c.tank} aria-label={'Receiving tank '+(i+1)} onChange={e=>change({loads:f.loads.map((l,j)=>j===i?{...l,tank:e.target.value}:l)})}>
            <option value="">{uiText('ui.Choose_tank')}</option>{selected.filter(t=>t.grade===c.grade).map(t=><option key={t.id} value={t.id}>{label(t)}</option>)}</select></td></tr>)}</tbody>
      </table></div></section>
    <section><h3><IconGasStation/>{uiText('ui.Opening_check')}</h3>
      {selected.map(t=>{
        const quantity=sum(f.loads.filter(l=>l.tank===t.id))
        const dip=manual(t,f.opening[t.id],0)
        return <div className="fd-tank" key={t.id}>
          <div><b>{label(t)}</b><small>{uiText('ui.Allocated') + ' '}{litres(quantity)}</small></div>
          <div><small>{uiText('ui.Manual_dip')}</small>{dip&&<b>{dip.mm}{' ' + uiText('ui.mm_2') + ' '}{litres(dip.litres)}</b>}</div>
          <div><small>{uiText('ui.ATG_captured_at_start')}</small><Reading data={t.gauge}/></div>
        </div>
      })}
    </section></>
}
function Summary({delivery:d}:{delivery:Delivery}){
  useUiLanguage();
  const f=d.form
  return <section><h3><IconTruckDelivery/>{f.reference} · {f.supplier}<span>{litres(sum(f.loads))}{' ' + uiText('ui.expected')}</span></h3>
    <p>{f.scheduled.replace('T',' ')} · {f.truck} / {f.registration} · {f.driver}{f.capacity&&' · '+f.capacity+' L capacity'}{f.note&&' · '+f.note}</p>
    <div className="fd-scroll"><table><thead><tr><th>{uiText('ui.Comp')}</th><th>{uiText('common.tank')}</th><th>{uiText('banking.expected')}</th><th>{uiText('ui.Density')}</th><th>{uiText('ui.Temp')}</th><th>{uiText('ui.Water_test')}</th></tr></thead>
      <tbody>{f.loads.map((l,i)=><tr key={i}><td>{i+1}</td><td>{label(d.receipts.find(r=>r.tank.id===l.tank)!.tank)}</td>
        <td>{l.expected} L</td><td>{l.density}{' ' + uiText('ui.kg_m')}</td><td>{l.temperature} °C</td><td className="fd-good">{l.water}</td></tr>)}</tbody>
    </table></div>
    {f.remarks&&<p>{f.remarks}</p>}
    <div className="fd-sub"><span>{uiText('ui.Started') + ' '}{stamp(d.started)} · {d.operator}</span>{d.finished&&<span>{uiText('ui.Finished') + ' '}{stamp(d.finished)} · {d.finishedBy}</span>}</div>
  </section>
}
function Comparison({rows,dips}:{rows:Receipt[];dips?:Record<string,Dip>}){
  useUiLanguage();
  const results=rows.map(r=>{
    const end=dips?manual(r.tank,dips[r.tank.id],0):r.manualAfter
    return {r,end,values:compare({...r,movement:Number(dips?.[r.tank.id]?.movement||r.movement||0)},end)}
  })
  const total=(key:'dip'|'atg'|'difference'|'variance')=>round(results.reduce((n,row)=>n+(row.values?.[key]??0),0))
  return <section><h3><IconScale/>{uiText('ui.Manual_dip_vs_ATG')}</h3>
    <div className="fd-scroll"><table><thead><tr><th>{uiText('common.tank')}</th><th>{uiText('reports.zReadFull.colOpening')}<br/>{uiText('ui.Manual_ATG')}</th><th>{uiText('reports.zReadFull.colClosing')}<br/>{uiText('ui.Manual_ATG')}</th>
      <th>{uiText('ui.Closing')}<br/>{uiText('ui.mm_litres')}</th><th>{uiText('ui.Received')}<br/>{uiText('ui.Manual_ATG')}</th><th>{uiText('ui.Received_2')}<br/>{uiText('ui.Manual_ATG_2')}</th><th>{uiText('ui.Dip_expected')}</th></tr></thead>
      <tbody>{results.map(({r,end,values:v})=><tr key={r.tank.id}>
        <td><b>{label(r.tank)}</b><small>{litres(r.expected)}{' ' + uiText('ui.due_V')}{r.tank.version??'—'}</small><small>{litres(r.sold??0)}{' ' + uiText('ui.sold')}</small>{r.unallocated&&<small>{uiText('ui.Unmapped_sales_include_as_negative_movement')}</small>}</td>
        <td>{r.manualBefore.mm}{' ' + uiText('ui.mm_2') + ' '}{litres(r.manualBefore.litres)}<small>{r.before.mm}{' ' + uiText('ui.mm_2') + ' '}{litres(r.before.litres)}</small></td>
        <td>{end?end.mm+' mm · '+litres(end.litres):'—'}<small>{r.after?r.after.mm+' mm · '+litres(r.after.litres):'—'}</small></td>
        <td>{v?<>{delta(v.closingMm)} mm<small>{delta(v.closingLitres)} L</small></>:'—'}</td>
        <td>{v?<>{litres(v.dip)}<small>{litres(v.atg)}</small></>:'—'}</td>
        <td>{v?<b className={v.difference?'fd-wait':'fd-good'}>{delta(v.difference)} L</b>:'—'}</td>
        <td>{v?delta(v.variance)+' L · '+v.percent+'%':'—'}</td></tr>)}</tbody></table></div>
    {results.every(x=>x.values)&&<div className="fd-totals"><span>{uiText('ui.Manual_received') + ' '}<b>{litres(total('dip'))}</b></span>
      <span>{uiText('ui.ATG_received') + ' '}<b>{litres(total('atg'))}</b></span><span>{uiText('ui.Manual_ATG_2') + ' '}<b>{delta(total('difference'))} L</b></span>
      <span>{uiText('ui.Dip_expected') + ' '}<b>{delta(total('variance'))} L</b></span></div>}
  </section>
}

export function FuelDeliveriesScreen(){
  const {user}=useAuth()
  return user?<DeliveryRegister key={scopeOf(user)+user.id} scope={scopeOf(user)+':'+user.id}/>:null
}
function DeliveryRegister({scope}:{scope:string}){
  useUiLanguage();
  const {can,allows}=useAccess()
  const client=useQueryClient()
  const key=['delivery-register',scope]
  const store='maestro.delivery.v1:'+scope
  const query=useQuery({queryKey:key,queryFn:register,retry:false,refetchInterval:q=>q.state.data?.active?3000:10000})
  const {data}=query
  const tanks=data?.tanks??[],active=data?.active,history=data?.history??[]
  const [draft,setDraft]=useState(()=>readDraft(store))
  const [form,setForm]=useState<Draft>(()=>draft??initial())
  const [step,setStep]=useState(0),[open,show]=useState(false),[view,inspect]=useState<Delivery>()
  const [confirm,check]=useState(false),[busy,wait]=useState(false),[error,warn]=useState('')
  const top=useRef<HTMLDivElement>(null)
  const [term,search]=useState(''),[from,startDate]=useState(''),[to,endDate]=useState(''),[grade,filterGrade]=useState('')
  const [page,go]=useState(1),[filter,filterBy]=useState('')
  const [closing,closeInputs]=useState<{id:string;dips:Record<string,Dip>;remarks:string}>({id:'',dips:{},remarks:''})
  const current=active?.id===closing.id?closing:{id:active?.id??'',dips:{},remarks:''}
  const stage=active?active.finished?4:3:step
  const receive=can('deliveries.receive'),approve=can('deliveries.approve'),reconcile=can('deliveries.reconcile')
  const rows=[...(active?[active]:[]),...history].filter(d=>{
    const day=getLocalDayKey(new Date(d.started))
    return (!from||day>=from)&&(!to||day<=to)&&(!grade||d.form.loads.some(l=>l.grade===grade))&&(!filter||state(d)===filter)&&
      [d.form.reference,d.form.supplier,d.form.truck,d.form.driver,d.form.registration,d.form.note].join(' ').toLowerCase().includes(term.trim().toLowerCase())
  })
  const max=Math.max(1,Math.ceil(rows.length/10)),shown=Math.min(page,max)
  const today=getLocalDayKey(new Date())
  const received=history.filter(d=>d.closed&&getLocalDayKey(new Date(d.closed))===today)
    .reduce((v,d)=>v+d.receipts.reduce((n,r)=>n+(compare(r)?.atg??0),0),0)
  const status=active?state(active):'Available'
  const captured=!!active?.receipts.every(r=>!!r.after)
  const captureReady=active?.finished&&!captured&&active.receipts.every(r=>{
    const t=tanks.find(t=>t.id===r.tank.id)
    return t?.gauge&&t.gauge.at>active.finished!
  })
  const [retry,setRetry]=useState(0)
  const capture=useQuery({
    queryKey:['delivery-capture',scope,active?.id,retry],
    enabled:!!(captureReady&&reconcile&&!query.isError),
    queryFn:async()=>{
      const result=await api.post<Delivery>(endpoint+'/capture',{id:active?.id})
      await query.refetch()
      return result.id
    },retry:false,refetchOnWindowFocus:false,staleTime:Infinity
  })
  const waiting=!!active?.finished&&!captured
  const submitted=busy||capture.isFetching
  const change=(patch:Partial<Draft>)=>{
    const next={...form,...patch}
    if(stage===0&&patch.loads){
      next.opening=Object.fromEntries(Object.entries(form.opening).filter(([id])=>tanks.some(t=>t.id===id&&next.loads.some(l=>l.grade===t.grade))))
    }
    setForm(next);warn('');check(false)
  }
  const refresh=()=>{void query.refetch();setRetry(n=>n+1)}
  function launch(){
    setStep(0);setForm(draft??initial());warn('');check(false);show(true)
  }
  function discard(){
    if(active||!receive||submitted||!window.confirm('Discard this draft and its opening dips on this PC?'))return
    localStorage.removeItem(store)
    setDraft(null);setForm(initial());check(false);warn('');show(false)
    record('Fuel delivery draft discarded',form.reference)
  }
  function dismiss(){
    if(submitted)return
    if(!active&&receive&&JSON.stringify(form)!==JSON.stringify(initial())){
      try{localStorage.setItem(store,JSON.stringify(form));setDraft(form)}
      catch{warn('Unable to save the draft on this PC. Check available storage.');return}
    }
    show(false);check(false);warn('')
  }
  function issue(){
    if(stage===0)return qualityIssue(form)||detailsIssue(form)
    if(stage===1)return dipIssue(form,tanks)
    if(stage===2){
      const invalid=qualityIssue(form)||detailsIssue(form)||dipIssue(form,tanks)||allocationIssue(form,tanks)
      if(invalid)return invalid
      if(!receive||!approve)return 'Receive and Approve permissions are required.'
      if(data?.blocked)return data.blocked
      if(tanks.some(t=>form.opening[t.id]&&!t.gauge))return 'Waiting for fresh ATG readings from each receiving tank.'
    }
    if(active&&!reconcile)return 'Reconcile permission is required.'
    if(stage===4){
      if(waiting)return 'Waiting for closing ATG readings.'
      if(data?.blocked)return data.blocked
      if(active?.receipts.some(r=>!manual(r.tank,current.dips[r.tank.id],0)))return 'Enter the closing manual dips and check the calibrated litres.'
    }
    if(stage>=2&&(!data||query.isError))return 'Reconnect to the station and refresh before continuing.'
    if((stage===2||stage===4)&&!confirm)return 'Confirm the checks before continuing.'
    return ''
  }
  async function proceed(){
    if(submitted)return
    const problem=issue()
    if(problem){warn(problem);return}
    if(stage<2){warn('');setStep(stage+1);return}
    const action=stage===2?'start':stage===3?'finish':'close'
    const payload=action==='start'?{form,confirmed:confirm}:action==='finish'?{id:active?.id}:{...current,confirmed:confirm}
    wait(true);warn('')
    try{
      await client.cancelQueries({queryKey:key})
      const result=await api.post<Delivery>(endpoint+'/'+action,payload)
      client.setQueryData<typeof data>(key,old=>old&&({...old,active:result.closed?null:result,
        history:result.closed?[result,...old.history.filter(d=>d.id!==result.id)]:old.history}))
      record('Fuel delivery · '+action,result.form.reference)
      if(action==='start'){localStorage.removeItem(store);setDraft(null)}
      check(false)
      if(result.closed){
        show(false);inspect(result);setStep(0);setForm(initial())
        notifications.show({color:'green',message:uiText('ui.Delivery_reconciled_The_station_sales_lock_has_been_released')})
      }
      void client.invalidateQueries({queryKey:['cashier']})
      await query.refetch()
    }catch(e){warn(e instanceof Error?e.message:'Unable to update delivery. Check the station.');await query.refetch()}
    finally{wait(false)}
  }
  useEffect(()=>{if(open)top.current?.closest('.mantine-Modal-content')?.scrollTo(0,0)},[open,stage])
  const warning=query.isError?'Cannot verify the station register. Reconnect and refresh.':data?.legacy?data.blocked:''
  const accessBlocked=stage>=2&&(query.isError||!data||!!data.legacy||(stage===2?(!approve||!receive||!!data.blocked):!reconcile||(stage===4&&(waiting||!!data.blocked))))
  return <Screen showBack={false} title={uiText('nav.bySureWorkflow')} actions={<>
    {allows(paths.reportFuelDelivery)&&<Button component={Link} to={paths.reportFuelDelivery} variant="default" leftSection={<IconFileAnalytics size={18}/>}>{uiText('ui.Delivery_report')}</Button>}
    {allows(paths.fuelPosOtpOrders)&&<Button component={Link} to={paths.fuelPosOtpOrders} variant="default">{uiText('ui.OTP_Orders')}</Button>}
    <Button color="pink" disabled={query.isPending||(!active&&!receive)} onClick={launch} leftSection={<IconPlus size={18}/>}>
      {active?uiText('ui.Resume_delivery'):draft?uiText('ui.Continue_draft'):uiText('ui.Register_Delivery')}</Button>
  </>}>
    <div className="fd">
      {warning&&<div className="fd-alert"><IconAlertTriangle/>{warning}<button onClick={refresh}>{uiText('common.retry')}</button></div>}
      {active&&<div className="fd-alert lock"><IconLock/>{uiText('ui.Sales_paused') + ' '}{active.form.reference} · {status}<button onClick={launch}>{uiText('ui.Open_delivery')}</button></div>}
      <div className="fd-stats">
        <section><IconTruckDelivery/><div>{uiText('rfidTags.registered')}<b>{history.length+(active?1:0)}</b></div></section>
        <section><IconGasStation/><div>{uiText('ui.Offloading')}<b>{active&&!active.finished?1:0}</b></div></section>
        <section><IconClipboardCheck/><div>{uiText('ui.Reconciled')}<b>{history.length}</b></div></section>
        <section><IconDroplet/><div>{uiText('ui.ATG_received_today')}<b>{litres(round(received))}</b></div></section>
      </div>
      <section><div className="fd-filters">
        <div><IconSearch/><input type="search" placeholder={uiText('ui.Reference_supplier_or_truck')} value={term} onChange={e=>{search(e.target.value);go(1)}}/></div>
        <label>{uiText('ui.From')}<input type="date" value={from} onChange={e=>{startDate(e.target.value);go(1)}}/></label>
        <label>{uiText('ui.To')}<input type="date" value={to} onChange={e=>{endDate(e.target.value);go(1)}}/></label>
        <select aria-label={uiText('ui.Filter_by_product')} value={grade} onChange={e=>{filterGrade(e.target.value);go(1)}}><option value="">{uiText('ui.All_products')}</option>
          {[...new Set([...tanks.map(t=>t.grade),...history.flatMap(d=>d.form.loads.map(l=>l.grade))])].map(g=><option key={g}>{g}</option>)}</select>
        <select aria-label={uiText('ui.Filter_by_status')} value={filter} onChange={e=>{filterBy(e.target.value);go(1)}}><option value="">{uiText('ui.All_statuses')}</option>
          {phases.slice(3).concat('Reconciled').map(s=><option key={s}>{s}</option>)}</select>
        <button className="fd-icon" aria-label={uiText('common.refresh')} onClick={refresh}><IconRefresh/></button>
      </div>
      <div className="fd-scroll"><table><thead><tr>{['Delivery','Supplier / Truck','Products','Expected','ATG received','Variance','Status',''].map(s=><th key={s}>{s}</th>)}</tr></thead>
        <tbody>{rows.slice((shown-1)*10,shown*10).map(d=>{
          const qty=round(d.receipts.reduce((n,r)=>n+(compare(r)?.atg??0),0))
          return <tr key={d.id}><td><b>{d.form.reference}</b><small>{stamp(d.started)}</small></td>
            <td>{d.form.supplier}<small>{d.form.truck}</small></td><td>{gradeList(d.form)}</td><td>{litres(sum(d.form.loads))}</td>
            <td>{d.closed?litres(qty):'—'}</td><td>{d.closed?delta(round(qty-sum(d.form.loads)))+' L':'—'}</td>
            <td><b className={d.closed?'fd-good':'fd-wait'}>{state(d)}</b></td>
            <td><button className="fd-icon" aria-label={'View '+d.form.reference} onClick={()=>d.closed?inspect(d):launch()}><IconEye/></button></td></tr>
        })}</tbody></table></div>
        {!rows.length&&<div className="fd-empty"><IconTruckDelivery/><b>{query.isPending?uiText('ui.Loading_register'):warning?uiText('ui.Station_history_unavailable'):history.length||active?uiText('ui.No_matching_deliveries'):uiText('ui.No_deliveries_registered')}</b>
          {draft?'Draft saved on this PC · '+(draft.reference||'New delivery'):uiText('ui.Use_Register_Delivery_to_start_a_quality_check')}</div>}
        <div className="fd-sub"><span>{rows.length}{' ' + uiText('ui.deliveries')}</span><div><button disabled={shown<=1} onClick={()=>go(shown-1)}>{uiText('ui.Previous')}</button> {shown} / {max} <button disabled={shown>=max} onClick={()=>go(shown+1)}>{uiText('ui.Next_2')}</button></div></div>
      </section>
    </div>
    <Modal opened={open} onClose={dismiss} size={1050} radius="lg" padding="md" yOffset={12} closeOnClickOutside={false}
      title={<div className="fd-title"><IconTruckDelivery/><div>{active?'Delivery · '+active.form.reference:uiText('ui.Register_Fuel_Delivery')}
        <small>{active?uiText('ui.Sales_remain_paused_until_closing_checks_are_confirmed'):uiText('ui.Check_each_compartment_before_assigning_fuel_to_a_site_tank')}</small></div></div>}>
      <div className="fd fd-flow" ref={top}>
        <div className="fd-steps">{phases.map((s,i)=><div key={s} data-status={i===stage?'active':i<stage?'done':''}>
          <b>{i<stage?<IconCheck/>:i+1}</b>{s}</div>)}</div>
        {warning&&<div className="fd-alert"><IconAlertTriangle/>{warning}<button onClick={refresh}>{uiText('common.retry')}</button></div>}
        {active&&<div className="fd-alert lock"><IconLock/>{uiText('ui.Sales_paused') + ' '}{status} · {active.form.reference}</div>}
        {stage===0&&<Quality form={form} change={change} tanks={tanks}/>}
        {stage===1&&<Opening form={form} change={change} tanks={tanks}/>}
        {stage===2&&<Allocate form={form} change={change} tanks={tanks}/>}
        {active&&(stage===4?<details><summary>{uiText('ui.View_delivery_details') + ' '}{litres(sum(active.form.loads))}{' ' + uiText('ui.expected')}</summary><Summary delivery={active}/></details>:<Summary delivery={active}/>)}
        {stage===3&&active&&<section><h3><IconGasStation/>{uiText('ui.Offloading_in_progress')}</h3>
          {active.receipts.map(r=><div key={r.tank.id} className="fd-tank"><div><b>{label(r.tank)}</b><small>{litres(r.expected)}{' ' + uiText('ui.expected')}</small></div>
            <div><small>{uiText('ui.Opening_manual_dip')}</small><Reading data={r.manualBefore}/></div>
            <div><small>{uiText('ui.Opening_ATG')}</small><Reading data={r.before}/></div></div>)}
          <p>{uiText('ui.When_offloading_is_complete_select_Done_Offloading_Maestro_will')}</p>
        </section>}
        {stage===4&&active&&<>
          <section><h3><IconRulerMeasure/>{uiText('ui.Closing_manual_dips')}</h3>
          <p>{uiText('ui.Enter_net_transfers_and_test_returns_in_litres_positive_for_stoc')}</p>
          {active.receipts.map(r=>r.readyAt&&!r.after?<p key={r.tank.id}>{uiText('common.tank') + ' '}{r.tank.number}{' ' + uiText('ui.Waiting_for_a_settled_probe_reading_after') + ' '}{stamp(r.readyAt)}</p>:null)}
            {waiting&&<div className="fd-alert">{capture.error?.message||uiText('ui.Waiting_for_new_ATG_readings_taken_after_offloading_finished')}<button onClick={refresh}>{uiText('common.retry')}</button></div>}
            {!waiting&&active.receipts.map(({tank:t,after})=><div className="fd-tank" data-picked="true" key={t.id}>
              <b>{label(t)}</b><DipInputs closing tank={t} dip={current.dips[t.id]??emptyDip()} onChange={d=>{
                closeInputs({...current,dips:{...current.dips,[t.id]:d}});check(false);warn('')}}/>
              <div><small>{uiText('ui.Closing_ATG')}</small><Reading data={after}/></div></div>)}
          </section>
          <Comparison rows={active.receipts} dips={current.dips}/>
          <label>{uiText('ui.Closing_remarks')}<input maxLength={1000} value={current.remarks} placeholder={uiText('ui.Explain_discrepancies_or_a_zero_receipt')} onChange={e=>closeInputs({...current,remarks:e.target.value})}/></label>
        </>}
        {!warning&&stage>=2&&stage!==3&&data?.blocked&&<div className="fd-alert"><IconAlertTriangle/>{data.blocked}<button onClick={refresh}>{uiText('common.refresh')}</button></div>}
        {stage===2&&<label className="fd-confirm"><input type="checkbox" checked={confirm} onChange={e=>check(e.target.checked)}/>{uiText('ui.I_verified_product_quality_tank_allocations_and_site_controls_Pa')}</label>}
        {stage===4&&<label className="fd-confirm"><input type="checkbox" disabled={waiting||active?.receipts.some(r=>!manual(r.tank,current.dips[r.tank.id],0))} checked={confirm} onChange={e=>check(e.target.checked)}/>{uiText('ui.I_reviewed_the_closing_dips_and_ATG_comparison_and_confirm_the_s')}</label>}
        {active&&!reconcile&&<div className="fd-alert">{uiText('ui.An_employee_with_Reconcile_permission_must_finish_this_delivery')}</div>}
        {stage===2&&!approve&&<div className="fd-alert">{uiText('ui.A_manager_with_Receive_and_Approve_permissions_must_start_offloa')}</div>}
        <div className="fd-actions">
          {error&&<div role="alert">{error}</div>}
          <button onClick={dismiss} disabled={submitted}>{active?uiText('ui.Close_window'):uiText('ui.Save_draft_close')}</button>
          {!active&&step===0&&draft&&receive&&<button onClick={discard} disabled={submitted}>{uiText('ui.Discard_draft')}</button>}
          {!active&&step>0&&<button disabled={submitted} onClick={()=>{setStep(step-1);warn('');check(false)}}>{uiText('common.back')}</button>}
          <button className="fd-primary" disabled={submitted||accessBlocked} onClick={()=>void proceed()}>
            {busy?uiText('ui.Saving'):['Next · Opening dips','Next · Allocate tanks','Start Offloading','Done Offloading','Confirm & Resume Sales'][stage]} <IconArrowRight/>
          </button>
        </div>
      </div>
    </Modal>
    <Modal opened={!!view} onClose={()=>inspect(undefined)} size={1050} yOffset={12} radius="lg" title={<div className="fd-title"><IconClipboardCheck/>{uiText('ui.Delivery_reconciliation')}</div>}>
      {view&&<div className="fd fd-receipt">
        <Summary delivery={view}/><Comparison rows={view.receipts}/>
        <section><h3><IconShieldCheck/>{uiText('ui.Reconciled_by') + ' '}{view.closedBy} · {stamp(view.closed!)}</h3>
          {view.receipts.map(r=><div className="fd-tank" key={r.tank.id}><b>{label(r.tank)}</b>
            <div><small>{uiText('ui.Opening_ATG')}</small><Reading data={r.before}/></div>
            <div><small>{uiText('ui.Closing_ATG')}</small><Reading data={r.after}/></div></div>)}
          {view.remarks&&<p>{view.remarks}</p>}</section>
        {can('reports.print')&&<button className="fd-mini no-print" onClick={()=>window.print()}><IconPrinter/>{uiText('ui.Print_reconciliation')}</button>}
      </div>}
    </Modal>
  </Screen>
}
