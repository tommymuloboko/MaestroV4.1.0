import { uiText, useUiLanguage } from '@/lib/i18n';
import {useRef,useState,type FormEvent} from 'react'
import {Alert} from '@mantine/core'
import {IconBarcode,IconBox,IconCamera,IconCheck,IconChevronDown,IconPhoto,IconPlus,IconReceiptTax,IconUpload,IconX} from '@tabler/icons-react'
import type {StationRegion} from '@/config/stationDefaults'
import {initialPricing,priceSummary} from '../productPricing'
import {quantity,type Fields,type Book,type Product} from '../stockroom'
import './product-entry.css'

type Props={
 book:Book,product?:Product,region:StationRegion,permitted:(kind:string)=>boolean,
 save:(input:Fields)=>void,close:()=>void,busy:boolean,error:string
}

// Keep a small self-contained thumbnail. Original file paths and EXIF are never posted.
async function picture(file:File){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)
  throw Error('Choose a PNG, JPEG or WebP picture up to 12 MB.')
 const bitmap=await createImageBitmap(file)
 try{
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Cannot prepare this picture.')
  for(const size of [384,288,216,160,120]){
   const scale=Math.min(1,size/Math.max(bitmap.width,bitmap.height))
   canvas.width=Math.max(1,Math.round(bitmap.width*scale))
   canvas.height=Math.max(1,Math.round(bitmap.height*scale))
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
   const data=canvas.toDataURL('image/webp',.82)
   if(data.startsWith('data:image/webp;base64,')&&data.length<=32768)return data
  }
  throw Error('Try a smaller product picture.')
 }finally{bitmap.close()}
}
const options=(values:string[])=>values.map(v=><option key={v}>{v}</option>)
const moneyInput={type:'number',step:'0.01',min:'0.01',max:'9999999.99',inputMode:'decimal'} as const

