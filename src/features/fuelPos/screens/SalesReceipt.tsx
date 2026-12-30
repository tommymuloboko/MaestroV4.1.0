import { uiText } from '@/lib/i18n';
import { uiLabel, useUiLanguage } from '@/lib/i18n'
import {useRef,useState,type Ref} from 'react'
import {Modal} from '@mantine/core'
import {IconPrinter} from '@tabler/icons-react'

import {copyForPrint,logoSource,readDesign,type DocumentDesign} from '@/features/settings/documentDesign'
import {printHtml} from '@/lib/utils/print'
import {bars} from '../../shifts/model/thermal'
import {amount,gross,key,type Entry} from './register'
import styles from './receipt.css?inline'

type Props={bill:Entry,station:string,allowed:boolean,onClose:()=>void,warning:string}
import {initialRegion} from '@/config/stationDefaults'
import {vatLabel} from '../../inventory/vat'

function Row({label,value}:{label:string,value:string}){
 return <div className="sr-pair"><span>{label}</span><span>:</span><span dir="auto">{value}</span></div>
}

type PaperProps=Pick<Props,'bill'|'station'> & {ref?:Ref<HTMLElement>,design?:DocumentDesign}
export function ReceiptPaper({ref,bill,station,design=readDesign('receipt')}:PaperProps){
 const lang=useUiLanguage()
 const total=gross(bill.lines)-bill.discount
 const ticket=bill.action==='Ticket copy'
 const currency=bill.region?.currency??initialRegion.currency
 const kwacha=(value:number)=>currency.symbol+' '+amount(value)
 const vat=bill.vat
 const paid=bill.received??total
 const time=new Date(bill.time)
 const day=time.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
 const clock=time.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:true})
 const code=/^[ -~]+$/.test(bill.id)?bars(bill.id):null
 return <>
  <style>{styles}</style>
   <article lang={lang} dir={lang==='ar'?'rtl':'ltr'} className="sr-paper" ref={ref}>
    {design.showLogo&&<div className="sr-brand"><img src={logoSource(design)} alt=""/>{!design.logo&&<div>MAESTRO<small>{uiText('ui.FUEL_STATION')}</small></div>}</div>}
    <div>{uiText('ui.FUEL_POS_2') + ' '}{(bill.stationName||station).toUpperCase()}</div>
    {<>
     {bill.location&&<div>{bill.location}</div>}{bill.phone&&<div>{uiText('ui.Tel') + ' '}{bill.phone}</div>}</>}
    <div className="sr-heading">{ticket?uiText('ui.Paid_fuel_ticket_COPY'):uiText('ui.Sales_Receipt')}</div>
    <section>
     <Row label={ticket?uiText('ui.Ticket_No'):uiText('ui.Receipt_No')} value={bill.id}/>
     {bill.customer&&<>
       <Row label={uiText('ui.Customer')} value={bill.customer.name+' · '+bill.customer.id}/>
       {bill.customer.vehicle&&<Row label={uiText('debtors.drivers.colVehicle')} value={bill.customer.vehicle}/>}
       {bill.customer.driver&&<Row label={uiText('debtors.transactions.colDriver')} value={bill.customer.driver}/>}
       {!!bill.customer.points&&<Row label={uiText('ui.Points')} value={String(bill.customer.points)}/>}
       {!!bill.customer.reward&&<Row label={uiText('ui.Redeemed')} value={kwacha(bill.customer.reward)}/>}
     </>}
     <Row label={uiText('ui.Shift')} value={bill.shift}/>
     {!ticket&&<Row label={uiText('ui.Cashier')} value={bill.cashier}/>}
     <Row label={uiText('debtors.transactions.colDate')} value={day+', '+clock}/>
    </section>
    <table className="plain-table"><thead><tr><th>{uiText('ui.Item_Product')}</th><th>{uiText('ui.Qty')}</th><th>{uiText('ui.Unit_Price')}</th><th>{uiText('common.amount')}</th></tr></thead>
     <tbody>{bill.lines.map(l=><tr key={key(l)}>
      <td><bdi>{l.name}</bdi>{l.condition&&' ('+l.condition.replace('_',' ')+')'}{!l.shop&&' P'+l.pump}
       {!l.shop&&l.attendant?.trim()&&<div>- <bdi>{l.attendant.trim()}</bdi></div>}
      </td><td>{l.shop?l.qty:l.litres?.toFixed(2)+' L'}</td>
      <td>{l.shop?kwacha(l.price):l.litres?kwacha(l.unitPrice||Math.round(l.price/l.litres)):'—'}</td>
      <td>{kwacha(l.price*l.qty)}</td>
     </tr>)}</tbody>
    </table>
    <section>
     <div className="sr-sum">{uiText('debtors.tabDiscount')}<span>{kwacha(bill.discount)}</span></div>
     {bill.region?.registered===false?<div className="sr-sum">{uiText('ui.VAT')}<span>{uiText('ui.Not_charged')}</span></div>:vat?<><div className="sr-sum">{uiText('ui.Total_excl_VAT')}<span>{kwacha(total-vat.amount)}</span></div>
      {vat.taxable<total&&<div className="sr-sum">{uiText('ui.Non_taxed_sales')}<span>{kwacha(total-vat.taxable)}</span></div>}
      <div className="sr-sum">{vatLabel(vat,total).replace(/^VAT (included|not charged)/,uiLabel)}<span>{kwacha(vat.amount)}</span></div></>:<div className="sr-sum">{uiText('ui.VAT')}<span>{uiText('ui.Not_recorded')}</span></div>}
     <div className="sr-sum sr-total">{uiText('ui.TOTAL')}{currency.code})<span>{kwacha(total)}</span></div>
    </section>
    {!ticket&&<section>
     <Row label={uiText('common.paymentMethod')} value={uiLabel(bill.parts.length>1?'Split':(bill.customer&&bill.parts[0]?.method==='Account'?bill.customer.mode:bill.parts[0]?.method)||'—')}/>
     {bill.parts.length>1&&bill.parts.map((p,i)=><Row key={i} label={uiLabel(bill.customer&&p.method==='Account'?bill.customer.mode:p.method)} value={kwacha(p.value)}/>)}
     <Row label={uiText('pos.invoices.amountPaid')} value={kwacha(paid)}/>
     <Row label={uiText('receipt.change')} value={kwacha(paid-total)}/>
    </section>}
    <div className="sr-code" dir="ltr">
     {code&&<svg width={Math.min(63,code.width*.25)+'mm'} height="9mm" viewBox={'0 0 '+code.width+' 40'} preserveAspectRatio="none">
      {code.result.map(([x,w])=><rect key={x} x={x} width={w} height="40" fill="black"/>)}
     </svg>}
     {bill.id}
    </div>
    {design.receiptFooter&&<div className="sr-footer">{design.receiptFooter}</div>}
    <small>{uiText('ui.NOT_A_FISCAL_RECEIPT')}</small>
    <div><i>{uiText('ui.Powered_by_Maestro')}</i></div>
   </article>
 </>
}

