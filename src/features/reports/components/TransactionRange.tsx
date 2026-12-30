import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, type ReactElement } from 'react';
import { Popover } from '@mantine/core';
import { DatePicker, TimePicker } from '@mantine/dates';
import { IconAdjustmentsHorizontal, IconAlarm, IconCalendar, IconCalendarWeek, IconCalendarClock,
  IconCalendarMonth, IconCalendarMinus, IconClock, IconChevronDown } from '@tabler/icons-react';
import { presetDates } from '../liveRows';
import './transactionRange.css';

const presets = [
  ['Today', IconCalendar], ['Yesterday', IconAlarm], ['This Shift', IconClock],
  ['This Week', IconCalendarWeek], ['Last 7 Days', IconCalendarClock],
  ['Last 30 Days', IconCalendarClock], ['This Month', IconCalendarMonth], ['Last Month', IconCalendarMinus],
  ['Custom Range', IconAdjustmentsHorizontal],
] as const;
type Period = { from: string; to: string };
type RangeProps = {
  initial: Period;
  today: string;
  label?: string;
  shift?: string;
  loading?: boolean;
  datesOnly?: boolean;
  includeThirtyDays?: boolean;
  onClose: () => void;
  onApply: (period: Period, label: string) => void;
};
const fullDay = { from: '00:00', to: '23:59' };
const validTime = /^([01]\d|2[0-3]):[0-5]\d$/;

function display(value: string, short: boolean, datesOnly: boolean) {
  const [day, time] = value.split('T');
  const date = new Date(day+'T12:00:00Z').toLocaleDateString('en-GB', {
    timeZone: 'UTC', day: '2-digit', month: short ? '2-digit' : 'short', year: 'numeric',
  });
  if (datesOnly) return date;
  const hour = Number(time.slice(0,2));
  return date + (short ? ' ' : ', ') + String(hour%12||12).padStart(2,'0') + time.slice(2,5) + (hour>=12 ? ' PM' : ' AM');
}

export function rangeText(period: Period, datesOnly=false, short=true) {
  return display(period.from, short, datesOnly) + ' – ' + display(period.to, short, datesOnly);
}

function presetFor(initial: Period, today: string, includeThirtyDays?:boolean) {
  if (initial.from.slice(11,16)===fullDay.from && initial.to.slice(11,16)===fullDay.to) {
    for (const [name] of presets) {
      if (name==='This Shift' || name==='Custom Range'||(name==='Last 30 Days'&&!includeThirtyDays)) continue;
      const days = presetDates(name, today);
      if (days.from===initial.from.slice(0,10) && days.to===initial.to.slice(0,10)) return name;
    }
  }
  return 'Custom Range';
}

// Mount a fresh draft on every open. Closing never changes the report filters.
export function TransactionRange({ opened, children, ...props }: RangeProps & { opened: boolean; children: ReactElement }) {
  useUiLanguage();
  return <Popover opened={opened} onChange={next=>{ if (!next) props.onClose(); }}
    position="bottom-start" offset={6} width={props.datesOnly ? 408 : 548} radius="md"
    shadow="lg" trapFocus returnFocus withinPortal>
    <Popover.Target>{children}</Popover.Target>
    <Popover.Dropdown className="tr-dialog" aria-label={props.datesOnly ? uiText('ui.Date_range') : uiText('ui.Date_and_time_range')}>
      {opened && <RangeEditor {...props}/>}
    </Popover.Dropdown>
  </Popover>;
}

function RangeEditor({ initial, today, label, shift, loading, datesOnly=false, includeThirtyDays, onClose, onApply }: RangeProps) {
  useUiLanguage();
  const [name,setName] = useState(label ?? presetFor(initial,today,includeThirtyDays));
  const [dates,setDates] = useState<[string|null,string|null]>([initial.from.slice(0,10),initial.to.slice(0,10)]);
  const [times,setTimes] = useState({from:initial.from.slice(11,16), to:initial.to.slice(11,16)});
  const [revision,setRevision] = useState(0);
  const period = {from: dates[0]+'T'+times.from, to: (dates[1]??dates[0])+'T'+times.to};
  const error = !dates[0] ? 'Choose a date.' :
    !validTime.test(times.from) || !validTime.test(times.to) ? 'Enter both times.' :
    period.from>period.to ? 'To must be on or after From.' : '';

  function choose(next: string) {
    setName(next);
    if (next==='Custom Range') return;
    if (next==='This Shift' && shift) {
      setDates([shift.slice(0,10),today]);
      setTimes({from:shift.slice(11,16), to:fullDay.to});
    } else {
      const days = presetDates(next,today);
      setDates([days.from,days.to]);
      setTimes(fullDay);
    }
    setRevision(n=>n+1);
  }

  return <>
    <div className="tr-grid" data-dates-only={datesOnly}>
      <nav aria-label={uiText('ui.Range_presets')}>
        {presets.filter(([text])=>(text!=='This Shift'||shift||loading)&&(text!=='Last 30 Days'||includeThirtyDays)).map(([text,Icon])=>
          <button key={text} type="button" aria-pressed={name===text} disabled={text==='This Shift'&&!shift}
            onClick={()=>choose(text)}><Icon aria-hidden="true"/>{text}</button>)}
      </nav>
      <div className="tr-calendar">
        <DatePicker key={revision} size="xs" type="range" allowSingleDateInRange
          defaultDate={dates[0]??today} maxDate={today} value={dates} firstDayOfWeek={1}
          weekdayFormat="dd" monthLabelFormat="MMMM, YYYY"
          onChange={value=>{setDates(value);setName('Custom Range');}}/>
      </div>
      {!datesOnly && <aside>
        <strong>{uiText('common.time')}</strong>
        {(['from','to'] as const).map(key=><TimePicker key={key} format="12h" withDropdown
          maxDropdownContentHeight={144} popoverProps={{withinPortal:false,position:'right-start'}}
          hoursInputLabel={key+' hours'} minutesInputLabel={key+' minutes'} amPmInputLabel={key+' AM or PM'}
          label={key==='from'?uiText('ui.From'):uiText('ui.To')} size="xs" radius="md"
          leftSection={<IconClock/>} rightSection={<IconChevronDown/>} rightSectionPointerEvents="none"
          value={times[key]} onChange={time=>{setTimes({...times,[key]:time.slice(0,5)});setName('Custom Range');}}/>)}
      </aside>}
    </div>
    <footer>
      <div aria-live="polite" className="tr-summary">
        <IconCalendar aria-hidden="true"/>
        {error ? <strong role="alert">{error}</strong> :
          <span><b>{uiText('ui.Selected_Range')}</b> {rangeText(period,datesOnly,false)}</span>}
      </div>
      <button type="button" onClick={onClose}>{uiText('common.cancel')}</button>
      <button type="button" disabled={!!error} onClick={()=>onApply(period,name)}>{uiText('ui.Apply')}</button>
    </footer>
  </>;
}
