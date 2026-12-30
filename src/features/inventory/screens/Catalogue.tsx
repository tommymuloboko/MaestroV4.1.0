import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import type {StationRegion} from '@/config/stationDefaults'
import {IconPencil} from '@tabler/icons-react'
import {useState,type ReactNode} from 'react'
import {Link} from 'react-router-dom'
import {Menu} from '@mantine/core'
import {IconPackage,IconPackages,IconTruckDelivery,IconAlertTriangle,IconShoppingCart,IconArrowsExchange,IconSearch,IconLayoutGrid,IconList,IconChevronLeft,IconChevronRight,IconDotsVertical,IconCheck,IconBuildingStore,IconPlus,IconChartBar,IconTag,IconAdjustments,IconRefresh} from '@tabler/icons-react'
import {ProductArt} from '../ProductArt'
import {quantity,remaining,today,type Book} from '../stockroom'
import {url} from '../pages'
import './catalogue.css'

const format=(n:number)=>n.toLocaleString('en-GB')
const states=['In Stock','Low Stock','Out of Stock','Service','Untracked']
const tabs=[
 {key:'product',title:'Products',Icon:IconPackage},{key:'overview',title:'Inventory',Icon:IconPackages},
 {key:'order',title:'Procurement',Icon:IconShoppingCart},{key:'supplier',title:'Suppliers',Icon:IconTruckDelivery},
 {key:'movements',title:'Movements',Icon:IconArrowsExchange}]