export async function printReceipt(node:HTMLElement){
 const copy=await copyForPrint(node)
 const mm=Math.ceil(node.scrollHeight*25.4/96)+3
 await printHtml('<!doctype html><html lang="'+node.lang+'" dir="'+node.dir+'"><meta charset="utf-8"><style>'+styles+
   '@page{size:80mm '+mm+'mm;margin:0}body{margin:0;padding:0}</style>'+copy.outerHTML)
}

export function SalesReceipt({bill,station,allowed,onClose,warning}:Props){
  useUiLanguage();
 const sheet=useRef<HTMLElement>(null)
 const [busy,setBusy]=useState(false)
 const [failure,setFailure]=useState(false)
 const ticket=bill.action==='Ticket copy'
 async function print(){
   const node=sheet.current
   if(!node||!allowed||busy)return
   setBusy(true);setFailure(false)
   try{
     await printReceipt(node)
   }catch{setFailure(true)}finally{setBusy(false)}
 }
 return <Modal opened centered size={490} onClose={()=>{if(!busy)onClose()}} classNames={{content:'sr-dialog'}}
   title={<span className="sr-title"><IconPrinter/>{ticket?uiText('ui.Fuel_ticket_copy'):uiText('ui.Receipt')}{' ' + uiText('ui.80_mm')}</span>}>
  <div className="sr-preview">
   <ReceiptPaper ref={sheet} bill={bill} station={station}/>
  </div>
  {(warning||failure)&&<div role="alert">{failure?uiText('ui.Check_the_printer_and_retry'):warning}</div>}
  {bill.customer&&allowed&&<button type="button" disabled={busy} onClick={()=>{
    const body=sheet.current?.innerText
    if(body)window.location.href='mailto:?subject='+encodeURIComponent(uiText('ui.Sales_Receipt')+' '+bill.id)+'&body='+encodeURIComponent(body)
  }}>{uiText('ui.Open_email_draft')}</button>}
  <button className="sr-print" disabled={busy||!allowed} onClick={print}><IconPrinter/>{busy?uiText('ui.Printing'):ticket?uiText('ui.Print_ticket_copy'):uiText('ui.Print_Receipt')}</button>
 </Modal>
}
