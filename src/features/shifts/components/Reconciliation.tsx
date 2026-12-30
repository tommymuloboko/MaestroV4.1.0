import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useShiftOpeners} from '../model/useShiftOpeners';
import {useShiftLabels} from '../model/useShiftLabels';
import {Tabs,Table,Text,Paper,SimpleGrid,Badge} from '@mantine/core';
import type {StationShiftDto} from '../api/stationShifts.api';
import type {Item} from './Handover';
import type {reconcilePumps} from '../model/reconciliation';
import './reconciliation.css';

type Report=ReturnType<typeof reconcilePumps>;
export const number=(n?:number|null)=>n==null||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=(s:string|null)=>s?new Date(s).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).replace(/am|pm/i,a=>a.toUpperCase()):'—';

export function ShiftHeader({shift,station,item,report,count,total}:{shift:StationShiftDto;station:string;item?:Item;report:Report;count?:number;total?:number}){
  const label=useShiftLabels();
  const openedBy=useShiftOpeners([shift]);
  const minutes=Math.max(0,Math.floor(((shift.end_datetime?Date.parse(shift.end_datetime):Date.now())-Date.parse(shift.start_datetime))/60000));
  const duration=Math.floor(minutes/60)+'h '+String(minutes%60).padStart(2,'0')+'m';
  const status=shift.status==='open'?'Open':item?.reconciliation||shift.status==='reconciled'?'Reconciled':'Pending Reconciliation';
  const info=[
    ['Shift ID',label(shift.id)],
    ['Station',station],['Shift opened by',item?.snapshot.shift.cashier||openedBy(shift)],
    ['Shift status',<Badge color={status==='Pending Reconciliation'?'orange':'teal'}>{status}</Badge>],
    ['Start date and time',date(shift.start_datetime)],['End date and time',shift.status==='open'?'In progress':date(shift.end_datetime)],
    ['Shift duration',duration],['Total transactions',count??'—']
  ] as const;
  const metrics=[['Total System Sales',total==null?'—':stationCurrency.symbol+number(total)],shift.status==='open'?['System Fuel Sold',count===0?'0.00 L':report.system==null?'Pending':number(report.system)+' L']:['Total Metered Fuel Sold',report.metered==null?'—':number(report.metered)+' L'],
    ['Total Transactions',count??'—'],['Shift Duration',duration]] as const;
  return <div className="recon-summary">
    <Paper withBorder radius="md" p="sm"><SimpleGrid cols={{base:2,md:4}} spacing="sm">
      {info.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}
    </SimpleGrid></Paper>
    <SimpleGrid cols={{base:2,md:4}} spacing="sm" mt="xs">{metrics.map(([label,value])=><article key={label}><small>{label}</small><strong>{value}</strong></article>)}</SimpleGrid>
  </div>;
}

export function tankComparison(t:Item['snapshot']['tanks'][number]){
  const atg=t.source==='ATG'?t.dip:undefined;
  const manual=t.source==='Manual'?t.dip:t.manualDip;
  const litres=t.source==='Manual'?t.litres:t.manualLitres;
  return {atg,manual,litres,
    diff:manual!=null&&atg!=null?manual-atg:null,
    delta:t.source==='ATG'&&litres!=null&&t.litres!=null?litres-(t.atgLitres??t.litres):null};
}

export function Readings({report,item}:{report:Report;item?:Item}){
  useUiLanguage();
  const tanks=item?.snapshot.tanks;
  return <>
    <Tabs.Panel value="pumps">
      <Text size="sm" mb="xs">{uiText('ui.Metered_litres_closing_opening_Variance_metered_system_Each_pump')}</Text>
      {report.rows.length?<div className="recon-table"><Table striped fz="xs" horizontalSpacing="xs">
        <Table.Thead><Table.Tr>{['Pump','Product','Nozzle','Attendant','Opening (L)','Closing (L)','Sold (L)','System (L)',`${stationCurrency.symbol} / L`,`Sales (${stationCurrency.symbol})`,'Variance (L)'].map(h=><Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{report.rows.map(r=><Table.Tr key={r.id}>
          <Table.Td>{uiText('common.pump') + ' '}{r.id}<small>{r.source}</small></Table.Td>
          <Table.Td>{r.product}</Table.Td><Table.Td>{r.nozzle}</Table.Td><Table.Td>{r.attendant}</Table.Td>
          <Table.Td>{number(r.opening)}</Table.Td><Table.Td>{number(r.closing)}</Table.Td><Table.Td fw={700}>{number(r.sold)}</Table.Td>
          <Table.Td>{number(r.system)}</Table.Td><Table.Td>{r.price}</Table.Td><Table.Td>{number(r.amount)}</Table.Td>
          <Table.Td>{number(r.variance)}</Table.Td></Table.Tr>)}</Table.Tbody>
        <Table.Tfoot><Table.Tr><Table.Th colSpan={6}>{uiText('common.total')}</Table.Th><Table.Th>{number(report.metered)}</Table.Th><Table.Th>{number(report.system)}</Table.Th><Table.Th/><Table.Th>{number(report.amount)}</Table.Th><Table.Th>{number(report.variance)}</Table.Th></Table.Tr></Table.Tfoot>
      </Table></div>:null}
      {report.metered==null&&<Text size="sm" mt="xs">{uiText('ui.Meter_total_unavailable_until_all_pumps_have_valid_opening_and_c')}</Text>}
    </Tabs.Panel>
    <Tabs.Panel value="tanks">
      {tanks?.length?<div className="recon-table"><Table striped fz="sm">
        <Table.Thead><Table.Tr>{['Tank','Product','Opening (mm)','ATG (mm)','Manual (mm)','Difference (mm)','Manual (L)','Difference (L)','Water (mm)','Opening (L)','Closing (L)','Drawdown (L)','Source'].map(h=><Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{tanks.map(t=>{const c=tankComparison(t);return <Table.Tr key={t.id}><Table.Td>{t.number}</Table.Td><Table.Td>{t.grade}</Table.Td>
          <Table.Td>{number(t.opening)}</Table.Td><Table.Td>{number(c.atg)}</Table.Td><Table.Td>{number(c.manual)}</Table.Td><Table.Td fw={700}>{number(c.diff)}</Table.Td>
          <Table.Td>{number(c.litres)}</Table.Td><Table.Td fw={700}>{number(c.delta)}</Table.Td><Table.Td>{number(t.water)}</Table.Td>
          <Table.Td>{number(t.stock)}</Table.Td><Table.Td>{number(t.litres)}</Table.Td><Table.Td>{number(t.stock!=null&&t.litres!=null?t.stock-t.litres:null)}</Table.Td>
          <Table.Td>{t.source}{t.version?' · V'+t.version:''}</Table.Td></Table.Tr>})}</Table.Tbody>
      </Table><Text size="sm" mt="xs">{uiText('ui.Differences_are_manual_minus_ATG_Drawdown_is_opening_stock_less')}</Text></div>:<Text>{uiText('ui.No_tank_readings_available_for_this_shift')}</Text>}
    </Tabs.Panel>
  </>;
}
