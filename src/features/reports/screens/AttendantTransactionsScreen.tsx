import { uiText } from '@/lib/i18n';
import {useMemo,useState} from 'react'
import {useTranslation} from 'react-i18next'
import {useSearchParams} from 'react-router-dom'
import {useQuery} from '@tanstack/react-query'
import {Alert,Loader,Pagination} from '@mantine/core'
import {IconCalendar,IconCoins,IconDroplet,IconGasStation,IconReceipt,IconRefresh,IconSearch,IconTag,IconUser,IconNfc} from '@tabler/icons-react'
import {GridActions} from '@/components/common/GridActions'
import {defaultCurrency} from '@/config/stationDefaults'
import {env} from '@/config/env'
import {useStationConfig} from '@/hooks/useStationConfig'
import {formatMoney,formatVolume} from '@/lib/utils/money'
import {downloadCsv,generateCsv} from '@/lib/utils/csv'
import {getPtsLiveTransactions} from '../api/ptsLiveReports.api'
import {catStamp,catTime,customWindow} from '../liveRows'
import {reportStart} from '../smartReportSearch'
import './attendantTransactions.css'

const pageSize=6
const clock=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true,timeZone:'Africa/Lusaka'})
function date(value:string){
  const time=catTime(value)
  return Number.isFinite(time)?clock.format(time).replace(/(am|pm)$/i,s=>s.toUpperCase()):'—'
}
const volume=new Intl.NumberFormat('en-GB',{minimumFractionDigits:2,maximumFractionDigits:3})