export function ProductEntry({book,product:p,region,permitted,save,close,busy,error}:Props){
  useUiLanguage();
 const [pricing,setPricing]=useState(()=>initialPricing(p,region))
 const [newSupplier,setNewSupplier]=useState(false)
 const [supplier,setSupplier]=useState(p?.supplier??'')
 const [category,setCategory]=useState(p?.category??'')
 const [service,setService]=useState(!!p?.service)
 const [track,setTrack]=useState(p?.trackStock!==false)
 const [opening,setOpening]=useState('')
 const [image,setImage]=useState(p?.image??'')
 const [reading,read]=useState(false),[drag,highlight]=useState(false)
 const [warning,warn]=useState('')
 const upload=useRef<HTMLInputElement>(null)
 const name=useRef<HTMLInputElement>(null)
 const canPrice=!p||permitted('price')
 const canAdjust=permitted('adjust')
 const canCreateCategory=permitted('categories')
 const tracked=track&&!service
 const stock=tracked&&!p&&canAdjust?opening:''
 const currency=region.currency.symbol
 const format=(cents:number)=>currency+' '+(cents/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
 const allowVat=region.registered&&!p?.stationExempt
 const {net,vat,gross,markup,display,taxPercent}=priceSummary(pricing,{registered:allowVat,vatRate:region.vatRate})
 const taxed=allowVat&&pricing.vat
 const change=(changes:Partial<typeof pricing>)=>setPricing({...pricing,...changes})
 const choose=async(file?:File)=>{
  if(!file||reading||busy)return
  read(true);warn('')
  try{setImage(await picture(file))}
  catch(e){warn(e instanceof Error&&e.name==='Error'?e.message:'Cannot open that picture. Try a different file.')}
  finally{read(false)}
 }
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(reading||busy)return
  const values=Object.fromEntries(new FormData(e.currentTarget)) as Fields
  const price=gross/100
  if(!Number.isFinite(price)||price<=0||price>9999999.99)return warn('Enter a positive selling price.')
  const categoryName=category.trim()
  const existing=book.categories.find(c=>c.toLowerCase()===categoryName.toLowerCase())
  const tax=allowVat&&canPrice?taxPercent:String(p?.taxPercent??'')
  const priceChanged=p&&(p.price!==gross||String(p.taxPercent??'')!==tax||(p.price2??0)!==Math.round(Number(pricing.price2)*100))
  save({...values,sku:p?.sku??values.sku,editSku:p?.sku??'',category:existing??categoryName,newCategory:existing?'0':'1',
   newSupplier:newSupplier?'1':'0',supplier:newSupplier?values.supplier:supplier,
   price:price.toFixed(2),price2:pricing.price2,cost:pricing.cost,taxPercent:tax,updatePrice:priceChanged?'1':'0',
   trackStock:tracked?'1':'0',service:service?'1':'0',stock,min:tracked?values.min||'5':'0',image})
 }

 return <form className="pe-form" onSubmit={submit} onChange={()=>warn('')}>
  <fieldset disabled={busy} className="pe-layout">
   <div>
    <section>
     <h3><IconBarcode/>{uiText('ui.Item_details')}</h3>
     <div className="pe-grid">
      <label>{uiText('ui.Barcode_optional')}<input data-autofocus name="barcode" defaultValue={p?.barcode} maxLength={120} placeholder={uiText('ui.Scan_or_enter_barcode')} onKeyDown={e=>{
       if(e.key==='Enter'){e.preventDefault();name.current?.focus()}
      }}/></label>
      <label>{uiText('ui.Item_code_SKU')}<input name="sku" defaultValue={p?.sku} readOnly={!!p} maxLength={120} placeholder={uiText('ui.Automatic')}/></label>
      <label className="pe-wide">{uiText('ui.Product_name')}<input ref={name} name="name" defaultValue={p?.name} required maxLength={120} placeholder={uiText('ui.Enter_product_name')}/></label>
      <label>{uiText('debtors.discount.category')}{canCreateCategory?<><input list="pe-categories" value={category} onChange={e=>setCategory(e.target.value)} required maxLength={120} placeholder={uiText('ui.Select_or_type_a_new_category')}/><datalist id="pe-categories">{options(book.categories)}</datalist></>:
       <select required value={category} onChange={e=>setCategory(e.target.value)}><option value="">{uiText('debtors.discount.selectCategory')}</option>{options(book.categories)}</select>}</label>
      <div className="pe-field"><label htmlFor="pe-supplier">{uiText('ui.Supplier')}</label>
       <div className="pe-inline">
        {newSupplier?<input id="pe-supplier" required name="supplier" placeholder={uiText('ui.Supplier_name')} maxLength={120}/>:
         <select id="pe-supplier" value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">{uiText('debtors.settingsTab.none')}</option>{options(book.suppliers.filter(s=>s.active!==false||p?.supplier===s.name).map(s=>s.name))}</select>}
        {permitted('supplier')&&<button type="button" className="pe-link" onClick={()=>setNewSupplier(!newSupplier)}>{newSupplier?uiText('common.cancel'):<><IconPlus/>{' ' + uiText('settings.fuelPrice.newBadge')}</>}</button>}
       </div>
      </div>
      {newSupplier&&<><label>{uiText('ui.Contact_person')}<input name="contact" required maxLength={120}/></label><label>{uiText('ui.Supplier_phone')}<input type="tel" name="phone" required maxLength={120}/></label></>}
      <label>{uiText('ui.Brand')}<select name="brand" defaultValue={p?.brand}><option value="">{uiText('debtors.settingsTab.none')}</option>{options(book.brands)}</select></label>
      <label>{uiText('ui.Unit_of_measure')}<select name="unit" defaultValue={p?.unit??'Each'} required>{options(book.units)}</select></label>
     </div>
    </section>
    <section>
     <h3><IconReceiptTax/>{uiText('ui.Pricing_VAT') + ' '}<small>{region.currency.code}</small></h3>
     <div className="pe-grid">
      <label>{uiText('ui.Cost_price')}{currency})<input {...moneyInput} placeholder="0.00" required={Number(stock)>0} value={pricing.cost} onChange={e=>change({cost:e.target.value})}/></label>
      <label>{uiText('ui.Markup')}<input type="number" step=".01" min="-99.99" inputMode="decimal" placeholder="0.00" readOnly={!canPrice} value={markup}
       onChange={e=>change({markup:e.target.value,fromMarkup:true})}/></label>
      <div className="pe-field">
       <label htmlFor="pe-price">{uiText('ui.Selling_price')}{currency})</label>
       <div className="pe-inline">
        <input id="pe-price" {...moneyInput} required placeholder="0.00" readOnly={!canPrice} value={display} onChange={e=>change({price:e.target.value,fromMarkup:false})}/>
        <label className="pe-check"><input type="checkbox" checked={taxed&&pricing.inclusive} disabled={!canPrice||!taxed} onChange={e=>change({inclusive:e.target.checked})}/>{uiText('ui.Incl_VAT')}</label>
       </div>
      </div>
      <div className="pe-field">
       <label htmlFor="pe-tax">{uiText('ui.VAT_2')}</label>
       <div className="pe-inline">
        <input id="pe-tax" type="number" min=".01" max="100" step=".01" required disabled={!taxed||!canPrice} value={taxed?pricing.rate:'0'} onChange={e=>change({rate:e.target.value})}/>
        <label className="pe-check"><input type="checkbox" checked={taxed} disabled={!canPrice||!allowVat}
         onChange={e=>change({vat:e.target.checked,rate:String(region.vatRate)})}/>{uiText('ui.VAT_applies')}</label>
       </div>
      </div>
      <div className="pe-summary pe-wide" aria-live="polite">
       <span>{uiText('ui.Excl_VAT')}<strong>{format(net)}</strong></span>
       <span>{uiText('ui.VAT_amount')}<strong>{format(vat)}</strong></span>
       <span>{uiText('ui.Incl_VAT')}<strong>{format(gross)}</strong></span>
      </div>
      <label>{uiText('ui.2nd_selling_price_incl_VAT')}<input {...moneyInput} value={pricing.price2} placeholder={uiText('ui.Optional')} readOnly={!canPrice} onChange={e=>change({price2:e.target.value})}/></label>
      <p>{p?.stationExempt?uiText('ui.Station_rules_exempt_this_product_from_VAT'):!canPrice?uiText('ui.Price_changes_require_permission'):!region.registered?uiText('ui.Station_VAT_is_disabled'):!taxed?uiText('ui.No_VAT_on_this_item'):pricing.inclusive?uiText('ui.Selling_price_already_includes_VAT'):uiText('ui.VAT_is_added_to_the_selling_price')}</p>
     </div>
    </section>
   </div>
   <div>
    <section>
     <h3><IconCamera/>{uiText('ui.Product_picture')}</h3>
     <div className="pe-drop" data-drag={drag}
      onDragOver={e=>{e.preventDefault();highlight(true)}} onDragLeave={()=>highlight(false)}
      onDrop={e=>{e.preventDefault();highlight(false);void choose(e.dataTransfer.files[0])}}>
      {image?<img src={image} alt={uiText('ui.Product_preview')}/>:<IconPhoto/>}
      <div className="pe-inline">
       <button type="button" disabled={reading} onClick={()=>upload.current?.click()}><IconUpload/>{reading?uiText('ui.Preparing'):image?uiText('ui.Replace_picture'):uiText('ui.Upload_picture')}</button>
       {image&&<button type="button" disabled={reading} aria-label={uiText('ui.Remove_picture')} title={uiText('ui.Remove_picture')} onClick={()=>setImage('')}><IconX/></button>}
      </div>
      <input hidden ref={upload} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{void choose(e.target.files?.[0]);e.target.value=''}}/>
      <small>{uiText('ui.Or_drop_a_JPG_PNG_or_WebP_here')}</small>
     </div>
    </section>
    <section>
     <h3><IconBox/>{uiText('ui.Stock_settings')}</h3>
     <label className="pe-check"><input type="checkbox" checked={service} onChange={e=>{setService(e.target.checked);if(!e.target.checked)setTrack(true)}}/>{uiText('ui.This_is_a_service_no_stock')}</label>
     {!service&&<label className="pe-check"><input type="checkbox" checked={track} onChange={e=>setTrack(e.target.checked)}/>{uiText('ui.Track_stock')}</label>}
     {tracked&&<div className="pe-grid">
      <label>{p?uiText('ui.Shop_stock'):uiText('ui.Opening_stock')}<input type="number" max={9999999} min={0} step={1} readOnly={!!p||!canAdjust} value={p?quantity(book,p.sku,'Shop'):stock} placeholder="0" onChange={e=>setOpening(e.target.value)}/></label>
      <label>{uiText('ui.Reorder_level')}<input type="number" name="min" min={0} max={9999999} step={1} defaultValue={p?.min??5}/></label>
      {Number(stock)>0&&<><label className="pe-wide">{uiText('ui.Batch_optional')}<input name="batch" maxLength={120}/></label><label className="pe-wide">{uiText('ui.Expiry_optional')}<input name="expiry" type="date"/></label></>}
      <p className="pe-wide">{p?uiText('ui.Use_Adjust_stock_to_change_quantities'):!canAdjust?uiText('ui.Opening_stock_requires_adjustment_permission'):uiText('ui.Opening_units_go_into_Shop_at_the_unit_cost_above')}</p>
     </div>}
    </section>
    {!service&&<details>
     <summary>{uiText('ui.More_product_details') + ' '}<IconChevronDown/></summary>
     <div className="pe-grid">
      <label className="pe-wide">{uiText('ui.Condition')}<select name="condition" defaultValue={p?.condition??'NEW'}>{[['NEW','New'],['OPEN_BOX','Open-box'],['REFURBISHED','Refurbished'],['USED','Used'],['DEMO','Demo unit']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      <label className="pe-wide">{uiText('ui.Condition_note')}<input name="conditionNote" maxLength={120} defaultValue={p?.conditionNote}/></label>
      {(['warrantyMonths','mfrWarrantyMonths','supplierWarrantyMonths'] as const).map((key,i)=><label key={key} className="pe-wide">{['Shop','Manufacturer','Supplier'][i]}{' ' + uiText('ui.warranty_months')}<input name={key} type="number" min={0} max={9999} defaultValue={p?.[key]}/></label>)}
      <label className="pe-wide">{uiText('ui.Accessory_type')}<input name="accessoryKind" maxLength={120} list="pe-accessories" defaultValue={p?.accessoryKind}/></label>
      <datalist id="pe-accessories">{options(['Charger','Cable','Case or cover','Screen protector','Headphones or earbuds','Power bank','Memory or storage','Bag or sleeve','Replacement part','Other accessory'])}</datalist>
      <label className="pe-wide">{uiText('ui.Product_tags')}<input name="compatIs" maxLength={120} placeholder={uiText('ui.Model_connector')} defaultValue={p?.compatIs}/></label>
      <label className="pe-wide">{uiText('ui.Compatible_with')}<input name="compatFits" maxLength={120} placeholder={uiText('ui.Separate_tags_with_commas')} defaultValue={p?.compatFits}/></label>
     </div>
    </details>}
   </div>
  </fieldset>
  <footer>
   {(warning||error)&&<Alert color="red" role="alert">{warning||error}</Alert>}
   <button type="button" disabled={busy} onClick={close}>{uiText('common.cancel')}</button>
   <button className="pe-save" type="submit" disabled={busy||reading}><IconCheck/>{busy?uiText('ui.Saving'):p?uiText('ui.Save_changes'):uiText('ui.Save_product')}</button>
  </footer>
 </form>
}
