import { uiText, useUiLanguage } from '@/lib/i18n';
import {NumberInput, TextInput, Tooltip} from '@mantine/core';
import {
  IconCalendarEvent, IconChartBar, IconChecklist, IconCircleCheckFilled, IconClock, IconCoins,
  IconDatabase, IconFileInvoice, IconGasStation, IconInfoCircleFilled, IconRefresh, IconTable,
  IconUser, IconUsers, IconWallet,
} from '@tabler/icons-react';
import {formatMoney} from '@/lib/utils/money';
import {lookup, roundL} from '../../calibration/engine';
import {reconcilePumps} from '../model/reconciliation';
import type {ShiftPtsSaleDto} from '../api/stationShifts.api';
import type {Reading, Snapshot, Tank} from './Handover';

type Totals = Record<string, number | undefined>;
type Readings = Record<string, Reading | undefined>;
const quantities = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:3});
const fmt = (v?:number|null) => v == null || !Number.isFinite(v) ? '—' : quantities.format(v);
const number = (v:string|number) => v === '' ? undefined : Number(v);
const date = (time:string) => new Date(time).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
const clock = (time:string) => new Date(time).toLocaleTimeString('en-US',{hour12:true});
const height = (mm?:number) => mm == null ? '—' : mm.toLocaleString('en-US',{maximumFractionDigits:3});
const atgHeight = new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});

export function ShiftSummary({snapshot:s, label, attendants}:{
  snapshot:Snapshot; label:string; attendants:string;
}){
  useUiLanguage();
  const opened = s.shift.start_datetime;
  return <>
    <div className="es-summary es-pair">
      <section className="es-card es-details">
        <span className="es-icon"><IconCalendarEvent/></span>
        <div>
          <h3>{uiText('ui.Shift') + ' '}{label}<span className="es-progress">{uiText('ui.In_Progress')}</span></h3>
          <dl>
            <dt><IconClock/>{uiText('ui.Opened')}</dt><dd>{date(opened)}, {clock(opened)}</dd>
            <dt><IconUser/>{uiText('ui.Opened_By')}</dt><dd>{s.shift.cashier || uiText('shifts.transactions.unassigned')}</dd>
            <dt><IconWallet/>{uiText('ui.Cashier')}</dt><dd>{s.shift.cashier || uiText('shifts.transactions.unassigned')}</dd>
            {s.reader && s.reader!==s.shift.cashier && <><dt><IconChecklist/>{uiText('ui.Readings_By')}</dt><dd>{s.reader}</dd></>}
            <dt><IconUsers/>{uiText('nav.attendants')}</dt><dd>{attendants}</dd>
            <dt><IconFileInvoice/>{uiText('nav.transactions')}</dt><dd>{s.transactions}</dd>
            <dt><IconCoins/>{uiText('ui.PTS_Sales')}</dt><dd>{formatMoney(s.total)}</dd>
          </dl>
        </div>
      </section>
      <section className="es-card es-snapshot">
        <h3>{uiText('ui.Shift_Snapshot')}</h3>
        <dl>
          <dt><IconGasStation/>{uiText('monitoring.pumps')}</dt><dd>{s.pumps.length}{' ' + uiText('settings.attendantsPanel.tagActive')}</dd>
          <dt><IconDatabase/>{uiText('monitoring.tanks')}</dt><dd>{s.tanks.length}</dd>
          <dt><IconChecklist/>{uiText('ui.Next_Steps')}</dt><dd>{uiText('ui.Pumps_Tanks_Review')}</dd>
        </dl>
      </section>
    </div>
    <div className="es-note"><IconInfoCircleFilled/>{uiText('ui.Check_the_pump_totals_and_tank_readings_The_next_shift_opens_onl')}</div>
  </>;
}

