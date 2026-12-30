import { uiText, useUiLanguage } from '@/lib/i18n';
import {isValidElement,useState,type ReactNode} from 'react'
import {Modal,Pagination} from '@mantine/core'
import {IconSearch,IconLayoutGrid,IconList,IconDotsVertical,IconTruckDelivery,IconBuildingWarehouse,IconFileInvoice,IconBox,IconArrowsExchange} from '@tabler/icons-react'
import {ProductArt} from '../ProductArt'
import type {Product} from '../stockroom'
import {titles} from '../pages'
import './records.css'

type Row=ReactNode[]
function text(value:ReactNode):string{
 if(isValidElement<{children?:ReactNode}>(value))return text(value.props.children)
 return String(value??'')
}
const facets:Record<string,string>={profit:'SKU',overview:'Status',supplier:'Category',expiry:'Location',movements:'Type',expected:'Supplier',price:'SKU',locations:'Location'}
export function Records({headers,rows,page,products,editSupplier}:{headers:string[],rows:Row[],page:string,products:Product[],editSupplier?:(name:string)=>void}){
  useUiLanguage();
 const [term,search]=useState(''),[choice,filter]=useState(''),[order,sort]=useState('')
 const [list,view]=useState(false),[number,move]=useState(1),[detail,show]=useState<Row>()
 const facet=Math.max(0,headers.indexOf(facets[page]??'Supplier / location'))
 const options=[...new Set(rows.map(row=>text(row[facet])).filter(Boolean))].sort()
 const filtered=rows.filter(row=>(!choice||text(row[facet])===choice)&&row.some(v=>text(v).toLowerCase().includes(term.trim().toLowerCase())))
 if(order)filtered.sort((a,b)=>(order==='az'?1:-1)*text(a[0]).localeCompare(text(b[0]),'en',{numeric:true}))
 const pages=Math.max(1,Math.ceil(filtered.length/6)),current=Math.min(number,pages),offset=(current-1)*6
 const visible=filtered.slice(offset,offset+6)
 const product=headers.indexOf('Product')
 const Icon=page==='locations'?IconBuildingWarehouse:page==='supplier'?IconTruckDelivery:page==='movements'?IconArrowsExchange:headers.length===2?IconBox:IconFileInvoice
 const summary:Record<string,number[]>={overview:[2,5,3],profit:[5,3,2],locations:[1],supplier:[10,2,3],price:[2,3],expiry:[4,6,0],expected:[4,5,1],movements:[4,1,0]}
 return <>
  <div className="ic-bar">
   <label><IconSearch/><input type="search" aria-label={uiText('ui.Search_records')} placeholder={'Search '+titles[page]?.toLowerCase()+'…'} value={term} onChange={e=>{search(e.target.value);move(1)}}/></label>
   <select aria-label={'Filter by '+headers[facet]} value={choice} onChange={e=>{filter(e.target.value);move(1)}}><option value="">{uiText('ui.All') + ' '}{headers[facet]}</option>{options.map(o=><option key={o}>{o}</option>)}</select>
   <select aria-label={uiText('ui.Sort_records')} value={order} onChange={e=>{sort(e.target.value);move(1)}}><option value="">{uiText('ui.Default_order')}</option><option value="az">{uiText('ui.Ascending')}</option><option value="za">{uiText('ui.Descending')}</option></select>
   <div>{[IconLayoutGrid,IconList].map((I,i)=><button key={i} aria-label={i?uiText('ui.List_view'):uiText('ui.Grid_view')} aria-pressed={list===!!i} onClick={()=>view(!!i)}><I/></button>)}</div>
  </div>
  {!visible.length?<div className="ic-empty">{rows.length?<button onClick={()=>{search('');filter('');move(1)}}>{uiText('ui.No_matches_Clear_filters')}</button>:page==='supplier'?uiText('ui.No_suppliers_added_yet'):uiText('ui.No_records_yet')}</div>:
   list?<div className="records-scroll"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{visible.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{page==='supplier'&&j===0?
    <button className="sp-name" onClick={()=>editSupplier?editSupplier(text(v)):show(row)}>{v}</button>:text(v)?v:'—'}</td>)}</tr>)}</tbody></table></div>:
   <div className="ic-grid records">{visible.map((row,i)=>{
    const title=text(row[product>=0?product:0])||text(row[0])
    const sku=headers.indexOf('SKU')
    const item=product<0?undefined:products.find(p=>sku>=0?p.sku===text(row[sku]):p.name===title)
    return <article key={i}>
     {product>=0?<ProductArt line={item??{name:title}}/>:<div className="record-icon"><Icon/></div>}
     <b title={title}>{title}</b>
     {(summary[page]??(headers.length===2?[1]:[5,6,0])).map((j,index)=><div className="record-line" key={j} title={headers[j]+' · '+text(row[j])}>
      <small>{headers[j]}</small> <b className={index===0?'record-main':''}>{text(row[j])?row[j]:'—'}</b>
     </div>)}
     <button aria-label={(editSupplier?'Edit supplier ':'Details for ')+title} onClick={()=>editSupplier?editSupplier(title):show(row)}><IconDotsVertical/></button>
    </article>
   })}</div>}
  <div className="ic-pages"><span>{filtered.length?'Showing '+(offset+1)+' – '+(offset+visible.length)+' of '+filtered.length+' records':''}</span>
   <Pagination color="pink" total={pages} value={current} onChange={move}/></div>
  <Modal opened={!!detail} onClose={()=>show(undefined)} title={titles[page]} centered radius="lg">
   {detail?.map((value,index)=><div className="record-detail" key={index}><span>{headers[index]}</span><b>{text(value)?value:'—'}</b></div>)}
  </Modal>
 </>
}
