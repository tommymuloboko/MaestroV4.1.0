import { uiText } from '@/lib/i18n';
import { uiLabel, useUiLanguage } from '@/lib/i18n'
import './station.css';
import {lazy, Suspense, useMemo, useState} from 'react';
import type {ReactNode} from 'react';
import {Button, Checkbox, Group, Loader, Menu, Modal, Pagination, Popover, Stack, Text, Tooltip} from '@mantine/core';
import {notifications} from '@mantine/notifications';
import {
  IconAdjustmentsHorizontal, IconAlertTriangle, IconCalendarEvent, IconChevronDown, IconCircleCheck,
  IconClockPlay, IconDatabase, IconDots, IconDotsVertical, IconDroplet, IconGasStation, IconInfoCircle,
  IconStack2, IconTruckDelivery, type TablerIcon,
} from '@tabler/icons-react';
import {useNavigate} from 'react-router-dom';
import {useLivePumps} from '@/hooks/useLivePumps';
import {useTanks} from '@/features/tanks/api/tanks.hooks';
import {useAccess} from '@/features/access/useAccess';
import {getStoredStationId,getStoredUser} from '@/lib/storage/secureStore';
import {formatMoney,formatVolume} from '@/lib/utils/money';
import {paths} from '@/routes/paths';
import {stationShifts} from '@/features/reports/stationShifts';
import type {StationShiftDto} from '@/features/shifts/api/stationShifts.api';
import {getLocalDayKey, useDashboardFuelSalesTrend, useDashboardSummary} from '../api/dashboard.hooks';
import {businessSales, duration, periodEnding, periodLabel, type Period} from '../components/businessSales';
import {GradeSales, ProductList, PumpSales, SalesOverview, StationMetrics} from '../components/StationMetrics';

const History=lazy(()=>import('@/features/shifts/components/ShiftHistory').then(m=>({default:m.ShiftHistory})));
const panels={overview:'Sales overview',grades:'Sales by fuel grade',pumps:'Sales by pump',products:'Top selling products',
  activity:'Recent activity',quick:'Quick actions',attention:'Needs attention'};
type Panel=keyof typeof panels;
const allPanels=Object.keys(panels) as Panel[];
function preferences(key:string):Panel[]{
  try{
    const value=JSON.parse(localStorage.getItem(key)??'[]');
    if(Array.isArray(value))return allPanels.filter(name=>value.includes(name));
  }catch{/* Leave all panels visible if local preferences cannot be read. */}
  return [];
}

function CalendarFilter({value,today,choose}:{value:Period;today:string;choose:(v:Period)=>void}){
  const language=useUiLanguage();
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState(value);
  return <Popover opened={open} onChange={setOpen} shadow="md" position="bottom-start" width={280}>
    <Popover.Target><button className="bo-date" aria-label={uiText('ui.Sales_period')+' '+periodLabel(value,language)}
      onClick={()=>{setDraft(value);setOpen(!open)}}><IconCalendarEvent/>{periodLabel(value,language)}<IconChevronDown/></button></Popover.Target>
    <Popover.Dropdown>
      <form className="bo-date-form" onSubmit={e=>{e.preventDefault();choose(draft);setOpen(false)}}>
        <b>{uiText('ui.Sales_period')}</b>
        <label>{uiText('ui.From')}<input type="date" required max={today} value={draft.start}
          onChange={({target:{value:start}})=>setDraft(prior=>({...prior,start}))}/></label>
        <label>{uiText('ui.To')}<input type="date" required max={today} min={draft.start} value={draft.end}
          onChange={({target:{value:end}})=>setDraft(prior=>({...prior,end}))}/></label>
        <Button color="#c70049" type="submit">{uiText('ui.Apply_dates')}</Button>
      </form>
    </Popover.Dropdown>
  </Popover>;
}

