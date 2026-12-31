import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState,useMemo} from 'react'
import {Link,useParams} from 'react-router-dom'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {notifications} from '@mantine/notifications'
import {Pagination,Loader} from '@mantine/core'
import {IconBarrel,IconCircleCheck,IconClock,IconFileCheck,IconPlus,IconRefresh,IconSearch,IconRulerMeasure} from '@tabler/icons-react'
import {useAccess} from '../access/useAccess'
import {useStationConfig} from '@/hooks/useStationConfig'
import {getStoredUser} from '@/lib/storage/secureStore'
import {env} from '@/config/env'
import {api} from '@/lib/api/client'
import {GridActions} from '@/components/common/GridActions'
import {active,lookup,calibrated,roundL,type Vessel,type Version} from './engine'
import {report,titles,stamp,fmt,type Register} from './reports'
import {numeric,csv} from './files'
import {ChartForm,tankName,capacityNotice,endpoint,errorText,type Editor} from './ChartForm'
import './calibration.css'

export function useCalibration(){
  const u=getStoredUser()
  return useQuery({queryKey:['calibration',env.apiUrl,u?.companyId,u?.stationId,u?.id],retry:false,refetchInterval:30000,
    queryFn:()=>api.get<Register>(endpoint,{cache:'no-store'})})
}
const pages:Record<string,string>={charts:'Tank Strapping Tables',manual:'Manual Tank Dips',history:'Dip History',reconciliation:'Tank Reconciliation'}
export function CalibrationScreen({reportIndex}:{reportIndex?:number}){
  useUiLanguage();
  const {page='reconciliation'}=useParams()
  const {stationName}=useStationConfig()
  const {allows}=useAccess()
  const query=useCalibration()
  return <div className="cal">
    <div className="cal-line"><small>{stationName}{' ' + uiText('ui.Tank_Monitoring')}</small>
      <button onClick={()=>void query.refetch()} disabled={query.isFetching}><IconRefresh/>{uiText('common.refresh')}</button></div>
    <h1>{pages[page]}</h1>
    <nav>{Object.entries(pages).map(([key,title])=>allows('/tank-stock/'+key)&&
      <Link key={key} className={key===page?'selected':''} to={'/tank-stock/'+key}>{title}</Link>)}</nav>
    {query.isLoading?<Loader/>:query.isError||!query.data?<div className="cal-error">{uiText('ui.Cannot_load_station_charts') + ' '}{errorText(query.error)}{' ' + uiText('ui.Check_the_station_calibration_service')}</div>:
      <Workspace reportIndex={reportIndex} key={page+stationName+reportIndex} data={query.data} station={stationName||'Current station'} page={page}/>}
  </div>
}
function Workspace({data,page,station,reportIndex}:{reportIndex?:number;data:Register;page:string;station:string}){
  useUiLanguage();
  const {can}=useAccess()
  const client=useQueryClient()
  const [selected,pick]=useState('')
  const [editor,open]=useState<Editor>()
  const [search,find]=useState('')
  const [busy,wait]=useState(false)
  const [issue,warn]=useState('')
  const {tanks}=data
  const detected=data.detected??[]
  const options=[...tanks,...detected]
  const first=tanks[0]??detected[0]
  const id=tanks.find(t=>t.id===selected)?.id||''
  const tank=tanks.find(t=>t.id===id)??tanks[0]
  const configured=tanks.filter(active).length
  const stats=[
    {label:'Total Tanks',value:tanks.length,icon:IconBarrel},
    {label:'Calibrated',value:configured,icon:IconCircleCheck},
    {label:'Not Configured',value:tanks.length-configured,icon:IconClock},
    {label:'Active Charts',value:tanks.flatMap(t=>t.versions).filter(v=>v.status==='Active').length,icon:IconFileCheck}
  ]
  const view=can('tanks.charts')
  async function submit(action:string,payload:unknown){
    wait(true);warn('')
    try{
      const result=await api.post<{version?:number;status?:string;ref?:string;litres?:number}>(endpoint+'/'+action,payload)
      open(undefined)
      notifications.show({color:'green',message:result.ref?result.ref+' · '+fmt(result.litres)+' L':result.version?'Chart V'+result.version+' · '+result.status:uiText('ui.Saved')})
      await Promise.all(['calibration','handover','delivery-register','tanks'].map(key=>client.invalidateQueries({queryKey:[key]})))
    }catch(e){if(editor)throw e;warn(errorText(e));return false}finally{wait(false)}
    return true
  }
  function transition(action:string,t:Vessel,v:Version){
    if(action==='activate'&&v.capacity!==t.capacity&&!can('tanks.changeCapacity')){
      warn('Activation requires permission to change the registered tank capacity.')
      return
    }
    const notice=action==='activate'?capacityNotice(t,v.capacity)+(active(t)?' The current chart will be archived.':''):''
    if(confirm(action.toUpperCase()+' V'+v.version+' · '+tankName(t)+' · '+v.capacity+' L?'+notice))
      void submit(action,{id:t.id,version:v.version,revision:t.versions.length,registeredCapacity:t.capacity})
  }
  const selector=<select aria-label={uiText('common.tank')} value={page==='manual'?tank?.id:id} onChange={e=>pick(e.target.value)}>
    {page!=='manual'&&<option value="">{uiText('ui.All_tanks')}</option>}
    {tanks.map(t=><option key={t.id} value={t.id}>{tankName(t)}</option>)}</select>
  return <>
    {issue&&<div className="cal-error" role="alert">{issue}</div>}
    {page==='charts'?<>
      <div className="cal-line"><p>{uiText('ui.Manage_tank_calibration_charts_and_dip_to_volume_conversions')}</p>
      {can('tanks.createChart')&&<button className="primary" disabled={!first} onClick={()=>open({tank:tank??first})}><IconPlus/>{uiText('ui.Add_Strapping_Table')}</button>}</div>
      {detected.length>0&&<section>
        <h3>Detected by ATG</h3>
        <p>Choose a tank and confirm its capacity from the certified chart. The measured fuel level is shown for reference only.</p>
        {detected.map(probe=><div className="cal-line" key={probe.id}>
          <strong>{tankName(probe)}</strong>
          <span>{probe.volume!=null?fmt(probe.volume)+' L measured ':''}{probe.measured&&new Date(probe.measured).toLocaleString()}</span>
          <button disabled={busy} onClick={()=>open({tank:probe})}>Register from chart</button>
        </div>)}
      </section>}
      <div className="cal-stats">{stats.map(({label,value,icon:Icon})=><div key={label}><Icon/><div>{label}<b>{value}</b></div></div>)}</div>
      <section><div className="cal-line"><h3>{uiText('ui.Registered_tanks')}</h3><label className="cal-search"><IconSearch/><input placeholder={uiText('ui.Search_tanks')} value={search} onChange={e=>find(e.target.value)}/></label></div>
        <div className="cal-scroll"><table><thead><tr>{['Tank','Product','Capacity','Chart status','Active range','Actions'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{tanks.filter(t=>(tankName(t)+' '+(t.reference||t.id)).toLowerCase().includes(search.trim().toLowerCase())).map(t=>{
          const v=active(t)
          return <tr key={t.id} className={id===t.id?'picked':''}>
            <td><b>{uiText('common.tank') + ' '}{String(t.number).padStart(2,'0')}</b><small>{t.reference}</small></td><td>{t.grade}</td><td>{fmt(t.capacity)} L</td>
            <td><span className={v?'cal-ok':'cal-warn'}>{v?'Configured · V'+v.version:uiText('ui.Not_configured')}</span></td>
            <td>{v?v.curve[0][0]+' – '+v.curve.at(-1)![0]+' mm':'—'}</td>
            <td><div className="cal-actions"><button onClick={()=>pick(t.id)}>{uiText('ui.Versions')}{t.versions.length})</button>
              {v&&<button onClick={()=>open({tank:t,version:v,view:true})}>{uiText('ui.View_chart')}</button>}
              {can('tanks.createChart')&&<button onClick={()=>{pick(t.id);open({tank:t})}}>{v?uiText('ui.Replace'):uiText('ui.Configure')}</button>}</div></td>
          </tr>
        })}</tbody></table></div>
        {!tanks.length&&<p>{detected.length?'Register a detected tank above to start recording dips.':
          data.detected===undefined?'Update the station calibration service to register tanks from charts.':
          'No eligible ATG tanks. Check readings and product names from the last 24 hours and your chart permissions.'}</p>}
      </section>
      <section><div className="cal-line"><h3>{uiText('ui.Calibration_version_history')}</h3>{selector}</div>
        <div className="cal-scroll"><table><thead><tr>{['Tank','Version','Effective','Certificate','Status','Actions'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{tanks.filter(t=>!id||t.id===id).map(t=>t.versions.map(v=><tr key={t.id+':'+v.version}>
          <td>{tankName(t)}</td><td>V{v.version}.0<small>{fmt(v.capacity)} L</small></td><td>{v.effective||'—'}</td><td>{v.reference||'—'}</td>
          <td><span className={v.status==='Active'?'cal-ok':'cal-neutral'}>{v.status}</span></td>
          <td><div className="cal-actions"><button onClick={()=>open({tank:t,version:v,view:true})}>{uiText('ui.View')}</button>
            {v.status==='Draft'&&can('tanks.editChart')&&<button onClick={()=>open({tank:t,version:v})}>{uiText('ui.Edit_draft')}</button>}
            {v.status==='Draft'&&can('tanks.approveChart')&&<button disabled={busy} onClick={()=>transition('approve',t,v)}>{uiText('ui.Approve')}</button>}
            {v.status==='Approved'&&can('tanks.activateChart')&&<button disabled={busy} onClick={()=>transition('activate',t,v)}>{uiText('ui.Activate')}</button>}
            {['Active','Draft','Approved'].includes(v.status)&&can('tanks.archiveChart')&&<button disabled={busy} onClick={()=>transition('archive',t,v)}>{uiText('ui.Archive')}</button>}
          </div></td></tr>))}</tbody></table></div></section>
      {editor&&<ChartForm selection={editor} station={station} tanks={options} close={()=>open(undefined)} save={async b=>{await submit('save',b)}}/>}
    </>:page==='manual'?tank?<Manual key={tank.id} tank={tank} selector={selector} busy={busy} save={b=>submit('dip',b)}/>:<p>{uiText('ui.No_registered_tanks')} {view&&<Link to="/tank-stock/charts">Open Tank Strapping Tables</Link>}</p>:
    <section><div className="cal-line"><h3>{page==='history'?uiText('ui.Manual_dip_register'):uiText('ui.Stock_and_variance_reports')}</h3>{selector}</div>
      {can('tanks.approveVariance')&&data.dips.filter(d=>(!id||id===d.id)&&!d.approval&&Math.abs(d.variance??0)>d.tolerance).map(d=>
        <div className="cal-line cal-warn" key={d.ref}><span>{d.ref} · {tankName(d)} · {fmt(d.variance)} L · {d.remarks}</span>
          <button disabled={busy} onClick={()=>confirm('Approve variance for '+d.ref+'?')&&void submit('variance',{ref:d.ref})}>{uiText('ui.Approve_variance')}</button></div>)}
      <Reports data={data} id={id} initial={reportIndex??(page==='history'?2:6)} view={view}/>
    </section>}
  </>
}
function Manual({tank,selector,busy,save}:{tank:Vessel;selector:React.ReactNode;busy:boolean;save:(b:unknown)=>Promise<boolean>}){
  useUiLanguage();
  const [mm,dip]=useState(''),[water,level]=useState(''),[reason,choose]=useState('Routine'),[remarks,note]=useState('')
  const t=calibrated(tank),v=lookup(t,numeric(mm)),atg=t.gauge
  const variance=v&&atg?roundL(v.litres-atg.litres):undefined
  const over=variance==null||Math.abs(variance)>t.tolerance!
  const badWater=!!water&&!(numeric(water)<=numeric(mm))
  async function record(){
    if(await save({id:t.id,version:t.version,mm:numeric(mm),water:water?numeric(water):undefined,reason,remarks})){
      dip('');level('');note('')
    }
  }
  return <div className="cal-two">
    <section><h3><IconRulerMeasure/>{uiText('ui.Record_manual_dip')}</h3>
      <div className="cal-fields">
        <label className="cal-wide">{uiText('common.tank')}{selector}</label>
        <label>{uiText('ui.Manual_dip_mm')}<input type="number" min="0" step="any" value={mm} onChange={e=>dip(e.target.value)}/></label>
        <label>{uiText('ui.Water_dip_mm')}<input type="number" min="0" step="any" value={water} onChange={e=>level(e.target.value)} placeholder={uiText('ui.Optional')}/></label>
        <label>{uiText('rfidTags.statusModal.reason')}<select value={reason} onChange={e=>choose(e.target.value)}>{['Routine','Shift','Delivery','Investigation'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>{uiText('ui.Calculated_volume_L')}<input readOnly value={fmt(v?.litres)}/></label>
        <label className="cal-wide">{uiText('ui.Remarks') + ' '}{over?uiText('ui.required'):''}<textarea maxLength={500} rows={3} value={remarks} onChange={e=>note(e.target.value)}/></label>
      </div>
      {badWater&&<p className="cal-error">{uiText('ui.Water_cannot_exceed_the_dip')}</p>}
      <button className="primary" disabled={busy||!v||badWater||over&&!remarks.trim()} onClick={record}>{uiText('ui.Save_Dip')}</button>
    </section>
    <section><h3>{tankName(tank)} · {t.version?'Chart V'+t.version:uiText('ui.No_active_chart')}</h3>
      <div className="cal-result"><small>{uiText('ui.Calculated_stock')}</small><strong>{fmt(v?.litres)} L</strong>
        {v?v.exact?uiText('ui.Exact_chart_point'):uiText('ui.Linear_interpolation'):t.curve?'Enter '+(t.interpolate?'a height':'an exact point')+' from '+t.curve[0][0]+' to '+t.curve.at(-1)![0]+' mm.':uiText('ui.Activate_a_strapping_table_first')}</div>
      {v&&[v.lower,v.upper].map(([x,y],i)=><p className="cal-line" key={i}>{i?uiText('ui.Upper'):uiText('ui.Lower')}{' ' + uiText('ui.calibration_point')}<b>{x}{' ' + uiText('ui.mm_2') + ' '}{fmt(y)} L</b></p>)}
      <p className="cal-line">{uiText('ui.ATG') + ' '}{stamp(atg?.measured??atg?.at)}<b>{fmt(atg?.litres)} L</b></p>
      <p className="cal-line">{uiText('ui.Manual_ATG_tolerance')}{t.tolerance??'—'} L<span className={over?'cal-warn':'cal-ok'}>{fmt(variance)} L</span></p>
      <p>{uiText('ui.The_station_records_the_employee_time_chart_version_and_latest_a')}</p>
    </section>
  </div>
}
function Reports({data,id,initial,view}:{data:Register;id:string;initial:number;view:boolean}){
  useUiLanguage();
  const {can}=useAccess()
  const [index,select]=useState(initial),[page,go]=useState(1)
  const grid=useMemo(()=>report(data,index,id),[data,index,id])
  const pages=Math.max(1,Math.ceil(grid.rows.length/15)),current=Math.min(pages,page)
  return <>
    <div className="cal-line">
      <select aria-label={uiText('ui.Report')} value={index} onChange={e=>{select(Number(e.target.value));go(1)}}>
        {titles.map((title,i)=>(view||i===2||i===3)&&<option key={title} value={i}>{title}</option>)}
      </select>
      {(index>1||can('tanks.exportChart'))&&<GridActions title={titles[index]} data={grid} disabled={!grid.rows.length} csv={()=>csv(grid.headers,grid.rows)}/>}
    </div>
    {index===6&&<p>{uiText('ui.Expected_stock_opening_received_net_movements_sales_Missing_or_a')}</p>}
    <div className="cal-scroll"><table><thead><tr>{grid.headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
      <tbody>{grid.rows.slice((current-1)*15,current*15).map((row,i)=><tr key={i}>{row.map((value,j)=>
        <td key={j}>{j===8&&[2,3].includes(index)&&typeof value==='number'?<span className={Math.abs(value)>Number(row[9])?'cal-warn':'cal-ok'}>{fmt(value)}</span>:value??'—'}</td>)}</tr>)}</tbody></table></div>
    <div className="cal-line"><small>{grid.rows.length?grid.rows.length+' records':uiText('ui.No_records_for_this_selection')}</small>
      {pages>1&&<Pagination size="sm" color="pink" value={current} total={pages} onChange={go}/>}</div>
  </>
}
