// Shared by station checkout, the register and the isolated training station.
// Money in postings, totals and limits is represented in minor units.
export type Fields=Record<string,string>
export type Member=Fields & {id:string,name:string}
export type Customer={
 hold?:{id:string,station:string,pump:number,nozzle:number,product:string,litres:number,total:number,time:string,vehicle?:string,driver?:string},
 id:string, version:number, profile:Fields, terms:Fields, price:Fields, reward:Fields,
 vehicles:Member[], drivers:Member[], docs:{name:string,data:string}[], codes:string[]
}
export type PickCustomer={id:string,vehicle?:string,driver?:string,odo?:string,auth?:string,proof?:string,pin?:string,redeem?:string}
export type Item={id:string,name:string,shop?:boolean,price:number,qty:number,litres?:number,pump?:number,nozzle?:string,attendant?:string,unitPrice?:number,rebate?:number,cost?:number|null}
export type Context={station:string,shift:string,user:string,actor:string,time:string,day:string,grants:string[]}
export type EventRow=Omit<Context,'grants'> & {
 id:string,customer:string,name:string,kind:string,method:string,reason:string,amount:number,delta:number,balance:number,mode:string,
 invoice?:string,due?:string,reverse?:string,origin?:string,vehicle?:string,driver?:string,odo?:number,previous?:number,auth?:string,
 items?:Item[],tax?:number,earned?:number,redeemed?:number,reward?:number,expires?:string,parts?:{method:string,value:number}[]
}
export type Log=Omit<Context,'grants'> & {id:string,customer:string,kind:string,reason:string,before:string,after:string}
export type Book={
 presets?:{pump:number,nozzle:number,product:string,price:number,attendant:string,name:string}[],
 currency:string,groups:string[],people:Customer[],events:EventRow[],audit:Log[],
 secrets:Record<string,{value:string,until?:string}>,serial:number
}
export type Command={kind:string,id:string,customer?:string,version?:number,fields:Fields,reason?:string}
export const commands:Fields={Release:'approve',Preset:'view',Scan:'view',Create:'create',Edit:'edit',Group:'edit',Vehicle:'edit',Driver:'edit',Document:'edit',Status:'block',
 Terms:'approve',Limit:'limit',Pricing:'pricing',Loyalty:'pricing',Payment:'payment','Top-up':'topup',Refund:'refund','Credit note':'refund',
 Reversal:'refund',Credential:'approve',Check:'view'}
