import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {Modal} from '@mantine/core'
import {useCalibration} from './CalibrationScreen'
import {calibrated,lookup} from './engine'
import {numeric} from './files'
import {fmt,stamp} from './reports'
import {tankName} from './ChartForm'

export type Openings=Record<string,{mm:number;version:number}>
export function Opening({start,close,busy}:{start:(dips:Openings)=>void;close:()=>void;busy:boolean}){
  useUiLanguage();
  const query=useCalibration()
  const [input,set]=useState<Record<string,string>>({})
  const readings:Openings={}
  const tanks=query.data?.tanks??[]
  return <Modal opened centered size="lg" onClose={()=>!busy&&close()} title={uiText('ui.Opening_Tank_Dips')} closeOnClickOutside={false}>
    <div className="cal">
      {query.isLoading?uiText('ui.Loading_registered_tanks'):query.isError?uiText('ui.Cannot_verify_tank_charts_Refresh_the_station_connection'):
        <p>{uiText('ui.Check_the_opening_dips_against_the_registered_charts_before_open')}</p>}
      {tanks.map(t=>{
        const chart=calibrated(t),text=input[t.id]??String(chart.initial??''),mm=numeric(text)
        const v=lookup(chart,mm)
        if(v&&chart.version)readings[t.id]={mm,version:chart.version}
        return <section key={t.id}>
          <h3>{tankName(t)} · {chart.version?'V'+chart.version:uiText('ui.Active_chart_required')}</h3>
          <div className="cal-fields">
            <label>{uiText('ui.Opening_dip_mm')}<input type="number" min={0} step="any" value={text} onChange={e=>set({...input,[t.id]:e.target.value})}/></label>
            <label>{uiText('ui.Opening_volume_L')}<input readOnly value={fmt(v?.litres)}/></label>
          </div>
          <small>ATG {fmt(t.gauge?.litres)} L · {stamp(t.gauge?.at)}</small>
        </section>
      })}
      <div className="cal-line"><button disabled={busy} onClick={close}>{uiText('common.cancel')}</button>
        <button className="primary" disabled={!query.isSuccess||busy||tanks.length!==Object.keys(readings).length} onClick={()=>start(readings)}>{uiText('stationShifts.openShift')}</button></div>
    </div>
  </Modal>
}
