import { uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import {CashierPumpPanel} from './CashierPumpPanel'
import {cashierPumps,controllerStatus} from './cashierPumps'
import {usePhaseResolver} from '@/features/pumps/components/useNozzlePhase'
import {useState,useEffect,useRef} from 'react'
import {useNavigate} from 'react-router-dom'
import {CustomerPicker} from '../../customers/CustomerPicker'
import {useCustomers} from '../../customers/CustomerForm'
import {account,quote,type PickCustomer} from '../../customers/model'
import {useQuery} from '@tanstack/react-query'
import {Button,Modal,Text} from '@mantine/core'
import BackofficeHeader from '@/layouts/HeaderBar'
import {IconBuilding,IconMinus,IconArrowLeft,IconCoins,IconCalendar,IconGasStation,IconShoppingCart,IconUser,IconTrash,IconGridDots,IconList,IconCreditCard,IconCash,IconDeviceMobile,IconShieldCheck,IconUsers,IconStack,IconCircleCheck,IconPrinter,IconCalendarCheck,IconLock,IconLogout,IconArrowDown,IconArrowUp,IconFlask,IconBan,IconHistory,IconPlayerPause,IconFileText,IconBolt,IconWifi,IconServer,IconPencil,IconBuildingStore} from '@tabler/icons-react'
import {useShiftLabels} from '@/features/shifts/model/useShiftLabels'
import {env} from '@/config/env'
import {queryClient} from '@/lib/query/queryClient'
import {EndShift} from '@/features/shifts/components/Handover'
import '@/features/shifts/components/end-shift.css'
import {useAccess} from '@/features/access/useAccess'
import {limitDecision,posAction} from '@/features/access/policy'
import {record} from '@/features/access/activity'
import {useAuth} from '@/hooks/useAuth'
import {useStationConfig} from '@/hooks/useStationConfig'
import {deviceKey,deviceShopItems} from '@/features/inventory/stockroomData'
import {useMonitoredPumps} from '@/features/pumps/api/useMonitoredPumps'
import {useNozzles} from '@/features/security/nozzleContext'
import {getStoredStationId} from '@/lib/storage/secureStore'
import {CashCounter,type Counts} from './CashCounter'
import {SalesReceipt} from './SalesReceipt'

import {trackCart,cartVat,available,register,commit,amount,gross,key,cents,cashActions,heldSales,type Entry,type Line,type Part} from './register'
import {vatLabel as describeVat} from '../../inventory/vat'
import lion from '@/assets/logo/station-lion.png'
import {UnpaidFuel,UnpaidPanel,TicketDetails} from './UnpaidFuel'
import {PumpTickets} from './PumpTickets'
import './cashier.css'
import {Shop} from './Shop'

const actions=[
 ['Quick Clear',IconBolt],['By Attendant',IconUser],['Void Item',IconTrash],['Back Office',IconBuilding],
 ['Hold Sale',IconPlayerPause],['Recall Sale',IconHistory],['Reprint',IconPrinter],['Pump Testing',IconFlask],
 ['Pay In',IconArrowDown],['Pay Out',IconArrowUp],['Safe Drop',IconCash],['No Sale',IconBan],
 ['X-Read',IconFileText],['Z-Read',IconFileText],['Lock POS',IconLock],['End Shift',IconLogout]
] as const
const payments=[['Cash',IconCash],['Mobile Money',IconDeviceMobile],['Card',IconCreditCard],['MaestroPay',IconShieldCheck],['Account',IconUsers],['Split',IconStack]] as const
const labels={Cash:'Cash','Mobile Money':'Mobile Money',Card:'Visa / Card',MaestroPay:'Maestro OTP',Account:'Account',Split:'Split Payment'}
const number=(n:number)=>String(n).padStart(2,'0')
const date=(s:string|Date)=>new Date(s).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
function useRegister(){
 const {user,logout}=useAuth(),{can,allows,session}=useAccess()
 const {stationName,regional}=useStationConfig()
 const nav=useNavigate(),{live,pumps}=useMonitoredPumps()
 const label=useShiftLabels()
 const station=user?.stationId||getStoredStationId()||''
 const legacy=!!session.data?.legacy&&can('pos.sell')
 const scope=JSON.stringify([env.apiUrl,user?.companyId,station])
 const registerKey=['cashier',env.apiUrl,station,user?.companyId,user?.id,legacy]
 const inventoryKey=deviceKey(env.apiUrl,user?.companyId,station)
 const q=useQuery({queryKey:registerKey,queryFn:()=>register(station,scope,legacy,()=>deviceShopItems(inventoryKey,new Date().toISOString())),
  refetchInterval:query=>query.state.data?.readonlyMode?30000:7000,retry:false,enabled:!!station})
 return {q,registerKey,legacy,conditions:session.data?.conditions??{},station,can,allows,logout,cashier:user?.name||'Cashier',
   stationName,regional,nav,live,pumps,label}
}
export function PosTerminalScreen(){
 const registerState=useRegister()
 const {q,registerKey}=registerState
 // Keep a cart and its confirmation dialogs bound to one shift and one data source.
 return <Cashier key={JSON.stringify([registerKey,q.data?.shift?.id,q.data?.device])} {...registerState}/>
}
type Register=ReturnType<typeof useRegister>
type Training={
 data:Awaited<ReturnType<typeof register>>,pumps:Register['pumps'],cashier:string,
 navigate:(path:string)=>void,save:(entry:Entry)=>Entry
}
export function TrainingCashier({data,pumps,cashier,navigate,save}:Training){
 return <Cashier training={save} q={{data,refetch:()=>{},isError:false,isLoading:false,isFetching:false,error:null}}
   station="training" stationName="Demo Station" legacy={false} cashier={cashier} conditions={{}}
   can={()=>true} allows={()=>true} logout={()=>navigate('/dashboard')} nav={navigate} label={id=>id}
   regional={{region:data.region!}} pumps={pumps} live={{isLoading:false,isError:false}}/>
}
type CashierProps=Omit<Register,'q'|'registerKey'|'regional'|'nav'|'live'|'logout'> & {
 q:Pick<Register['q'],'data'|'isLoading'|'isError'|'isFetching'|'error'> & {refetch:()=>unknown},
 regional:Pick<Register['regional'],'region'>,live:Pick<Register['live'],'isError'|'isLoading'>,
 nav:(path:string)=>void,logout:()=>void
} & ({training:Training['save'],registerKey?:never}|{training?:never,registerKey:Register['registerKey']})
function Cashier({q,registerKey,legacy,conditions,station,can,allows,logout,cashier,training,
 stationName,regional,nav,live,pumps,label}:CashierProps){
  useUiLanguage();
 const monitor=useNozzles()
 const [shopping,setShopping]=useState(false)
 const practice=!!training
 const region=q.data?.region??regional.region
 const money=(n:number)=>region.currency.symbol+' '+amount(n)
 const {shift,unpaid=[],stock=[],events=[],device}=q.data||{}
 const [cart,setCart]=useState<Line[]>([]),[discount,setDiscount]=useState(0),[filter,filterBy]=useState('All')
 const [dialog,show]=useState(''),[busy,setBusy]=useState(false),[error,warn]=useState(''),[value,enter]=useState(''),[reason,note]=useState('')
 const [counts,setCounts]=useState<Counts>({})
 const [otherCash,setOtherCash]=useState('')
 const received=Object.entries(counts).reduce((n,[face,qty])=>n+Number(face)*qty,cents(otherCash))
 const [payment,choose]=useState<typeof payments[number][0]>('Cash'),[fields,setFields]=useState<Record<string,string>>({})
 const PaymentIcon=payments.find(([method])=>method===payment)?.[1]??IconCreditCard
 const [selected,select]=useState<Line>(),[bill,view]=useState<Entry>(),[now,tick]=useState(new Date())

 const [requestId,newId]=useState('')
 const [message,notify]=useState('')
 // Preserve the cart, but never reinterpret tender or discount entered in another currency.
 const regionalKey=JSON.stringify([region.currency.code,region.registered,region.vatRate,region.taxFuel])
 const [previousRegion,rememberRegion]=useState(regionalKey)
 if(previousRegion!==regionalKey){
   rememberRegion(regionalKey)
   setDiscount(0)
   setCounts({})
   setOtherCash('')
   setFields({})
   enter('')
   if(dialog!=='Receipt')show('')
   if(cart.length)notify('Country or VAT changed. Check prices and confirm payment again.')
 }
 useEffect(()=>{const timer=setInterval(()=>tick(new Date()),15000);return()=>clearInterval(timer)},[])
 useEffect(()=>{if(message){const id=setTimeout(()=>notify(''),4000);return()=>clearTimeout(id)}},[message])
 const [customer,pickCustomer]=useState<PickCustomer>(),[picker,showPicker]=useState(false)
 const customers=useCustomers(!practice&&!device)
 const customerBook=customers.isError?undefined:customers.data
 const profile=customerBook?.people.find(x=>x.id===customer?.id)
 let priced:ReturnType<typeof quote>|undefined,pricingError=''
 if(customer){
   try{
     if(!profile||!customerBook)throw Error('Reconnect to Customers or choose Walk-in Customer.')
     if(cart.length)priced=quote(customerBook,customer,cart)
   }catch(e){pricingError=String(e)}
 }
 const savings=priced?priced.saving+priced.reward:discount
 const total=gross(cart)-savings
 const vat=cartVat(priced?.items??cart,savings,region,q.data?.noVat)
 const vatLabel=describeVat(vat,total,!!device).replace(/^(Est\. )?VAT (included|not charged)/,uiLabel)
 const offloading=q.data?.offloading
 const ready=!!shift&&!q.isError&&!offloading&&can('pos.sell')
 const checkout=ready&&!q.data?.readonlyMode
 const checkoutMessage=offloading?'Sales paused for delivery '+offloading+'. Wait for closing dips and reconciliation.':q.isError?(q.error?.message||'Check the station connection and retry.'):
  !can('pos.sell')?'Cashier access is required.':!shift?'Open a station shift to take payments.':
  q.data?.checkoutMissing?'The station returned 404 for checkout. Update the station API, then retry.':
  'This register is read-only. Check the station service.'
 const active=checkout||(ready&&legacy&&!!device)
 const shopMessage=q.isError?'Shop items unavailable. Check the station connection.':q.isLoading?'Loading shop items…':
  !shift?'Open a shift to load shop items.':q.data?.shopError??(device?'No products on this device. Add products in Shop Inventory.':
   q.data?.readonlyMode?'Connect to station checkout to load shop items.':'No station products configured.')
 const resolvePhase=usePhaseResolver()
 const feedLost=!!monitor?.feedLost
 const cards=cashierPumps(pumps,unpaid,q.data?.paid??[],live.isError&&!monitor?.rows.length,resolvePhase,monitor?.mode==='station'?monitor.rows:undefined)
 const online=cards.some(c=>!['Offline','Unknown','Error'].includes(c.phase))
 const held=heldSales(events)
 const closeReason=cart.length?'Complete or clear the current cart first.':held.length?'Use Recall Sale to complete or void all held sales first.':''
 useEffect(()=>{
   if(!closeReason&&!busy)return
   function preventClose(event:BeforeUnloadEvent){
     event.preventDefault()
     event.returnValue=false
     notify(closeReason||'Wait for the current operation to finish.')
   }
   window.addEventListener('beforeunload',preventClose)
   return ()=>window.removeEventListener('beforeunload',preventClose)
 },[closeReason,busy])
 const shiftId=shift?.id,hasItems=cart.length>0
 const releaseCart=useRef<(()=>Promise<void>)|null>(null)
 useEffect(()=>{
   if(practice||!shiftId||!hasItems||device)return
   const refresh=()=>void trackCart(shiftId,true).catch(()=>notify('Cart status could not sync. Check the station connection.'))
   refresh()
   const timer=setInterval(refresh,30000)
   const release=()=>{
     releaseCart.current=null
     clearInterval(timer)
     return trackCart(shiftId,false).catch(()=>notify('Cart status could not sync. Retry End Shift in two minutes.'))
   }
   releaseCart.current=release
   return ()=>{if(releaseCart.current===release)void release()}
 },[shiftId,hasItems,device,practice])
 const sales=events.filter(e=>e.action==='Sale')
 const drop=events.reduce((n,e)=>n+(e.action==='Safe Drop'?e.value:0),0)
 const cash=cashActions.includes(dialog)
 function open(name:string){setCounts({});setOtherCash('');notify('');newId('P'+crypto.randomUUID().replaceAll('-','').slice(0,16).toUpperCase());warn('');enter('');note('');setFields({});show(name)}
 function clear(){pickCustomer(undefined);setCart([]);setDiscount(0);open('')}
 function decrease(l:Line){
   const item=cart.find(x=>key(x)===key(l))
   if(!item)return
   if(item.qty===1){
     if(!can('pos.void')){notify('Removing the last unit requires void permission.');return}
     select(item);open('Void Item');return
   }
   setCart(cart.map(x=>x===item?{...item,qty:item.qty-1}:x))
   setDiscount(0)
 }
 function add(l:Line){
   const old=cart.find(x=>key(x)===key(l))
   if(old&&(!l.shop||old.qty>=available(l)))return
   setCart(old?cart.map(x=>x===old?{...x,qty:x.qty+1}:x):[...cart,{...l,image:undefined,qty:1}])
 }
 const parts:Part[]=payments.flatMap(([method])=>{
   if(method==='Split'||(payment!=='Split'&&payment!==method))return []
   const v=payment==='Split'?cents(fields[method]||''):total
   return v?[{method,value:v,ref:method==='Cash'?'':customer&&method==='Account'?requestId:fields[method+'Ref']?.trim()||''}]:[]
 })
 const remaining=total-parts.reduce((n,p)=>n+p.value,0)
 async function save(action:string,h?:Entry){
   if(busy)return
   if(!active||!shift||!permitted(dialog)||(posAction[action]&&!can(posAction[action]))||
     (action==='Sale'&&discount&&!can('pos.discount')))return warn('Check the active shift, station connection and your permissions.')
   if(action==='Hold'&&customer)return warn('Switch to Walk-in Customer before holding this sale. Select the customer again after recall.')
   if(action==='Sale'&&customer&&(device||pricingError))return warn(pricingError||'Registered sales require online checkout.')
   if(action==='Sale'&&parts.some(p=>p.method==='Account')&&customers.data&&!customer)return warn('Select a credit or prepaid customer first.')
   if(action==='Sale'&&!checkout)return warn('Payment requires the station cashier service.')
   const limit=action==='Sale'&&limitDecision(conditions,'maxDiscountPct',discount,gross(cart.filter(line=>line.shop)))
   if(limit&&(limit==='DENY'||legacy)){
     if(!training)record('POS · Discount','Shop discount limit','denied')
     return warn('This discount exceeds your limit. Reduce it or ask an authorised manager to complete the sale.')
   }
   if(['Sale','Hold'].includes(action)&&(!cart.length||total<=0||cart.some(l=>!(l.shop?stock:unpaid).some(x=>key(x)===key(l)&&x.price===l.price&&(!l.shop||(x.taxPercent===l.taxPercent&&l.qty<=available(x)))))))return warn('Check stock, prices, VAT and unpaid tickets. Remove and re-add changed items.')
   if(action==='Sale'&&payment==='Split'&&(parts.length<2||payments.some(([method])=>fields[method]&&!cents(fields[method]))))return warn('Enter at least two positive split amounts.')
   if(action==='Sale'&&(remaining||parts.some(p=>p.method!=='Cash'&&!p.ref)))return warn('Enter confirmed payment references and match the total.')
   if(action==='Sale'&&payment==='Cash'&&received<total)return warn('Cash received is below the total.')
   if((cash||action==='No Sale'||action==='Void')&&(!reason.trim()||(cash&&!cents(value))))return warn('Complete the amount and reason where applicable.')
   setBusy(true);warn('')
   try{
     const sale=action==='Sale'||action==='Hold'
     const entry:Entry={selection:action==='Sale'?customer:undefined,id:requestId,region,...(action==='Sale'&&payment==='Cash'?{received,counts,otherCash:cents(otherCash),notes:reason.trim()}:{}),shift:shift.id,time:new Date().toISOString(),cashier,action,lines:sale?cart:[],discount:sale?discount:0,parts:action==='Sale'?parts:[],reason:action==='Void'?(selected?.name||'Cart')+' '+reason:reason,value:cash?cents(value):0,held:h?.id}
     const {e,warning}=training?{e:training(entry),warning:action==='Sale'?'Training receipt · No funds collected':''}:await commit(entry,station,device)
     if(!training)record('POS · '+action,e.id,device?'saved on device':'completed')
     if(action==='Hold'&&dialog==='Log out'){
       // Release the station cart using the current cashier's credentials before clearing the session.
       await releaseCart.current?.()
       logout()
       return
     }
     if(action==='Sale'&&customer)void customers.refetch()
     if(sale)clear()
     if(action==='Hold'&&dialog==='Back Office'){
       void q.refetch()
       nav('/dashboard')
       return
     }
     if(action==='Sale'){
       const settled=new Set(e.lines.filter(l=>!l.shop).map(key))
       if(!training)queryClient.setQueryData<Awaited<ReturnType<typeof register>>>(registerKey,previous=>{
         if(!previous||previous.shift?.id!==e.shift)return previous
         const moved=previous.unpaid.filter(l=>settled.has(key(l)))
         return {...previous,unpaid:previous.unpaid.filter(l=>!settled.has(key(l))),
           paid:[...moved.map(l=>({...l,paid:true})),...(previous.paid||[])]}
       })
       choose('Cash');view(e);open('Receipt')
     }
     else if(h){setCart(h.lines);setDiscount(h.discount);open('')}
     else if(action==='Void'){
       const next=selected?cart.filter(x=>x!==selected):[]
       setCart(next);setDiscount(0);open('')
     }else if(!sale)open('')
     if(action!=='Sale')notify(warning||action+(device?' saved on this device · ':' saved · ')+e.id)
     else if(warning)warn(warning)
     await q.refetch()
     if(!training)void queryClient.invalidateQueries({predicate:x=>x.queryKey[0]!=='cashier'})
   }catch(err){warn(err instanceof Error?err.message:'Unable to save. Check station connection.')}
   finally{setBusy(false)}
 }
 function backOffice(){
   if(cart.length)open('Back Office')
   else nav('/dashboard')
 }
 function requestLogout(){
   if(busy)return
   if(cart.length)open('Log out')
   else logout()
 }
 async function minimize(){
   try{await window.electronAPI!.minimize()}
   catch{notify('Could not minimize the window.')}
 }
 function run(name:string){
   if(!permitted(name)){if(!training)record('POS · '+name,'Cashier POS','denied');return notify('Your role does not allow '+name+'.')}
   if(name==='Back Office')return backOffice()
   if(routes[name]||name==='Lock POS'||name==='By Attendant'||name==='Reprint')return open(name)
   if(!ready){
     void q.refetch()
     return notify(q.isError?'Checking the station connection. Please try again.':q.isLoading?'Loading the register…':'Open a station shift first.')
   }
   if(name==='End Shift'){
     if(closeReason)return notify(closeReason)
     if(training&&unpaid.length)return notify('Settle all unpaid fuel transactions before ending the shift. Outstanding tickets: '+unpaid.length)
     if(training)return nav('/reports/z-read')
     return open(name)
   }
   if(!active&&name!=='Quick Clear')return notify('Reconnect the station cashier service to use '+name+'.')
   if(cart.length&&['Recall Sale','Quick Clear','No Sale'].includes(name))return notify('Hold or clear the current cart first.')
   if(name==='Void Item')select(undefined)
   open(name)
 }
 function ticket(l:Line,quick=false){
   const added=cart.some(x=>key(l)===key(x))
   const inspect=added||!active
   return <button className="cp-ticket" key={key(l)} disabled={busy} data-added={added}
     title={inspect?uiText('ui.View_ticket'):device?uiText('ui.Add_to_draft'):uiText('ui.Add_to_cart')}
     onClick={()=>{
       if(inspect){select(l);open('Fuel ticket');return}
       add(l)
       if(quick)open('Complete Payment')
     }}>
     <IconGasStation/><span><b>{uiText('common.pump') + ' '}{number(l.pump!)} · {uiLabel(l.name)}</b><br/>{l.attendant} · {l.litres?.toFixed(2)} L · #{l.ticket}</span>
     <strong>{added?uiText('ui.In_cart'):money(l.price)}</strong>{inspect?<IconList/>:<IconShoppingCart/>}
   </button>
 }
 const routes:Record<string,string>={'X-Read':'/reports/x-read','Z-Read':'/reports/z-read','Pump Testing':'/reports/pump-tests'}
 const pumpCard=cards.find(c=>'Pump '+number(c.n)===dialog)
 const inspected=dialog==='Fuel ticket'&&selected?unpaid.find(l=>key(l)===key(selected)):undefined
 function permitted(name:string){
   if(name==='Lock POS')return true
   if(name==='Back Office')return allows('/dashboard')
   if(routes[name])return allows(routes[name])
   if(name==='End Shift')return can('shifts.close')
   if(name==='Reprint')return can('pos.reprint')
   if(name==='Void Item')return can('pos.void')
   if(name==='Hold Sale')return can('pos.hold')
   if(name==='Recall Sale')return can('pos.recall')
   if(posAction[name])return can(posAction[name])
   return can('pos.sell')
 }
 const controller=controllerStatus(cards,feedLost||(!monitor&&live.isError))
 const registerInfo=<>
   <Text size="sm">{device?uiText('ui.Device_register'):q.data?.readonlyMode?uiText('ui.Read_only_terminal'):uiText('ui.Cashier_terminal')}</Text>
   <Text size="sm" title={shift?.id}>{shift?uiLabel('Shift')+' · '+label(shift.id)+' · '+date(shift.start_datetime):uiText('ui.No_active_shift')}</Text>
 </>
 return <div className="register-workspace">
 {picker&&customerBook&&<CustomerPicker book={customerBook} lines={cart} value={customer} close={()=>showPicker(false)} choose={p=>{pickCustomer(p);setDiscount(0);showPicker(false);warn('')}}/>}
 {!training&&<BackofficeHeader onToggleNavbar={()=>!busy&&open('Cashier')} onEndShift={()=>!busy&&run('End Shift')}
   navigationLocked={busy||cart.length>0} accountActions={<>
     {registerInfo}
     <Button variant="light" color="pink" disabled={busy} onClick={()=>open('Cashier')}>{uiText('nav.posTerminal')}</Button>
     <Button variant="subtle" color="pink" disabled={busy} onClick={requestLogout} leftSection={<IconLogout size={17}/>}>{uiText('ui.Log_out')}</Button>
   </>}/>}
 <main className={shopping?"cp register shop-mode":"cp register"}>
 {training&&<header>
 <button className="cp-brand" onClick={()=>open('Cashier')}><img alt="" src={lion}/><span>Maestro <em>Station</em><small>{uiText('ui.FUEL_POS')}</small></span></button>
 <div className="cp-title">{uiText('nav.posTerminal')}<small>{uiText('ui.TRAINING_ONLY')}</small></div>
 <aside><IconGasStation/><span title={stationName}>{stationName||uiText('common.station')}<small>{device?uiText('ui.Device_register'):q.data?.readonlyMode?uiText('ui.Read_only_terminal'):uiText('ui.Cashier_terminal')}</small></span></aside>
 <aside><IconCalendarCheck/><span title={shift?.id}>{uiText('ui.Shift_2') + ' '}{(shift&&label(shift.id))||'—'}<small>{shift?date(shift.start_datetime):uiText('ui.No_active_shift')}</small></span></aside>
 <button className="cp-operator" onClick={()=>open('Cashier')}><IconUser/><span><small>{uiText('ui.Cashier')}</small>{cashier} ▾</span></button>
 <button className="cp-logout" type="button" disabled={busy} onClick={requestLogout}><IconLogout/>{uiText('ui.Back_to_demo')}</button>
 <button className="cp-minimize" aria-label={uiText('ui.Minimize')} title={window.electronAPI?.minimize?uiText('ui.Minimize'):uiText('ui.Minimize_in_the_desktop_app')} disabled={!window.electronAPI?.minimize} onClick={minimize}><IconMinus/></button>
 </header>}
 <div className={shopping?'cp-work cp-shop':'cp-work'}>
 {shopping?<Shop stock={stock} cart={cart} active={active&&!busy} add={add} minus={decrease} emptyMessage={shopMessage}/>:
 <CashierPumpPanel cards={cards} loading={live.isLoading} filter={filter} filterBy={filterBy}
   money={money} openTickets={n=>open('Pump '+number(n))}/>}
 <section className="cp-box cp-sale"><h2><IconShoppingCart/> {device?uiText('ui.Ticket_draft'):uiText('ui.Current_Sale')}
  <span className="cp-cart-actions">
   {device&&<button type="button" disabled={busy||!cart.length} onClick={clear} aria-label={uiText('ui.Clear_selection')}>{uiText('ui.Clear')}<span>{' ' + uiText('ui.selection')}</span></button>}
   <button type="button" className="cp-cart-switch" disabled={busy} onClick={()=>setShopping(!shopping)}>
    {shopping?<><IconGasStation/>{' ' + uiText('monitoring.pumps')}</>:<><IconBuildingStore/>{' ' + uiText('ui.Shop')}</>}
   </button>
  </span>
 </h2>
 {!practice&&can('customers.view')&&<button type="button" className="cu-pos" disabled={busy} onClick={()=>{
   if(!customerBook){if(customer)pickCustomer(undefined);warn(customers.error?.message||'Customer service unavailable. Check the station connection.');void customers.refetch();return}
   showPicker(true)
 }}><b>{uiText('ui.Select_Customer')}</b><span>{profile&&customerBook?profile.profile.name+' · '+profile.terms.mode+' · '+account(customerBook,profile).points+' pts':customer?uiText('ui.Clear_unavailable_account'):uiText('ui.Walk_in_Customer')}</span></button>}
 <div className="cp-row"><b>{uiText('reports.zReadFull.colItem')}</b><b>{uiText('ui.Qty')}</b><b>{uiText('ui.Unit_price')}</b><b>{uiText('common.amount')}</b></div>
 <div className="cp-scroll">{cart.map(l=><div className="cp-row" key={key(l)}><b>{uiLabel(l.name)}{l.pump?' · P'+number(l.pump):''}<small>{l.attendant}</small></b><span>{l.shop?l.qty:l.litres+' L'}</span>{money(l.shop?l.price:Math.round(l.price/(l.litres||1)))}<strong>{money(l.qty*l.price)}</strong><button aria-label={uiText('ui.Void_item')} disabled={!active||!permitted('Void Item')} onClick={()=>{select(l);open('Void Item')}}><IconTrash/></button></div>)}
 {!cart.length&&<p className="cp-empty"><i><IconShoppingCart/></i>{q.isError?(q.error?.message||uiText('ui.Station_POS_unavailable')):device?uiText('ui.Choose_a_fuel_ticket_or_shop_item_for_your_draft'):q.data?.readonlyMode?uiText('ui.Read_only_The_station_cashier_service_is_unavailable'):!shift?uiText('ui.Waiting_for_an_open_shift'):shopping?uiText('ui.Select_a_shop_item_to_add_to_the_sale'):uiText('ui.Select_an_unpaid_fuel_ticket_or_add_a_shop_item')}</p>}{!dialog&&(error||pricingError)&&<p>{uiLabel(error||pricingError||'')}</p>}</div>
 <article className="cp-breakdown"><span>{uiText('pos.cart.subtotal') + ' '}<b>{money(gross(cart))}</b></span><span><button title={device?uiText('ui.Shop_discounts_require_station_checkout'):undefined} disabled={!!customer||!checkout||!can('pos.discount')||!cart.some(l=>l.shop)} onClick={()=>open('Discount')}>{uiText('debtors.tabDiscount') + ' '}<IconPencil/></button> <b>{money(savings)}</b></span></article>
 <article className="cp-breakdown cp-vat" aria-live="polite">
  <span>{uiText('ui.Excl_VAT') + ' '}<b>{money(total-vat.amount)}</b></span>
  <span>{vatLabel} <b>{money(vat.amount)}</b></span>
 </article>
 {q.data?.checkoutMissing&&<small className="cp-draft-note" role="status" title={checkoutMessage}>
  <span>{q.isFetching?uiText('ui.Checking_station_checkout'):q.isError?checkoutMessage:uiText('ui.Station_checkout_unavailable_404_Tickets_remain_unpaid')}</span>
  <button type="button" disabled={q.isFetching||busy} onClick={()=>void q.refetch()}>{uiText('ui.Retry_checkout')}</button>
 </small>}
 <section>{uiText('ui.TOTAL_PAYABLE') + ' '}<b>{money(total)}</b></section></section>
 <div className="cp-left"><section className="cp-box"><h3><IconList/>{uiText('ui.Unpaid_Fuel')}{unpaid.length})<button onClick={()=>open('Unpaid Fuel')}>{uiText('ui.View_all_2')}</button></h3>
 <UnpaidPanel rows={unpaid} active={active} render={l=>ticket(l)}/></section>
 <section className="cp-box"><h3><IconGridDots/>{' ' + uiText('ui.POS_Functions')}<small>{device?uiText('ui.Saved_on_this_device_only'):uiText('ui.Main_Cashier_Functions')}</small></h3><div className="cp-tools">{(shopping?actions.slice(3):actions).map(([s,I])=>
   s==='Back Office'&&!permitted(s)
     ? <button key={s} disabled={busy} onClick={requestLogout}><IconLogout/>{uiText('ui.Log_out')}</button>
     : <button key={s} disabled={busy} title={permitted(s)?uiLabel(s):'Requires permission for '+s} onClick={()=>run(s)}><I/>{uiLabel(s)}</button>
 )}</div></section></div>
 <section className="cp-box cp-pay"><h3><IconCreditCard/> {offloading?uiText('ui.Sales_paused_Fuel_offloading'):uiText('ui.Select_Payment_Method')}</h3>
 <div>{payments.map(([s,I])=><button key={s} disabled={!active||busy||(s==='Account'&&profile?.terms.mode==='Cash')} aria-pressed={payment===s} onClick={()=>choose(s)}><I/>{s==='Account'&&profile&&profile.terms.mode!=='Cash'?profile.terms.mode:uiLabel(labels[s])}</button>)}</div>
 <button className="cp-primary" title={offloading?checkoutMessage:undefined} disabled={!active||total<=0||busy} onClick={()=>open('Complete Payment')}>{offloading?'PAUSED · '+offloading:<><IconCircleCheck/>{' ' + uiText('ui.ACCEPT_PAYMENT')}</>}</button></section></div>
 {message&&<button className="cp-notice" onClick={()=>notify('')}>{uiLabel(message)} ×</button>}
 <footer>
  <span><IconWifi/>{' ' + uiText('nav.forecourt') + ' '}<b data-online={online}>{training?uiText('ui.Simulation'):online?uiText('ui.Online'):uiText('ui.Unavailable')}</b></span>
  <span><IconServer/>{' ' + uiText('ui.Controller') + ' '}<b role="status" data-link={controller==='Disconnected'?'lost':controller==='Connected'?'online':'partial'}>{training?uiText('ui.Simulated'):controller}</b></span>
  <span><IconPrinter/> {training?uiText('pos.invoices.tabPayments'):uiText('ui.Printer')} <b>{training?uiText('ui.Simulated'):uiText('ui.System_dialog')}</b></span>
  <span><IconCash/>{' ' + uiText('ui.Shift_safe_drops') + ' '}<b>{!active?uiText('ui.Unavailable'):money(drop)}</b></span>
  <time><IconCalendar/>{date(now)}</time>
 </footer>

 {dialog==='Receipt'&&bill?<SalesReceipt bill={bill} station={stationName||station} allowed={!practice&&(can('pos.reprint')||can('reports.print'))} onClose={()=>open('')} warning={error}/>:
 dialog==='Complete Payment'?<Modal opened centered size={900} yOffset={8} classNames={{content:'cc-window'}} closeOnClickOutside={false} onClose={()=>!busy&&open('')} title={<span className="cc-title"><IconCoins/>{training?uiText('ui.Practice_payment_No_funds_collected'):uiText('ui.Complete_Payment')}</span>}>
  <fieldset disabled={busy}>
   <div className="cc-method">
    <label>{uiText('common.paymentMethod')}<PaymentIcon/><select value={payment} onChange={e=>{choose(e.target.value as typeof payment);warn('');setFields({})}}>
     {payments.map(([s])=><option key={s} value={s}>{s==='Account'&&profile?profile.terms.mode+' account':uiLabel(labels[s])}</option>)}
    </select></label>
    <div>{uiText('ui.Amount_Due')}<br/><b>{money(total)}</b> ({region.currency.code})<small style={{display:"block",fontWeight:500}}>{vatLabel} · {money(vat.amount)}</small></div>
   </div>
   {payment==='Cash'?<CashCounter practice={practice} region={region} otherCash={otherCash} setOtherCash={setOtherCash} total={total} received={received} counts={counts} update={setCounts} notes={reason} note={note}/>:<>
    <p>{training?uiText('ui.Training_only_Use_a_fictional_reference_such_as_DEMO123_No_funds'):uiText('ui.Record_externally_confirmed_payments_only_Enter_the_approval_ref')}</p>
    {payments.map(([s])=>s!=='Split'&&(payment===s||payment==='Split')&&<div key={s}>
     {payment==='Split'&&<label>{uiLabel(labels[s])}{' ' + uiText('ui.amount')}<input value={fields[s]||''} onChange={e=>setFields({...fields,[s]:e.target.value})}/></label>}
     {s==='Account'&&profile&&<p>{profile.profile.name} · {profile.terms.mode}</p>}
     {s!=='Cash'&&!(s==='Account'&&customer)&&(payment!=='Split'||cents(fields[s]||'')>0)&&<label>{s==='Account'?uiText('ui.Account_invoice'):uiLabel(labels[s])}{' ' + uiText('ui.reference')}<input maxLength={100} value={fields[s+'Ref']||''} onChange={e=>setFields({...fields,[s+'Ref']:e.target.value})}/></label>}
    </div>)}
    {payment==='Split'&&<strong>{uiText('ui.Remaining') + ' '}{money(remaining)}</strong>}
   </>}
   {!checkout&&<div className="cc-offline" role="status">
    <span>{q.isFetching?uiText('ui.Checking_station_checkout'):checkoutMessage+' Tickets remain unpaid.'}</span>
    <button disabled={q.isFetching} onClick={()=>void q.refetch()}>{uiText('ui.Retry_checkout')}</button>
   </div>}
   {checkout&&error&&<p role="alert">{uiLabel(error)}</p>}
   <div className="cc-buttons">
    <button onClick={()=>open('')}><IconArrowLeft/>{uiText('ui.Back_to_Sale')}</button>
    <button className="cp-primary" disabled={!checkout||busy||total<=0||(payment==='Cash'&&received<total)} onClick={()=>save('Sale')}><IconCircleCheck/>{busy?uiText('ui.Saving'):uiText('ui.Accept_Payment')}</button>
   </div>
  </fieldset>
 </Modal>:
 (dialog==='Unpaid Fuel'||dialog==='By Attendant')?<UnpaidFuel byAttendant={dialog==='By Attendant'} rows={unpaid} cart={cart} active={active} onClose={()=>open('')}
   onAdd={lines=>{setCart(prev=>[...prev,...lines.filter(l=>!prev.some(x=>key(x)===key(l)))]);open('')}}/>:
 dialog==='End Shift'&&!training?<EndShift id={shift?.id} onClose={()=>{open('');void q.refetch()}}/>:<Modal opened={!!dialog} onClose={()=>!busy&&open('')} title={pumpCard?<span className="cp-pump-title"><IconGasStation/><span><b>{dialog}</b>{pumpCard.product}</span></span>:uiLabel(dialog)} classNames={pumpCard?{content:"cp-pump-modal"}:undefined} centered size={pumpCard?860:"lg"} closeOnClickOutside={false}>
 <div className="cp-dialog"><fieldset disabled={busy}>
 {dialog==='Fuel ticket'&&selected&&<>
  <TicketDetails ticket={inspected}/>
  {cart.some(l=>key(l)===key(selected))?<p>{uiText('ui.Already_in_the_cart')}</p>:active&&inspected?
   <button onClick={()=>{add(inspected);open('')}}>{uiText('ui.Add_to_Cart')}</button>:!active&&<>
   <p>{uiText('ui.Ticket_details_are_available_Reconnect_the_register_to_add_ticke')}</p>
   <button onClick={()=>void q.refetch()}>{uiText('ui.Refresh_register')}</button>
  </>}
 </>}
 {device&&(cash||['No Sale','Hold Sale','Recall Sale','Void Item','Back Office','Log out'].includes(dialog))&&
  <p>{uiText('ui.This_shift_record_stays_on_this_device_It_won_t_update_the_stati')}</p>}
 {!cart.length&&['Hold Sale','Void Item'].includes(dialog)&&<>
  <p>{dialog==='Hold Sale'?uiText('ui.Add_items_to_the_cart_before_holding_a_sale'):uiText('ui.The_cart_is_empty_Select_a_ticket_or_product_first')}</p>
  <button onClick={()=>open('Unpaid Fuel')}>{uiText('ui.View_unpaid_fuel')}</button>
 </>}
 {dialog==='Back Office'&&<>
  <p>{uiText('ui.Hold_this_sale_for') + ' '}{money(total)}{' ' + uiText('ui.before_opening_Back_Office_Use_Recall_Sale_when_you_return_to_th')}</p>
  <button className="cp-primary" disabled={!active} onClick={()=>save('Hold')}>{uiText('ui.Hold_Sale_and_Open_Back_Office')}</button>
 </>}
 {dialog==='Cashier'&&<><b>{stationName} · {cashier}</b>
  {registerInfo}
  {allows('/dashboard')&&<button onClick={backOffice}>{uiText('nav.dashboard')}</button>}
  {window.electronAPI?.minimize&&<button onClick={minimize}><IconMinus/>{uiText('ui.Minimize')}</button>}
  <button onClick={requestLogout}><IconLogout/>{uiText('ui.Log_out')}</button>
 </>}
 {dialog==='Lock POS'&&<><p>{uiText('ui.Log_out_to_lock_this_terminal_The_shift_stays_open')}</p><button onClick={requestLogout}><IconLogout/>{uiText('ui.Log_out')}</button></>}
 {dialog==='Log out'&&<>
  <b>{uiText('ui.Current_sale') + ' '}{money(total)}</b>
  {active&&permitted('Hold Sale')?<><p>{uiText('ui.Hold_this_sale_before_logging_out_Use_Recall_Sale_to_continue_it')}</p>
    <button className="cp-primary" onClick={()=>save('Hold')}><IconLogout/>{busy?uiText('ui.Holding_sale'):uiText('ui.Hold_sale_and_log_out')}</button></>:
   <p>{uiText('ui.Finish_the_sale_or_ask_a_supervisor_to_help_clear_the_cart_befor')}</p>}
 </>}
 {routes[dialog]&&allows(routes[dialog])&&<><p>{cart.length?uiText('ui.Hold_the_current_sale_before_opening_reports'):uiText('ui.Open_the_station_report_for_this_shift')}</p><button disabled={!!cart.length} onClick={()=>nav(routes[dialog])}>{uiText('ui.Open') + ' '}{uiLabel(dialog)}</button></>}



 {pumpCard&&<PumpTickets key={pumpCard.n} pump={pumpCard.n} unpaid={unpaid} paid={q.data?.paid||[]} cart={cart} active={active}
   onAdd={lines=>{setCart(prev=>[...prev,...lines.filter(l=>!prev.some(x=>key(x)===key(l)))]);open('')}}/>}
 {dialog==='Quick Clear'&&<>
 {device&&<p>{uiText('ui.Select_a_ticket_to_review_payment_Clearing_the_ticket_requires_s')}</p>}
 {unpaid.map(l=>ticket(l,true))}
 {!unpaid.length&&uiText('ui.No_unpaid_fuel_transactions')}</>}
 {dialog==='Discount'&&<><label>{uiText('ui.Shop_discount_in') + ' '}{region.currency.code}<input value={value} onChange={e=>enter(e.target.value)}/></label><button disabled={(!cents(value)&&value!=='0')||cents(value)>gross(cart.filter(l=>l.shop))||cents(value)>=gross(cart)} onClick={()=>{setDiscount(cents(value));open('')}}>{uiText('ui.Apply_discount')}</button></>}
 {dialog==='Void Item'&&!selected&&cart.map(l=><button key={key(l)} onClick={()=>select(l)}>{uiLabel(l.name)} {l.ticket} · {money(l.price*l.qty)}</button>)}
 {(cash||dialog==='No Sale'||dialog==='Void Item'&&selected)&&<>
 {selected&&dialog==='Void Item'&&<b>{selected.name} {selected.ticket}</b>}
 {cash&&<label>{uiText('ui.Amount_in') + ' '}{region.currency.code}<input value={value} onChange={e=>enter(e.target.value)}/></label>}
 <label>{uiText('ui.Reason_reference')}<input maxLength={80} value={reason} onChange={e=>note(e.target.value)}/></label>
 <button onClick={()=>save(dialog==='Void Item'?'Void':dialog)}>{uiText('common.confirm') + ' '}{uiLabel(dialog)}</button></>}
 {dialog==='Hold Sale'&&cart.length>0&&<button onClick={()=>save('Hold')}>{uiText('ui.Hold') + ' '}{cart.length}{' ' + uiText('ui.items') + ' '}{money(total)}</button>}
 {dialog==='Recall Sale'&&<>{!held.length&&uiText('ui.No_held_sales')}{held.map(h=><button key={h.id} onClick={()=>save('Recall',h)}>{h.cashier} · {date(h.time)} · {money(gross(h.lines)-h.discount)}</button>)}</>}
 {dialog==='Reprint'&&<>{q.isError?uiText('ui.Reconnect_to_load_receipts'):device&&shift?<>
  <p>{q.data?.paid.length?uiText('ui.Paid_fuel_tickets_Station_receipts_unavailable'):uiText('ui.No_paid_fuel_tickets_this_shift')}</p>
  {q.data?.paid.map(l=><button key={l.id} onClick={()=>{view({region,id:l.ticket||l.id,shift:shift.id,time:l.time!,cashier:'',action:'Ticket copy',lines:[l],discount:0,parts:[],reason:'',value:0});open('Receipt')}}>{uiText('common.pump') + ' '}{l.pump} · #{l.ticket} · {money(l.price)}</button>)}
 </>:sales.length?sales.map(h=><button key={h.id} onClick={()=>{view(h);open('Receipt')}}>{h.id} · {date(h.time)} · {money(gross(h.lines)-h.discount)}</button>):uiText('ui.No_receipts_this_shift')}</>}

 {error&&<p role="alert">{uiLabel(error)}</p>}
 {dialog!=='Receipt'&&<button onClick={()=>open('')}>{pumpCard&&<IconArrowLeft/>}{uiText('ui.Back_to_Sale')}</button>}
 </fieldset></div></Modal>}
 </main>
 </div>
}
