import type { Debtor } from '@/types/debtors'

export const tabs = ['All Debtors', 'Active', 'Inactive'] as const
export const balances = ['All balances', 'Outstanding', 'Zero balance', 'In credit', 'Over credit limit'] as const

export function nextNumber(debtors: Debtor[]) {
  let last = 0
  for (const row of debtors) {
    const match = /^LD-(\d+)$/i.exec(row.accountNumber.trim())
    if (match && Number.isSafeInteger(+match[1])) last = Math.max(last, +match[1])
  }
  return 'LD-' + String(last + 1).padStart(3, '0')
}

export function summary(debtors: Debtor[]) {
  let active = 0
  let cents = 0
  for (const row of debtors) {
    if (row.accountStatus === 'enabled') active++
    if (row.currentBalance > 0) cents += Math.round(row.currentBalance * 100)
  }
  return { counts: [debtors.length, active, debtors.length - active], outstanding: cents / 100 }
}

export function selectDebtors(debtors: Debtor[], tab: number, balance: typeof balances[number], search: string) {
  const term = search.trim().toLowerCase()
  return debtors.filter(d => {
    if (tab === 1 && d.accountStatus !== 'enabled') return false
    if (tab === 2 && d.accountStatus === 'enabled') return false
    if (balance === 'Outstanding' && d.currentBalance <= 0) return false
    if (balance === 'Zero balance' && d.currentBalance !== 0) return false
    if (balance === 'In credit' && d.currentBalance >= 0) return false
    if (balance === 'Over credit limit' && d.currentBalance <= d.creditLimit) return false
    return !term || [d.companyName, d.accountNumber, d.contact1.name, d.contact1.cell, d.contact1.email]
      .some(value => value?.toLowerCase().includes(term))
  })
}

export function validateAccount(rows: Debtor[], data: Partial<Debtor>) {
  const account = data.accountNumber?.trim()
  if (!account || !data.companyName?.trim()) throw Error('Enter an account number and company or surname.')
  if (rows.some(row => row.id !== data.id && row.accountNumber.trim().toLowerCase() === account.toLowerCase()))
    throw Error('This account number is already in use.')
  for (const amount of [data.creditLimit, data.id ? 0 : data.openingBalance]) {
    if (amount == null || amount < 0 || !Number.isSafeInteger(Math.round(amount * 100)) || Math.round(amount * 100) / 100 !== amount)
      throw Error('Use non-negative amounts with up to two decimal places.')
  }
}
