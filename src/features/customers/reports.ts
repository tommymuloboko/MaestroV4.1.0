import {account,addDays,dayKey,litres,sum,type Book,type Customer,type EventRow} from './model'
export const reportNames=['Customer Sales','Customer Transactions','Account Statement','Ageing','Credit','Prepaid','Customer Payments','Profitability','Fleet Fuel Consumption','Vehicle Consumption & Mileage','Driver Transactions','Customer Discounts','Loyalty','Exceptions','Approval & audit history','Shift settlements']
export type Cell=string|number
export type Grid={documentType?:'customerStatement',title:string,headers:string[],rows:Cell[][],note?:string}
const cash=(value:number)=>Number((value/100).toFixed(2))
import {settlements} from './model'
export function alerts(b:Book){
 const rows:{id:string,text:string,day:string}[]=[]
 const day=dayKey()
 for(const c of b.people){
  const a=account(b,c)
  function add(text:string){rows.push({id:c.id,text,day})}
  if(c.terms.mode==='Prepaid'&&a.available<=Number(c.terms.low||0)*100)add('Low prepaid balance')
  if(c.terms.mode==='Credit'&&a.available<=0)add('Credit limit reached')
  if(a.overdue)add('Overdue invoices')
  if(c.terms.billing==='Monthly'&&a.rows.some(e=>e.day.slice(0,7)===addDays(day.slice(0,7)+'-01',-1).slice(0,7)))add('Monthly statement ready')
 }
 for(const l of b.audit.slice().reverse())if(l.kind==='Rejected')rows.push({id:l.customer,text:l.reason,day:l.day})
 for(const e of b.events.slice().reverse())if(e.kind==='Sale'||e.kind==='Top-up'){
  if(e.vehicle&&litres(e)&&e.odo===e.previous)rows.push({id:e.customer,text:'Check fuel use · unchanged odometer',day:e.day})
  rows.push({id:e.customer,text:e.kind==='Sale'?'Purchase completed':'Top-up received',day:e.day})
 }
 return rows
}
export function statement(b:Book,c:Customer,from:string,to:string):Grid{
 const accountRows=account(b,c).rows
 const opening=sum(accountRows.filter(r=>r.day<from),r=>r.delta)
 const rows=accountRows.filter(r=>r.day>=from&&r.day<=to)
 return {documentType:'customerStatement',title:'Customer Statement',headers:['Date','Description','Reference','Debit','Credit','Balance'],
 rows:[[from,'Opening balance','','','',cash(opening)],...rows.map(r=>[r.day,r.kind+' · '+r.reason,r.id,r.delta>0?cash(r.delta):'',r.delta<0?cash(-r.delta):'',cash(r.balance)]),
 [to,'Closing balance','','','',cash(opening+sum(rows,r=>r.delta))]],note:'Negative balances are customer funds held on deposit.'}
}
export function documentGrid(rows:EventRow[],cycle='Individual'):Grid{
 const first=rows[0]
 if(first.kind!=='Sale')return {title:first.kind+' receipt',headers:['Date','Method','Reference','Amount',first.mode==='Prepaid'?'Available funds':'Outstanding'],rows:[[first.day,first.method,first.reason,cash(first.amount),cash(Math.abs(first.balance))]],note:'Recorded by '+first.user+' · '+first.station+' · '+first.shift}
 return {title:cycle==='Individual'?'Sales invoice':cycle+' invoice',headers:['Date','Receipt','Product','Qty / L','Unit price','Discount','Amount'],
 rows:[...rows.flatMap(e=>(e.items||[]).map(i=>[e.day,e.id,i.name,i.litres??i.qty,cash(i.unitPrice??(i.litres?Math.round(i.price/i.litres):i.price)),cash(i.rebate||0),cash(i.price*i.qty-(i.rebate||0))])),
 ['','','VAT included','','','',cash(sum(rows,e=>e.tax||0))],['','','Total','','','',cash(sum(rows,e=>e.amount))]],
 note:rows.map(e=>e.id+' · '+e.method+(e.due?' · Due '+e.due:'')).join(' / ')}
}
export function cycleKey(e:EventRow,cycle:string){
 if(cycle==='Individual')return e.id
 if(cycle==='Monthly')return e.day.slice(0,7)
 if(cycle==='Daily')return e.day
 const size=cycle==='Weekly'?7:14
 return addDays(e.day,-Math.floor((Date.parse(e.day)-Date.parse('1970-01-05'))/86400000)%size)
}
export function report(b:Book,index:number,from:string,to:string,id:string):Grid{
 const people=b.people.filter(c=>!id||c.id===id),inRange=(e:{day:string,customer:string})=>e.day>=from&&e.day<=to&&(!id||e.customer===id)
 const rows=b.events.filter(inRange),sales=rows.filter(e=>e.kind==='Sale')
 const by=(c:Customer)=>sales.filter(e=>e.customer===c.id)
 const table=(headers:string[],data:Cell[][],note?:string)=>({title:reportNames[index],headers,rows:data,note})
 const current='Current balances across all dates.'
 switch(index){
 case 0:return table(['Account','Customer','Sales','Fuel (L)','Shop sales','Total'],people.map(c=>[c.id,c.profile.name,by(c).length,sum(by(c),litres),cash(sum(by(c),e=>sum(e.items||[],i=>i.shop?i.price*i.qty-(i.rebate||0):0))),cash(sum(by(c),e=>e.amount))]))
 case 1:case 10:return table(['Date & time','Customer','Account','Driver','Vehicle','Product','Qty / L','Unit price','Discount','Line total','Pump','Nozzle','Attendant','Cashier','Method','Auth','Previous km','Odometer','Station','Shift','Receipt','Invoice VAT','Invoice total','Status'],
 sales.flatMap(e=>(e.items||[]).map((i,n)=>[new Date(e.time).toLocaleString(),e.name,e.customer,e.driver||'',e.vehicle||'',i.name,i.litres??i.qty,cash(i.unitPrice??(i.litres?Math.round(i.price/i.litres):i.price)),cash(i.rebate||0),cash(i.price*i.qty-(i.rebate||0)),i.pump||'',i.nozzle||'',i.attendant||'',e.user,e.method,e.auth||'',e.previous??'',e.odo??'',e.station,e.shift,e.id,n?'':cash(e.tax||0),n?'':cash(e.amount),account(b,b.people.find(c=>c.id===e.customer)!).open.some(x=>x.row.id===e.id)?'Outstanding':'Paid'])).filter(row=>index===1||row[3]))
 case 2:return people[0]?statement(b,people[0],from,to):table([],[])
 case 3:return table(['Customer','Invoice','Due','Days overdue','Open'],people.flatMap(c=>account(b,c).open.map(i=>[c.profile.name,i.row.id,i.row.due||'',Math.max(0,(Date.parse(dayKey())-Date.parse(i.row.due!))/86400000),cash(i.open)])),current)
 case 4:return table(['Customer','Limit','Outstanding','Available','Overdue','Used %'],people.filter(c=>c.terms.mode==='Credit').map(c=>{const a=account(b,c);return [c.profile.name,cash(a.limit),cash(a.balance),cash(a.available),cash(a.overdue),a.limit?(100*a.balance/a.limit).toFixed(1):'—']}),current)
 case 5:return table(['Customer','Deposits','Purchases','Balance now'],people.filter(c=>c.terms.mode==='Prepaid').map(c=>[c.profile.name,cash(sum(rows,e=>e.customer===c.id&&e.kind==='Top-up'?e.amount:0)),cash(sum(by(c),e=>e.delta)),cash(account(b,c).available)]))
 case 6:return table(['Date','Customer','Entry','Method','Amount','Reference','Recorded by'],rows.filter(e=>e.kind!=='Sale').map(e=>[e.day,e.name,e.kind,e.method,cash(e.amount),e.reason,e.user]))
 case 7:return table(['Customer','Net revenue','Cost','Gross profit'],people.map(c=>{
  const net=sum(by(c),e=>e.amount-(e.tax||0)),items=by(c).flatMap(e=>e.items||[]),known=items.every(i=>i.cost!=null),cost=sum(items,i=>i.cost||0)
  return [c.profile.name,cash(net),known?cash(cost):'Unknown',known?cash(net-cost):'Unknown']
 }),'Gross profit requires recorded costs for every line.')
 case 8:return table(['Fleet','Vehicles','Fuel (L)','Fuel sales'],people.filter(c=>c.vehicles.length).map(c=>[c.profile.name,c.vehicles.length,sum(by(c),litres),cash(sum(by(c),e=>sum(e.items||[],i=>i.shop?0:i.price-(i.rebate||0))))]))
 case 9:return table(['Customer','Vehicle','Date','Distance (km)','Fuel (L)','km / L'],sales.filter(e=>e.vehicle&&litres(e)).map(e=>[e.name,e.vehicle!,e.day,e.odo!-e.previous!,litres(e),((e.odo!-e.previous!)/litres(e)).toFixed(2)]))
 case 11:return table(['Date','Customer','Receipt','Price reduction','Loyalty redeemed'],sales.map(e=>[e.day,e.name,e.id,cash(sum(e.items||[],i=>i.rebate||0)-(e.reward||0)),cash(e.reward||0)]))
 case 12:return table(['Customer','Tier','Earned','Redeemed','Available now'],people.map(c=>[c.profile.name,c.reward.tier||'—',sum(by(c),e=>e.earned||0),sum(by(c),e=>e.redeemed||0),account(b,c).points]))
 case 15:{
  const shifts=new Map(rows.map(e=>[e.shift,e.station]))
  return table(['Shift','Station',...Object.keys(settlements([]))],[...shifts].map(([shift,station])=>[shift,station,...Object.values(settlements(rows.filter(e=>e.shift===shift))).map(cash)]))
 }
 default:return table(['Time','Account','Action','Reason','By','Station','Previous','New'],b.audit.filter(e=>inRange(e)&&(index===14||e.kind==='Rejected')).reverse().map(e=>[new Date(e.time).toLocaleString(),e.customer,e.kind,e.reason,e.user,e.station,e.before,e.after]))
 }
}