export function PumpReadings({pumps,totals,entries,enabled,busy,edit}:{
  pumps:Snapshot['pumps'];totals:Totals;entries:Record<string,string>;enabled:boolean;busy:boolean;
  edit:(id:string,value:string)=>void;
}){
  useUiLanguage();
  return <>
    <div>
      <h3>{uiText('ui.Closing_Pump_Readings')}</h3>
      <p>Meters are read automatically, all nozzles added together. Enter a total only where no reading is available. Offline pumps keep their last known reading.</p>
    </div>
    <div className="es-pumps">{pumps.map(p=>{
      const total = totals[p.id];
      const manual=p.source==='Manual';
      const unread=p.nozzles?.filter(n=>n.total==null).map(n=>n.number)??[];
      const problem = total == null ? !enabled ? 'Update station server for manual entry' :
        entries[p.id] ? 'Use up to 12 digits and 3 decimals' : undefined : total < (p.opening ?? 0) ? 'Below opening' : undefined;
      return <section className="es-card" key={p.id}>
        <span className="es-icon"><IconGasStation/></span>
        <div>
          <h4>{uiText('common.pump') + ' '}{p.number}</h4>
          <p>{p.source==='Last known'?'Offline \u00b7 Last known reading':p.source} &middot; Opening {fmt(p.opening)}</p>
          {manual&&!!unread.length&&<p>No reading for nozzle {unread.join(', ')}</p>}
          {manual&&p.meter!=null&&p.meter<(p.opening??0)&&<p>Automatic reading {fmt(p.meter)} is below opening</p>}
          <TextInput readOnly={!manual||!enabled} disabled={busy} inputMode="decimal" placeholder="Enter total (L)"
            aria-label={'Pump '+p.number+' closing total in litres'}
            value={manual?entries[p.id]??'':fmt(total)} error={problem}
            onChange={event=>edit(p.id,event.currentTarget.value)}/>
        </div>
      </section>;
    })}</div>
  </>;
}

