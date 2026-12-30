import {addDays,differenceInCalendarDays,format} from 'date-fns'
import {position,type AccountBook} from './chartBook'
import type {Account,Period,Summary} from './ledger'
import type {Entry} from '../reports/financeData'
import type {Journal} from '../reports/paymentData'

export type Figure={label:string;value:number|null;total?:boolean}
export type Statement={title:string;figures:Figure[];note:string}
const item=(label:string,value:number|null,total=false):Figure=>({label,value,total})
const at=(date:string)=>new Date(date+'T12:00:00')
const cents=(n:number)=>Math.round(n*100)

export function statements(data:Summary,book:AccountBook){
  const cost=book.lines.reduce((n,a)=>n+(a.type==='Expense'&&a.group==='Cost of Sales'?data.movement[a.id]:0),0)
  const profit:Statement={
    title:'Profit & Loss (Income Statement)',
    figures:[item('Sales Revenue',data.sales),item('Cost of Sales',0-cost),item('Gross Profit',data.sales-cost,true),
      item('Operating Expenses',cost-data.expenses),item('Other Income',data.income-data.sales),item('Net Profit',data.profit,true)],
    note:'Cost of sales includes expenses posted to the Cost of Sales group. Inventory purchases stay in assets until expensed. Unrecorded costs and tax adjustments are excluded.'
  }
  const {assets,liabilities,equity}=position(data)
  const balance:Statement={title:'Balance Sheet',figures:[item('Total Assets',assets),item('Total Liabilities',liabilities),item('Total Equity',equity,true)],
    note:'Equity includes cumulative earnings through the selected end date.'}
  const groups=new Map(book.lines.map(a=>[a.id,a.group]))
  const cash=new Set(data.cash)
  let operating=0,investing=0,financing=0,initial=0
  const movements=[]
  for(const r of data.rows){
    if(cash.has(r.debit)===cash.has(r.credit))continue
    const incoming=cash.has(r.debit)
    const other=incoming?r.credit:r.debit
    const value=incoming?r.value:-r.value
    const group=groups.get(other)
    let activity='Operating'
    if(other==='opening'||'initial' in r&&r.initial){
      initial+=value
      activity='Opening balance'
    }else if(group==='Fixed Assets'){
      investing+=value
      activity='Investing'
    }else if(data.directory[other][2]==='Equity'||group==='Long-term Liabilities'){
      financing+=value
      activity='Financing'
    }else operating+=value
    movements.push({date:r.date,ref:r.ref,activity,memo:r.memo,value})
  }
  const cashFlow:Statement={title:'Cash Flow Statement',
    figures:[item('Operating Activities',operating),item('Investing Activities',investing),
      item('Financing Activities',financing),item('Net Cash Flow',operating+investing+financing,true)],
    note:'Excludes opening entries and transfers between cash and bank accounts. Fixed assets are investing. Equity and long-term liabilities are financing. Other movements are operating.'}
  const cashStart=data.cash.reduce((sum,id)=>sum+data.opening[id],0)
  return {profit,balance,cashFlow,movements,cashStart,initial}
}

export function trialBalance(data:Summary){
  const debits=new Map<Account,number>()
  for(const r of data.rows)debits.set(r.debit,(debits.get(r.debit)??0)+r.value)
  const accounts=data.keys.map(id=>{
    const [code,name,type]=data.directory[id]
    const debit=debits.get(id)??0,credit=debit-data.movement[id]
    const value=data.closing[id]
    return {id,code,name,type,opening:data.opening[id],debit,credit,value,dr:Math.max(0,value),cr:Math.max(0,0-value)}
  })
  return accounts.sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}))
}

// Every plotted point includes all activity from the first day through its label.
export function salesTrend(data:Summary,period:Period){
  const start=at(period.from),end=at(period.to)
  const length=differenceInCalendarDays(end,start)+1
  const points=Math.min(7,length)
  const rows=[...data.rows].sort((a,b)=>a.date.localeCompare(b.date))
  let sales=0,profit=0,index=0
  const earnings=(key:Account)=>['Income','Expense'].includes(data.directory[key][2])
  return Array.from({length:points},(_,i)=>{
    const date=addDays(start,Math.round(i*(length-1)/Math.max(points-1,1)))
    const day=format(date,'yyyy-MM-dd')
    while(index<rows.length&&rows[index].date<=day){
      const r=rows[index++]
      if(r.credit==='sales')sales+=r.value
      if(r.debit==='sales')sales-=r.value
      if(earnings(r.credit))profit+=r.value
      if(earnings(r.debit))profit-=r.value
    }
    return {day,label:format(date,length>365?'MMM yy':'dd MMM'),sales,profit}
  })
}

