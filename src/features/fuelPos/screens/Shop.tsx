import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {ProductArt} from '../../inventory/ProductArt'
import {useState} from 'react'
import {IconShoppingCart,IconSearch,IconLayoutGrid,IconCar,IconDots,IconBottle,IconCookie,IconSettings,IconDroplet,IconCheck,IconPlus,IconMinus} from '@tabler/icons-react'
import {amount,available,key,type Line} from './register'
import './shop.css'

const groups=['Lubricants','Accessories','Beverages','Snacks','Auto Care','Other']
const icons=[IconDroplet,IconSettings,IconBottle,IconCookie,IconCar,IconDots]
function category(l:Line){
 if(l.category?.trim())return l.category.trim()
 if(/oil|fluid|grease/i.test(l.name))return groups[0]
 if(/wiper|freshener|charger/i.test(l.name))return groups[1]
 if(/water|soda|juice/i.test(l.name))return groups[2]
 if(/coolant|cleaner|shampoo/i.test(l.name))return groups[4]
 return 'Other'
}

type Props={stock:Line[],cart:Line[],active:boolean,add:(l:Line)=>void,minus:(l:Line)=>void,emptyMessage:string}
export function Shop({stock,cart,active,add,minus,emptyMessage}:Props){
  useUiLanguage();
 const [query,search]=useState(''),[group,filter]=useState(''),[order,sort]=useState('')
 const categories=['',...new Set([...groups,...stock.map(category)])].filter(g=>!g||stock.some(l=>category(l)===g))
 const term=query.trim().toLowerCase()
 const visible=stock.filter(l=>(!group||category(l)===group)&&[l.name,uiLabel(l.name),l.barcode,l.id].some(v=>v?.toLowerCase().includes(term)))
 if(order)visible.sort((a,b)=>order==='low'?a.price-b.price:order==='high'?b.price-a.price:(order==='az'?1:-1)*uiLabel(a.name).localeCompare(uiLabel(b.name)))
 const qty=(l:Line)=>cart.find(x=>key(x)===key(l))?.qty||0
 return <section className="shop">
  <h2><IconShoppingCart/>{uiText('ui.Shop_Items')}</h2>
  <div className="shop-search">
   <label><IconSearch/><input type="search" aria-label={uiText('ui.Find_shop_items')} placeholder={uiText('ui.Search_item_by_name_or_barcode')} value={query} onChange={e=>search(e.target.value)}
    onKeyDown={e=>{
     if(e.key!=='Enter'||!active||!term||e.repeat)return
     const matches=visible.filter(l=>[l.id,l.barcode].some(code=>code?.toLowerCase()===term))
     if(matches.length===1&&qty(matches[0])<available(matches[0])){add(matches[0]);search('')}
    }}/></label>
   <select aria-label={uiText('debtors.discount.category')} value={group} onChange={e=>filter(e.target.value)}>{categories.map(c=><option key={c} value={c}>{c?uiLabel(c):uiText('ui.All_Items')}</option>)}</select>
   <select aria-label={uiText('ui.Sort_items')} value={order} onChange={e=>sort(e.target.value)}><option value="">{uiText('ui.Featured')}</option><option value="az">A–Z</option><option value="za">Z–A</option><option value="low">{uiText('ui.Price')}</option><option value="high">{uiText('ui.Price_2')}</option></select>
  </div>
  <aside>{categories.map(c=>{
   const I=c?icons[groups.indexOf(c)]||IconDots:IconLayoutGrid
   return <button key={c} aria-pressed={c===group} onClick={()=>filter(c)}><I/>{c?uiLabel(c):uiText('ui.All_Items')} ({stock.filter(l=>!c||category(l)===c).length})</button>
  })}</aside>
  <div className="shop-items" key={group+':'+term+':'+order}>
   {visible.map(l=>{
    const count=qty(l),units=available(l),disabled=!active||count>=units
    return <div className="shop-card" data-picked={!!count} key={l.id}>
     <button className="shop-product" title={uiLabel(l.name)} disabled={disabled} onClick={()=>add(l)}>
      <ProductArt line={l}/><b>{uiLabel(l.name)}</b><strong>{stationCurrency.symbol} {amount(l.price)}</strong>
      <small data-empty={!units}>{l.trackStock===false?(l.service?uiText('ui.Service'):uiText('ui.Available')):units?<><IconCheck/>{uiText('ui.In_stock')}{units})</>:uiText('ui.Sold_out')}</small>
     </button>
     <div><button disabled={!count||!active} aria-label={uiLabel('Decrease')+' '+uiLabel(l.name)} onClick={()=>minus(l)}><IconMinus/></button>
      <b>{count}</b><button disabled={disabled} aria-label={uiLabel('Increase')+' '+uiLabel(l.name)} onClick={()=>add(l)}><IconPlus/></button>
     </div>
    </div>
   })}
   {!visible.length&&<p role="status">{stock.length?uiText('ui.No_matching_products'):emptyMessage}</p>}
  </div>
 </section>
}