function QuickActions(){
  useUiLanguage();
  const navigate=useNavigate();
  const {can,allows}=useAccess();
  const [history,open]=useState<StationShiftDto[]>();
  const [loading,wait]=useState(false);
  const station=getStoredUser()?.stationId||getStoredStationId();
  async function review(cashup:boolean){
    if(!station||loading)return;
    wait(true);
    try{
      const rows=await stationShifts(station);
      const pending=rows.find(s=>s.status==='closed');
      if(cashup&&pending){
        navigate(paths.stationShiftDetails(pending.id),{state:{closedShift:pending.id}});
        return;
      }
      if(cashup)notifications.show({message:uiText('ui.No_closed_shifts_are_waiting_for_cash_up')});
      open(rows);
    }catch{notifications.show({color:'red',message:uiText('ui.Unable_to_load_station_shifts_Try_again')})}
    finally{wait(false)}
  }
  const access=can('shifts.view')&&can('shifts.reconcile');
  const actions=[
    {label:'Attendant Cash-up',icon:IconGasStation,visible:access,run:()=>review(true)},
    {label:'Shift Reconciliation',icon:IconStack2,visible:access,run:()=>review(false)},
    {label:'Fuel Delivery',icon:IconTruckDelivery,visible:allows(paths.fuelDeliveries),run:()=>navigate(paths.fuelDeliveries)},
    {label:'Tank Dips',icon:IconDatabase,visible:allows('/tank-stock/manual'),run:()=>navigate('/tank-stock/manual')},
  ].filter(a=>a.visible);
  return <>
    <div className="bo-actions">
      {actions.map(({label,icon:Icon,run})=><button key={label} disabled={loading} onClick={run}><Icon/><span>{uiLabel(label).replace(' ','\n')}</span></button>)}
      {!actions.length&&<span>{uiText('ui.No_quick_actions_for_this_role')}</span>}
    </div>
    {access&&history&&<Suspense fallback={<Loader size="xs"/>}><History shifts={history} onClose={()=>open(undefined)}/></Suspense>}
  </>;
}

type Activity={id:string; title:string; detail:string; time:string; icon:TablerIcon};
function ActivityList({items,expanded=false}:{items:Activity[];expanded?:boolean}){
  const language=useUiLanguage();
  const [page,setPage]=useState(1);
  const pages=Math.ceil(items.length/20);
  const current=Math.min(pages,page);
  const rows=expanded?items.slice((current-1)*20,current*20):items.slice(0,4);
  return <><div className="bo-list">{rows.map(({id,title,detail,time,icon:Icon})=>
    <div key={id}><Icon/><div><b title={title}>{title}</b><span title={detail}>{detail}</span></div>
      <time dateTime={time} title={new Date(time).toLocaleString(language)}>{new Date(time).toLocaleString(language,{
        ...(expanded?{month:'short',day:'numeric'}:{}),hour:'2-digit',minute:'2-digit',hour12:true,
      })}</time>
    </div>)}</div>
    {expanded&&pages>1&&<Pagination mt="md" size="sm" color="#c70049" total={pages} value={current} onChange={setPage}/>}
  </>;
}