export function taxStatement(data:Summary,period:Period,entries:Entry[],journal:Journal,unavailable:boolean){
  const within=(date:string)=>date>=period.from&&date<=period.to
  const invoices=new Set(entries.filter(e=>e.type==='Invoice').map(e=>e.ref))
  const documents:{date:string;ref:string;source:string;taxable:number|null;output:number|null;input:number|null}[]=[]
  const covered=new Set<string>()
  const outputRates=new Set<number|undefined>(),inputRates=new Set<number|undefined>()
  const rateText=(rates:Set<number|undefined>)=>{
    const [rate]=rates
    return rates.size===1&&rate?' ('+rate+'%)':''
  }
  let omitted=0
  for(const e of entries){
    if(!within(e.date)||!['Invoice','Credit note'].includes(e.type))continue
    const sign=e.type==='Invoice'?1:-1
    if(e.vat)outputRates.add(undefined)
    covered.add(e.ref)
    documents.push({date:e.date,source:e.type,ref:e.ref,taxable:sign*cents(e.taxable),output:sign*cents(e.vat),input:null})
  }
  for(const sale of journal.payments){
    if(sale.status!=='Completed'||!within(sale.date)||invoices.has(sale.ref)||!sale.vat)continue
    const {taxable,amount}=sale.vat
    if(!Number.isSafeInteger(taxable)||!Number.isSafeInteger(amount))continue
    if(amount)outputRates.add(sale.vat.rates?.length?undefined:sale.vat.rate)
    covered.add(sale.ref)
    documents.push({date:sale.date,source:'POS receipt',ref:sale.ref,taxable:taxable-amount,output:amount,input:null})
  }
  const missingSales=new Set<string>()
  for(const row of data.rows){
    if(row.outputVat!==undefined&&!covered.has(row.ref)){
      if(row.outputVat)outputRates.add(row.vatRate)
      documents.push({date:row.date,ref:row.ref,source:row.memo,taxable:row.value-row.outputVat,output:row.outputVat,input:null})
      covered.add(row.ref)
    }
    if((row.credit==='sales'||row.debit==='sales')&&!covered.has(row.ref))missingSales.add(row.ref)
    if(row.inputVat===undefined)continue
    if(row.inputVat===null){omitted++;continue}
    if(row.inputVat)inputRates.add(row.vatRate)
    documents.push({date:row.date,ref:row.ref,source:row.memo,taxable:null,output:null,input:row.inputVat})
  }
  const outputDocs=documents.filter(d=>d.output!==null)
  const sum=(key:'taxable'|'output'|'input')=>documents.reduce((total,d)=>total+(d[key]??0),0)
  const salesKnown=outputDocs.length>0||!missingSales.size
  const output=salesKnown?sum('output'):null
  const input=unavailable||omitted?null:sum('input')
  const partial=!!missingSales.size||input===null
  const net=partial||output===null||input===null?null:output-input
  const note=['Recorded VAT from invoices, credit notes, itemised receipts and supplier documents. Matching invoices take precedence over receipts.',
    missingSales.size?missingSales.size+' sales or refund references lack VAT detail.':'',
    unavailable?'Supplier data unavailable.':omitted?omitted+' supplier documents lack VAT detail.':'',
    partial?'The net amount is unavailable until coverage is complete.':'Totals reflect the amounts entered on those documents.'].filter(Boolean).join(' ')
  const vat:Statement={title:'Sales Tax (VAT)',note,figures:[item('Taxable Sales',salesKnown?sum('taxable'):null),item('VAT'+rateText(outputRates)+' Output',output),
    item('VAT'+rateText(inputRates)+' Input (Purchases)',input===null?null:0-input),item('Net VAT Payable',net,true)]}
  return {vat,documents:documents.sort((a,b)=>b.date.localeCompare(a.date))}
}