export function TankDips({tanks, readings, manual, atg, busy, problem, edit, gauge, openCharts}:{
  tanks:Tank[]; readings:Readings; manual:Readings; atg:Readings; busy:boolean; problem?:string;
  edit:(t:Tank,change:Partial<Reading>)=>void; gauge:(t:Tank)=>void; openCharts?:()=>void;
}){
  useUiLanguage();
  return <>
    <div className="es-heading">
      <div>
        <h3>{uiText('ui.Closing_Tank_Dips')}</h3>
        <p>{uiText('ui.Enter_the_manual_dip_in_millimetres_and_review_the_ATG_dip_mm_an')}</p>
      </div>
      {openCharts && <button type="button" className="es-charts" onClick={openCharts} disabled={busy}>
        <IconTable/>{uiText('ui.Strapping_Tables')}</button>}
    </div>
    <div className="es-table-wrap">
      <table className="plain-table es-dips" aria-label={uiText('ui.Closing_tank_dips')}>
        <colgroup span={5}/><colgroup span={2}/><colgroup span={3}/>
        <thead>
          <tr>
            <th scope="col" rowSpan={2}>{uiText('ui.Tank_Product')}</th>
            <th scope="col" rowSpan={2}>{uiText('reports.zReadFull.colOpening')}<br/>{uiText('common.volume')}</th>
            <th scope="col" rowSpan={2}>{uiText('reports.zReadFull.colOpening')}<br/>{uiText('ui.Dip_mm')}</th>
            <th scope="col" rowSpan={2}>{uiText('reports.zReadFull.colClosing')}<br/>{uiText('ui.Dip_mm')}</th>
            <th scope="col" rowSpan={2}>{uiText('reports.zReadFull.colClosing')}<br/>{uiText('common.volume')}</th>
            <th scope="colgroup" colSpan={2} className="es-atg es-atg-title">{uiText('ui.ATG_Auto_Tank_Gauge')}</th>
            <th scope="col" rowSpan={2} title={uiText('ui.Closing_dip_volume_minus_ATG_volume_in_litres')}>{uiText('dashboard.variance')}</th>
            <th scope="col" rowSpan={2}>{uiText('ui.Water')}<br/>{uiText('ui.mm_3')}</th>
            <th scope="col" rowSpan={2}>{uiText('ui.Remarks')}</th>
          </tr>
          <tr>
            <th scope="col" className="es-atg">{uiText('ui.ATG_Dip_mm')}</th>
            <th scope="col" className="es-atg">{uiText('ui.ATG_Volume')}</th>
          </tr>
        </thead>
        <tbody>{tanks.map(t=>{
          const r = readings[t.id], auto = atg[t.id], dip = manual[t.id]?.dip;
          const opening = t.stock==null ? r?.initial : t.opening;
          const openingLitres = t.stock ?? lookup(t,opening)?.litres;
          const gaugeInfo = auto ? date(auto.time)+', '+clock(auto.time)+' · '+auto.dip+' mm · Read ATG again' : 'Read ATG';
          const litres = lookup(t,dip)?.litres;
          const delta = litres != null && auto?.atgLitres != null ? roundL(litres-auto.atgLitres) : undefined;
          const over = delta != null && Math.abs(delta) > (t.tolerance ?? 0);
          const required = !auto || over;
          const tank = 'Tank '+t.number;
          return <tr key={t.id}>
            <th scope="row"><div><IconGasStation/><span>T{t.number} – {t.grade}
              <small>{t.version ? 'V'+t.version : uiText('ui.No_active_chart')}</small></span></div></th>
            <td data-label="Opening volume (L)">{fmt(openingLitres)}
              {opening!=null&&<small>({height(opening)}{' ' + uiText('ui.mm_4')}</small>}
            </td>
            <td data-label="Opening dip (mm)">{t.stock==null ?
              <NumberInput aria-label={tank+' first opening dip in mm'} min={0} hideControls placeholder={uiText('ui.Open_mm')}
                thousandSeparator="," disabled={busy} value={opening??''} onChange={v=>edit(t,{initial:number(v)})}/> :
              height(opening)}
            </td>
            <td data-label="Closing dip (mm)" className={over?'es-check-dip':undefined}><NumberInput aria-label={tank+' dip'} min={0} hideControls disabled={busy}
              thousandSeparator="," value={dip??''} onChange={v=>edit(t,{dip:number(v)})}
              error={dip!=null && litres==null ? uiText('ui.Check_chart') : undefined}/></td>
            <td data-label="Closing volume (L)">{fmt(litres)}</td>
            <td data-label="ATG dip (mm)" className="es-atg" title={gaugeInfo}>
              {auto?.dip==null ? '—' : atgHeight.format(auto.dip)}
            </td>
            <td data-label="ATG volume (L)" className="es-atg">
              <Tooltip label={gaugeInfo} withArrow events={{hover:true,focus:true,touch:false}}>
                <button type="button" className="es-read" disabled={busy} onClick={()=>gauge(t)}
                  aria-label={'Read ATG for '+tank+(auto?' · '+fmt(auto.atgLitres)+' L':'')}>
                  {auto ? fmt(auto.atgLitres) : <><IconRefresh/>{uiText('ui.Read_ATG')}</>}
                </button>
              </Tooltip>
            </td>
            <td data-label="Variance (L)" className={over ? 'es-over' : delta!=null ? 'es-ok' : ''}>
              {delta!=null && delta>0 ? '+' : ''}{fmt(delta)}<small>±{t.tolerance??0} L</small>
            </td>
            <td data-label="Water (mm)">{auto ? auto.water : <NumberInput aria-label={tank+' water height'} min={0} hideControls
              disabled={busy} value={r?.water??''} onChange={v=>edit(t,{water:number(v)})}/>}</td>
            <td data-label="Remarks"><TextInput aria-label={tank+' remarks'} maxLength={500} disabled={busy}
              required={required} value={r?.remarks??''} placeholder={required?uiText('ui.Required'):uiText('ui.Optional')}
              onChange={e=>edit(t,{remarks:e.target.value})}/></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <div className="es-note" role="status"><IconInfoCircleFilled/><span>
      {problem || uiText('ui.All_tank_readings_checked_The_next_shift_will_open_with_these_ma')}
      {problem&&tanks.some(t=>atg[t.id])&&' ' + uiText('ui.ATG_Dip_shows_the_latest_automatic_tank_gauge_reading')}
    </span>
    </div>
  </>;
}

export function ShiftReview({snapshot:s,label,totals,readings,manual,sales,continueCashup}:{
  snapshot:Snapshot; label:string; totals:Totals; readings:Readings; manual:Readings;
  sales?:ShiftPtsSaleDto[]; continueCashup:boolean;
}){
  useUiLanguage();
  const minutes = Math.floor((Date.now()-Date.parse(s.shift.start_datetime))/60000);
  const duration = minutes>=0 ? Math.floor(minutes/60)+'h '+minutes%60+'m' : '—';
  const meters = s.pumps.map(p=>({...p,total:totals[p.id]}));
  const variance = sales?.length === s.transactions ? reconcilePumps(meters,sales,[]).variance : null;
  return <>
    <div>
      <h3>{uiText('ui.Shift_Closure_Review')}</h3>
      <p>{uiText('ui.Check_the_final_readings_and_sales_of') + ' '}{formatMoney(s.total)}{' ' + uiText('ui.before_closing_the_shift')}</p>
    </div>
    <div className="es-stats">
      <div><IconCalendarEvent/><strong>{uiText('ui.Shift') + ' '}{label}</strong></div>
      <div><IconCalendarEvent/><span>{uiText('common.date')}<strong>{date(s.shift.start_datetime)}</strong></span></div>
      <div><IconClock/><span>{uiText('reports.shiftSummary.duration')}<strong>{duration}</strong></span></div>
      <div><IconChartBar/><span>{uiText('nav.transactions')}<strong>{s.transactions}</strong></span></div>
      <div title={uiText('ui.Metered_litres_minus_PTS_sales_volume_Requires_opening_readings')}>
        <IconCoins/><span>{uiText('ui.Meter_Variance')}<strong>{variance == null ? uiText('ui.Unavailable') : fmt(variance)+' L'}</strong></span>
      </div>
    </div>
    <div className="es-pair es-review">
      <section className="es-card">
        <h4><IconGasStation/>{uiText('ui.Pump_Closing_Totals')}</h4>
        {meters.map(p=><div key={p.id}><span>{uiText('common.pump') + ' '}{p.number} &middot; {p.source}</span><b>{fmt(p.total)} L</b></div>)}
      </section>
      <section className="es-card">
        <h4><IconDatabase/>{uiText('ui.Tank_Closing_Stock')}</h4>
        {s.tanks.map(t=>{
          const dip = manual[t.id]?.dip, r = readings[t.id];
          const delta = r?.source==='ATG' && r.dip!=null && dip!=null ? roundL(r.dip-dip) : undefined;
          return <div key={t.id}>
            <span>{uiText('common.tank') + ' '}{t.number} – {t.grade}</span><b>{fmt(lookup(t,dip)?.litres)} L</b>
            <span>{delta==null ? uiText('ui.Manual_dip') : 'ATG − manual '+fmt(delta)+' mm'}</span>
          </div>;
        })}
      </section>
    </div>
    <div className="es-note es-success"><IconCircleCheckFilled/>
      <span>{uiText('ui.Closing_opens_the_next_shift_immediately_with') + ' '}{s.reader || uiText('ui.you')}{' ' + uiText('ui.as_cashier_The_readings_carry_over_and_attendant_tracking_starts')}{' '}
        {continueCashup ? uiText('ui.You_ll_continue_to_attendant_cash_up') : uiText('ui.A_reconciler_can_complete_cash_up_in_Shift_Management')}</span>
    </div>
  </>;
}
