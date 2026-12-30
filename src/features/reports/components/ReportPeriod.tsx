import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react';
import { Button } from '@mantine/core';
import { IconCalendar, IconChevronDown } from '@tabler/icons-react';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import type { DateRange } from '@/types/common';
import { bounds, type Range } from '../fuelData';
import { rangeText, TransactionRange } from './TransactionRange';

export function ReportPeriod({value,change,label,datesOnly=false,empty=false}:{
  value:Range;change:(next:Range)=>void;label?:string;datesOnly?:boolean;empty?:boolean;
}) {
  useUiLanguage();
  const [open,setOpen]=useState(false);
  const today=getLocalDayKey(new Date());
  const caption=label && label!=='Custom Range' ? label : datesOnly?'Date Range':'Date & Time Range';
  const initial=bounds(datesOnly?{from:value.from,to:value.to}:value);
  return <div className="tr-control">
    <span>{caption}</span>
    <TransactionRange opened={open} initial={initial} today={today}
      datesOnly={datesOnly} onClose={()=>setOpen(false)} onApply={({from,to})=>{
        change({from:from.slice(0,10),to:to.slice(0,10),start:from.slice(11),end:to.slice(11)});
        setOpen(false);
      }}>
      <button className="tr-trigger" type="button" onClick={()=>setOpen(!open)}
        aria-label={caption+' '+(empty?'All dates':rangeText(initial,datesOnly))}>
        <IconCalendar/><span>{empty?uiText('ui.All_dates'):rangeText(initial,datesOnly)}</span><IconChevronDown/>
      </button>
    </TransactionRange>
  </div>;
}

export function DateRangePicker({value,onChange,label,clearable=false}:{value:DateRange;onChange:(v:DateRange)=>void;label?:string;clearable?:boolean}) {
  useUiLanguage();
  const today=getLocalDayKey(new Date());
  const range={from:value.start?getLocalDayKey(value.start):today,to:value.end?getLocalDayKey(value.end):today,
    start:value.start?.toTimeString().slice(0,5),end:value.end?.toTimeString().slice(0,5)};
  return <>
    <ReportPeriod label={label} value={range} empty={!value.start} change={next=>{
      const {from,to}=bounds(next);
      onChange({start:new Date(from),end:new Date(to+'.999')});
    }}/>
    {clearable&&value.start&&<Button size="xs" variant="subtle" onClick={()=>onChange({start:null,end:null})}>{uiText('ui.Clear')}</Button>}
  </>;
}