export const types=['Individual','Corporate','Credit','Prepaid','Fleet','Government','Loyalty']
export const pricing=['Standard','Fixed price','Per litre discount','Percentage','Monthly volume','Contract','Shop discount','Promotion']
export const methods=['Cash','Mobile Money','Visa','Mastercard','Bank transfer','Cheque','Maestro OTP']
export const authMethods=['Manual','Customer PIN','RFID','Customer card','QR','Vehicle RFID','Driver RFID','OTP','Fuel order']
export const modes=['Cash','Credit','Prepaid']
export const statuses=['Active','Inactive','Suspended','Blocked']
export const sum=<T,>(rows:T[],fn:(row:T)=>number)=>rows.reduce((n,row)=>n+fn(row),0)
export const cents=(s?:string)=>Math.round(Number(s||0)*100)
export const dayKey=(date=new Date())=>new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10)
export const addDays=(day:string,n:number)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const clean=(s?:string)=>s?.trim().toLowerCase()
const contains=(list:string,...values:string[])=>!list||list.split(',').some(t=>values.some(v=>!!v&&clean(t)===clean(v)))
export function check(value:unknown,msg:string):asserts value{
 if(!value)throw Object.assign(Error(msg),{status:409})
}
export const empty=(currency:string):Book=>({currency,groups:[],people:[],events:[],audit:[],serial:0,secrets:{}})
export function account(book:Book,c:Customer,day=dayKey()){
 const rows=book.events.filter(e=>e.customer===c.id)
 const invoices:{row:EventRow,open:number}[]=[],points:{value:number,expires?:string}[]=[]
 const reversed=new Set(rows.map(e=>e.reverse).filter(Boolean))
 for(const e of rows){
  if(e.kind==='Reversal'||reversed.has(e.id))continue
  if(e.mode==='Credit'&&e.delta>0)invoices.push({row:e,open:e.delta})
  if(e.mode==='Credit'&&e.delta<0){
   let left=-e.delta
   for(const i of invoices)if(!e.invoice||i.row.id===e.invoice){
    const applied=Math.min(i.open,left)
    i.open-=applied;left-=applied
   }
   check(!left,'Payment allocation conflicts with a previous entry.')
  }
  let use=e.redeemed??0
  for(const p of points)if(!p.expires||p.expires>=e.day){
   const applied=Math.min(use,p.value)
   p.value-=applied;use-=applied
  }
  if(e.earned)points.push({value:e.earned,expires:e.expires})
 }
 const balance=rows.at(-1)?.balance??0
 const limit=cents(c.terms.limit)+(c.terms.until>=day?cents(c.terms.extra):0)
 return {rows,balance,limit,available:c.terms.mode==='Credit'?limit-balance:-balance,
  open:invoices.filter(i=>i.open),overdue:sum(invoices,i=>i.row.due&&i.row.due<day?i.open:0),
  points:sum(points,p=>!p.expires||p.expires>=day?p.value:0)}
}
export function find(book:Book,id?:string){
 const c=book.people.find(p=>p.id===id)
 check(c,'Select a registered customer.')
 return c
}
export function allowed(ctx:Context,key:string){return ctx.grants.includes('customers.'+key)}
function stamp(ctx:Context){const {station,shift,user,actor,time,day}=ctx;return {station,shift,user,actor,time,day}}
const keys:Fields={
 Create:'name type group company registration tpin phone email address contact mobile position',
 Terms:'mode days due billing overdue stations products max auth low interval requireVehicle',
 Pricing:'method rate products start end threshold',
 Loyalty:'tier litre spend shop value expiry bonus start end',
 Limit:'limit extra until',Status:'status',
 Vehicle:'name number make model type fuel capacity odo tag daily monthly stations status',
 Driver:'name number phone licence vehicles tag status'
}
function input(kind:string,f:Fields){
 const result:Fields={}
 for(const key of (keys[kind==='Edit'?'Create':kind]||'').split(' ')){
  const s=f[key]??''
  check(typeof s==='string'&&s.length<=500,'Check '+key)
  result[key]=s.trim()
  if(['days','limit','extra','low','max','rate','threshold','litre','spend','shop','value','expiry','bonus','capacity','odo','daily','monthly','interval'].includes(key)&&s){
   check(/^\d{1,9}(\.\d{1,3})?$/.test(s)&&(!['days','expiry','interval'].includes(key)||Number.isInteger(+s)&&+s<=36500),'Enter a valid '+key)
   if(['limit','extra','low','max','value','rate'].includes(key))check(/^\d+(\.\d{1,2})?$/.test(s),'Use at most two decimal places.')
  }
  if(['start','end','until'].includes(key)&&s)check(/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&addDays(s,0)===s,'Invalid date')
 }
 return result
}
export function audit(book:Book,ctx:Context,id:string,customer:string,kind:string,reason:string,before:unknown,after:unknown){
 book.audit.push({...stamp(ctx),id,customer,kind,reason,before:JSON.stringify(before),after:JSON.stringify(after)})
}
function unique(book:Book,value:string,skip?:Member){
 if(value)check(!book.people.some(p=>[...p.vehicles,...p.drivers].some(x=>x!==skip&&clean(x.tag)===clean(value))),'RFID already assigned.')
}
function base(book:Book,ctx:Context,id:string,c:Customer,kind:string,reason:string,amount:number,delta:number,method:string){
 check(!book.events.some(e=>e.id===id),'Reference already used.')
 check(ctx.shift,'Open a station shift first.')
 const balance=account(book,c,ctx.day).balance+delta
 check(Number.isSafeInteger(balance)&&(c.terms.mode==='Credit'?balance>=0:balance<=0),'Check the account balance.')
 const e:EventRow={...stamp(ctx),id,customer:c.id,name:c.profile.name,mode:c.terms.mode,kind,reason,method,amount,delta,balance}
 book.events.push(e)
 audit(book,ctx,id,c.id,kind,reason,balance-delta,balance)
 return e
}
export function apply(book:Book,ctx:Context,b:Command,hash?:(s:string)=>string){
 const {kind,id,fields:f}=b
 check(Object.hasOwn(commands,kind)&&allowed(ctx,commands[kind]),'This action requires customer permission.')
 check(typeof id==='string'&&/^[\w-]{6,100}$/.test(id)&&f&&typeof f==='object','Missing command details.')
 const prior=book.audit.find(x=>x.id===id)
 if(prior){check(prior.actor===ctx.actor&&prior.kind===kind,'Reference already used.');return prior.customer}
 const reason=String(b.reason||'').trim().slice(0,300)
 check(reason||['Create','Edit','Document','Group','Vehicle','Driver'].includes(kind),'Enter the reason or transaction reference.')
 const v=input(kind,f)
 if(kind==='Group'){
  const name=String(f.name||'').trim()
  check(name&&name.length<=80&&!book.groups.some(x=>clean(x)===clean(name)),'Enter a unique group name.')
  book.groups.push(name);audit(book,ctx,id,'',kind,reason,'',name);return ''
 }
 if(kind==='Create'||kind==='Edit'){
  check(v.name&&types.includes(v.type)&&(!v.group||book.groups.includes(v.group)),'Check name, type and group.')
  check(!v.email||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email),'Check email address.')
 }
 if(kind==='Create'){
  const number='CUST-'+String(++book.serial).padStart(6,'0')
  book.people.push({id:number,version:1,profile:{...v,status:'Active'},terms:{mode:'Cash',auth:'Manual'},vehicles:[],drivers:[],price:{method:'Standard'},reward:{},codes:[],docs:[]})
  audit(book,ctx,id,number,kind,reason,'',v);return number
 }
 const c=find(book,b.customer)
 check(contains(c.terms.stations,ctx.station)||allowed(ctx,'approve'),'Customer unavailable at this station.')
 check(!c.hold||['Release','Status','Top-up','Payment'].includes(kind),'A fuel preset is outstanding. Settle or release it first.')
 check(c.version===b.version,'This account changed. Refresh and try again.')
 const a=account(book,c,ctx.day)
 let before:unknown,after:unknown=v
 switch(kind){
  case 'Release':
   check(c.hold&&c.hold.station===ctx.station,'No open preset at this station.')
   before=c.hold;delete c.hold;after='Released';break
  case 'Edit':before=c.profile;c.profile={...v,status:c.profile.status};break
  case 'Status':check(statuses.includes(v.status),'Select status.');before=c.profile.status;c.profile.status=v.status;break
  case 'Terms':
   check(modes.includes(v.mode)&&authMethods.includes(v.auth),'Check payment arrangement and authorisation.')
   check(v.mode===c.terms.mode||!a.balance,'Settle the balance before changing the account type.')
   check(!v.days||Number(v.days)<=3650,'Check payment terms.')
   before=c.terms;c.terms={...v,...(c.terms.mode===v.mode?{limit:c.terms.limit,extra:c.terms.extra,until:c.terms.until}:{})};break
  case 'Limit':
   check(c.terms.mode==='Credit'&&v.limit&&(!+v.extra||v.until>=ctx.day),'Choose a credit account, limit and valid increase expiry.')
   before=c.terms;c.terms={...c.terms,...v};break
  case 'Pricing':
   check(pricing.includes(v.method),'Select a price method.')
   if(v.method!=='Standard'){
    check(v.start&&(!v.end||v.end>=v.start)&&+v.rate>0,'Set a positive rate and valid effective dates.')
    check(pricing.slice(1,4).filter(s=>s!=='Percentage').includes(v.method)||v.method==='Contract'||+v.rate<100,'Discount must be below 100%.')
    check(v.method!=='Monthly volume'||+v.threshold>0,'Enter the monthly litre threshold.')
    check(v.method!=='Promotion'||v.end,'Set the promotion expiry date.')
   }
   before=c.price;c.price=v;break
  case 'Loyalty':
   check(!v.tier||+v.value>0,'Enter the redemption value of one point.')
   check(!+v.bonus||(v.start&&v.end>=v.start),'Enter bonus dates.')
   before=c.reward;c.reward=v;break
  case 'Vehicle':case 'Driver':{
   const list=kind==='Vehicle'?c.vehicles:c.drivers
   const prev=list.find(x=>x.id===f.id)
   check(v.name&&['Active','Blocked'].includes(v.status),'Enter details and status.')
   unique(book,v.tag,prev)
   if(kind==='Vehicle'){
    check(!book.people.some(p=>p.vehicles.some(x=>x!==prev&&clean(x.name)===clean(v.name))),'Registration already in use.')
    check(!prev||+v.odo>=+prev.odo,'Odometer cannot decrease.')
   }
   if(kind==='Driver'&&f.pin){
    check(hash&&/^\d{4,12}$/.test(f.pin),'Driver PIN must have 4 to 12 digits.')
    book.secrets[c.id+':'+(prev?.id||id)]={value:hash(f.pin)}
    v.protected='Yes'
   }else if(prev?.protected)v.protected='Yes'
   before=prev||'';const next={...v,name:v.name,id:prev?.id||id}
   if(prev)list[list.indexOf(prev)]=next;else list.push(next)
   break
  }
  case 'Credential':{
   check(hash&&['Customer PIN','OTP','Fuel order','RFID','QR','Customer card'].includes(f.method)&&typeof f.code==='string'&&f.code.trim().length>=4&&f.code.length<=150,'Enter a valid credential.')
   const once=['OTP','Fuel order'].includes(f.method)
   check(!once||(/^\d{1,5}$/.test(f.minutes)&&Number(f.minutes)>0),'Set code lifetime in minutes.')
   book.secrets[c.id+':'+f.method]={value:hash(f.code.trim()),until:once?new Date(Date.parse(ctx.time)+Number(f.minutes)*60000).toISOString():undefined}
   before=c.codes.includes(f.method)?'Replaced':'New';after=f.method
   if(!c.codes.includes(f.method))c.codes.push(f.method)
   break
  }
  case 'Document':
   check(typeof f.data==='string'&&/^data:(application\/pdf|image\/(png|jpeg));base64,[A-Za-z0-9+/]+=*$/.test(f.data)&&f.data.length<=1400000&&typeof f.name==='string'&&f.name.length<=200,'Use PDF, JPG or PNG up to 1 MB.')
   before=c.docs.length;after=f.name;c.docs.push({name:f.name,data:f.data});break
  case 'Payment':case 'Credit note':case 'Refund':case 'Top-up':case 'Reversal':{
   const reversal=kind==='Reversal'?a.rows.find(x=>x.id===f.reverse):undefined
   const amount=reversal?.amount??cents(f.amount)
   const method=reversal?.method??(kind==='Credit note'?'Credit note':f.method)
   check(reversal||(/^\d{1,9}(\.\d{1,2})?$/.test(f.amount)&&amount>0&&(kind==='Credit note'||methods.includes(method))),'Enter a valid amount and method.')
   if(kind==='Reversal'){
    check(reversal&&!['Sale','Reversal'].includes(reversal.kind)&&!a.rows.some(x=>x.reverse===reversal.id)&&reversal.mode===c.terms.mode,'Choose an unreversed adjustment or payment.')
   }else if(kind==='Payment'||kind==='Credit note'){
    check(c.terms.mode==='Credit'&&(!f.invoice||a.open.some(i=>i.row.id===f.invoice&&amount<=i.open))&&amount<=a.balance,'Amount exceeds the invoice or outstanding credit.')
   }else check(c.terms.mode==='Prepaid'&&(kind==='Refund'||c.profile.status==='Active'),'Choose an eligible prepaid account.')
   if(!reversal&&method!=='Cash'&&kind!=='Credit note')check(!book.events.some(e=>e.method===method&&clean(e.reason)===clean(reason)),'External payment reference already recorded.')
   const e=base(book,ctx,id,c,kind,reason,amount,reversal?-reversal.delta:kind==='Refund'?amount:-amount,method)
   e.invoice=kind==='Payment'||kind==='Credit note'?f.invoice||undefined:undefined;e.reverse=reversal?.id;e.origin=reversal?.kind
   account(book,c,ctx.day)
   c.version++;return c.id
  }
  default:throw Error('Unsupported customer action.')
 }
 c.version++;audit(book,ctx,id,c.id,kind,reason||kind,before??'',after)
 return c.id
}

