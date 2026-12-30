import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Center, Group, Loader, Menu, Modal, Text } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import {
  IconCheck, IconChevronLeft, IconChevronRight, IconPlayerPauseFilled, IconDatabase, IconFilter,
  IconPencil, IconPlus, IconSearch, IconTrash, IconUsers, IconWallet,
} from '@tabler/icons-react'
import { GridActions } from '@/components/common/GridActions'
import { downloadGridCsv, type GridData } from '@/components/common/gridFiles'
import { useAccess } from '@/features/access/useAccess'
import { useStationConfig } from '@/hooks/useStationConfig'
import type { Debtor } from '@/types/debtors'
import { getDebtorFuelTransactions } from '../api/debtors.api'
import { debtorFuelTransactionKeys, useCreateDebtor, useDebtors, useDeleteDebtor, useUpdateDebtor } from '../api/debtors.hooks'
import { balances, nextNumber, selectDebtors, summary, tabs, validateAccount } from '../register'
import { DebtorDetails } from './DebtorDetails'
import { DebtorForm } from './DebtorForm'
import '../../fuelPos/screens/accountHolders.css'
import './debtors.css'

const decimal = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const dates = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
const status = (d: Debtor) => d.accountStatus === 'enabled' ? 'Active' : 'Inactive'
const byNumber = (a: Debtor, b: Debtor) => a.accountNumber.localeCompare(b.accountNumber, 'en', { numeric: true })
const formatDate = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? dates.format(new Date(value)) : '—'
const cards = [
  { label: 'Total Debtors', icon: IconUsers, tone: 'blue' },
  { label: 'Active', icon: IconWallet, tone: 'prepaid' },
  { label: 'Inactive', icon: IconPlayerPauseFilled, tone: 'orange' },
  { label: 'Total Outstanding', icon: IconDatabase, tone: 'pink' },
]

// Older servers omit the timestamp. Request just the most recent fuel sale
// for a visible debtor, and reuse that result when exporting.
function latest(d: Debtor) {
  return {
    queryKey: [...debtorFuelTransactionKeys.all, 'latest', d.stationId, d.id],
    queryFn: async () => {
      const rows = await getDebtorFuelTransactions({ debtor_id: d.id, limit: 1 })
      return rows.find(t => t.debtor_id === d.id)?.transaction_time ?? null
    },
    staleTime: 60000, retry: false,
  }
}

function LastTransaction({ row }: { row: Debtor }) {
  useUiLanguage();
  const query = useQuery({ ...latest(row), enabled: row.lastTransactionAt === undefined })
  if (row.lastTransactionAt !== undefined) return formatDate(row.lastTransactionAt)
  if (query.isError) return <span title={uiText('ui.Unable_to_fetch_the_latest_transaction')}>{uiText('ui.Unavailable')}</span>
  return query.isPending ? '…' : formatDate(query.data)
}

