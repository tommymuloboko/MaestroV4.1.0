import { uiText, useUiLanguage } from '@/lib/i18n';
import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Menu, Modal, NativeSelect, Pagination, Popover, Stack } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  IconArrowDown, IconArrowLeft, IconArrowUp, IconBasket, IconBolt, IconBox, IconBriefcase,
  IconCalendar, IconCategory, IconChartBar, IconCheck, IconChevronDown, IconCirclePlus,
  IconCoins, IconCopy, IconDatabase, IconDots, IconEye, IconFileDescription, IconFilter,
  IconPencil, IconPlus, IconRefresh, IconSearch, IconShieldCheck, IconTool, IconUser, IconUsers,
} from '@tabler/icons-react'
import { GridActions } from '@/components/common/GridActions'
import { downloadGridCsv } from '@/components/common/gridFiles'
import { useAccess } from '@/features/access/useAccess'
import { useAuth } from '@/hooks/useAuth'
import { useStationConfig } from '@/hooks/useStationConfig'
import { getStoredStationId } from '@/lib/storage/secureStore'
import { getLocalDayKey } from '@/lib/utils/dayKey'
import { paths } from '@/routes/paths'
import { expensePeriods, expenseTotal, readExpenses, saveExpense, type Expense } from '../expenses'
import './expenses.css'

const categories: Record<string, [typeof IconTool, string]> = {
  Operations: [IconCategory, 'blue'],
  Maintenance: [IconTool, 'violet'],
  Utilities: [IconBolt, 'amber'],
  'Staff Welfare': [IconUsers, 'blue'],
  Consumables: [IconBasket, 'green'],
  Security: [IconShieldCheck, 'pink'],
  Office: [IconBriefcase, 'violet'],
  Supplies: [IconBox, 'green'],
  Other: [IconDots, 'slate'],
}
const periods = ['All Expenses', 'This Month', 'This Week', 'This Year']
const displayDate = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric',
})

export function ExpensesScreen() {
  useUiLanguage();
  const { user } = useAuth()
  const station = user?.stationId || getStoredStationId()
  return station && user ? <Expenses key={station} station={station} operator={user.name || user.username}/> :
    <Alert>{uiText('ui.Select_a_station')}</Alert>
}

