import { useState } from 'react';
import { Modal, Radio } from '@mantine/core';
import { DatePicker, TimePicker } from '@mantine/dates';
import { IconCalendar,IconAlarm,IconCalendarWeek,IconCalendarClock,IconCalendarMonth,IconCalendarMinus,IconBriefcase,IconClock,IconWorld,IconCheck,IconChevronDown } from '@tabler/icons-react';
import { presetDates } from '../liveRows';
import './transactionRange.css';

const presets=[
  ['Today',IconCalendar],['Yesterday',IconAlarm],['This Shift',IconClock],['This Week',IconCalendarWeek],
  ['Last 7 Days',IconCalendarClock],['This Month',IconCalendarMonth],['Last Month',IconCalendarMinus],['Custom Range',IconBriefcase],
] as const;
type Period={from:string;to:string};
const sides=['from','to'] as const;
function display(value:string,short=false){
  const [day,time]=value.split('T');
  if(!day||!time)return 'Select time';
  const date=new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'2-digit',month:short?'2-digit':'short',year:'numeric'});
  const hour=Number(time.slice(0,2));
  return date+(short?' ':', ')+String(hour%12||12).padStart(2,'0')+time.slice(2,5)+(hour>=12?' PM':' AM');
}
export function TransactionRange({initial,today,label,datesOnly=false,shift,loading,onClose,onApply}:{
  datesOnly?:boolean;initial:Period;today:string;label:string;shift:string;loading:boolean;
  onClose:()=>void;onApply:(period:Period,label:string)=>void;
}){
  const [name,setName]=useState(label);
  const [dates,setDates]=useState({from:initial.from.slice(0,10),to:initial.to.slice(0,10)});
  const [times,setTimes]=useState({from:initial.from.slice(11,16),to:initial.to.slice(11,16)});
  const [all,setAll]=useState(times.from==='00:00'&&times.to==='23:59'&&label!=='This Shift');
  const [revision,setRevision]=useState(0);
  const period={from:dates.from+'T'+(all?'00:00':times.from),to:dates.to+'T'+(all?'23:59':times.to)};
  const error=!all&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(times.from)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(times.to))?'Enter both times.':period.from>period.to?'The end must be on or after the start.':'';
  function choose(next:string){
    setName(next);
    if(next==='Custom Range')return;
    const current=next==='This Shift';
    setDates(current?{from:shift.slice(0,10),to:today}:presetDates(next,today));
    setTimes({from:current?shift.slice(11,16):'00:00',to:'23:59'});
    setAll(!current);
    setRevision(n=>n+1);
  }
  return <Modal opened centered onClose={onClose} size={890} radius="lg" classNames={{content:'tr-dialog',header:'tr-heading',body:'tr-body'}}
    title={<span className="tr-title"><IconCalendar/>Select Date &amp; Time Range</span>}>
    <div className="tr-grid">
      <nav aria-label="Range presets">{presets.filter(([name])=>name!=='This Shift'||shift||loading).map(([text,Icon])=>
        <button key={text} type="button" aria-pressed={name===text} disabled={text==='This Shift'&&!shift}
          title={text==='This Shift'&&!shift?loading?'Loading shift':'No open shift available':undefined}
          onClick={()=>choose(text)}><Icon/>{text}</button>)}</nav>
      {sides.map(key=><section key={key}>
        <b>{key==='from'?'From':'To'}</b>
        <label className="tr-field"><IconCalendar/>{display(period[key],true)}<IconChevronDown/>
          <input type="date" aria-label={key+' date'} value={dates[key]} max={today}
            onClick={e=>e.currentTarget.showPicker?.()}
            onChange={e=>{if(e.target.value&&e.target.validity.valid){setDates({...dates,[key]:e.target.value});setName('Custom Range');setRevision(n=>n+1);}}}/>
        </label>
        <div className="tr-calendar">
          <DatePicker key={revision} defaultDate={dates[key]} value={dates[key]} maxDate={today} size="xs" firstDayOfWeek={0}
            onChange={value=>{if(value){setDates({...dates,[key]:value});setName('Custom Range');}}}/>
        </div>
      </section>)}
      {datesOnly?<aside>These records store dates only. The range includes both full days.</aside>:<aside><h3><IconClock/>Time Range</h3>
        <Radio.Group value={all?'all':'time'} onChange={value=>{setAll(value==='all');setName('Custom Range');}}>
          <Radio color="pink" value="all" label="All Day (12:00 AM - 11:59 PM)" size="xs"/>
          <Radio color="pink" value="time" label="Custom Time" size="xs"/>
        </Radio.Group>
        {sides.map(key=><TimePicker key={key} format="12h" withDropdown popoverProps={{withinPortal:false}}
          label={key==='from'?'From':'To'} size="sm" radius="md" leftSection={<IconClock/>}
          rightSection={<IconChevronDown/>} rightSectionPointerEvents="none"
          value={all?(key==='from'?'00:00':'23:59'):times[key]} disabled={all}
          onChange={time=>{setTimes({...times,[key]:time.slice(0,5)});setName('Custom Range');}}/>)}
        <small><IconWorld/>Timezone CAT (UTC+02:00)</small>
      </aside>}
    </div>
    <footer><IconCalendar/><div aria-live="polite">{error?<strong role="alert">{error}</strong>:<>
      <b>Selected Range</b> {display(period.from)} - {display(period.to)} <strong>({name})</strong></>}</div>
      <button onClick={onClose}>Cancel</button><button disabled={!!error} onClick={()=>onApply(period,name)}><IconCheck/>Apply</button>
    </footer>
  </Modal>;
}