export function litres(e:EventRow){return sum(e.items||[],l=>l.litres||0)}
export function quote(book:Book,p:PickCustomer,lines:Item[],day=dayKey()){
 const c=find(book,p.id),a=account(book,c,day),rule=c.price,r=c.reward
 const monthly=sum(a.rows.filter(e=>e.day.slice(0,7)===day.slice(0,7)),litres)
 const redeem=Number(p.redeem||0)
 check(Number.isSafeInteger(redeem)&&redeem>=0&&(!redeem||r.tier&&redeem<=a.points),'Check available loyalty points.')
 let left=redeem*cents(r.value),shop=0,fuel=0,volume=0,saving=0
 const items=lines.map(line=>{
  const original=line.qty*line.price,qty=line.litres??line.qty
  let price=original
  if(rule.start<=day&&(!rule.end||rule.end>=day)&&contains(rule.products,line.id,line.name)){
   switch(rule.method){
    case 'Fixed price':case 'Contract':price=Math.round(qty*cents(rule.rate));break
    case 'Per litre discount':if(!line.shop)price-=Math.round(qty*cents(rule.rate));break
    case 'Shop discount':if(!line.shop)break;price=Math.round(original*(1-Number(rule.rate)/100));break
    case 'Monthly volume':if(monthly<Number(rule.threshold))break;price=Math.round(original*(1-Number(rule.rate)/100));break
    case 'Percentage':case 'Promotion':price=Math.round(original*(1-Number(rule.rate)/100))
   }
  }
  check(Number.isSafeInteger(price)&&price>0&&price<=original,'Review contract pricing for '+line.name+'.')
  saving+=original-price
  const used=Math.min(left,price)
  left-=used;price-=used
  if(line.shop)shop+=price;else{fuel+=price;volume+=qty}
  return {...line,rebate:original-price}
 })
 check(!left&&(!lines.length||shop+fuel>0),'Redeem fewer points. A positive sale total is required.')
 const bonus=r.start<=day&&r.end>=day?Number(r.bonus||0):0
 const earned=r.tier?Math.floor(volume*Number(r.litre||0)+(fuel+shop)*Number(r.spend||0)/100+shop*Number(r.shop||0)/100+bonus):0
 check(Number.isSafeInteger(earned),'Check loyalty rates.')
 return {items,total:shop+fuel,volume,saving,earned,redeemed:redeem,reward:redeem*cents(r.value),points:a.points-redeem+earned}
}
export type Purchase={id:string,lines:(Item&{time?:string})[],parts:{method:string,value:number}[],customer:PickCustomer}
export function settle(book:Book,ctx:Context,sale:Purchase,verify:(s:string,hash:string)=>boolean,preview=false){
 check(allowed(ctx,'view'),'Customer access is required.')
 const p=sale.customer,c=find(book,p.id),t=c.terms,a=account(book,c,ctx.day)
 check(c.profile.status==='Active','Customer account is '+c.profile.status+'.')
 check(contains(t.stations,ctx.station),'Station is not approved for this customer.')
 check(sale.lines.length&&sale.lines.every(l=>contains(t.products,l.id,l.name)),'Product is not approved for this account.')
 const q=quote(book,p,sale.lines,ctx.day)
 if(c.hold){
  const h=c.hold,fuels=sale.lines.filter(l=>!l.shop),l=fuels[0]
  check(!preview&&h.station===ctx.station&&fuels.length===1&&Number(l.pump)===h.pump&&Number(l.nozzle)===h.nozzle&&l.name===h.product&&
    Number(l.litres)<=h.litres&&Date.parse(l.time||'')>=Date.parse(h.time)&&h.vehicle===p.vehicle&&h.driver===p.driver,
    'Settle the reserved fuel ticket first or have a manager review the preset.')
 }
 const charged=sum(sale.parts,x=>x.method==='Account'?x.value:0)
 check(sale.parts.every(x=>Number.isSafeInteger(x.value)&&x.value>0)&&sum(sale.parts,x=>x.value)===q.total,'Prices changed. Check the tender and account.')
 check(!+t.max||q.total<=cents(t.max),'Transaction limit exceeded.')
 if(charged){
  check(allowed(ctx,'balance')&&t.mode!=='Cash','Account tender is unavailable.')
  check(charged<=a.available,'Insufficient '+t.mode.toLowerCase()+' balance.')
  check(t.overdue==='Allow'||!a.overdue,'Overdue invoices must be settled first.')
 }
 const vehicle=c.vehicles.find(v=>v.id===p.vehicle),driver=c.drivers.find(v=>v.id===p.driver)
 const required=q.volume&&(t.requireVehicle==='Yes'||c.profile.type==='Fleet')
 check((!required&&!p.vehicle)||vehicle?.status==='Active','Select an active vehicle.')
 check((!(required&&c.drivers.length)&&!p.driver)||driver?.status==='Active','Select an active driver.')
 const odo=Number(p.odo||0)
 if(vehicle){
  check(contains(vehicle.stations,ctx.station)&&sale.lines.every(l=>l.shop||contains(vehicle.fuel,l.name)),'Vehicle station or fuel grade restriction.')
  check(!driver||contains(driver.vehicles,vehicle.name),'Driver is not assigned to this vehicle.')
  if(q.volume){
   check(p.odo&&/^\d{1,10}(\.\d{1,2})?$/.test(p.odo)&&odo>=Number(vehicle.odo||0),'Enter a valid odometer at or above the previous reading.')
   const fills=a.rows.filter(e=>e.vehicle===vehicle.name&&litres(e))
   check(!+vehicle.capacity||q.volume<=+vehicle.capacity,'Tank capacity exceeded.')
   check(!+vehicle.daily||sum(fills.filter(e=>e.day===ctx.day),litres)+q.volume<=+vehicle.daily,'Daily vehicle limit exceeded.')
   check(!+vehicle.monthly||sum(fills.filter(e=>e.day.slice(0,7)===ctx.day.slice(0,7)),litres)+q.volume<=+vehicle.monthly,'Monthly vehicle limit exceeded.')
   check(!+t.interval||!fills.length||Date.parse(ctx.time)-Date.parse(fills.at(-1)!.time)>=Number(t.interval)*60000,'Duplicate refuelling interval. Check the previous fill.')
  }
 }
 const auth=p.auth||'Manual'
 check(authMethods.includes(auth)&&(auth===t.auth||t.auth==='Manual'),'Use the approved authorisation method.')
 function match(key:string,proof?:string){
  const code=book.secrets[c.id+':'+key]
  check(typeof proof==='string'&&proof.length<=150&&code&&(!code.until||code.until>ctx.time)&&verify(proof.trim(),code.value),'Invalid or expired authorisation.')
  if(code.until&&!preview)delete book.secrets[c.id+':'+key]
 }
 if(driver?.protected)match(driver.id,p.pin)
 if(auth==='Vehicle RFID'||auth==='Driver RFID')check(!!p.proof&&(auth==='Vehicle RFID'?vehicle:driver)?.tag===p.proof,'Scan a matching tag.')
 else if(auth!=='Manual')match(auth,p.proof)
 const method=sale.parts.map(x=>x.method==='Account'?t.mode:x.method).join(' + ')
 const e=base(book,ctx,sale.id,c,'Sale',sale.lines.map(x=>x.name).join(', '),q.total,charged,method)
 const due=addDays(ctx.day,+t.days||0)
 Object.assign(e,{items:q.items,parts:sale.parts.map(({method,value})=>({method,value})),auth,driver:driver?.name,vehicle:vehicle?.name,
  previous:vehicle&&q.volume?Number(vehicle.odo||0):undefined,odo:vehicle&&q.volume?odo:undefined,
  due:charged&&t.mode==='Credit'?(t.due==='Month end'?addDays(addDays(due.slice(0,7)+'-01',32).slice(0,7)+'-01',-1):due):undefined,
  earned:q.earned,redeemed:q.redeemed,reward:q.reward,expires:+c.reward.expiry?addDays(ctx.day,+c.reward.expiry):undefined})
 if(vehicle&&q.volume)vehicle.odo=String(odo)
 if(c.hold){audit(book,ctx,c.hold.id+'-settled',c.id,'Preset settled',e.id,c.hold,'Settled');delete c.hold}
 c.version++
 return {e,q,receipt:{id:c.id,name:c.profile.name,mode:t.mode,vehicle:e.vehicle,driver:e.driver,earned:q.earned,redeemed:q.redeemed,points:q.points,saving:q.saving,reward:q.reward}}
}
export function view(book:Book,ctx:Context):Book{
 const finance=allowed(ctx,'balance'),history=finance&&(allowed(ctx,'statement')||allowed(ctx,'reports'))
 const people=book.people.filter(c=>contains(c.terms.stations,ctx.station)||allowed(ctx,'approve')).map(c=>({
  ...c,terms:finance?c.terms:{...c.terms,limit:'',extra:'',low:''},docs:allowed(ctx,'edit')?c.docs:[],
  drivers:c.drivers.map(d=>allowed(ctx,'edit')?d:{...d,tag:'',licence:'',phone:''}),
  vehicles:c.vehicles.map(v=>allowed(ctx,'edit')?v:{...v,tag:''})
 }))
 const ids=new Set(people.map(c=>c.id))
 return {...book,secrets:{},people,audit:allowed(ctx,'reports')&&finance?book.audit.filter(a=>!a.customer||ids.has(a.customer)):[],
  events:book.events.filter(e=>ids.has(e.customer)).map(e=>history?e:{
   ...e,user:'',actor:'',reason:'',method:'',parts:[],items:e.items?.map(i=>({id:'',name:'',qty:0,price:0,litres:i.litres})),
   amount:finance?e.amount:0,tax:undefined,balance:finance?e.balance:0,delta:finance?e.delta:0
  })}
}
export function settlements(rows:EventRow[]){
 const sales=rows.filter(e=>e.kind==='Sale')
 const received=(kind:string)=>sum(rows,e=>e.kind===kind?-e.delta:e.kind==='Reversal'&&e.origin===kind?-e.delta:0)
 return {
  'Cash sales':sum(sales,e=>sum(e.parts||[],p=>p.method==='Cash'?p.value:0)),
  'Credit sales':sum(sales,e=>e.mode==='Credit'?e.delta:0),
  'Prepaid used':sum(sales,e=>e.mode==='Prepaid'?e.delta:0),
  'Account payments':received('Payment'),'Prepaid deposits':received('Top-up'),
  'Refunds':-received('Refund'),'Loyalty redeemed':sum(sales,e=>e.reward||0),
  'Net cash outside sales':sum(rows,e=>e.method==='Cash'&&e.kind!=='Sale'?-e.delta:0)
 }
}
export function example(currency:string,station:string,day:string){
 const b=empty(currency),ctx={station,day,shift:'Training opening',user:'Demo Admin',actor:'demo',time:day+'T00:00:00Z',grants:Object.values(commands).map(s=>'customers.'+s)}
 b.groups=['Local business','Transport']
 function add(kind:string,fields:Fields,customer?:string){
  return apply(b,ctx,{kind,customer,id:'DEMO-C'+(b.audit.length+1),fields,reason:'Demo opening',version:b.people.find(x=>x.id===customer)?.version})
 }
 const fleet=add('Create',{name:'Demo Transport Ltd',group:'Transport',type:'Fleet'})
 add('Terms',{mode:'Credit',days:'30',auth:'Manual',billing:'Monthly'},fleet)
 add('Limit',{limit:'100000'},fleet)
 add('Vehicle',{name:'DEMO 101',status:'Active',fuel:'Diesel',capacity:'180',odo:'12500'},fleet)
 add('Driver',{name:'Tendai Zulu',status:'Active',vehicles:'DEMO 101'},fleet)
 const person=add('Create',{name:'Grace Mwansa',type:'Individual'})
 add('Terms',{mode:'Prepaid',auth:'Manual',low:'200'},person)
 add('Top-up',{amount:'2500',method:'Cash'},person)
 add('Loyalty',{tier:'Silver',value:'0.10',litre:'1',shop:'0.1'},person)
 add('Create',{name:'Lusaka Office Supplies',type:'Corporate',group:'Local business'})
 return b
}
