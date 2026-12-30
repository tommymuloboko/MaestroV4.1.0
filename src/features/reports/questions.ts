export const examples=[
 'What is the peak hour for this station?',
 'Which hour had the highest sales today?',
 'Which pump sold the most diesel this week?',
 'How much did we sell today?',
 'Which attendant sold the most litres this month?',
 'How many unpaid transactions are there this shift?',
 'What were sales by day over the last 7 days?',
 'Which cashier gave the most discounts this month?',
 'Who had the biggest cash shortage last month?',
 'How many voids were there this week?'
]
const dayMs=86400000
export const localDay=(date:Date)=>new Date(date.getTime()+2*3600000).toISOString().slice(0,10)
export function period(q:string,now:Date){
 const today=localDay(now),date=new Date(today)
 const offset=(n:number)=>new Date(date.getTime()+n*dayMs).toISOString().slice(0,10)
 const monday=-(date.getUTCDay()+6)%7
 const month=today.slice(0,8)+'01'
 const range=(from:string,label:string,to=today)=>({from,to,label})
 if(/\b(this|current|active|open) shift\b/.test(q))return range(today,'current shift')
 const last=q.match(/\blast (\d{1,3}) days?\b/)
 if(last&&+last[1]>0&&+last[1]<=366)return range(offset(1-Number(last[1])),last[0])
 if(q.includes('yesterday'))return range(offset(-1),'yesterday',offset(-1))
 if(q.includes('today'))return range(today,'today')
 if(q.includes('last week'))return range(offset(monday-7),'last week',offset(monday-1))
 if(q.includes('this week'))return range(offset(monday),'this week')
 if(q.includes('last month')){
   const end=offset(-date.getUTCDate())
   return range(end.slice(0,8)+'01','last month',end)
 }
 if(q.includes('this year'))return range(today.slice(0,5)+'01-01','this year')
 if(q.includes('this month'))return range(month,'this month')
 if(/\b(last|past|next|ago|tomorrow|shift|since|between|from|january|february|march|april|may|june|july|august|september|october|november|december|20\d\d)\b/.test(q))return null
 return range(month,'this month (assumed)')
}
export function interpret(text:string,now=new Date()){
 if(typeof text!=='string'||text.length>300)return null
 const q=text.trim().toLowerCase(),dates=period(q,now)
 if(!dates||/\b(?:cash|credit) sales\b/.test(q)||/\b(profit\w*|margin\w*|variance|lost|loss\w*|customers?|accounts?|vehicle\w*|atg|tanks?|stock|dips?|ullage|temperature|shop|payment\w*|compare|forecast|refund\w*|branches|stations|vat|card|mobile)\b/.test(q))return null
 const hourly=/\b(?:peak|busiest|quietest|which|what) (?:sales |trading |transaction )?hours?\b|\b(?:by hour|hourly|when .*busiest)\b/.test(q)
 const fuel=q.match(/\b(diesel|petrol|kerosene|paraffin|lpg|unleaded)\b/)?.[1]||''
 const pump=Number(q.match(/\bpump\s*#?\s*(\d+)\b/)?.[1]||0)
 const unpaid=/\b(unpaid|outstanding)\b/.test(q)
 const paid=/\bpaid\b/.test(q)
 const metric=/discount/.test(q)?'discounts':/\b(void\w*|cancelled|canceled)\b/.test(q)?'voids':
   /\b(short|shortages?)\b/.test(q)?'cash shortage':
   /litres?|liters?|volume|dispensed|pumped/.test(q)?'litres':
   /how many|number of|count|transactions?|tickets?/.test(q)&&/sales?|transactions?|tickets?|fills?|unpaid/.test(q)?'transactions':
   /revenue|income|takings|money|worth|value|amount|how much|sales?/.test(q)&&/sales?|revenue|income|takings|sell|sold|fuel|unpaid|diesel|petrol/.test(q)?'fuel sales':
   hourly?'transactions':/\bsold\b/.test(q)?'litres':unpaid?'transactions':null
 if(!metric||metric==='cash shortage'&&dates.label==='current shift'||paid&&unpaid||pump>2147483647||/how many (pumps|attendants|cashiers)/.test(q))return null
 const journal=metric==='discounts'||metric==='voids'||metric==='cash shortage'
 if(hourly&&/attendant|staff|cashier|by day|daily/.test(q))return null
 const group=hourly?'hour':/by day|daily|which day/.test(q)?'day':/attendant|staff/.test(q)?'attendant':
   /\bpumps?\b/.test(q)?'pump':/cashier/.test(q)?'cashier':/who/.test(q)?journal?'cashier':'attendant':
   journal?'cashier':'fuel'
 if(journal&&(fuel||pump||unpaid||paid||!['cashier','day'].includes(group))||!journal&&group==='cashier')return null
 return {metric,group,dates,fuel,pump,unpaid,paid,journal,lowest:/least|fewest|lowest|smallest|quietest/.test(q),
   rank:hourly||/\b(which|who|most|highest|least|fewest|lowest|smallest|top|best|biggest)\b/.test(q)}
}
export function hourLabel(stamp:string){
 const hour=stamp.slice(11,13)
 return hour+':00–'+String((Number(hour)+1)%24).padStart(2,'0')+':00'
}
export type Plan=NonNullable<ReturnType<typeof interpret>>
export type Row={label:string,value:number}
export function respond(plan:Plan|null,rows:Row[],symbol='K'){
 if(!plan)return {answer:'I could not match this question to a station report. Try one of the examples below.',plan:null,rows:[],source:''}
 const {metric,dates,lowest,rank,unpaid,paid}=plan
 const source=metric==='cash shortage'?'Reconciled shifts by closing date and recorded shift cashier. Only shortfalls are counted.':
   plan.journal?'Cashier POS journal. Discounts are taken from completed sales. Voids count recorded void actions.':
   'Completed pump tickets · '+(unpaid?'unpaid only':paid?'paid only':'paid and unpaid')+' · shop sales excluded'
 const fmt=(n:number)=>{
   const count=metric==='transactions'||metric==='voids'
   const value=n.toLocaleString('en-GB',{minimumFractionDigits:count?0:2,maximumFractionDigits:count?0:2})
   return count?value:metric==='litres'?value+' L':symbol+' '+value
 }
 const sorted=rows.filter(r=>r.value>0).sort((a,b)=>(lowest?1:-1)*(a.value-b.value)||a.label.localeCompare(b.label))
 const top=sorted[0],total=sorted.reduce((n,r)=>n+r.value,0)
 const description=[unpaid?'unpaid':paid?'paid':'',plan.fuel,metric].filter(Boolean).join(' ')
 const ties=top?sorted.filter(r=>r.value===top.value).length:0
 const when=dates.label==='current shift'?'during the current shift':dates.label.startsWith('last ')&&/\d/.test(dates.label)?'over the '+dates.label:dates.label
 const leader=top?.label+(ties>1?' and '+(ties-1)+' more tied for':' had')
 const answer=!top?'No matching records for '+dates.label+'.':
   plan.group==='hour'?(ties>1?sorted.slice(0,ties).map(r=>r.label).join(', ')+' tied for':top.label+' had')+
     ' the '+(metric==='transactions'?(lowest?'fewest':'most'):(lowest?'lowest':'highest'))+' '+description+
     ' '+when.replace(' (assumed)','')+' — '+fmt(top.value)+(ties>1?' each.':'.'):
   rank&&metric==='litres'&&!paid&&!unpaid&&ties===1?top.label+' sold the '+(lowest?'least':'most')+' '+(plan.fuel||'fuel')+' '+when+' — '+fmt(top.value)+'.':
   rank?leader+' the '+(lowest?'lowest':'highest')+' '+description+' '+when+' — '+fmt(top.value)+'.':
   'Total '+description+' '+when+' — '+fmt(total)+'.'
 return {answer,plan,source,total:fmt(total),groups:sorted.length,rows:sorted.slice(0,plan.group==='hour'?24:15).map(r=>({...r,display:fmt(r.value)}))}
}
export type Answer=ReturnType<typeof respond>|ReturnType<typeof tankAnswer>
export const tankExamples=[
 'Show all ATG tanks',
 'Show tank stock at the end of the last shift',
 'How much diesel is in stock?',
 'Which tank has the lowest fill percentage?',
 'Which tank has the most available space?',
 'What is the temperature in tank 2?',
 'Show water levels in all tanks',
 'What is the capacity of each tank?',
 'Which tanks are below 30%?',
 'Show ATG alarms',
 'Show tank 1 product height',
 'Show closing tank stock yesterday',
 'Compare manual dips with ATG this month',
 'Show manual dips by tank',
 'What was the tank stock change last week?'
]
export function tankQuestion(text:string,now=new Date()){
 if(typeof text!=='string'||text.length>300)return null
 const q=text.toLowerCase()
 if(!/\b(tanks?|atg|ullage|dips?|water level|fuel level|fuel stock|stock|tank\d+|temperature|fuel remaining)\b/.test(q)||
   /\b(sales?|sold|customers?|shop|profit|pumps?|deliver\w*|offload\w*|forecast|loss|leak\w*|average|online|offline|cost|value|money|worth|price|inventory items)\b/.test(q))return null
 const lastShift=/\b(last|previous) shift\b/.test(q)
 const dates=period(q.replace(/(last|previous) shift/g,''),now)
 if(!dates||/current shift/.test(dates.label)&&/closing|opening|manual|dip|change/.test(q))return null
 const tank=Number(q.match(/\btank\s*(?:no\.?|number|#)?\s*(\d+)/)?.[1]||0)
 const fuel=q.match(/\b(diesel|petrol|kerosene|paraffin|lpg|unleaded)\b/)?.[1]||''
 const limit=q.match(/\b(below|under|less than|above|over|more than)\s*(\d+(?:\.\d+)?)\s*(%|percent|litres?|liters?|l\b)/)
 if(tank>2147483647||(!limit&&/\b(below|under|less than|above|over|more than)\s*\d/.test(q)))return null
 const comparison=/compare|difference|variance|vs\b|versus/.test(q)||/manual/.test(q)&&/atg/.test(q)
 if(comparison&&!/manual|dip/.test(q))return null
 const pct=limit?['%','percent'].includes(limit[3]):/percent|%|how full|fill level|fullest|emptiest/.test(q)
 if(/\b(temperature|height|water level)\b/.test(q)&&/litres?|liters?/.test(q)&&!q.includes('water'))return null
 const metric=comparison?'manual minus ATG':/manual|dip/.test(q)?'manual dip':
  /stock change|stock movement|drawdown/.test(q)?'stock change':
  /opening/.test(q)?'opening stock':lastShift||/closing/.test(q)?'closing stock':
  /water/.test(q)?/volume|litres?|liters?/.test(q)?'water volume':'water level':
  /temperature|hottest|coldest/.test(q)?'temperature':/alarm/.test(q)?'alarms':
  /ullage|space|room|available capacity/.test(q)?'ullage':/capacity/.test(q)?'capacity':
  /height/.test(q)?'product height':pct?'fill percentage':'fuel stock'
 const shift=['manual minus ATG','manual dip','stock change','opening stock','closing stock'].includes(metric)
 const unit=metric==='temperature'?'°C':metric==='alarms'?'alarms':metric==='fill percentage'?'%':
   ['manual dip','manual minus ATG','product height','water level'].includes(metric)&&!/litres?|liters?/.test(q)?'mm':'L'
 if(lastShift&&!shift)return null
 if(limit&&((pct&&unit!=='%')||(!pct&&unit!=='L')))return null
 if(dates.label.endsWith('(assumed)')){
   dates.label=shift?'Latest closed shift':metric==='capacity'?'Configured tanks':'Latest ATG readings'
   dates.from=''
 }
 return {dates,metric,unit,shift,tank,fuel,group:'tank',pump:0,paid:false,unpaid:false,
   lowest:/lowest|least|coldest|smallest|emptiest/.test(q),rank:/most|highest|lowest|least|hottest|coldest|largest|smallest|fullest|emptiest/.test(q),
   threshold:limit?Number(limit[2]):null,below:!!limit&&['below','under','less than'].includes(limit[1])}
}
type TankPlan=NonNullable<ReturnType<typeof tankQuestion>>
export type TankReading={number:number,grade:string,capacity?:number,time?:string,litres?:number,temperature?:number,water?:number,waterVolume?:number,
 height?:number,ullage?:number,percent?:number,alarms?:number,status?:string,stock?:number,dip?:number,source?:string,manualDip?:number,manualLitres?:number}
export function tankAnswer(p:TankPlan,records:TankReading[],issue=''){
 const {metric,unit}=p
 const fmt=(value:number)=>value.toLocaleString('en-GB',{minimumFractionDigits:unit==='alarms'?0:2,maximumFractionDigits:2})+' '+unit
 const items=records.filter(t=>(!p.tank||t.number===p.tank)&&(!p.fuel||t.grade?.toLowerCase().includes(p.fuel)))
 const rows:{label:string,value:number,display:string,detail:string}[]=[]
 let missing=0
 for(const t of items){
   const label='Tank '+t.number+(t.grade?' · '+t.grade:'')
   const manual=unit==='mm'?t.source==='Manual'?t.dip:t.manualDip:t.source==='Manual'?t.litres:t.manualLitres
   const atg=unit==='mm'?t.dip:t.litres
   let value:number|undefined,extra=''
   switch(metric){
     case 'capacity':value=t.capacity;break
     case 'temperature':value=t.temperature;break
     case 'alarms':value=t.alarms;break
     case 'water volume':value=t.waterVolume;break
     case 'water level':value=t.water;break
     case 'product height':value=t.height;break
     case 'ullage':value=t.ullage??(t.capacity!=null&&t.litres!=null?t.capacity-t.litres:undefined);break
     case 'fill percentage':value=t.percent??(t.capacity&&t.capacity>0&&t.litres!=null?100*t.litres/t.capacity:undefined);break
     case 'manual dip':value=manual;break
     case 'manual minus ATG':
       if(t.source==='ATG'&&manual!=null&&atg!=null){
         value=manual-atg
         extra='Manual '+fmt(manual)+' · ATG '+fmt(atg)
       }
       break
     case 'opening stock':value=t.stock;break
     case 'stock change':if(t.litres!=null&&t.stock!=null)value=t.litres-t.stock;break
     default:value=t.litres
   }
   if(value==null||!Number.isFinite(value)){missing++;continue}
   if(p.threshold!=null&&!(p.below?value<p.threshold:value>p.threshold))continue
   const stamp=t.time&&metric!=='capacity'?new Date(Date.parse(t.time)+7200000).toISOString().slice(0,16).replace('T',' '):''
   if(metric==='fuel stock'){
     const fill=t.percent??(t.capacity&&t.capacity>0?100*value/t.capacity:undefined)
     extra=[fill!=null?fill.toFixed(1)+'% full':'',t.temperature!=null?t.temperature+' °C':'',t.water!=null?'Water '+t.water+' mm':'',t.status].filter(Boolean).join(' · ')
   }
   const detail=[stamp,extra||t.status||t.source].filter(Boolean).join(' · ')
   rows.push({label,value,display:fmt(value),detail})
 }
 rows.sort((a,b)=>(p.lowest?1:-1)*(a.value-b.value)||a.label.localeCompare(b.label))
 const total=unit==='L'||unit==='alarms'?fmt(rows.reduce((sum,r)=>sum+r.value,0)):''
 const top=rows[0]
 const answer=issue||(!top?(missing?'No usable readings for the requested tanks.':'No matching tanks or readings for this period.'):
   p.rank||rows.length===1?top.label+' · '+metric+' '+top.display+'.':
   rows.length+' tanks · '+metric+(total?' '+total:'')+'.')
 const source=(p.shift?'Latest closed shift in range'+(metric==='stock change'?' · closing minus opening':''):metric==='capacity'?'Configured tank capacities':'Last recorded ATG sample per tank in range')+
   (missing?' · Missing readings for '+missing+' tank(s) excluded':'')
 return {answer,plan:p,source,groups:rows.length,total,rows}
}