export default function DashboardScreen(){
  const today=getLocalDayKey(new Date());
  const [selection,select]=useState<number|Period>(7);
  const period=typeof selection==='number'?periodEnding(today,selection):selection;
  const displayLanguage=useUiLanguage();
  const days=duration(period);
  const query=useDashboardFuelSalesTrend(period.end,days);
  const summary=useDashboardSummary();
  const pumps=useLivePumps(),tanks=useTanks();
  const user=getStoredUser();
  const storageKey='dashboard.hidden.'+(user?.stationId||getStoredStationId())+'.'+user?.id;
  const [hidden,hide]=useState(()=>preferences(storageKey));
  const [customize,settings]=useState(false);
  const [view,show]=useState<'activity'|'products'|'attention'>();
  const visible=(name:Panel)=>!hidden.includes(name);
  function update(names:Panel[]){
    hide(names);
    try{localStorage.setItem(storageKey,JSON.stringify(names))}catch{notifications.show({message:uiText('ui.Dashboard_preferences_apply_to_this_session_only')})}
  }
  const {start,end}=period;
  const data=useMemo(()=>businessSales(query.data?.data??[],{start,end},displayLanguage),[query.data,start,end,displayLanguage]);
  const failed=query.isError||query.data?.success===false;
  const empty=uiLabel(failed?'Sales unavailable':query.isLoading?'Loading sales…':!data.sales.length?'No sales in this period':'');
  const activity=useMemo(()=>{
    const rows:Activity[]=data.sales.map(s=>({id:['sale',s.Pump,s.Transaction,s.DateTime].join('-'),
      title:uiLabel('Fuel sale – Pump')+' '+s.Pump,detail:formatVolume(Number(s.Volume))+' · '+uiLabel(s.FuelGradeName||'Fuel'),
      time:s.DateTime,icon:IconGasStation}));
    for(const p of pumps.data??[]){
      const tx=p.currentTransaction;
      if(p.status==='fueling'&&tx)rows.push({id:'live-'+p.id,title:uiLabel('Fueling – Pump')+' '+p.number,
        detail:formatVolume(tx.volume)+' · '+uiLabel(tx.fuelType),time:tx.startTime,icon:IconDroplet});
    }
    for(const c of summary.data?.recent_cashups??[])rows.push({id:'cash-'+c.id,title:uiLabel('Shift cash-up –')+' '+(c.attendant_name||uiLabel('Attendant')),
      detail:formatMoney(Number(c.declared_total))+' '+uiLabel('declared'),time:c.created_at,icon:IconClockPlay});
    for(const t of tanks.data??[]){
      for(const a of t.alarms??[])rows.push({id:['alarm',t.id,a.time,a.type,a.message].join('-'),title:uiLabel('Tank')+' '+t.number+' – '+a.message,
        detail:uiLabel(t.fuelType)+' · '+t.currentLevel.toFixed(0)+'% '+uiLabel('full'),time:a.time,icon:IconAlertTriangle});
      for(const d of t.deliveries??[])rows.push({id:'delivery-'+d.id,title:uiLabel('Delivery – Tank')+' '+t.number,
        detail:formatVolume(d.volumeDelivered)+' · '+uiLabel(t.fuelType),time:d.endTime,icon:IconTruckDelivery});
    }
    return rows.filter(row=>{
      if(!Number.isFinite(Date.parse(row.time)))return false;
      const key=getLocalDayKey(new Date(row.time));
      return key>=start&&key<=end;
    }).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
  },[data,pumps.data,tanks.data,summary.data,start,end,displayLanguage]);
  const issues=[
    ...(failed?[uiLabel('Sales report unavailable')]:[]),
    ...(pumps.isError?[uiLabel('Unable to check pumps')]:[]),
    ...(tanks.isError?[uiLabel('Unable to check tanks')]:[]),
    ...(pumps.data??[]).filter(p=>p.status==='offline'||p.status==='error').map(p=>uiLabel('Pump')+' '+p.number+' · '+p.status),
    ...(tanks.data??[]).flatMap(t=>{
      const warnings=(t.alarms??[]).filter(a=>a.type!=='delivery').map(a=>a.message);
      if(t.status&&t.status!=='normal')warnings.unshift(uiLabel(t.status.replaceAll('_',' ')));
      return warnings.length?[uiLabel('Tank')+' '+t.number+' \u00b7 '+uiLabel(t.fuelType)+' \u00b7 '+warnings.join(', ')]:[];
    }),
  ];
  const pending=pumps.isLoading||tanks.isLoading||query.isLoading;
  const attention=<div className="bo-alerts">{issues.length?issues.map(issue=>
    <div key={issue}><IconAlertTriangle/>{issue}</div>):pending?uiText('ui.Checking_station'):
    <div><IconCircleCheck/>{uiText('ui.No_items_require_your_attention_right_now')}</div>}</div>;
  function panel(name:'products'|'activity'|'quick'|'attention',body:ReactNode){
    if(!visible(name))return null;
    const more=name==='activity';
    return <section className={'bo-panel bo-'+name+'-panel'}>
      <div className="bo-caption">
        <h2>{name==='attention'&&<IconAlertTriangle/>}{uiLabel(panels[name])}</h2>
        {name==='attention'&&<Tooltip label={uiText('ui.Current_pump_and_tank_warnings_regardless_of_the_sales_period')} multiline w={230}>
          <span className="bo-info" tabIndex={0}><IconInfoCircle/></span>
        </Tooltip>}
        <span className="bo-spacer"/>
        {more&&<button className="bo-view" onClick={()=>show('activity')}>{uiText('ui.View_all')}</button>}
        <Menu position="bottom-end" shadow="md">
          <Menu.Target><button aria-label={uiLabel(panels[name])+' options'} className="bo-more">
            {more?<IconDotsVertical/>:<IconDots/>}
          </button></Menu.Target>
          <Menu.Dropdown>
            {name!=='quick'&&<Menu.Item onClick={()=>show(name)}>{uiText('ui.View_details')}</Menu.Item>}
            <Menu.Item onClick={()=>settings(true)}>{uiText('ui.Customize_dashboard')}</Menu.Item>
            <Menu.Item onClick={()=>update([...hidden,name])}>{uiText('ui.Hide_panel')}</Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </div>
      {body}
    </section>;
  }
  const recent=(expanded=false)=>activity.length?<ActivityList items={activity} expanded={expanded}/>:
    <div className="bo-empty">{failed?uiText('ui.Sales_activity_unavailable'):pending?uiText('ui.Loading_activity'):uiText('ui.No_activity_in_this_period')}</div>;
  const products=<ProductList data={data} empty={empty}/>;
  return <div className="business-overview">
    <div className="bo-toolbar">
      <div><h1>{uiText('ui.Business_overview')}</h1><p>{uiText('ui.Sales_fuel_volumes_pumps_and_tank_stock_at_a_glance')}</p></div>
      <div className="bo-filters">
        <CalendarFilter value={period} today={today} choose={select}/>
        <div className="bo-presets" role="group" aria-label={uiText('ui.Sales_periods')}>{[1,7,30].map(n=>
          <button key={n} aria-pressed={period.end===today&&days===n} onClick={()=>select(n)}>{n===1?uiText('ui.Today'):n+' '+uiLabel('days')}</button>)}
        </div>
        <button className="bo-customize" onClick={()=>settings(true)}><IconAdjustmentsHorizontal/>{uiText('ui.Customize')}</button>
      </div>
    </div>
    <StationMetrics data={data} unavailable={failed||query.isLoading}/>
    {['overview','grades','pumps'].some(name=>visible(name as Panel))&&<div className="bo-charts">
      {visible('overview')&&<SalesOverview data={data} empty={empty}/>}
      {visible('grades')&&<GradeSales data={data} empty={empty}/>}
      {visible('pumps')&&<PumpSales data={data} empty={empty}/>}
    </div>}
    {['products','activity','quick','attention'].some(name=>visible(name as Panel))&&<div className="bo-lower">
      {panel('products',products)}
      {panel('activity',recent())}
      {(visible('quick')||visible('attention'))&&<div className="bo-side">
        {panel('quick',<QuickActions/>)}
        {panel('attention',attention)}
      </div>}
    </div>}
    <Modal opened={customize} onClose={()=>settings(false)} centered title={<b>{uiText('ui.Customize_dashboard')}</b>} size="sm">
      <Stack>
        {allPanels.map(name=><Checkbox key={name} label={uiLabel(panels[name])} color="#c70049" checked={visible(name)}
          onChange={()=>update(visible(name)?[...hidden,name]:hidden.filter(id=>id!==name))}/>)}
        <Group justify="space-between" mt="xs"><Button variant="default" onClick={()=>update([])}>{uiText('ui.Restore_all')}</Button>
          <Button color="#c70049" onClick={()=>settings(false)}>{uiText('ui.Done')}</Button></Group>
      </Stack>
    </Modal>
    <Modal opened={!!view} onClose={()=>show(undefined)} title={<b>{view&&uiLabel(panels[view])}</b>} centered size="lg">
      {view!=='attention'&&<Text size="sm" c="dimmed" mb="sm">{periodLabel(period,displayLanguage)}</Text>}
      <div className="bo-expanded">{view==='activity'?recent(true):view==='products'?products:attention}</div>
    </Modal>
  </div>;
}
