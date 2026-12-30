import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react'
import { Alert, Button, Group, Menu, Modal, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMediaQuery } from '@mantine/hooks'
import {
  IconAlertTriangle, IconCheck, IconChevronLeft, IconChevronRight, IconCoins, IconCreditCard,
  IconFilter, IconPencil, IconPlus, IconSearch, IconTrash, IconUser, IconUsers, IconWallet,
} from '@tabler/icons-react'
import { GridActions } from '@/components/common/GridActions'
import { downloadGridCsv } from '@/components/common/gridFiles'
import { useAccess } from '@/features/access/useAccess'
import { useStationConfig } from '@/hooks/useStationConfig'
import { accountTotals, creditWarning, filterAccounts, nextAccountNumber } from '../accountHolders'
import { AccountsStore } from '../storage'
import type { AccountStatus, AccountType, FuelAccount } from '../types'
import { AccountForm } from './AccountForm'
import './accountHolders.css'

const typeNames = { '': 'All Accounts', prepaid: 'Prepaid', postpaid: 'Postpaid' }
const statuses = { '': 'All statuses', active: 'Active', suspended: 'Suspended', closed: 'Closed' }
const types = ['', 'prepaid', 'postpaid'] as const
const filters = ['', 'active', 'suspended', 'closed'] as const
const decimals = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function FuelPosAccountsScreen() {
  useUiLanguage();
  const { can } = useAccess()
  const post = can('accounts.post')
  const compact = useMediaQuery('(max-width: 1249px)')
  const { regional: { region: { currency } } } = useStationConfig()
  const money = (amount: number) => currency.symbol + decimals.format(amount)
  const [accounts, setAccounts] = useState(() => {
    try { return AccountsStore.list() } catch { return null }
  })
  const [editor, setEditor] = useState<'new' | FuelAccount | null>(() => window.innerWidth >= 1280 ? 'new' : null)
  const [removing, setRemoving] = useState<FuelAccount | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<AccountStatus | ''>('')
  const [type, setType] = useState<AccountType | ''>('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)

  if (!accounts) return <Alert color="red" title={uiText('ui.Fuel_POS_accounts_unavailable')}>{uiText('ui.Unable_to_read_saved_account_holders_Check_device_storage_before')}</Alert>

  const totals = accountTotals(accounts)
  const cards = [
    { label: 'Total Accounts', value: totals.total, icon: IconUsers, tone: 'blue' },
    { label: 'Prepaid', value: totals.prepaid, icon: IconWallet, tone: 'prepaid' },
    { label: 'Postpaid', value: totals.postpaid, icon: IconCreditCard, tone: 'postpaid' },
    { label: 'Total Outstanding', value: money(totals.outstanding), icon: IconCoins, tone: 'orange' },
  ]
  const filtered = filterAccounts(accounts, type, status, search)
  const pages = Math.max(1, Math.ceil(filtered.length / size))
  const current = Math.min(page, pages)
  const start = (current - 1) * size
  const rows = filtered.slice(start, start + size)
  const data = {
    headers: ['Account #', 'Account Name', 'Type', 'Status', 'Balance / Outstanding (' + currency.code + ')',
      'Credit Limit (' + currency.code + ')', 'Contact'],
    rows: filtered.map(a => [a.account_number, a.account_name, typeNames[a.account_type], statuses[a.status],
      a.current_balance, a.account_type === 'postpaid' ? a.credit_limit : null, a.contact_person]),
  }
  const reset = () => { setType(''); setStatus(''); setSearch(''); setPage(1) }
  function saved(record: FuelAccount) {
    setAccounts(AccountsStore.list())
    if (editor === 'new') reset()
    setEditor(null)
    notifications.show({ color: 'green', message: record.account_name + (editor === 'new' ? ' created.' : ' updated.') })
  }

  function remove() {
    if (!post || !removing) return
    try {
      const latest = AccountsStore.list().find(a => a.id === removing.id)
      if (!latest || latest.updated_at !== removing.updated_at) {
        notifications.show({ color: 'orange', message: uiText('ui.The_account_has_changed_Check_the_current_record_before_deleting') })
      } else if (latest.current_balance !== 0 || AccountsStore.hasLinks(latest.id)) {
        notifications.show({ color: 'orange', message: uiText('ui.This_account_has_a_balance_or_linked_records_Change_its_status_t') })
      } else {
        AccountsStore.delete(latest.id)
        notifications.show({ color: 'green', message: latest.account_name + ' deleted.' })
      }
      if (editor && editor !== 'new' && editor.id === removing.id) setEditor(null)
      setAccounts(AccountsStore.list())
    } catch {
      notifications.show({ color: 'red', message: uiText('ui.Unable_to_verify_and_remove_this_account_Check_device_storage') })
    }
    setRemoving(null)
  }

  return <div className="fh-page">
    <div className="fh-split" data-open={!!editor && post}>
      {(!compact || !editor || !post) && <section className="fh-list" aria-labelledby="fh-title">
        <header className="fh-heading">
          <IconUsers aria-hidden="true"/>
          <div><h1 id="fh-title">{uiText('ui.Fuel_POS_Accounts')}</h1>
            <p>{uiText('ui.Manage_customer_accounts_prepaid_and_postpaid_balances_and_credi')}</p>
          </div>
          {post && !editor && <button className="fh-primary" onClick={() => setEditor('new')}><IconPlus/>{uiText('pos.accounts.newAccount')}</button>}
        </header>
        <div className="fh-metrics">
          {cards.map(({ label, value, icon: Icon, tone }) =>
            <div key={tone}><span data-tone={tone}><Icon/></span><div>{label}<strong>{value}</strong></div></div>)}
        </div>
        <div className="fh-tools">
          <div className="fh-types" role="group" aria-label={uiText('ui.Account_types')}>
            {types.map(key => <button key={key} aria-pressed={type === key}
              onClick={() => { setType(key); setPage(1) }}>
              {typeNames[key]} ({key ? totals[key] : totals.total})
            </button>)}
          </div>
          <div className="fh-search">
            <IconSearch/><input aria-label={uiText('ui.Search_accounts')} type="search" placeholder={uiText('ui.Search_accounts_2')} value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }}/>
          </div>
          <Menu position="bottom-end" width={172}>
            <Menu.Target>
              <button className="fh-filter" aria-label={uiText('ui.Filter_by_status')} title={statuses[status]} data-filtered={!!status}>
                <IconFilter/>{status && statuses[status]}
              </button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>{uiText('ui.Account_status')}</Menu.Label>
              {filters.map(key => <Menu.Item key={key} rightSection={status === key ? <IconCheck size={16}/> : undefined}
                onClick={() => { setStatus(key); setPage(1) }}>{statuses[key]}</Menu.Item>)}
            </Menu.Dropdown>
          </Menu>
          <GridActions title={uiText('ui.Fuel_POS_Accounts_2')} file="fuel-pos-accounts" data={data} disabled={!filtered.length}
            scope={[typeNames[type], statuses[status], search].filter(Boolean).join(' · ')}
            exportMenu printInMenu csv={() => downloadGridCsv('fuel-pos-accounts.csv', data)}/>
        </div>
        <div className="fh-scroll" key={[type, status, search, current, size].join(':')}>
          <table className="plain-table" aria-label={uiText('ui.Account_holders')}>
            <thead><tr><th>{uiText('pos.accounts.colAccountNo')}</th><th>{uiText('pos.accounts.colName')}</th><th>{uiText('common.type')}</th><th>{uiText('settings.attendantsPanel.colStatus')}</th>
              <th>{uiText('ui.Balance')}<br/>{uiText('pos.posReports.colOutstanding')}</th><th>{uiText('debtors.settingsTab.creditLimit')}</th><th>{uiText('pos.accounts.colContact')}</th>{post && <th>{uiText('settings.attendantsPanel.colActions')}</th>}
            </tr></thead>
            <tbody>
              {rows.map(a => {
                const prepaid = a.account_type === 'prepaid'
                const Icon = prepaid ? IconWallet : IconCreditCard
                return <tr key={a.id} data-editing={editor !== 'new' && editor?.id === a.id}>
                  <td>{a.account_number}</td><td>{a.account_name}</td>
                  <td><span className="fh-pill" data-tone={a.account_type}><Icon/>{typeNames[a.account_type]}</span></td>
                  <td><span className="fh-pill" data-tone={a.status}><i className="fh-dot"/>{statuses[a.status]}</span></td>
                  <td className="fh-balance" data-credit={!prepaid}>
                    {money(a.current_balance)}
                    {creditWarning(a) && <span title={uiText('ui.At_least_80_of_the_credit_limit_used')}><IconAlertTriangle aria-label={uiText('ui.Near_credit_limit')}/></span>}
                  </td>
                  <td>{prepaid ? '—' : money(a.credit_limit)}</td>
                  <td>{a.contact_person ? <span className="fh-contact"><IconUser/>{a.contact_person}</span> : '—'}</td>
                  {post && <td><div className="fh-actions">
                    <button aria-label={'Edit ' + a.account_number} title={uiText('ui.Edit_account')} onClick={() => setEditor(a)}><IconPencil/></button>
                    <button aria-label={'Delete ' + a.account_number} title={uiText('ui.Delete_account')} onClick={() => setRemoving(a)}><IconTrash/></button>
                  </div></td>}
                </tr>
              })}
            </tbody>
          </table>
          {!rows.length && <div className="fh-empty">
            <IconUsers/>
            {accounts.length ? <>{uiText('ui.No_matching_accounts')}<button onClick={reset}>{uiText('ui.Clear_filters')}</button></>
              : <>{post ? uiText('ui.Create_your_first_prepaid_or_postpaid_account') : uiText('ui.No_accounts_yet')}</>}
          </div>}
        </div>
        <footer className="fh-paging">
          <span>{uiText('ui.Showing') + ' '}{rows.length ? start + 1 : 0} – {start + rows.length}{' ' + uiText('shifts.attendantBalancing.of') + ' '}{filtered.length} {filtered.length === 1 ? uiText('ui.account') : uiText('ui.accounts')}</span>
          <label>{uiText('ui.Rows_per_page')}<select value={size} onChange={e => { setSize(Number(e.target.value)); setPage(1) }}>
              {[10, 25, 50, 100].map(n => <option key={n}>{n}</option>)}
            </select>
          </label>
          <button disabled={current <= 1} aria-label={uiText('ui.Previous_page')} onClick={() => setPage(current - 1)}><IconChevronLeft/></button>
          <span aria-current="page" className="fh-primary">{current}</span>
          <button disabled={current >= pages} aria-label={uiText('ui.Next_page')} onClick={() => setPage(current + 1)}><IconChevronRight/></button>
        </footer>
      </section>}
      {post && editor && <AccountForm key={editor === 'new' ? 'new' : editor.id}
        account={editor === 'new' ? undefined : editor} number={nextAccountNumber(accounts)}
        currency={currency.code} onClose={() => setEditor(null)} onSaved={saved}/>}
    </div>
    <Modal opened={!!removing} onClose={() => setRemoving(null)} title={uiText('ui.Delete_account_2')} centered>
      <Text>{uiText('common.delete') + ' '}{removing?.account_number} · {removing?.account_name}{uiText('ui.This_cannot_be_undone')}</Text>
      <Group justify="flex-end" mt="md">
        <Button variant="default" onClick={() => setRemoving(null)}>{uiText('common.cancel')}</Button>
        <Button color="red" onClick={remove}>{uiText('ui.Delete_account')}</Button>
      </Group>
    </Modal>
  </div>
}
