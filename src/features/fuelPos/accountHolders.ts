import type { AccountStatus, AccountType, FuelAccount } from './types'

export type AccountDetails = Omit<FuelAccount, 'id' | 'created_at' | 'updated_at'>

export function nextAccountNumber(accounts: FuelAccount[]) {
  let last = 0
  for (const account of accounts) {
    const match = /^fp-(\d+)$/i.exec(account.account_number.trim())
    if (match && Number.isSafeInteger(+match[1])) last = Math.max(last, +match[1])
  }
  return 'FP-' + String(last + 1).padStart(3, '0')
}

export function creditWarning(account: FuelAccount) {
  return account.account_type === 'postpaid' && account.credit_limit > 0
    && account.current_balance / account.credit_limit >= 0.8
}

export function accountTotals(accounts: FuelAccount[]) {
  let postpaid = 0
  let outstanding = 0
  for (const account of accounts) {
    if (account.account_type !== 'postpaid') continue
    postpaid++
    outstanding += Math.round(account.current_balance * 100)
  }
  return { total: accounts.length, prepaid: accounts.length - postpaid, postpaid, outstanding: outstanding / 100 }
}

export function filterAccounts(accounts: FuelAccount[], type: AccountType | '', status: AccountStatus | '', search: string) {
  const query = search.trim().toLowerCase()
  return accounts.filter(a => (!type || type === a.account_type) && (!status || status === a.status)
    && (!query || [a.account_number, a.account_name, a.contact_person, a.phone, a.email, a.tpin]
      .some(value => value?.toLowerCase().includes(query))))
}

// Keep the original balance when editing postpaid details. It represents money owed.
export function accountDetails(data: FormData, accounts: FuelAccount[], existing?: FuelAccount): AccountDetails {
  const field = (key: keyof AccountDetails) => String(data.get(key) ?? '').trim()
  const account_number = field('account_number')
  const account_name = field('account_name')
  const account_type = field('account_type')
  const billing_cycle = field('billing_cycle')
  const status = field('status')
  if (!account_number || !account_name) throw Error('Enter an account number and company name.')
  if (accounts.some(a => a.id !== existing?.id && a.account_number.trim().toLowerCase() === account_number.toLowerCase()))
    throw Error('This account number is already in use. Enter a different number.')
  if (account_type !== 'prepaid' && account_type !== 'postpaid') throw Error('Select an account type.')
  if (billing_cycle !== 'weekly' && billing_cycle !== 'monthly') throw Error('Select a billing cycle.')
  if (status !== 'active' && status !== 'closed' && status !== 'suspended') throw Error('Select an account status.')
  if (existing && existing.account_type !== account_type && existing.current_balance !== 0)
    throw Error('Settle the balance before changing the account type.')

  const postpaid = account_type === 'postpaid'
  const current_balance = postpaid ? existing?.current_balance ?? 0 : Number(field('current_balance'))
  const credit_limit = postpaid ? Number(field('credit_limit')) : 0
  const payment_terms_days = postpaid ? Number(field('payment_terms_days')) : 0
  const amount = postpaid ? credit_limit : current_balance
  if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(Math.round(amount * 100))
    || Math.round(amount * 100) / 100 !== amount) throw Error('Enter a non-negative amount with up to two decimal places.')
  if (!Number.isSafeInteger(payment_terms_days) || payment_terms_days < 0) throw Error('Enter payment terms in whole days.')
  return {
    account_number, account_name, account_type, billing_cycle, status, current_balance, credit_limit, payment_terms_days,
    contact_person: field('contact_person'), phone: field('phone'), email: field('email'),
    tpin: field('tpin'), billing_address: field('billing_address'),
  }
}
