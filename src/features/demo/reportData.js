import {buildClosing} from '../dayEnd/closing'
import {station,totals} from './training'
import {readExpenses} from '../accounts/expenses'

const sum=(rows,key)=>rows.reduce((n,r)=>n+Number(r[key]||0),0)
function aggregate(rows){
 const volume=sum(rows,'volume'),amount=sum(rows,'amount')
 return {count:rows.length,transaction_count:rows.length,volume,amount,total_volume:volume,total_amount:amount}
}
export function reports(records,q){
 const from=q?.get('from'),to=q?.get('to')
 const rows=records.filter(r=>(!from||Date.parse(r.date_time)>=Date.parse(from))&&(!to||Date.parse(r.date_time)<=Date.parse(to)))
 function group(key){
  return [...new Set(rows.map(r=>r[key]))].map(value=>{
   const transactions=rows.filter(r=>r[key]===value)
   const first=transactions[0]
   const label=key==='attendant_id'?{attendant_name:first.attendant_name,tag:first.tag}:
    key==='fuel_grade'?{fuel_grade_id:first.fuel_grade_id,price:first.price}:{attendants_seen:[...new Set(transactions.map(r=>r.attendant_name))]}
   return {[key]:value,...label,transactions,...aggregate(transactions),
    petrol:aggregate(transactions.filter(r=>r.fuel_grade==='Unleaded')),diesel:aggregate(transactions.filter(r=>r.fuel_grade==='Diesel'))}
  })
 }
 const attendants=group('attendant_id'),pumps=group('pump'),fuel_grades=group('fuel_grade')
 const tagged_count=rows.filter(r=>r.tag).length
 return {success:true,period:{from,to},count:rows.length,transactions:rows,total_transactions:rows.length,
  grand_total_amount:sum(rows,'amount'),grand_total_volume:sum(rows,'volume'),attendant_count:attendants.length,
  totals:{...aggregate(rows),tagged_count,untagged_count:rows.length-tagged_count},attendants,pumps,fuel_grades,
  by_attendant:attendants,by_pump:pumps,by_fuel_grade:fuel_grades}
}
export function cashSummary(shift,cashups){
 const totals={attendants_cashed_up:cashups.length}
 for(const key of ['pts_total','declared_total','variance','declared_cash','declared_card','declared_mobile','declared_debtor'])totals[key]=sum(cashups,key)
 return {shift,cashups,totals}
}
export function dayEnd(d,action,b,q){
 const day=d.day||new Date(Date.now()+7200000).toISOString().slice(0,10)
 const previous=d.lastClose||''
 const shifts=d.shifts.filter(s=>!s.closed||s.closed>previous)
 const entries=d.events.filter(e=>e.action==='Sale'&&e.time>previous)
 const lines=d.fuel.filter(l=>l.time>previous)
 const status=()=>({station,day:d.day||day,closing:d.closing||'23:59',canClose:true,report:d.reports?.[q?.get('day')||day]||null,
  pending:lines.filter(l=>!l.paid).length,syncedAt:new Date().toISOString()})
 if(action==='schedule')d.closing=b.closing
 if(action==='status'||action==='schedule')return status()
 const sales=entries.flatMap(e=>e.lines)
 const deliveries=(d.deliveries||[]).filter(r=>new Date(r.closed).toISOString()>previous).flatMap(r=>r.receipts.map(t=>({
  ref:r.form.reference,tank:t.tank.id,supplier:r.form.supplier,litres:t.expected,note:t.expected,estimated:false})))
 const result=buildClosing({currency:d.region.currency,missing:[],allowance:0,refunds:0,discounts:sum(entries,'discount')/100,
  shifts:shifts.map(s=>({id:s.id,cashier:'Demo',closed:!!s.closed,expected:totals(d,s).cash/100,actual:(s.counted??0)/100,sales:totals(d,s).income/100})),
  fuel:lines.map(l=>({ref:l.ticket,grade:l.name,pump:l.pump,nozzle:1,attendant:l.attendant,litres:l.litres,amount:l.price/100,status:l.paid?'Completed':'Unpaid'})),
  shop:sales.filter(l=>l.shop).map(l=>({item:l.name,units:l.qty,amount:l.qty*l.price/100})),
  tenders:entries.flatMap(e=>e.parts.map(p=>({ref:e.id,method:p.method,amount:p.value/100,settled:p.value/100,status:'Completed'}))),
  tanks:Object.entries(d.tanks).map(([product,closing],i)=>{
   const id=String(i+1),sold=sum(lines.filter(l=>l.name===product),'litres'),received=sum(deliveries.filter(l=>l.tank===id),'litres')
   return {id,opening:closing+sold-received,closing,product,sold,received}
  }),meters:Array.from({length:6},(_,i)=>({id:(i+1)+'/1',opening:10000,closing:10000+sum(lines.filter(l=>l.pump===i+1),'litres')})),
  deliveries,accounts:[],expenses:readExpenses(station).filter(e=>e.date===day)})
 const review={station,day,version:JSON.stringify([day,result.net,lines.length,entries.length]),result,canClose:true}
 if(action==='validate')return review
 if(action!=='close'||!b.confirm||b.version!==review.version||result.issues.some(i=>i.blocking))throw Error('Review outstanding day-end checks.')
 d.day=new Date(Date.parse(day)+86400000).toISOString().slice(0,10)
 d.lastClose=new Date().toISOString()
 d.reports??={}
 d.reports[day]={...review,manager:'Demo',approvals:b.approvals,closedAt:d.lastClose,next:d.day}
 return status()
}
