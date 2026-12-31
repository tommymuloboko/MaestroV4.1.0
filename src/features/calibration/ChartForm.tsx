import { uiText, useUiLanguage } from '@/lib/i18n';
import {useMemo,useState} from 'react'
import {Modal,Pagination} from '@mantine/core'
import {IconFileSpreadsheet,IconPlus,IconTrash,IconUpload} from '@tabler/icons-react'
import {useAccess} from '../access/useAccess'
import {getLocalDayKey} from '@/lib/utils/dayKey'
import {api} from '@/lib/api/client'
import {validate,type Chart,type Vessel,type Version} from './engine'
import {chartEndpoint,parse,template,numeric,capacityLitres,download,type Pair} from './files'

export const endpoint='/handover/calibration'
export const errorText=(e:unknown)=>e instanceof Error?e.message:'Station request failed.'
export const tankName=(t:Pick<Vessel,'number'|'grade'>)=>'Tank '+String(t.number).padStart(2,'0')+' · '+t.grade
const capacityText=(n:number)=>n>0?String(n):''
const displayLitres=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:12})+' L'
export const capacityNotice=(t:Vessel,capacity:number)=>capacity===t.capacity?'':
  ' Activation will '+(t.capacity>0?'change the registered capacity from '+displayLitres(t.capacity):'set the registered capacity')+' to '+displayLitres(capacity)+'.'
