import {buildApiUrl} from '@/lib/storage/serverConfig';
import {equipmentList,normalizePumpsResponse} from '@/features/pumps/api/pumps.normalizers';
import {normalizePtsTank} from '@/lib/api/realApiService';
import type {Session} from '@/features/access/policy';
import type {ShiftSummaryDto} from '@/features/shifts/api/stationShifts.api';
import type {SiteProfile} from '@/types/electron';
import type {DashboardSummaryResponse,PumpTransactionsResponse} from '@/features/dashboard/api/dashboard.types';
import {getLocalDayKey} from '@/lib/utils/dayKey';

type Login={token:string;user:{station_id:string;company_id:string}};
export type Connection={site:SiteProfile;token:string;station:string;company:string};
type Shift={shift:{id:string;start_datetime:string};transactions:number;total:number;unpaid:number;currencies:number;
  ticketSales?:{total:number;transactions:number;outstanding:number}};
type History={items:{id:string;end_datetime:string;reconciliation?:{variance:number};deposit?:{amount:number;status:string}}[]};
class Denied extends Error{}
async function request<T>(site:SiteProfile,path:string,token?:string,credentials?:{username:string;password:string}):Promise<T>{
  const r=await fetch(buildApiUrl(site.address)+path,{
    method:credentials?'POST':'GET',credentials:'omit',redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(10000),
    headers:credentials?{'Content-Type':'application/json'}:{Authorization:'Bearer '+token},
    body:credentials?JSON.stringify(credentials):undefined
  });
  if(r.status===401)throw new Denied('Sign in again at '+site.name);
  if(!r.ok)throw Error('Server returned '+r.status);
  return r.json();
}
export async function connect(site:SiteProfile,username:string,password:string):Promise<Connection>{
  const login=await request<Login>(site,'/auth/login',undefined,{username,password});
  if(!login.token||!login.user?.station_id||!login.user.company_id)throw Error('Station login failed');
  return {site,token:login.token,station:login.user.station_id,company:login.user.company_id};
}
export async function overview(c:Connection){
  const get=<T>(path:string)=>request<T>(c.site,path,c.token);
  const optional=async<T>(promise:Promise<T>)=>{
    try{return await promise}catch(e){if(e instanceof Denied)throw e;return undefined}
  };
  const [policy,identity]=await Promise.all([get<Session>('/access/me'),get<{user:Login['user']}>('/auth/me')]);
  const station=policy.stations?.find(s=>s.id===c.station);
  const can=(grant:string)=>policy.grants.includes(grant);
  if(!station||identity.user?.station_id!==c.station||identity.user.company_id!==c.company||
    !(policy.administrator||can('reports.view')||can('reports.finance')))throw new Denied('Station reporting access required');
  const [shift,history,region,pumps,tanks,dashboard]=await Promise.all([
    can('shifts.close')?optional(get<Shift>('/handover')):undefined,
    can('shifts.reconcile')?optional(get<History>('/handover/history')):undefined,
    optional(get<{station:string;currency:{code:string}}>('/handover/region')),
    can('pumps.view')?optional(get('/pts/pumps').then(normalizePumpsResponse)):undefined,
    can('tanks.levels')?optional(get('/pts/tanks').then(raw=>equipmentList(raw,'tanks',normalizePtsTank))):undefined,
    can('dashboard.view')?optional(get<DashboardSummaryResponse>('/dashboard/summary')):undefined
  ]);
  const last=history?.items?.[0];
  const opened=shift?.shift??dashboard?.open_shift;
  let sales:{transactions:number;total:number}|undefined=shift?.ticketSales??shift;
  const [detail,summary]=await Promise.all([
    shift?.shift?.id&&can('shifts.view')?optional(get<{transactions:{volume:number;amount:number}[]}>('/shifts/'+encodeURIComponent(shift.shift.id)+'/pts-sales')):undefined,
    last?.id&&can('shifts.view')?optional(get<ShiftSummaryDto>('/shifts/'+encodeURIComponent(last.id)+'/summary')):undefined
  ]);
  const rows=detail?.transactions;
  let litres=Array.isArray(rows)&&rows.length===sales?.transactions&&rows.every(r=>Number.isFinite(r.volume)&&Number.isFinite(r.amount))&&
    Math.abs(rows.reduce((n,r)=>n+r.amount,0)-sales.total)<0.01?rows.reduce((n,r)=>n+r.volume,0):undefined;
  if(litres==null&&opened?.start_datetime&&can('reports.view')&&Number.isFinite(Date.parse(opened.start_datetime))){
    const stamp=(date:Date)=>getLocalDayKey(date)+'T'+date.toTimeString().slice(0,8);
    const params=new URLSearchParams({pump:'0',start:stamp(new Date(opened.start_datetime)),end:stamp(new Date())});
    const report=await optional(get<PumpTransactionsResponse>('/pts/reports/pump-transactions?'+params));
    if(report?.success&&Array.isArray(report.data)&&report.count===report.data.length&&
      report.data.every(r=>Number.isFinite(r.Volume)&&Number.isFinite(r.Amount))){
      const amount=report.data.reduce((n,r)=>n+r.Amount,0);
      if(!sales||(sales.transactions===report.count&&Math.abs(amount-sales.total)<0.01)){
        sales??={transactions:report.count,total:amount};
        litres=report.data.reduce((n,r)=>n+r.Volume,0);
      }
    }
  }
  const code=region?.currency?.code;
  return {identity:JSON.stringify([c.company,c.station]),name:station.name,at:new Date().toLocaleTimeString(),
    currency:region?.station===c.station&&code&&/^[A-Z]{3}$/.test(code)?code:undefined,
    sales:shift?.currencies&&shift.currencies>1?undefined:sales?.total,litres,count:sales?.transactions,
    unpaid:shift?.unpaid,outstanding:shift?.ticketSales?.outstanding,started:opened?.start_datetime,
    pumps,tanks,last,cashups:last&&summary?.shift?.id===last.id?summary?.cashup_per_pump:undefined};
}
export type Overview=Awaited<ReturnType<typeof overview>>;
export function combined(rows:Overview[]){
  const seen=new Set<string>(),amounts=new Map<string,number>();
  let litres=0,volumeSites=0,duplicates=0;
  for(const row of rows){
    if(seen.has(row.identity)){duplicates++;continue}
    seen.add(row.identity);
    if(row.currency&&row.sales!=null&&Number.isFinite(row.sales))amounts.set(row.currency,(amounts.get(row.currency)??0)+row.sales);
    if(row.litres!=null&&Number.isFinite(row.litres)){litres+=row.litres;volumeSites++}
  }
  return {amounts,litres,volumeSites,duplicates};
}
