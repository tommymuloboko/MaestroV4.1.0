import {reportStart} from '../smartReportSearch';
import { ReportPeriod } from '../components/ReportPeriod';
import { type Range, inPeriod, periodLabel } from '../fuelData';
﻿import { useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert,Loader } from '@mantine/core';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { paths } from '@/routes/paths';
import { inventoryKey,readInventory } from '../../inventory/inventoryData';
import { ReportActions,ReportTable } from '../components/FuelReportParts';
import { valid } from '../fuelData';
import { shopSheet,snapshot } from '../shopData';
import type { ShopReport } from '../shopLibrary';
import './fuelReports.css';

export function ShopReportScreen({report}:{report:ShopReport}){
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
  const result=useQuery({queryKey:['shop-inventory',station],queryFn:()=>readInventory(inventoryKey(station)),
    enabled:!!station,staleTime:0,retry:false,refetchOnMount:'always'});
  const categories=[...new Set(result.data?.products.map(p=>p.category))].sort();
  const sheet=result.data&&ready?shopSheet(slug,current?result.data:{...result.data,movements:result.data.movements.filter(m=>inPeriod(m.date,period))},from,to,today,horizon,category):undefined;
  return <div className="fuel-reports" id="report-content">
    <div className="fr-head">
      <div><Link className="no-print" to={'/reports?library=shop&day='+day}>← Shop &amp; Inventory Reports</Link>
        <h1>{title}</h1><span>{description}</span></div>
      <div className="fr-tools no-print">
        <ReportActions title={title} file={slug+'_'+(current?today:from+'_'+to)} disabled={result.isError||result.isFetching||!sheet?.rows.length}
          sheet={{headers:['Station','Period','Category filter',...(sheet?.headers??[])],
            rows:(sheet?.rows??[]).map(row=>[stationName,scope,category||'All',...row])}}/>
      </div>
    </div>
    <div className="fr-box fr-tools no-print">
      {!current&&<>
        <ReportPeriod value={period} datesOnly={false} change={v=>{setPeriod(v);}}/>
      </>}
      <select aria-label="Category" value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}
      </select>
      {slug==='expired-products'&&<select aria-label="Near expiry period" value={horizon} onChange={e=>setHorizon(Number(e.target.value))}>
        {[7,14,30,60,90].map(n=><option key={n} value={n}>Within {n} days</option>)}
      </select>}
      <button onClick={()=>void result.refetch()} disabled={result.isFetching}>Refresh</button>
      <Link to={paths.inventory}>Open Inventory</Link>
    </div>
    {!station?<Alert>Select a station.</Alert>:!ready?<Alert>Choose a valid date range.</Alert>:result.isLoading?<Loader color="pink"/>:
      result.isError||!sheet?<Alert color="red">Unable to read inventory on this device.</Alert>:
      <section className="fr-box shop-report">
        <h2><Icon/>{stationName} · {scope}{category?' · '+category:''}</h2>
        <p>Local inventory on this device. {sheet.note}</p>
        {sheet.rows.length?<ReportTable sheet={sheet}/>:<p>No matching records. Use Inventory to add products and record movements.</p>}
      </section>}
  </div>;
}