function Expenses({ station, operator }: { station: string, operator: string }) {
  useUiLanguage();
  const navigate = useNavigate()
  const { can } = useAccess()
  const post = can('accounts.post')
  const { regional: { region: { currency } } } = useStationConfig()
  const money = (amount: number) => currency.symbol + amount.toLocaleString('en-GB', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  })
  const [expenses, setExpenses] = useState(() => {
    try { return readExpenses(station) } catch { return null }
  })
  const today = getLocalDayKey(new Date())
  const [date, setDate] = useState(today)
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('Operations')
  const [amount, setAmount] = useState('')
  const [editing, setEditing] = useState<Expense>()
  const [view, setView] = useState<Expense>()
  const [error, setError] = useState('')
  const [tab, setTab] = useState(0)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const field = useRef<HTMLInputElement>(null)
  if (!expenses) return <Alert color="red">{uiText('ui.Unable_to_read_saved_expenses')}</Alert>

  const { month, week, year, lastMonth } = expensePeriods(today)
  const range = ['', month, week, year][tab]
  const thisMonth = expenseTotal(expenses.filter(item => item.date >= month && item.date <= today))
  const thisWeek = expenseTotal(expenses.filter(item => item.date >= week && item.date <= today))
  const previous = expenseTotal(expenses.filter(item => item.date >= lastMonth && item.date < month))
  const delta = previous ? (thisMonth / previous - 1) * 100 : null
  const cards = [
    { label: 'Total Expenses (MTD)', value: thisMonth, icon: IconDatabase },
    { label: 'This Week', value: thisWeek, icon: IconCalendar },
    { label: 'This Month', value: thisMonth, icon: IconRefresh },
    { label: 'Last Month', value: previous, icon: IconChartBar },
  ]
  const options = Array.from(new Set([...Object.keys(categories), ...expenses.map(item => item.category)]))
  const needle = search.trim().toLowerCase()
  const filtered = expenses.filter(item =>
    (!range || (item.date >= range && item.date <= today)) && (!filter || item.category === filter) &&
    (!needle || [item.reference, item.description, item.category, item.recordedBy].some(value => value?.toLowerCase().includes(needle)))
  ).sort((a, b) => b.date.localeCompare(a.date))
  const total = expenseTotal(filtered)
  const pages = Math.max(1, Math.ceil(filtered.length / size))
  const current = Math.min(page, pages)
  const start = (current - 1) * size
  const rows = filtered.slice(start, start + size)
  const headings = ['Reference', 'Description', 'Category', 'Amount (' + currency.code + ')', 'Date', 'Recorded By']
  const data = {
    headers: headings,
    rows: filtered.map(item => [item.reference, item.description, item.category, item.amount, item.date, item.recordedBy || '—']),
  }

  function populate(item?: Expense, copy = false) {
    setEditing(copy ? undefined : item)
    setDescription(item?.description || '')
    setCategory(item?.category || 'Operations')
    setDate(copy ? today : item?.date || today)
    setAmount(item ? item.amount.toFixed(2) : '')
    setError('')
    field.current?.focus()
  }

  function resetFilters() {
    setPage(1)
    setSearch('')
    setFilter('')
    setTab(0)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!post) return
    try {
      const records = saveExpense(station, { description, category, date, amount: Number(amount) }, operator, editing)
      setExpenses(records)
      if (editing) populate()
      else {
        setDescription('')
        setAmount('')
        setError('')
        field.current?.focus()
      }
      resetFilters()
      notifications.show({ color: 'green', message: editing ? uiText('ui.Expense_updated') : uiText('ui.Expense_recorded_on_this_device') })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save this expense on this device.')
    }
  }

  return <section className="ex-page">
    <div className="ex-title">
      <button className="ex-back" aria-label={uiText('ui.Back_to_Accounts')} onClick={() => navigate(paths.fuelPosAccounts)}><IconArrowLeft/></button>
      <IconCoins className="ex-coins"/>
      <div><h1>{uiText('ui.Accounts_Expenses')}</h1><p>{uiText('ui.Record_categorize_and_manage_station_operating_expenses')}</p></div>
    </div>
    <div className="ex-metrics">
      {cards.map(({ label, icon: Icon, value }, i) => <div key={label} className="ex-box">
        <span><Icon/></span>
        <div>{label}<strong>{money(value)}</strong>
          {i === 0 && <small data-trend={delta === null || delta === 0 ? 'flat' : delta < 0 ? 'down' : 'up'}>
            {delta === null ? uiText('ui.No_expenses_last_month') : <>
              {delta < 0 ? <IconArrowDown/> : delta > 0 ? <IconArrowUp/> : null}
              {delta > 0 ? '+' : ''}{delta.toFixed(1)}{uiText('ui.vs_last_month')}</>}
          </small>}
        </div>
      </div>)}
    </div>
    <form className="ex-box ex-form" onSubmit={submit}>
      <div className="ex-form-title">
        {editing ? <IconPencil/> : <IconCirclePlus/>}
        <h2>{editing ? 'Edit ' + editing.reference : uiText('ui.Record_an_Expense')}</h2>
        {editing && <button type="button" onClick={() => populate()}>{uiText('ui.Cancel_edit')}</button>}
      </div>
      <fieldset disabled={!post}>
        <label>{uiText('common.description') + ' '}<b>*</b><span><IconFileDescription/>
          <input ref={field} required maxLength={250} placeholder={uiText('ui.e_g_Generator_service')} value={description}
            onChange={e => setDescription(e.target.value)}/>
        </span></label>
        <label>{uiText('debtors.discount.category') + ' '}<b>*</b><span><IconCategory/>
          <select required value={category} onChange={e => setCategory(e.target.value)}>
            {options.map(name => <option key={name}>{name}</option>)}
          </select><IconChevronDown/>
        </span></label>
        <label>{uiText('common.date') + ' '}<b>*</b><span className="ex-date"><IconCalendar/>
          <input type="date" required max={today} value={date} onChange={e => setDate(e.target.value)}/>
          {date && <time aria-hidden="true" dateTime={date}>{displayDate(date)}</time>}
        </span></label>
        <label>{uiText('ui.Amount')}{currency.code}) <b>*</b><span><IconDatabase/>
          <input type="number" required step="0.01" min="0.01" inputMode="decimal" placeholder="0.00" value={amount}
            onChange={e => setAmount(e.target.value)}/>
        </span></label>
        <button type="submit" className="ex-submit">
          {editing ? <IconCheck/> : <IconPlus/>}{editing ? uiText('settings.attendantsPanel.saveBtn') : uiText('shifts.cashUp.addExpense')}
        </button>
      </fieldset>
      {error && <div className="ex-error" role="alert">{error}</div>}
    </form>
    <div className="ex-box ex-list">
      <div className="ex-tools">
        <div className="ex-tabs" role="group" aria-label={uiText('ui.Expense_period')}>
          {periods.map((name, i) => <button key={name} aria-pressed={tab === i} onClick={() => { setTab(i); setPage(1) }}>{name}</button>)}
        </div>
        <div className="ex-search">
          <IconSearch/><input type="search" aria-label={uiText('ui.Search_expenses')} value={search} placeholder={uiText('ui.Search_by_reference_description_or_category')}
            onChange={e => { setSearch(e.target.value); setPage(1) }}/>
        </div>
        <Popover position="bottom-end" width={240} shadow="md" radius="md">
          <Popover.Target><button className="ex-filter" title={filter || uiText('ui.Filter_by_category')} aria-label={uiText('ui.Filter_expenses')} data-active={!!filter}><IconFilter/></button></Popover.Target>
          <Popover.Dropdown>
            <Stack gap="sm">
              <NativeSelect label={uiText('debtors.discount.category')} value={filter} onChange={e => { setFilter(e.target.value); setPage(1) }}>
                <option value="">{uiText('ui.All_categories')}</option>
                {options.map(name => <option key={name}>{name}</option>)}
              </NativeSelect>
              <Button variant="default" onClick={resetFilters}>{uiText('ui.Reset_filters')}</Button>
            </Stack>
          </Popover.Dropdown>
        </Popover>
        <GridActions title={uiText('ui.Station_Expenses')} file="Expenses" scope={[periods[tab], filter, search].filter(Boolean).join(' · ')}
          exportMenu hidePrint disabled={!filtered.length} data={data} csv={() => downloadGridCsv('expenses.csv', data)}/>
      </div>
      <div className="ex-scroll" key={[tab, filter, search, current, size].join(':')}>
        <table className="plain-table">
          <thead><tr><th>#</th>{headings.map(title => <th key={title}>{title}</th>)}<th>{uiText('settings.attendantsPanel.colActions')}</th></tr></thead>
          <tbody>{rows.map((item, index) => {
            const [Icon, tone] = Object.hasOwn(categories, item.category) ? categories[item.category] : categories.Other
            return <tr key={item.reference}>
              <td>{start + index + 1}</td>
              <td title={item.reference}><button className="ex-ref" onClick={() => setView(item)}>{item.reference}</button></td>
              <td title={item.description}>{item.description}</td>
              <td><span className="ex-category" data-tone={tone}><Icon/>{item.category}</span></td>
              <td title={money(item.amount)}>{money(item.amount)}</td>
              <td>{displayDate(item.date)}</td>
              <td title={item.recordedBy}>{item.recordedBy ? <span className="ex-author"><IconUser/><span>{item.recordedBy}</span></span> : '—'}</td>
              <td><div className="ex-actions">
                <button disabled={!post} aria-label={'Edit ' + item.reference} onClick={() => populate(item)}><IconPencil/></button>
                <Menu position="bottom-end" shadow="sm">
                  <Menu.Target><button aria-label={'Actions for ' + item.reference}><IconDots/></button></Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item leftSection={<IconEye size={16}/>} onClick={() => setView(item)}>{uiText('ui.View_details')}</Menu.Item>
                    {post && <Menu.Item leftSection={<IconCopy size={16}/>} onClick={() => populate(item, true)}>{uiText('ui.Copy_to_new_expense')}</Menu.Item>}
                  </Menu.Dropdown>
                </Menu>
              </div></td>
            </tr>
          })}</tbody>
        </table>
        {!rows.length && <div className="ex-empty">{expenses.length ? <>{uiText('ui.No_matching_expenses') + ' '}<button onClick={resetFilters}>{uiText('ui.Reset_filters')}</button></> :
          uiText('ui.No_expenses_recorded_on_this_device_yet')}</div>}
      </div>
      <div className="ex-footer">
        <span>{uiText('ui.Showing') + ' '}{filtered.length ? start + 1 : 0} – {start + rows.length}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{filtered.length}{' ' + uiText('ui.expenses')}</span>
        <strong>{uiText('pos.pumpSales.total') + ' '}{money(total)}</strong>
        <label>{uiText('ui.Rows_per_page')}<span><select value={size} onChange={e => { setSize(+e.target.value); setPage(1) }}>
            {[5, 10, 20, 50, 100].map(n => <option key={n}>{n}</option>)}
          </select><IconChevronDown/></span>
        </label>
        {pages > 1 && <Pagination total={pages} value={current} onChange={setPage} size="sm" color="#cd004d" radius="md" siblings={1}/>}
      </div>
    </div>
    <Modal opened={!!view} centered onClose={() => setView(undefined)} title={view?.reference} radius="lg">
      {view && <Stack gap="xs">
        <b style={{ overflowWrap: 'anywhere' }}>{view.description}</b>
        <div>{money(view.amount)} · {view.category} · {displayDate(view.date)}</div>
        <div>{uiText('ui.Recorded_by') + ' '}{view.recordedBy || '—'}</div>
        {view.editedAt && <div>{uiText('ui.Last_edited_by') + ' '}{view.editedBy}{' ' + uiText('ui.on') + ' '}{new Date(view.editedAt).toLocaleString('en-GB')}</div>}
        <small>{uiText('ui.Saved_on_this_device_and_included_in_the_station_s_Expense_Repor')}</small>
      </Stack>}
    </Modal>
  </section>
}
