import { useState } from 'react';
import { Button } from '@mantine/core';
import { IconCalendarClock } from '@tabler/icons-react';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import type { DateRange } from '@/types/common';
import { bounds, periodLabel, type Range } from '../fuelData';
import { TransactionRange } from './TransactionRange';

export function ReportPeriod({value,change,label='Custom Range',datesOnly=false,empty=false}:{
  value:Range;change:(next:Range)=>void;label?:string;datesOnly?:boolean;empty?:boolean;
}) {
  const [open,setOpen]=useState(false);
  const today=getLocalDayKey(new Date());
  const caption=datesOnly?value.from+' - '+value.to:periodLabel(value);
  return <>
    <Button type="button" variant="light" color="pink" size="xs" leftSection={<IconCalendarClock size={16}/>}
      onClick={()=>setOpen(true)}>{label} · {empty?'All dates':caption}</Button>
    {open&&<TransactionRange initial={bounds(datesOnly?{from:value.from,to:value.to}:value)} today={today} label="Custom Range" shift="" loading={false}
      datesOnly={datesOnly} onClose={()=>setOpen(false)} onApply={({from,to})=>{
        change({from:from.slice(0,10),to:to.slice(0,10),start:from.slice(11),end:to.slice(11)});
        setOpen(false);
      }}/>}
  </>;
}

export function DateRangePicker({value,onChange,label,clearable=false}:{value:DateRange;onChange:(v:DateRange)=>void;label?:string;clearable?:boolean}) {
  const today=getLocalDayKey(new Date());
  const range={from:value.start?getLocalDayKey(value.start):today,to:value.end?getLocalDayKey(value.end):today,
    start:value.start?.toTimeString().slice(0,5),end:value.end?.toTimeString().slice(0,5)};
  return <>
    <ReportPeriod label={label?label+' · Custom Range':undefined} value={range} empty={!value.start} change={next=>{
      const {from,to}=bounds(next);
      onChange({start:new Date(from),end:new Date(to+'.999')});
    }}/>
    {clearable&&value.start&&<Button size="xs" variant="subtle" onClick={()=>onChange({start:null,end:null})}>Clear</Button>}
  </>;
}