export function DebtorsScreen() {
  useUiLanguage();
  const { can } = useAccess()
  const post = can('accounts.post')
  const { regional: { region: { currency } } } = useStationConfig()
  const compact = useMediaQuery('(max-width: 1180px)')
  const money = (amount: number) => currency.symbol + decimal.format(amount)
  const query = useDebtors()
  const cache = useQueryClient()
  const create = useCreateDebtor()
  const update = useUpdateDebtor()
  const remove = useDeleteDebtor()
  const busy = create.isPending || update.isPending || remove.isPending
  const [editor, setEditor] = useState<Debtor | 'new' | null>(() => window.innerWidth > 1180 ? 'new' : null)
  const [details, setDetails] = useState<Debtor | null>(null)
  const [closing, setClosing] = useState<Debtor | null>(null)
  const [tab, setTab] = useState(0)
  const [filter, setFilter] = useState<typeof balances[number]>('All balances')
  const [search, setSearch] = useState('')
  const [size, setSize] = useState(10)
  const [page, setPage] = useState(1)
  const [warning, setWarning] = useState('')
  const [exporting, setExporting] = useState(false)

  if (query.isLoading) return <Center h={300}><Loader aria-label={uiText('ui.Loading_legacy_debtors')}/></Center>
  if (query.isError) return <Alert color="red" title={uiText('ui.Unable_to_load_legacy_debtors')}>
    <Text>{query.error.message}</Text><Button mt="sm" onClick={() => void query.refetch()}>{uiText('error.try_again')}</Button>
  </Alert>

  const accounts = [...(query.data ?? [])].sort(byNumber)
  const { counts, outstanding } = summary(accounts)
  const selected = selectDebtors(accounts, tab, filter, search)
  const pages = Math.max(1, Math.ceil(selected.length / size))
  const current = Math.min(pages, page)
  const start = (current - 1) * size
  const visible = selected.slice(start, start + size)
  const pageStart = Math.max(1, Math.min(current - 1, pages - 2))
  const pageNumbers = Array.from({ length: Math.min(3, pages) }, (_, i) => i + pageStart)
  const reset = () => { setFilter('All balances'); setSearch(''); setTab(0); setPage(1) }

  async function save(data: Partial<Debtor>) {
    if (!post || busy) return
    validateAccount(accounts, data)
    const fields = { ...data, accountNumber: data.accountNumber!.trim(), companyName: data.companyName!.trim() }
    const { debtor, warnings } = data.id
      ? await update.mutateAsync({ id:data.id, data:fields })
      : await create.mutateAsync(fields)
    if (!data.id) {
      reset()
      const list = [...accounts, debtor].sort(byNumber)
      setPage(Math.floor(list.findIndex(row => row.id === debtor.id) / size) + 1)
    }
    if (!details || (editor && editor !== 'new' && editor.id === debtor.id)) setEditor(null)
    setDetails(null)
    const message = debtor.accountNumber + (data.id ? ' updated.' : ' created.')
    setWarning(warnings.length ? message + ' ' + warnings.join(' ') : '')
    if (!warnings.length) notifications.show({ message, color: 'green' })
  }

  async function closeAccount() {
    if (!closing || !post || busy) return
    try {
      await remove.mutateAsync(closing.id)
      if (editor && editor !== 'new' && closing.id === editor.id) setEditor(null)
      notifications.show({ message: closing.accountNumber + ' closed.', color:'green' })
      setClosing(null)
    } catch (err) {
      notifications.show({ color:'red', message:err instanceof Error ? err.message : uiText('ui.Unable_to_close_the_account') })
    }
  }

  async function exportRows() {
    const grid: GridData = {
      headers: ['A/C', 'Name / Company', 'Status', 'Outstanding (' + currency.code + ')', 'Last Transaction',
        'Credit Limit (' + currency.code + ')', 'Contact Person', 'Phone', 'Email', 'Billing Cycle'],
      rows: [],
    }
    for (let i = 0; i < selected.length; i += 6) {
      const group = await Promise.all(selected.slice(i, i+6).map(async d => {
        const date = d.lastTransactionAt !== undefined ? formatDate(d.lastTransactionAt)
          : await cache.fetchQuery(latest(d)).then(formatDate, () => 'Unavailable')
        return [d.accountNumber, d.companyName, status(d), d.currentBalance, date, d.creditLimit,
          d.contact1.name, d.contact1.cell, d.contact1.email, d.statementType.replace('_',' ')]
      }))
      grid.rows.push(...group)
    }
    return { title:'Legacy Debtors', grid }
  }
  async function csv() {
    setExporting(true)
    try { downloadGridCsv('legacy-debtors.csv', (await exportRows()).grid) }
    catch { notifications.show({ color:'red', message:uiText('ui.Unable_to_export_debtors') }) }
    finally { setExporting(false) }
  }

  return <div className="fh-page ld-page">
    <div className="fh-split" data-open={!!editor && post}>
      {(!compact || !editor || !post) && <section className="fh-list" aria-labelledby="ld-title">
        <header className="fh-heading">
          <IconUsers aria-hidden="true"/>
          <div><h1 id="ld-title">{uiText('debtors.title') + ' '}<span>{uiText('ui.Legacy_Debtors')}</span></h1>
            <p>{uiText('ui.Manage_legacy_debtors_and_their_outstanding_balances')}</p>
          </div>
          {post && !editor && <button className="fh-primary" onClick={() => setEditor('new')}><IconPlus/>{uiText('debtors.newAccount')}</button>}
        </header>
        {warning && <Alert color="orange" role="alert" withCloseButton onClose={() => setWarning('')}>{warning}</Alert>}
        <div className="fh-metrics">
          {cards.map(({ label, icon: Icon, tone }, i) =>
            <div key={tone}><span data-tone={tone}><Icon/></span><div>{label}<strong>{counts[i] ?? money(outstanding)}</strong></div></div>)}
        </div>
        <div className="fh-tools">
          <div className="fh-types" role="group" aria-label={uiText('ui.Debtor_status')}>
            {tabs.map((label,i) => <button key={label} aria-pressed={tab === i} onClick={() => { setTab(i); setPage(1) }}>
              {label} ({counts[i]})
            </button>)}
          </div>
          <div className="fh-search">
            <IconSearch/><input type="search" aria-label={uiText('ui.Search_debtors')} placeholder={uiText('ui.Account_name_or_company')}
              value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}/>
          </div>
          <Menu position="bottom-end" width={186}>
            <Menu.Target>
              <button className="fh-filter" aria-label={uiText('ui.Filter_by_balance')} title={filter} data-filtered={filter !== balances[0]}><IconFilter/></button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>{uiText('common.balance')}</Menu.Label>
              {balances.map(option => <Menu.Item key={option} rightSection={filter === option ? <IconCheck size={16}/> : undefined}
                onClick={() => { setFilter(option); setPage(1) }}>{option}</Menu.Item>)}
            </Menu.Dropdown>
          </Menu>
          <GridActions title={uiText('ui.Legacy_Debtors_2')} file="legacy-debtors" disabled={!selected.length || exporting}
            scope={[tabs[tab],filter,search].filter(Boolean).join(' · ')} exportMenu printInMenu resolve={exportRows} csv={csv}/>
        </div>
        <div className="ld-register">
          <div className="ld-scroll" key={[tab, filter, search, current, size].join(':')}>
            <table className="plain-table" aria-label={uiText('ui.Legacy_debtors')}>
              <thead><tr><th>A/C</th><th>{uiText('ui.Name_Company')}</th><th>{uiText('settings.attendantsPanel.colStatus')}</th><th>{uiText('ui.Outstanding')}{currency.code})</th>
                <th>{uiText('ui.Last_Transaction')}</th>{post && <th>{uiText('settings.attendantsPanel.colActions')}</th>}
              </tr></thead>
              <tbody>
                {visible.map(d => <tr key={d.id} data-editing={editor !== 'new' && editor?.id === d.id}>
                  <td><button className="ld-account" title={uiText('ui.View_full_account_details')} disabled={busy} onClick={() => setDetails(d)}>
                    {d.accountNumber || uiText('ui.View_account')}
                  </button></td>
                  <td>{d.companyName}</td>
                  <td><span className="fh-pill" data-tone={d.accountStatus === 'enabled' ? 'active' : 'suspended'}
                    title={d.accountStatus === 'disabled' ? uiText('forecourt.unitMaster.statusClosed') : status(d)}><i className="fh-dot"/>{status(d)}</span></td>
                  <td className="fh-balance" data-credit={d.currentBalance > 0}>{money(d.currentBalance)}</td>
                  <td><LastTransaction row={d}/></td>
                  {post && <td><div className="fh-actions">
                    <button aria-label={'Edit ' + d.accountNumber} title={uiText('ui.Edit_account')} disabled={busy} onClick={() => setEditor(d)}><IconPencil/></button>
                    <button aria-label={'Close ' + d.accountNumber} title={uiText('ui.Close_account')} disabled={busy || d.accountStatus === 'disabled'} onClick={() => setClosing(d)}><IconTrash/></button>
                  </div></td>}
                </tr>)}
              </tbody>
            </table>
            {!visible.length && <div className="fh-empty"><IconUsers/>{accounts.length ?
              <>{uiText('ui.No_matching_debtors')}<button onClick={reset}>{uiText('ui.Clear_filters')}</button></> : uiText('ui.No_legacy_debtors_at_this_station')}</div>}
          </div>
          <footer className="fh-paging">
            <span>{uiText('ui.Showing') + ' '}{visible.length ? start + 1 : 0} – {start + visible.length}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{selected.length} {selected.length === 1 ? uiText('ui.debtor') : uiText('ui.debtors')}</span>
            <label>{uiText('ui.Rows_per_page')}<select value={size} onChange={e => { setSize(Number(e.target.value)); setPage(1) }}>
                {[10, 25, 50].map(n => <option key={n}>{n}</option>)}
              </select>
            </label>
            <button disabled={current === 1} aria-label={uiText('ui.Previous_page')} onClick={() => setPage(current - 1)}><IconChevronLeft/></button>
            {pageNumbers.map(n => <button key={n} aria-label={'Page ' + n} aria-current={n === current ? 'page' : undefined}
              className={current === n ? 'fh-primary' : undefined} onClick={() => setPage(n)}>{n}</button>)}
            <button disabled={current === pages} aria-label={uiText('ui.Next_page')} onClick={() => setPage(current + 1)}><IconChevronRight/></button>
          </footer>
        </div>
      </section>}
      {post && editor && <DebtorForm key={editor === 'new' ? 'new' : editor.id} account={editor === 'new' ? undefined : editor}
        number={nextNumber(accounts)} currency={currency.code} busy={busy} close={() => setEditor(null)} save={save}/>}
    </div>
    {details && <DebtorDetails account={details} readOnly={!post} busy={busy} close={() => setDetails(null)} save={save}/>}
    <Modal opened={!!closing} onClose={() => !busy && setClosing(null)} title={uiText('ui.Close_account_holder')} centered>
      <Text>{closing?.accountNumber} · {closing?.companyName}</Text>
      <Text mt="sm">{uiText('ui.Closing_this_account_makes_it_inactive_Its_history_and_balance_o') + ' '}{money(closing?.currentBalance ?? 0)}{' ' + uiText('ui.will_remain_on_record')}</Text>
      <Group mt="md" justify="flex-end">
        <Button variant="default" disabled={busy} onClick={() => setClosing(null)}>{uiText('common.cancel')}</Button>
        <Button color="red" loading={busy} onClick={closeAccount}>{uiText('ui.Close_account')}</Button>
      </Group>
    </Modal>
  </div>
}