export function AttendantTransactionsScreen(){
  const {t}=useTranslation()
  const {stationId,stationName}=useStationConfig()
  const [params]=useSearchParams()
  const today=catStamp(Date.now()).slice(0,10)
  const day=params.get('day')
  const end=day&&day<=today&&catStamp(catTime(day+'T12:00:00')).slice(0,10)===day?day:today
  const [period,setPeriod]=useState({from:reportStart(params,end),to:end,start:'00:00',finish:'23:59'})
  const [search,find]=useState('')
  const [filter,select]=useState<'all'|'tagged'|'untagged'>('all')
  const [ascending,sort]=useState(false)
  const [page,go]=useState(1)
  const range=customWindow({from:period.from+'T'+period.start,to:period.to+'T'+period.finish})
  const valid=Object.values(period).every(Boolean)&&period.to<=today&&catTime(range.from)<=catTime(range.to)
  const now=Date.now()
  const current=valid&&catTime(range.from)<=now&&now<=catTime(range.to)+999
  const query=useQuery({
    queryKey:['attendant-transactions',env.apiUrl,stationId,range.from,range.to],
    enabled:valid&&!!stationId,
    queryFn:async()=>{
      const res=await getPtsLiveTransactions(range)
      if(!res.success||!Array.isArray(res.transactions))throw Error('Report unavailable')
      return res.transactions
    },refetchInterval:current?10000:false,retry:1
  })
  const report=useMemo(()=>{
    const needle=search.trim().toLowerCase()
    const data=valid?query.data??[]:[]
    const rows=data.filter(r=>{
      const tag=String(r.tag??'').trim()
      if(filter!=='all'&&(filter==='tagged')!==!!tag)return false
      return !needle||[tag,r.attendant_name,r.fuel_grade,r.pump,'Pump '+r.pump,r.transaction_no].some(v=>String(v??'').toLowerCase().includes(needle))
    })
    const time=(v:typeof rows[number])=>catTime(v.date_time_start)||catTime(v.date_time)||0
    rows.sort((a,b)=>(ascending?1:-1)*(time(a)-time(b)||a.transaction_no-b.transaction_no))
    const tagged=rows.filter(r=>String(r.tag??'').trim()).length
    return {rows,tagged,count:rows.length,litres:rows.reduce((n,r)=>n+Number(r.volume),0),sales:rows.reduce((n,r)=>n+Number(r.amount),0)}
  },[query.data,filter,search,ascending,valid])
  const {rows,count,tagged}=report
  const pages=Math.max(1,Math.ceil(count/pageSize))
  const shown=Math.min(page,pages)
  const offset=(shown-1)*pageSize
  const cards=[
    {title:'Transactions',value:count,icon:IconReceipt},
    {title:'Volume Sold',value:formatVolume(report.litres),icon:IconDroplet},
    {title:'Sales Value',value:formatMoney(report.sales),icon:IconCoins},
    {title:'Tagged / Total',value:tagged+' / '+count,icon:IconTag}
  ]
  const grid=useMemo(()=>({
    headers:['#','Attendant','Tag','Pump','Fuel','Volume (L)','Price/L','Amount ('+defaultCurrency.symbol+')','Start Time','End Time'],
    rows:rows.map(r=>[r.transaction_no,r.attendant_name??'',String(r.tag??'').trim(),r.pump,r.fuel_grade??'',
      Number(r.volume),Number(r.price),Number(r.amount),date(r.date_time_start),date(r.date_time)])
  }),[rows,defaultCurrency.symbol])
  const scope=[period.from+' '+period.start+' – '+period.to+' '+period.finish,t('rfidTransactions.'+filter),
    search.trim(),count+' transactions',formatVolume(report.litres),formatMoney(report.sales)].filter(Boolean).join(' · ')
  function csv(){
    const content=generateCsv(grid.rows,grid.headers.map((header,i)=>({header,accessor:(row:(string|number)[])=>{
      const v=row[i]
      return typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'"+v:v
    }})))
    downloadCsv(content,'attendant-transactions-'+period.from+'.csv')
  }
  const ready=valid&&!!stationId&&query.isSuccess
  const money=new Intl.NumberFormat('en-GB',{minimumFractionDigits:defaultCurrency.decimals,maximumFractionDigits:defaultCurrency.decimals})
  return <section className="att-sales">
    <header>
      <IconGasStation/>
      <div><h1>{t('rfidTransactions.title')}</h1><p>{uiText('ui.Real_time_fuel_sales_by_attendant_pump_and_product')}</p></div>
      <button title={stationName||uiText('common.refresh')} onClick={()=>void query.refetch()} disabled={!valid||!stationId||query.isFetching}>
        {query.isFetching?<Loader size={15} color="pink"/>:<IconRefresh/>}{current?uiText('ui.Live_10s'):uiText('common.refresh')}
      </button>
    </header>
    <div className="as-period">
      {(['from','to','start','finish'] as const).map((key,i)=><label key={key}>{['Period From','Period To','From Time','To Time'][i]}
        <input type={i<2?'date':'time'} max={i<2?today:undefined} value={period[key]}
          onChange={e=>{setPeriod({...period,[key]:e.target.value});go(1)}}/>
      </label>)}
      <div className="as-search"><IconSearch/><input type="search" aria-label={uiText('ui.Search_transactions')} value={search}
        placeholder={t('rfidTransactions.searchPlaceholder')} onChange={e=>{find(e.target.value);go(1)}}/></div>
    </div>
    {!valid?<Alert color="orange">{uiText('ui.Choose_a_complete_date_and_time_range_in_order_ending_today_or_e')}</Alert>:
      !stationId?<Alert>{uiText('ui.Select_a_station_to_view_transactions')}</Alert>:
      query.isError?<Alert color="red">{uiText('ui.Could_not_load_transactions_Check_the_station_connection_and_ref')}</Alert>:null}
    <div className="as-stats">{cards.map(({title,value,icon:Icon},i)=><div key={title}>
      <span><Icon/></span><div>{title}<strong>{ready?value:'—'}</strong></div>
      {i===3&&ready&&count>0&&<b>{Math.round(tagged/count*100)}%</b>}
    </div>)}</div>
    <div className="as-tools">
      <div role="group" aria-label={uiText('ui.Tag_status')}>{(['all','tagged','untagged'] as const).map(key=>
        <button key={key} aria-pressed={key===filter} onClick={()=>{select(key);go(1)}}>{t('rfidTransactions.'+key)}</button>)}</div>
      <div role="group" aria-label={uiText('ui.Time_order')}>{[false,true].map(old=>
        <button key={String(old)} aria-pressed={old===ascending} onClick={()=>{sort(old);go(1)}}>{t('rfidTransactions.'+(old?'oldestFirst':'newestFirst'))}</button>)}</div>
      <GridActions title={t('nav.attendantsTransactions')} file="attendant-transactions" data={grid} scope={scope} csv={csv} disabled={!ready||!count} exportMenu/>
    </div>
    <div className="as-table">
      <table className="plain-table" aria-label={t('nav.attendantsTransactions')}>
        <thead><tr>{grid.headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{ready&&rows.slice(offset,offset+pageSize).map((r,i)=>{
          const tag=String(r.tag??'').trim()
          const fuel=r.fuel_grade||'—'
          return <tr key={[r.pump,r.transaction_no,r.date_time,i].join('-')}>
            <td>{r.transaction_no}</td>
            <td><span><IconUser/>{r.attendant_name||'—'}</span></td>
            <td>{tag?<span className="as-tag"><IconNfc/>{tag}</span>:<small>{uiText('rfidTransactions.untagged')}</small>}</td>
            <td><span><IconGasStation/>{r.pump}</span></td>
            <td><span className={'as-grade '+(/diesel/i.test(fuel)?'diesel':/unleaded|petrol|gasoline/i.test(fuel)?'petrol':'')}>{fuel}</span></td>
            <td>{volume.format(r.volume)}</td><td>{money.format(r.price)}</td><td><b>{money.format(r.amount)}</b></td>
            <td><span><IconCalendar/>{grid.rows[offset+i][8]}</span></td>
            <td><span><IconCalendar/>{grid.rows[offset+i][9]}</span></td>
          </tr>
        })}</tbody>
      </table>
      {ready&&!count&&<p>{t('rfidTransactions.noTransactions')}</p>}
      {query.isLoading&&<p>{uiText('ui.Loading_transactions')}</p>}
    </div>
    {ready&&count>0&&<footer>{uiText('ui.Showing') + ' '}{offset+1} – {Math.min(offset+pageSize,count)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{count}{' ' + uiText('ui.transactions')}<Pagination withEdges size="sm" color="#c5004b" total={pages} value={shown} onChange={go}/>
    </footer>}
  </section>
}
