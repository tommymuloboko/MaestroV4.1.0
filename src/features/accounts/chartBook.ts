import {accounts,chart,channels,type Account,type AccountType,type Directory,type Posting,type Summary} from './ledger'
import {getLocalDayKey} from '@/lib/utils/dayKey'

export type Group={name:string;type:AccountType}
export type Line={id:Account;code:string;name:string;type:AccountType;group:string;active:boolean}
export type Entry=Posting & {author:string;initial?:Account}
export type AccountBook={
  lines:Line[];groups:Group[];entries:Entry[];pageSize:number;showZero:boolean;revision:number
}
export const types:AccountType[]=['Asset','Liability','Equity','Income','Expense']
export const pageSizes=[10,20,50,100]
export const isSystem=(id:Account)=>Object.hasOwn(chart,id)
export const isBalanceSheet=(type:AccountType)=>type!=='Income'&&type!=='Expense'
export const bankGroup='Cash & Bank'
const baseGroups:Record<AccountType,string>={
  Asset:'Current Assets',Liability:'Current Liabilities',Equity:'Equity',Income:'Revenue',Expense:'Operating Expenses'
}
export function initialBook():AccountBook{
  const lines=accounts.map(id=>{
    const [code,name,type]=chart[id]
    return {id,code,name,type,group:baseGroups[type],active:true}
  })
  const groups:Group[]=types.map(type=>({name:baseGroups[type],type}))
  groups.push({name:bankGroup,type:'Asset'},{name:'Fixed Assets',type:'Asset'},
    {name:'Long-term Liabilities',type:'Liability'},{name:'Cost of Sales',type:'Expense'},{name:'Other Income',type:'Income'})
  return {lines,groups,entries:[],showZero:true,pageSize:10,revision:0}
}
export function directory(book:AccountBook){
  const result:Directory={...chart}
  for(const a of book.lines)result[a.id]=[a.code,a.name,a.type]
  return result
}
export function cashKeys(book:AccountBook):Account[]{
  return [...channels,...book.lines.filter(a=>!isSystem(a.id)&&a.group===bankGroup).map(a=>a.id)]
}
export function position(data:Summary){
  const total=(type:AccountType)=>data.keys.reduce((sum,id)=>sum+(data.directory[id][2]===type?data.closing[id]:0),0)
  const assets=total('Asset'),liabilities=0-total('Liability')
  // Include earnings still held in the income and expense accounts.
  const equity=0-total('Equity')-total('Income')-total('Expense')
  return {assets,liabilities,equity,net:assets-liabilities}
}
export const displayBalance=(type:AccountType,value:number)=>type==='Asset'||type==='Liability'?value:0-value
const norm=(value:string)=>value.trim().toLowerCase()
const check=(ok:unknown,message:string)=>{if(!ok)throw Error(message)}
const validDay=(day:string)=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&getLocalDayKey(new Date(day+'T12:00:00'))===day
export function validate(book:AccountBook){
  const groups=new Set<string>(),codes=new Set<string>(),ids=new Set<string>(),names=new Set<string>()
  for(const g of book.groups){
    check(types.includes(g.type)&&g.name.trim()&&g.name.length<=60,'Enter a group name and account type.')
    check(!groups.has(norm(g.name)),'An account group with this name already exists.')
    groups.add(norm(g.name))
  }
  for(const a of book.lines){
    check(/^[A-Za-z0-9][A-Za-z0-9.-]{0,19}$/.test(a.code),'Enter a code of up to 20 letters, numbers, dots or hyphens.')
    check(a.name.trim()&&a.name.length<=100,'Enter an account name of up to 100 characters.')
    check(!ids.has(a.id)&&!codes.has(norm(a.code)),'Duplicate account code '+a.code+'.')
    check(!names.has(norm(a.name)),'An account named '+a.name+' already exists.')
    check(book.groups.some(g=>g.name===a.group&&g.type===a.type),'Select a valid '+a.type+' group for '+a.name+'.')
    check(typeof a.active==='boolean'&&(a.id.startsWith('custom:')||isSystem(a.id)),'Invalid account record.')
    if(Object.hasOwn(chart,a.id)){
      const [code,,type]=chart[a.id as keyof typeof chart]
      check(a.active&&a.code===code&&a.type===type,'Linked accounts must keep their code, type and active status.')
    }
    ids.add(a.id);codes.add(norm(a.code));names.add(norm(a.name))
  }
  check(accounts.every(id=>ids.has(id)),'Missing linked account.')
  const openings=new Set<Account>()
  for(const row of book.entries){
    check(ids.has(row.debit)&&ids.has(row.credit)&&row.debit!==row.credit,'Choose two different accounts.')
    check(Number.isSafeInteger(row.value)&&row.value>0&&validDay(row.date)&&row.memo.trim(),'Invalid journal entry.')
    if(row.initial){
      check(!openings.has(row.initial),'An opening entry already exists for this account. Use a journal adjustment.')
      check(row.initial!=='opening'&&[row.debit,row.credit].includes('opening')&&[row.debit,row.credit].includes(row.initial),'Invalid opening balance.')
      openings.add(row.initial)
    }
  }
  check(pageSizes.includes(book.pageSize)&&typeof book.showZero==='boolean'&&Number.isSafeInteger(book.revision),'Invalid chart settings.')
  return book
}
export const storageKey=(server:string,company:string|undefined,station:string)=>
  'maestro.accounts.v1:'+JSON.stringify([server,company,station])
export function loadBook(key:string):AccountBook{
  const raw=localStorage.getItem(key)
  return raw===null?initialBook():validate(JSON.parse(raw))
}
export function saveBook(key:string,next:AccountBook){
  const saved=loadBook(key)
  check(saved.revision===next.revision,'The chart has changed. Refresh before saving.')
  const updated=validate({...next,revision:next.revision+1})
  localStorage.setItem(key,JSON.stringify(updated))
  return updated
}
export function recordEntry(book:AccountBook,entry:Omit<Entry,'ref'|'value'>,amount:string,today:string):AccountBook{
  const account=(id:Account)=>book.lines.find(a=>a.id===id)
  check(account(entry.debit)?.active&&account(entry.credit)?.active,'Select two active accounts.')
  check(validDay(entry.date)&&entry.date<=today,'Choose a valid posting date up to today.')
  check(entry.memo.trim(),'Enter a description for this entry.')
  check(/^\d{1,11}(\.\d{1,2})?$/.test(amount)&&Number(amount)>0,'Enter a positive amount with up to two decimals.')
  if(entry.initial){
    const line=account(entry.initial)
    check(line&&isBalanceSheet(line.type),'Opening balances require a balance sheet account.')
  }
  const ref=(entry.initial?'OB-':'JE-')+String(book.entries.length+1).padStart(5,'0')
  const row={...entry,ref,value:Math.round(Number(amount)*100)}
  return validate({...book,entries:[row,...book.entries]})
}