export function InventoryTabs({active}:{active:string}){
 return <nav className="ic-tabs">{tabs.map(({key,title,Icon})=><Link key={key} to={url(key)} data-active={active===key}><Icon/>{uiLabel(title)}</Link>)}</nav>
}
type Props={catalogue:boolean,device:boolean,book:Book,station:string,edit:boolean,reports:boolean,loading:boolean,offline:boolean,demo:boolean,toggle:()=>void,retry:()=>void,open:(action:string,sku?:string)=>void}
export function Catalogue({catalogue,device,book:b,station,edit,reports,loading,offline,demo,toggle,retry,open,notice,region,permitted}:Props & {notice:ReactNode,region:StationRegion,permitted:(kind:string)=>boolean}){
  useUiLanguage();
 const [term,search]=useState(''),[category,choose]=useState(''),[status,filter]=useState('')
 const [list,layout]=useState(false),[page,move]=useState(1)
 const day=today(new Date().toISOString())
 const products=b.products.map(p=>{
  const units=quantity(b,p.sku,'Shop',day)
  const rate=region.registered&&!p.stationExempt?p.taxPercent??region.vatRate:0
  return {...p,units,vat:rate?uiLabel('Incl.')+' '+rate+'% VAT':uiLabel('No VAT'),state:p.trackStock===false?(p.service?3:4):!units?2:units<=p.min?1:0}
 })
 const matching=products.filter(p=>(!category||p.category===category)&&(!status||states[p.state]===status||(status==='Reorder Needed'&&p.state>0&&p.state<3))&&
  [p.name,uiLabel(p.name),p.sku,p.barcode].some(v=>v.toLowerCase().includes(term.trim().toLowerCase())))
 const pages=Math.max(1,Math.ceil(matching.length/6)),current=Math.min(page,pages),offset=(current-1)*6
 const created=b.events.filter(e=>e.kind==='product'&&today(e.date)===day).length
 const stats=[
  {label:'Products',value:products.length,Icon:IconPackage,caption:'In catalogue',to:'product'},
  {label:'Available Units',value:products.reduce((n,p)=>n+p.units,0),Icon:IconPackages,caption:'Across all products',to:'overview'},
  {label:'Reorder Needed',value:products.filter(p=>p.state>0&&p.state<3).length,Icon:IconAlertTriangle,caption:'At or below minimum',to:'overview'},
  {label:'Open Orders',value:b.events.filter(e=>e.kind==='order'&&remaining(b,e)>0).length,Icon:IconTruckDelivery,caption:'Awaiting delivery',to:'expected'}]
 const missing=!demo&&(loading||offline)&&!b.revision&&!products.length
 const numbers=Array.from({length:pages},(_,i)=>i+1).filter(i=>i===1||i===pages||Math.abs(i-current)<2||i<=3&&current===1||i>=pages-2&&current===pages)
 const reset=()=>{move(1);search('');choose('');filter('')}
 return <div className="ic">
  <div className="ic-banner" data-art={catalogue?'product':'shop'}>
   <div><IconBuildingStore/>{station}<IconChevronRight/>{uiText('nav.inventory')}</div>
   <h1>{uiText('ui.Shop_Inventory')}</h1>
   {catalogue&&<span className="ic-photo" aria-hidden="true"/>}
   <p>{uiText('ui.Manage_shop_products_stock_levels_and_replenishment')}</p>
   <div>
    {edit&&!offline&&<button className="ic-add" onClick={()=>open('product')}><IconPlus/>{uiText('ui.Add_Product')}</button>}
    {offline&&!demo&&<button className="ic-add" onClick={toggle}>{uiText('ui.Try_isolated_demo')}</button>}
    {(demo||reports)&&<Link to={demo?url('profit'):'/reports/shop-sales-summary'}><IconChartBar/>{uiText('ui.Shop_Reports')}</Link>}
    {demo&&<button onClick={toggle}>{uiText('ui.Exit_demo')}</button>}
   </div>
  </div>
  {notice}
  {offline&&!demo&&<div className="ic-error">{uiText('ui.Station_inventory_unavailable') + ' '}{missing?uiText('ui.Connect_to_the_stockroom_service_to_load_products'):uiText('ui.Showing_saved_data')}<button onClick={retry}><IconRefresh/>{uiText('common.retry')}</button></div>}
  <div className="ic-stats">{stats.map(({Icon,label,value,caption,to},i)=><Link key={label} to={url(i===2?'product':to)} onClick={()=>{reset();if(i===2)filter('Reorder Needed')}}>
   <Icon/><div><b>{uiLabel(label)}</b><strong>{missing?'—':format(value)}{i===0&&created>0&&<em title={uiText('ui.Products_added_today')}>↑ +{created}</em>}</strong><small>{uiLabel(caption)}</small></div>
  </Link>)}</div>
  <div className="ic-panel">
   <InventoryTabs active="product"/>
   <div className="ic-bar">
    <label><IconSearch/><input type="search" aria-label={uiText('ui.Search_products')} value={term} placeholder={uiText('ui.Search_by_product_name_SKU_or_barcode')} onChange={e=>{search(e.target.value);move(1)}}/></label>
    <select value={category} aria-label={uiText('debtors.discount.category')} onChange={e=>{choose(e.target.value);move(1)}}><option value="">{uiText('ui.All_Categories')}</option>{b.categories.map(c=><option key={c} value={c}>{uiLabel(c)}</option>)}</select>
    <select value={status} aria-label={uiText('ui.Stock_status')} onChange={e=>{filter(e.target.value);move(1)}}><option value="">{uiText('ui.All_Status')}</option>{[...states,'Reorder Needed'].map(c=><option key={c} value={c}>{uiLabel(c)}</option>)}</select>
    <div>{[IconLayoutGrid,IconList].map((Icon,i)=><button key={i} aria-label={i?uiText('ui.List_view'):uiText('ui.Grid_view')} aria-pressed={list===!!i} onClick={()=>layout(!!i)}><Icon/></button>)}</div>
   </div>
   <div className={list?'ic-grid ic-list':'ic-grid'}>
    {matching.slice(offset,offset+6).map(p=><article key={p.sku}>
     <ProductArt line={p}/>
     <b title={uiLabel(p.name)}>{uiLabel(p.name)}</b>
     {list&&<small>{p.sku} · {uiLabel(p.category)}</small>}
     <strong>{stationCurrency.symbol} {(p.price/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})}<small className="ic-vat">{p.vat}</small></strong>
     <span data-stock={p.state}>{!p.state&&<IconCheck/>}{uiLabel(states[p.state])}</span>
     <small>{p.trackStock===false?'—':format(p.units)+(' '+uiLabel(p.units===1?'unit':'units'))}</small>
     <Menu position="bottom-end" shadow="md" withinPortal>
      <Menu.Target><button aria-label={uiLabel('Actions for')+' '+uiLabel(p.name)}><IconDotsVertical/></button></Menu.Target>
      <Menu.Dropdown><Menu.Label>{p.sku} · {uiLabel(p.category)}</Menu.Label>
       <Menu.Item leftSection={<IconSearch size={16}/>} onClick={()=>{reset();search(p.sku);layout(true)}}>{uiText('ui.Show_product_details')}</Menu.Item>
       {!offline&&<>
        {edit&&<Menu.Item leftSection={<IconPencil size={16}/>} onClick={()=>open('product',p.sku)}>{uiText('ui.Edit_product')}</Menu.Item>}
        {permitted('price')&&<Menu.Item leftSection={<IconTag size={16}/>} onClick={()=>open('price',p.sku)}>{uiText('ui.Change_price')}</Menu.Item>}
        {p.trackStock!==false&&permitted('adjust')&&<Menu.Item leftSection={<IconAdjustments size={16}/>} onClick={()=>open('adjust',p.sku)}>{uiText('ui.Adjust_stock')}</Menu.Item>}
        {p.trackStock!==false&&permitted('transfer')&&<Menu.Item leftSection={<IconArrowsExchange size={16}/>} onClick={()=>open('transfer',p.sku)}>{uiText('ui.Transfer_stock')}</Menu.Item>}
       </>}
      </Menu.Dropdown>
     </Menu>
    </article>)}
   </div>
   {!matching.length&&<div className="ic-empty">{loading?uiText('ui.Loading_products'):missing?uiText('ui.Waiting_for_station_data'):products.length?<button onClick={reset}>{uiText('ui.No_matches_Clear_filters')}</button>:edit?uiText('ui.Select_Add_Product_to_create_your_first_item'):uiText('ui.No_products_yet')}</div>}
   <div className="ic-pages"><span>{matching.length?uiLabel('Showing')+' '+(offset+1)+' – '+Math.min(offset+6,matching.length)+' '+uiText('shifts.attendantBalancing.of')+' '+format(matching.length)+' '+uiLabel('Products'):''}</span>
    <button aria-label={uiText('ui.Previous_page')} disabled={current===1} onClick={()=>move(current-1)}><IconChevronLeft/></button>
    {numbers.map((n,i)=><span key={n}>{n-numbers[i-1]>1?'… ':''}<button aria-current={current===n?'page':undefined} onClick={()=>move(n)}>{n}</button></span>)}
    <button aria-label={uiText('ui.Next_page')} disabled={current===pages} onClick={()=>move(current+1)}><IconChevronRight/></button>
   </div>
  </div>
  <div className="ic-foot">{device&&!demo&&<Link to={url('device')}>{uiText('ui.Previous_device_records')}</Link>}{!demo&&!offline&&<button onClick={retry}><IconRefresh/>{uiText('common.refresh')}</button>}</div>
 </div>
}
