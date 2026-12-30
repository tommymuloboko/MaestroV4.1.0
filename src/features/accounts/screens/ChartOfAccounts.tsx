import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState,type ReactNode} from 'react'
import {Link} from 'react-router-dom'
import {Menu,Pagination} from '@mantine/core'
import {notifications} from '@mantine/notifications'
import {
  IconCalculator,IconCash,IconChartBar,IconCheck,IconDatabase,IconDots,IconDownload,
  IconFileText,IconList,IconPencil,IconPlus,IconScale,IconSearch,
  IconSettings,IconShoppingCart,IconStack2,IconTrendingUp,IconUpload,IconX,
} from '@tabler/icons-react'
import {useAccess} from '@/features/access/useAccess'
import {paths} from '@/routes/paths'
import type {Account,AccountType,Period,Summary} from '../ledger'
import {displayBalance,isBalanceSheet,isSystem,pageSizes,position,types,type AccountBook,type Line} from '../chartBook'
import {workbook} from '../chartFiles'
import {AccountForm,type Task} from './AccountForm'
import './chartOfAccounts.css'

const tabs=[
  ['chart','Chart of Accounts',IconList],['groups','Account Groups',IconStack2],
  ['journal','Journal Entries',IconFileText],['opening','Opening Balances',IconScale],
  ['settings','Account Settings',IconSettings]
] as const
type Tab=typeof tabs[number][0]
type Props={book:AccountBook;save:(book:AccountBook)=>void;data:Summary;currency:string;unavailable:boolean;
  today:string;period:Period;author:string;back:()=>void;onPeriod:(from:string,to:string)=>void}
