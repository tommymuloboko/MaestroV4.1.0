import { reportNote } from '../reportLanguage';
import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {reportStart} from '../smartReportSearch';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, inPeriod, periodLabel } from '../fuelData';
import { useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert,Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { paths } from '@/routes/paths';
import {env} from '@/config/env'
import {useAccess} from '@/features/access/useAccess'
import {asInventory} from '../../inventory/stockReport'
import {deviceKey,loadStockroom} from '../../inventory/stockroomData'
import { inventoryKey,readInventory } from '../../inventory/inventoryData';
import { ReportActions,ReportTable } from '../components/FuelReportParts';
import { valid } from '../fuelData';
import { shopSheet,snapshot } from '../shopData';
import type { ShopReport } from '../shopLibrary';
import './fuelReports.css';

export function ShopReportScreen({report}:{report:ShopReport}){
  useUiLanguage();
  const {slug,title,description,icon:Icon}=report;
  const {user}=useAuth();
  const {stationName}=useStationConfig();
  const station=user?.stationId||getStoredStationId()||'';
  const [params]=useSearchParams();
  const today=getLocalDayKey(new Date());
  const chosen=params.get('day');
  const day=chosen && chosen<=today && getLocalDayKey(new Date(chosen+'T12:00:00'))===chosen?chosen:today;
  const [period,setPeriod]=useState<Range>({from:reportStart(params,day),to:day});
  const {from,to}=period;
  const [category,setCategory]=useState('');
  const [horizon,setHorizon]=useState(30);
  const current=snapshot(slug);
  const scope=current?'Current stock · '+today:periodLabel(period);
  const ready=current||valid({from,to})&&to<=today;
  const {can,session}=useAccess();
  const shared=can('inventory.view')||can('inventory.manage')||can('accounts.post');
  const [previous,showPrevious]=useState(false);
  const device=previous||!shared;
  const legacy=!!session.data?.legacy&&(can('inventory.manage')||can('inventory.view'));
  const key=deviceKey(env.apiUrl,user?.companyId,station);
  const result=useQuery({queryKey:['shop-inventory',env.apiUrl,station,user?.companyId,user?.id,device,legacy],queryFn:async()=>{
    if(device)return {...readInventory(inventoryKey(station)),local:true};
    const data=await loadStockroom(station,key,legacy);
    return {...asInventory(data.book),local:!!data.localKey};
  },
    enabled:!!station,staleTime:0,retry:false,refetchOnMount:'always'});
  const categories=[...new Set(result.data?.products.map(p=>p.category))].sort();
  const sheet=result.data&&ready?shopSheet(slug,current?result.data:{...result.data,movements:result.data.movements.filter(m=>inPeriod(m.date,period))},from,to,today,horizon,category):undefined;
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=shop&day='+day}>{uiText('ui.Shop_Inventory_Reports_2')}</Link>
        <h1>{uiLabel(title)}</h1><span>{uiLabel(description)}</span></div>
      <div className="fr-tools no-print">
        <ReportActions title={title} file={slug+'_'+(current?today:from+'_'+to)} disabled={result.isError||result.isFetching||!sheet?.rows.length}
          sheet={{headers:['Station','Period','Category filter',...(sheet?.headers??[])],
            rows:(sheet?.rows??[]).map(row=>[result.data?.local?stationName+' (this device only)':stationName,scope,category||'All',...row])}}/>
      </div>
    </div>
    <div className="fr-box fr-tools no-print">
      {!current&&<>
        <ReportPeriod value={period} datesOnly={false} change={v=>{setPeriod(v);}}/>
      </>}
      <select aria-label={uiText('debtors.discount.category')} value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="">{uiText('ui.All_categories')}</option>{categories.map(c=><option key={c}>{c}</option>)}
      </select>
      {slug==='expired-products'&&<select aria-label={uiText('ui.Near_expiry_period')} value={horizon} onChange={e=>setHorizon(Number(e.target.value))}>
        {[7,14,30,60,90].map(n=><option key={n} value={n}>{uiText('ui.Within') + ' '}{n}{' ' + uiText('ui.days')}</option>)}
      </select>}
      <button onClick={()=>void result.refetch()} disabled={result.isFetching}>{uiText('common.refresh')}</button>
      {shared&&<button onClick={()=>{showPrevious(!previous);setCategory('')}}>{device?uiText('ui.Current_inventory'):uiText('ui.Previous_device_records')}</button>}
      <Link to={device?'/inventory/device':paths.inventory}>{uiText('ui.Open_Inventory')}</Link>
    </div>
    {!station?<Alert>{uiText('ui.Select_a_station')}</Alert>:!ready?<Alert>{uiText('ui.Choose_a_valid_date_range')}</Alert>:result.isLoading?<Loader color="pink"/>:
      result.isError||!sheet?<Alert color="red">{uiText('ui.Unable_to_read') + ' '}{device?uiText('ui.device'):uiText('ui.station')}{' ' + uiText('ui.inventory')}</Alert>:
      <section className="fr-box shop-report">
        <h2><Icon/>{stationName} · {scope}{category?' · '+category:''}</h2>
        <p>{result.data?.local?uiText('ui.Local_inventory_on_this_device'):uiText('ui.Station_inventory_across_all_locations')} {reportNote(sheet.note??"")}</p>
        {sheet.rows.length?<ReportTable sheet={sheet}/>:<p>{uiText('ui.No_matching_records_Use_Inventory_to_add_products_and_record_mov')}</p>}
      </section>}
  </div>;
}
