import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react'
import {Alert,Modal,Switch} from '@mantine/core'
import {IconBarcode,IconBox,IconBuildingBank,IconBuildingStore,IconCalendar,IconCheck,IconChevronDown,
 IconFileInvoice,IconGasStation,IconId,IconMail,IconMapPin,IconPhone,IconUser,IconUsers} from '@tabler/icons-react'
import {supplierCategories,type Fields,type Supplier} from '../stockroom'
import './supplier.css'

type Props={
 supplier?:Supplier,busy:boolean,error:string,close:()=>void,save:(fields:Fields)=>Promise<void>
}
const banks=['Absa','Atlas Mara','FNB Zambia','Indo Zambia Bank','Stanbic','Zanaco']
const terms=['Cash on delivery','7 Days','14 Days','15 Days','30 Days','45 Days','60 Days','90 Days']
const options=(items:string[])=>items.map(s=><option key={s} value={s}>{s}</option>)

export function SupplierDialog({supplier,busy,error,close,save}:Props){
  useUiLanguage();
 const [active,setActive]=useState(supplier?.active!==false)
 const field=(key:keyof Omit<Supplier,'active'>,label:string,placeholder:string,Icon:typeof IconUser,required=false)=>
  <label>{label}{required&&<em> *</em>}
   <span className="sp-control"><Icon size={19}/>
    <input name={key} defaultValue={supplier?.[key]} maxLength={120} placeholder={placeholder} required={required}
     type={key==='email'?'email':key==='phone'?'tel':'text'} readOnly={key==='name'&&!!supplier}
     list={key==='bank'?'sp-banks':undefined} data-autofocus={key==='name'&&!supplier||undefined}/>
   </span>
  </label>
 return <Modal opened centered size="var(--supplier-width,710px)" padding={0} radius={20} yOffset={8} closeOnClickOutside={false} overlayProps={{backgroundOpacity:0.12}}
  onClose={()=>{if(!busy)close()}} classNames={{content:'sp-modal',header:'sp-header',title:'sp-title',close:'sp-close'}}
  title={<><IconBox size={58} stroke={1.8}/><span>{supplier?uiText('ui.Edit_Supplier'):uiText('ui.Add_Supplier')}
   <small>{supplier?uiText('ui.Update_contact_tax_and_account_details'):uiText('ui.Register_a_new_supplier_with_contact_tax_and_account_details')}</small></span></>}>
  <form className="sp-form supplier-form" onSubmit={e=>{
   e.preventDefault()
   const fields=Object.fromEntries(new FormData(e.currentTarget)) as Fields
   void save({...fields,active:active?'1':'0',original:supplier?.name??''})
  }}>
   <fieldset disabled={busy}>
    <section>
     <h3><IconBox/>{uiText('ui.Basic_Information')}</h3>
     <div className="sp-fields sp-basic">
      {field('name','Supplier Name','Enter supplier name',IconBuildingStore,true)}
      {field('code','Supplier Code','e.g. SUP-001',IconBarcode)}
      <label>{uiText('ui.Supplier_Category')}<em> *</em><span className="sp-control"><IconGasStation size={19}/>
       <select name="category" required defaultValue={supplier?supplier.category||'Other':'Fuel Supplier'}>{options(supplierCategories)}</select>
       <IconChevronDown size={17}/></span></label>
      <div>{uiText('settings.attendantsPanel.colStatus')}<Switch className="sp-switch" color="green" size="md" label={active?uiText('settings.attendantsPanel.tagActive'):uiText('common.inactive')}
       aria-label={uiText('ui.Supplier_active')} checked={active} onChange={e=>setActive(e.currentTarget.checked)}/></div>
     </div>
    </section>
    <section>
     <h3><IconUsers/>{uiText('ui.Contact_Information')}</h3>
     <div className="sp-fields">
      {field('contact','Contact Person','Enter contact person',IconUser,true)}
      {field('phone','Phone','Enter phone number',IconPhone,true)}
      {field('email','Email','Enter email address',IconMail)}
      {field('address','Address','Enter physical address',IconMapPin)}
     </div>
    </section>
    <section>
     <h3><IconFileInvoice/>{uiText('ui.Financial_Tax_Details')}</h3>
     <div className="sp-fields">
      {field('tpin','Tax / TPIN','Enter TPIN or tax number',IconId)}
      <label>{uiText('ui.Payment_Terms')}<span className="sp-control"><IconCalendar size={19}/>
       <select name="terms" defaultValue={supplier?.terms||''}><option value="">{uiText('ui.e_g_30_Days')}</option>{options(terms)}</select>
       <IconChevronDown size={17}/></span></label>
     </div>
     <h4>{uiText('ui.Bank_Details_Optional')}</h4>
     <div className="sp-fields sp-bank">
      {field('bank','Bank Name','Select bank',IconBuildingBank)}
      <datalist id="sp-banks">{options(banks)}</datalist>
      {field('accountNumber','Account Number','Enter account number',IconBarcode)}
      {field('accountName','Account Name','Enter account name',IconUser)}
     </div>
    </section>
   </fieldset>
   <footer>
    {error&&<Alert color="red" role="alert">{error}</Alert>}
    <button type="button" disabled={busy} onClick={close}>{uiText('common.cancel')}</button>
    <button type="submit" disabled={busy}><IconCheck/>{busy?uiText('ui.Saving'):supplier?uiText('settings.attendantsPanel.saveBtn'):uiText('ui.Save_Supplier')}</button>
   </footer>
  </form>
 </Modal>
}