const decimal=(value:number)=>(Math.abs(value)/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
const format=(value:number)=>value<0?'('+decimal(value)+')':decimal(value)
const sanitize=(value:string)=>value.toLowerCase().trim()
const dateText=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
const errorText=(e:unknown)=>e instanceof Error?e.message:'Unable to complete this action.'
const kinds={Asset:IconCash,Liability:IconScale,Equity:IconStack2,Income:IconChartBar,Expense:IconShoppingCart}
function Kind({type}:{type:AccountType}){
  const Icon=kinds[type]
  return <span className={'coa-pill '+type}><Icon/>{type}</span>
}
function Metrics({data,currency,unavailable}:Pick<Props,'data'|'currency'|'unavailable'>){
  useUiLanguage();
  const {assets,liabilities,equity,net}=position(data)
  const cards=[
    ['Total Assets',assets,IconTrendingUp,'Asset','All asset balances'],
    ['Total Liabilities',liabilities,IconDatabase,'Liability','All liability balances'],
    ['Total Equity',equity,IconStack2,'Equity','Equity including cumulative earnings'],
    ['Net Position',net,IconCalculator,'Asset','Assets less liabilities']
  ] as const
  return <div className="coa-metrics">{cards.map(([title,value,Icon,style,tip])=>
    <div key={title} className={style} title={unavailable?uiText('ui.Supplier_activity_unavailable'):tip}>
      <i><Icon stroke={2.4}/></i><div><span>{title}</span><strong>{unavailable?uiText('ui.Unavailable'):currency+' '+format(value)}</strong></div>
    </div>)}</div>
}
function Search({text,onChange,placeholder}:{text:string;onChange:(text:string)=>void;placeholder:string}){
  return <label className="coa-search"><IconSearch/><input type="search" aria-label={placeholder} value={text}
    onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>
}
function Grid({headers,children,empty}:{headers:ReactNode[];children:ReactNode;empty:boolean}){
  useUiLanguage();
  return <div className="coa-grid"><table className="plain-table">
    <thead><tr>{headers.map((text,i)=><th key={i}>{text}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table>{empty&&<p className="coa-empty">{uiText('ui.No_matching_records_Try_another_search_or_filter')}</p>}</div>
}
function Pager({count,size,changeSize,page,go,unit}:{count:number;size:number;changeSize:(n:number)=>void;page:number;go:(n:number)=>void;unit:string}){
  useUiLanguage();
  const pages=Math.max(1,Math.ceil(count/size))
  const current=Math.min(page,pages)
  return <footer className="coa-pager">
    <span>{uiText('ui.Showing') + ' '}{count?(current-1)*size+1:0} – {Math.min(current*size,count)}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{count} {unit}</span>
    <label>{uiText('ui.Rows_per_page')}<select value={size} onChange={e=>changeSize(Number(e.target.value))}>{pageSizes.map(n=><option key={n}>{n}</option>)}</select></label>
    <Pagination total={pages} value={current} onChange={go} siblings={1} color="#cb004b" radius="md" size="sm" gap={4}/>
  </footer>
}

export function ChartOfAccounts(props:Props){
  useUiLanguage();
  const {book,data,currency,period,today,onPeriod,author,back,unavailable}=props
  const {can,allows}=useAccess()
  const write=can('accounts.post')
  const [tab,setTab]=useState<Tab>('chart')
  const [task,open]=useState<Task>()
  const [search,query]=useState('')
  const [type,filterType]=useState('')
  const [status,filterStatus]=useState('')
  const [group,filterGroup]=useState('')
  const [selected,select]=useState<Account[]>([])
  const [account,filterAccount]=useState<Account|''>('')
  const [size,setSize]=useState(book.pageSize)
  const [page,setPage]=useState(1)
  const lines=[...book.lines].sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}))
  const missing=(id:Account)=>unavailable&&(id==='stock'||id==='suppliers')
  const balance=(a:Line)=>missing(a.id)?null:displayBalance(a.type,data.closing[a.id])
  const matches=(a:Line)=>sanitize(a.code+' '+a.name).includes(sanitize(search))
  const rows=lines.filter(a=>matches(a)&&(!group||group===a.group)&&(!type||a.type===type)&&
    (!status||(status==='Active')===a.active)&&(book.showZero||balance(a)!==0))
  function reset(){
    setPage(1);select([])
  }
  function navigate(to:Tab){
    setTab(to);reset();query('');filterType('');filterStatus('');filterGroup('');filterAccount('')
  }
  function save(next:AccountBook,date?:string){
    props.save(next)
    if(date&&task?.action==='journal'&&(date<period.from||date>period.to))onPeriod(date<period.from?date:period.from,date>period.to?date:period.to)
    if(task?.action==='account'||task?.action==='import')navigate('chart')
    if(task?.action==='journal'){navigate('journal');setPage(1)}
    if(task?.action==='group')navigate('groups')
    if(!task)setSize(next.pageSize)
    open(undefined);select([])
    notifications.show({color:'green',message:date?uiText('ui.Entry_posted'):uiText('ui.Chart_of_accounts_saved')})
  }
  const pageRows=<T,>(items:T[])=>{
    const start=(Math.min(page,Math.max(1,Math.ceil(items.length/size)))-1)*size
    return items.slice(start,start+size)
  }
  const pagination=(count:number,unit:string)=><Pager count={count} size={size} page={page} go={setPage}
    changeSize={n=>{setSize(n);setPage(1)}} unit={unit}/>
  const searchField=(placeholder:string)=><Search text={search} placeholder={placeholder} onChange={v=>{query(v);reset()}}/>
  const chosen=rows.filter(a=>selected.includes(a.id))
  const current=pageRows(rows)
  const all=current.length>0&&current.every(a=>selected.includes(a.id))
  const toggle=(ids:Account[],add:boolean)=>select(old=>add?[...new Set([...old,...ids])]:old.filter(k=>!ids.includes(k)))
  const journal=data.rows.filter(r=>(!account||account===r.credit||account===r.debit)&&
    sanitize([r.date,r.ref,r.memo,...data.directory[r.debit],...data.directory[r.credit]].join(' ')).includes(sanitize(search)))
  const opening=lines.filter(a=>isBalanceSheet(a.type)&&matches(a))
  const initial=new Map(book.entries.filter(e=>e.initial).map(e=>[e.initial,e]))
  const canOpen=(a:Line)=>write&&a.active&&a.id!=='opening'&&isBalanceSheet(a.type)&&!initial.has(a.id)&&!missing(a.id)
  const dayRange=<div className="coa-range">
    <label>{uiText('ui.From')}<input type="date" max={period.to} value={period.from} onChange={e=>{
      if(e.target.value&&e.target.validity.valid){onPeriod(e.target.value,period.to);reset()}
    }}/></label>
    <label>{uiText('ui.To')}<input type="date" min={period.from} max={today} value={period.to} onChange={e=>{
      if(e.target.value&&e.target.validity.valid){onPeriod(period.from,e.target.value);reset()}
    }}/></label></div>
  function ledger(id:Account){navigate('journal');filterAccount(id)}
  async function download(){
    try{
      await workbook(chosen.length?chosen:rows,a=>{
        const n=balance(a)
        return n==null?null:n/100
      },currency)
    }catch(e){notifications.show({color:'red',message:errorText(e)})}
  }
  return <section className="coa">
    <header className="coa-heading">
      <IconDatabase stroke={2.4}/>
      <div><button type="button" onClick={back} title={uiText('ui.Back_to_Accounting_overview')}>{uiText('ui.Accounting')}</button>
        <h1>{uiText('ui.Chart_of_Accounts')}</h1><p>{uiText('ui.Manage_your_station_s_accounts_categories_and_opening_balances')}</p></div>
      {period.to!==today&&<button className="coa-btn" onClick={()=>onPeriod(period.from,today)}>{uiText('ui.As_of') + ' '}{dateText(period.to)}{' ' + uiText('ui.Show_today')}</button>}
    </header>
    <nav aria-label={uiText('ui.Chart_of_Accounts')} className="coa-tabs">{tabs.map(([key,label,Icon])=>
      <button key={key} aria-current={key===tab?'page':undefined} onClick={()=>navigate(key)}><Icon/>{label}</button>)}</nav>
    {tab==='chart'&&<>
      <Metrics {...props}/>
      <div className="coa-tools">
        {searchField('Search accounts by name or code...')}
        <select aria-label={uiText('ui.Account_type')} value={type} onChange={e=>{filterType(e.target.value);reset()}}>
          <option value="">{uiText('ui.All_Account_Types')}</option>{types.map(t=><option key={t}>{t}</option>)}
        </select>
        <select aria-label={uiText('ui.Account_status')} value={status} onChange={e=>{filterStatus(e.target.value);reset()}}>
          <option value="">{uiText('pos.otpOrders.allStatuses')}</option><option>Active</option><option>Inactive</option>
        </select>
        <div className="coa-buttons">
          <button className="coa-btn" disabled={!write} onClick={()=>open({action:'import'})}><IconUpload/>{uiText('ui.Import')}</button>
          <button className="coa-btn" disabled={!can('reports.export')||!rows.length} onClick={download}><IconDownload/>{uiText('common.export')}{chosen.length?' ('+chosen.length+')':''}</button>
          <button className="coa-btn primary" disabled={!write} onClick={()=>open({action:'account'})}><IconPlus/>{uiText('pos.accounts.newAccount')}</button>
        </div>
      </div>
      {group&&<button className="coa-btn" onClick={()=>{filterGroup('');reset()}}>{group}<IconX/></button>}
      <div className="coa-list">
        <Grid empty={!rows.length} headers={[
          <input type="checkbox" aria-label={uiText('ui.Select_page')} checked={all} disabled={!current.length}
            ref={el=>{if(el)el.indeterminate=!all&&current.some(a=>selected.includes(a.id))}}
            onChange={e=>toggle(current.map(a=>a.id),e.target.checked)}/>,
          'Code','Account Name','Type','Account Group','Balance ('+currency+')','Status','Actions']}>
          {current.map(a=>{
            const value=balance(a)
            return <tr key={a.id} aria-selected={selected.includes(a.id)}>
              <td><input aria-label={'Select '+a.name} type="checkbox" checked={selected.includes(a.id)} onChange={e=>toggle([a.id],e.target.checked)}/></td>
              <td>{a.code}</td><td><button className="coa-link" onClick={()=>ledger(a.id)} title={'View journal for '+a.name}>{a.name}</button></td>
              <td><Kind type={a.type}/></td><td>{a.group}</td>
              <td className={value!==null&&value<0?'coa-negative':''}>{value===null?uiText('ui.Unavailable'):format(value)}</td>
              <td><span className={'coa-state '+(a.active?'active':'')}>{a.active?uiText('settings.attendantsPanel.tagActive'):uiText('common.inactive')}</span></td>
              <td><div className="coa-actions">
                <button disabled={!write} aria-label={'Edit '+a.name} onClick={()=>open({action:'account',line:a})}><IconPencil/></button>
                <Menu position="bottom-end" shadow="md" width={200}>
                  <Menu.Target><button aria-label={'Actions for '+a.name}><IconDots/></button></Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item onClick={()=>ledger(a.id)}>{uiText('ui.View_journal_entries')}</Menu.Item>
                    {canOpen(a)&&<Menu.Item onClick={()=>open({action:'opening',line:a})}>{uiText('ui.Set_opening_balance')}</Menu.Item>}
                    {write&&a.active&&<Menu.Item onClick={()=>open({action:'journal',line:a})}>{uiText('ui.New_journal_entry')}</Menu.Item>}
                    {write&&!isSystem(a.id)&&<Menu.Item onClick={()=>open({action:'status',line:a})}>{a.active?uiText('rfidTags.deactivate'):uiText('ui.Activate')}{' ' + uiText('ui.account')}</Menu.Item>}
                  </Menu.Dropdown>
                </Menu>
              </div></td>
            </tr>
          })}
        </Grid>
      </div>
      {pagination(rows.length,'accounts')}
    </>}
    {tab==='groups'&&<>
      <div className="coa-section"><h2>{uiText('ui.Account_Groups')}</h2>
        <button className="coa-btn primary" disabled={!write} onClick={()=>open({action:'group'})}><IconPlus/>{uiText('ui.New_Group')}</button></div>
      <Grid headers={['Account Group','Type','Accounts','Active','Balance ('+currency+')','']} empty={false}>
        {book.groups.map(g=>{
          const items=lines.filter(a=>a.group===g.name)
          const sum=items.some(a=>missing(a.id))?null:items.reduce((n,a)=>n+(balance(a)??0),0)
          return <tr key={g.name}><td>{g.name}</td><td><Kind type={g.type}/></td><td>{items.length}</td>
            <td>{items.filter(a=>a.active).length}</td><td>{sum===null?uiText('ui.Unavailable'):format(sum)}</td>
            <td><button className="coa-link" onClick={()=>{navigate('chart');filterGroup(g.name)}}>{uiText('ui.View_accounts')}</button></td></tr>
        })}
      </Grid>
    </>}
    {tab==='journal'&&<>
      <div className="coa-section"><h2>{uiText('ui.Journal_Entries')}</h2>{dayRange}
        <button className="coa-btn primary" disabled={!write} onClick={()=>open({action:'journal'})}><IconPlus/>{uiText('ui.New_Journal_Entry')}</button></div>
      <div className="coa-tools">
        {searchField('Search journal entries...')}
        <select aria-label={uiText('ui.Journal_account')} value={account} onChange={e=>{filterAccount(e.target.value as Account|'');reset()}}>
          <option value="">{uiText('ui.All_accounts')}</option>{lines.map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select>
        {account&&!missing(account)&&<span>{uiText('ui.Closing_balance') + ' '}<b>{currency} {format(displayBalance(data.directory[account][2],data.closing[account]))}</b></span>}
      </div>
      <Grid empty={!journal.length} headers={['Date','Reference','Description','Debit','Credit','Amount ('+currency+')']}>
        {pageRows(journal).map((r,i)=><tr key={i}><td>{dateText(r.date)}</td><td>{r.ref}</td>
          <td>{r.memo}{'author' in r&&<small> · {String(r.author)}</small>}</td>
          <td>{data.directory[r.debit][1]}</td><td>{data.directory[r.credit][1]}</td><td>{decimal(r.value)}</td></tr>)}
      </Grid>
      {pagination(journal.length,'entries')}
    </>}
    {tab==='opening'&&<>
      <div className="coa-section"><h2>{uiText('ui.Opening_Balances')}</h2>{dayRange}</div>
      <p>{uiText('ui.Opening_balances_include_activity_before') + ' '}{dateText(period.from)}{uiText('ui.Enter_a_starting_balance_dated_before_that_day_to_include_it_in')}</p>
      <div className="coa-tools">{searchField('Search accounts by name or code...')}<strong>{uiText('ui.Amounts_in') + ' '}{currency}</strong></div>
      <Grid empty={!opening.length} headers={['Code','Account Name','Opening','Debits','Credits','Closing','Starting entry']}>
        {pageRows(opening).map(a=>{
          const debit=data.rows.reduce((n,r)=>n+(r.debit===a.id?r.value:0),0)
          const entry=initial.get(a.id)
          return <tr key={a.id}><td>{a.code}</td><td><button className="coa-link" onClick={()=>ledger(a.id)}>{a.name}</button></td>
            {missing(a.id)?<td colSpan={4}>{uiText('ui.Unavailable')}</td>:<>
              <td>{format(displayBalance(a.type,data.opening[a.id]))}</td><td>{decimal(debit)}</td>
              <td>{decimal(debit-data.movement[a.id])}</td><td>{format(balance(a)!)}</td></>}
            <td>{entry?entry.ref+' · '+dateText(entry.date):canOpen(a)?
              <button className="coa-link" onClick={()=>open({action:'opening',line:a})}>{uiText('ui.Enter_balance')}</button>:'—'}</td></tr>
        })}
      </Grid>
      {pagination(opening.length,'accounts')}
    </>}
    {tab==='settings'&&<>
      <h2>{uiText('ui.Account_Settings')}</h2>
      <form className="coa-settings" onSubmit={e=>{
        e.preventDefault()
        const values=new FormData(e.currentTarget)
        try{save({...book,pageSize:Number(values.get('size')),showZero:values.has('zero')})}
        catch(error){notifications.show({color:'red',message:errorText(error)})}
      }}>
        <label>{uiText('ui.Default_rows_per_page')}<select name="size" defaultValue={book.pageSize}>{pageSizes.map(n=><option key={n}>{n}</option>)}</select></label>
        <label className="coa-check"><input name="zero" type="checkbox" defaultChecked={book.showZero}/>{uiText('ui.Show_zero_balances_in_the_chart')}</label>
        <button className="coa-btn primary" disabled={!write}><IconCheck/>{uiText('ui.Save_Settings')}</button>
      </form>
      <div className="coa-settings"><h3>{uiText('ui.Related_accounts')}</h3>
        <div className="acc-links">
          <Link to={paths.fuelPos}>{uiText('ui.Fuel_POS_accounts')}</Link>
          <Link to="/customers/credit">{uiText('ui.Credit_customers')}</Link>
          <Link to={paths.debtors}>{uiText('ui.Legacy_debtors')}</Link>
          {allows('/inventory/invoice')&&<Link to="/inventory/invoice">{uiText('ui.Supplier_invoices')}</Link>}
        </div>
      </div>
      <p>{uiText('ui.Accounts_opening_entries_manual_journals_and_settings_are_saved')}</p>
    </>}
    {task&&<AccountForm task={task} book={book} close={()=>open(undefined)} save={save} currency={currency}
      day={task.action==='opening'?previousDay(period.from):period.to} today={today} author={author}/>}
  </section>
}

function previousDay(day:string){
  const date=new Date(day+'T12:00:00Z')
  date.setUTCDate(date.getUTCDate()-1)
  return date.toISOString().slice(0,10)
}