export const certificate=(id:string,version:number)=>api.post<{pdf:string;filename:string}>(endpoint+'/certificate',{id,version})
export type Editor={tank:Vessel;version?:Version;view?:boolean}
export function ChartForm({selection,tanks,station,close,save}:{selection:Editor;tanks:Vessel[];station:string;close:()=>void;save:(b:unknown)=>Promise<void>}){
  useUiLanguage();
  const {can}=useAccess()
  const {version:v,view}=selection
  const [tank,setTank]=useState(selection.tank)
  const [capacity,setCapacity]=useState(()=>capacityText(v?.capacity??tank.capacity))
  const litres=capacityLitres(capacity)
  const changing=Number.isFinite(litres)&&litres>0&&litres!==tank.capacity
  const canActivateCapacity=!changing||can('tanks.changeCapacity')
  const today=getLocalDayKey(new Date())
  const [fields,set]=useState({date:v?.date||today,effective:v?.effective||today,company:v?.company||'',reference:v?.reference||'',
    tolerance:String(v?.tolerance??0),initial:String(v?.initial??''),settling:String(v?.settling??0),interpolate:v?.interpolate??false})
  const [rows,update]=useState<Pair[]>(()=>v?v.curve.map(([x,y])=>[String(x),String(y)]):[['',''],['','']])
  const upper=useMemo(()=>tank.detected?chartEndpoint(rows):undefined,[rows,tank.detected])
  const [method,source]=useState<Chart['method']>(v?.method??'Manual')
  const [file,attach]=useState<File>()
  const [busy,wait]=useState(false)
  const [page,go]=useState(1)
  const [message,warn]=useState('')
  const [checked,mark]=useState(false)
  const start=(page-1)*10
  const approve=can('tanks.approveChart')&&can('tanks.activateChart')&&(!tank.versions.some(c=>c.status==='Active')||can('tanks.archiveChart'))
  async function run(task:()=>Promise<void>){
    wait(true);mark(false);warn('')
    try{await task()}catch(e){warn(errorText(e))}finally{wait(false)}
  }
  function change(i:number,k:number,value:string){
    const next=rows.slice()
    next[i]=[...rows[i]]
    next[i][k]=value
    update(next)
  }
  function commit(mode:'check'|'draft'|'activate'){
    void run(async()=>{
      const chart:Chart={...fields,tankId:tank.id,capacity:litres,grade:tank.grade,units:'mm/L',method,
        tolerance:numeric(fields.tolerance),settling:numeric(fields.settling),initial:fields.initial===''?undefined:numeric(fields.initial),
        curve:rows.map(row=>row.map(numeric))}
      if(file){
        if(file.size>2000000||!file.name.toLowerCase().endsWith('.pdf'))throw Error('Select a PDF up to 2 MB.')
        chart.filename=file.name
        chart.pdf=await new Promise<string>((resolve,reject)=>{
          const reader=new FileReader()
          reader.onload=()=>resolve(String(reader.result))
          reader.onerror=()=>reject(Error('Cannot read certificate.'))
          reader.readAsDataURL(file)
        })
      }else if(v?.filename)Object.assign(chart,await certificate(tank.id,v.version))
      if(tank.detected){
        if(!upper)throw Error('Check chart rows. Heights and volumes must increase in mm and litres.')
        if(!fields.reference.trim())throw Error('Enter the calibration certificate reference.')
        if(litres<(tank.volume??0))throw Error('Capacity is below the last measured volume. Check the chart and tank.')
      }
      validate(tank,chart)
      if(mode==='check'){mark(true);warn(rows.length+' points validated for '+tankName(tank)+' · '+displayLitres(litres));return}
      if(tank.detected){
        if(mode!=='activate'||!upper)return
        if(!window.confirm('Register and activate '+tankName(tank)+' at '+station+'?\nChart maximum '+upper.mm+' mm / '+displayLitres(upper.litres)+'\nConfirmed capacity '+displayLitres(litres)+'\nCheck these values against certificate '+fields.reference+' before saving.'))return
      }else if(mode==='activate'&&!window.confirm('Approve and activate '+rows.length+' points for '+tankName(tank)+'?'+capacityNotice(tank,litres)+
        (tank.versions.some(c=>c.status==='Active')?' This archives the current chart.':'')))return
      await save({registerFromChart:tank.detected,id:tank.id,chart,registeredCapacity:tank.capacity,revision:tank.versions.length,version:v?.status==='Draft'?v.version:undefined,activate:mode==='activate'})
    })
  }
  return <Modal opened onClose={()=>!busy&&close()} size={990} centered padding={0} radius="lg" withCloseButton={false}
    closeOnClickOutside={false} yOffset={10} aria-label={uiText('ui.Strapping_table')}>
    <div className="cal cal-editor">
      <header><div><h2>{view?'Calibration chart · V'+v?.version:v?.status==='Draft'?uiText('ui.Revise_draft'):uiText('ui.Add_Strapping_Table')}</h2>
        <span>{station} · {tankName(tank)} · {view?v?.status:'New version V'+(tank.versions.length+1)}</span></div>
        <button aria-label={uiText('common.close')} disabled={busy} onClick={close}>×</button></header>
      <main onChange={()=>{mark(false);warn('')}}>
        <section><h3>{uiText('ui.Tank_information')}</h3>
          <fieldset disabled={busy||view} className="cal-fields">
            <label>{tank.detected?'Detected tank':uiText('ui.Registered_tank')}<select disabled={!!v} value={tank.id} onChange={e=>{
              const next=tanks.find(t=>t.id===e.target.value)!
              if((changing||file||rows.some(row=>row.some(Boolean)))&&!confirm('Clear the data and certificate before changing tanks?'))return
              setTank(next);setCapacity(capacityText(next.capacity));update([['',''],['','']]);attach(undefined);source('Manual');go(1)
              set({...fields,company:'',reference:'',initial:'',interpolate:false,tolerance:'0',settling:'0'})
            }}>{tanks.map(t=><option key={t.id} value={t.id}>{tankName(t)}{t.detected?' (ATG)':''}</option>)}</select></label>
            <label>{uiText('ui.Tank_reference')}<input readOnly value={tank.reference||tank.id} title={tank.id}/></label>
            <label>{uiText('common.product')}<input readOnly value={v?.grade??tank.grade}/></label>
            <label>{uiText('ui.Capacity_L')}<input required readOnly={view} aria-label={uiText('ui.Capacity_L')} inputMode="decimal"
              placeholder={uiText('ui.Enter_litres')} value={capacity} onFocus={e=>e.currentTarget.select()} onChange={e=>setCapacity(e.target.value)}/></label>
            {tank.detected&&<div className="cal-wide">
              <p>Import an Excel or CSV chart below, or enter the points manually. Confirm the certified capacity before activating.</p>
              {upper&&<div className="cal-line">
                <strong>Chart maximum {upper.mm} mm / {displayLitres(upper.litres)}</strong>
                <button type="button" onClick={()=>{setCapacity(String(upper.litres));mark(false);warn('')}}>Use chart maximum as capacity</button>
              </div>}
              <small>For a partial chart, enter the full certified capacity separately. A PDF is stored as a certificate only.</small>
            </div>}
            {(tank.shape||tank.height||tank.length)&&<small className="cal-wide">{[tank.shape,tank.height&&'Height / diameter '+tank.height+' mm',tank.length&&'Length '+tank.length+' mm'].filter(Boolean).join(' · ')}</small>}
            {(['date','effective','company','reference','initial','tolerance','settling'] as const).map((key,i)=>
              <label key={key}>{['Calibration date','Effective date','Calibration company','Certificate reference','Initial opening dip (mm)','Tolerance (L)','Settling time (min)'][i]}
                <input type={i<2?'date':i>=4?'number':'text'} min={i>=4?0:undefined} step={i>=4?'any':undefined} maxLength={160}
                  placeholder={key==='initial'?uiText('ui.First_shift_only'):''} value={fields[key]} onChange={e=>set({...fields,[key]:e.target.value})}/>
              </label>)}
            <label className="cal-check"><input type="checkbox" checked={fields.interpolate} onChange={e=>set({...fields,interpolate:e.target.checked})}/>{uiText('ui.Allow_linear_interpolation')}</label>
          </fieldset>
          {!view&&<small>{changing?canActivateCapacity?capacityNotice(tank,litres):
            uiText('ui.Save_a_draft_A_user_with_permission_to_change_tank_capacity_must'):
            uiText('ui.Set_the_approved_tolerance_and_settling_time_Zero_means_no_varia')}</small>}
        </section>
        <section><h3>{uiText('ui.Calibration_data') + ' '}<small>{rows.length}{' ' + uiText('ui.points')}</small></h3>
          <fieldset disabled={busy||view}>
            {!view&&can('tanks.importChart')&&<div className="cal-line">
              {(['Excel','CSV'] as const).map(m=><label key={m} className="cal-file"><IconUpload/>{' ' + uiText('ui.Import') + ' '}{m}
                <input type="file" accept={m==='CSV'?'.csv':'.xlsx,.xls'} onChange={e=>{
                  const f=e.target.files?.[0];e.target.value=''
                  if(f)void run(async()=>{const data=await parse(f,tank);update(data);source(m);go(1)})
                }}/></label>)}
              <button onClick={()=>run(()=>template(tank))}><IconFileSpreadsheet/>{uiText('ui.Template')}</button>
            </div>}
            <div className="cal-points"><table><thead><tr><th>#</th><th>{uiText('ui.Dip_height_mm')}</th><th>{uiText('ui.Fuel_volume_L')}</th><th/></tr></thead>
            <tbody>{rows.slice(start,start+10).map((row,index)=>{
              const i=start+index
              return <tr key={i}><td>{i+1}</td>{row.map((n,k)=><td key={k}><input aria-label={(k?'Volume ':'Dip ')+(i+1)} inputMode="decimal" value={n}
                onChange={e=>change(i,k,e.target.value)}/></td>)}
                <td>{!view&&<button disabled={rows.length<=2} aria-label={'Remove row '+(i+1)} onClick={()=>{
                  update(rows.filter((_,j)=>j!==i));go(Math.min(page,Math.ceil((rows.length-1)/10)));mark(false);warn('')
                }}><IconTrash/></button>}</td></tr>
            })}</tbody></table></div>
            {!view&&<button onClick={()=>{update([...rows,['','']]);go(Math.ceil((rows.length+1)/10));mark(false);warn('')}}><IconPlus/>{uiText('ui.Add_row')}</button>}
          </fieldset>
          {rows.length>10&&<Pagination size="xs" color="pink" value={page} onChange={go} total={Math.ceil(rows.length/10)}/>}
          <p>{method} · {fields.interpolate?uiText('ui.Interpolation_permitted'):uiText('ui.Exact_heights_only')}{' ' + uiText('ui.No_extrapolation')}</p>
          {!view&&<label className="cal-cert">{uiText('ui.Calibration_certificate_PDF_up_to_2_MB')}<input key={tank.id} disabled={busy} type="file" accept=".pdf" onChange={e=>attach(e.target.files?.[0])}/></label>}
          {v?.filename&&<button disabled={busy} onClick={()=>run(async()=>{const f=await certificate(tank.id,v.version);download(f.pdf,f.filename)})}>{v.filename}</button>}
          <p>{uiText('ui.Use_this_tank_s_approved_chart_Previous_closing_stock_takes_prec')}</p>
        </section>
      </main>
      {message&&<div role="alert" className={checked?'cal-ok':'cal-error'}>{message}</div>}
      <footer><button disabled={busy} onClick={close}>{view?uiText('common.close'):uiText('common.cancel')}</button>
        {!view&&<><button disabled={busy} onClick={()=>commit('check')}>{uiText('ui.Validate_Table')}</button>
        {!tank.detected&&<button disabled={busy} onClick={()=>commit('draft')}>{uiText('shiftCashup.saveDraft')}</button>}
        {approve&&<button className="primary" disabled={busy||!canActivateCapacity} onClick={()=>commit('activate')}>{tank.detected?'Register and activate':uiText('ui.Save_Activate')}</button>}</>}
      </footer>
    </div>
  </Modal>
}
