import { assertOpenDay } from '../dayEnd/lock'
import { getLocalDayKey } from '../../lib/utils/dayKey'

export type Expense = {
  reference: string
  description: string
  category: string
  amount: number
  date: string
  recordedBy?: string
  editedBy?: string
  editedAt?: string
}
export type ExpenseInput = Pick<Expense, 'description' | 'category' | 'amount' | 'date'>
export const expenseKey = (station: string) => 'maestro_station_expenses_' + station

export function readExpenses(station: string): Expense[] {
  const entries = JSON.parse(localStorage.getItem(expenseKey(station)) ?? '[]')
  if (!Array.isArray(entries)) throw Error('Invalid expense records.')
  return entries
}

export function expenseTotal(rows: Expense[]) {
  return rows.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100
}

export function expensePeriods(today: string) {
  const date = new Date(today + 'T12:00:00')
  const month = new Date(date.getFullYear(), date.getMonth(), 1)
  const lastMonth = new Date(date.getFullYear(), date.getMonth() - 1, 1)
  date.setDate(date.getDate() - (date.getDay() + 6) % 7)
  return { week: getLocalDayKey(date), month: getLocalDayKey(month),
    lastMonth: getLocalDayKey(lastMonth), year: today.slice(0, 4) + '-01-01' }
}

export function saveExpense(station: string, input: ExpenseInput, user: string, original?: Expense, now = new Date()) {
  const { date, amount } = input
  const description = input.description.trim()
  const category = input.category.trim()
  if (!station || !description || !category) throw Error('Enter a description and category.')
  const day = new Date(date + 'T12:00:00')
  if (!date || !Number.isFinite(day.getTime()) || getLocalDayKey(day) !== date || date > getLocalDayKey(now))
    throw Error('Choose a valid date up to today.')
  const cents = Math.round(amount * 100)
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents / 100 !== amount)
    throw Error('Enter a positive amount with up to two decimal places.')
  if (original) assertOpenDay(station, original.date)
  assertOpenDay(station, date)
  const rows = readExpenses(station)
  const values = { description, category, date, amount }
  if (original) {
    const index = rows.findIndex(row => row.reference === original.reference)
    if (index < 0 || JSON.stringify(rows[index]) !== JSON.stringify(original))
      throw Error('This expense has changed. Refresh the list before editing it again.')
    rows[index] = { ...original, ...values, editedBy: user, editedAt: now.toISOString() }
  } else {
    // Older references use millisecond timestamps and stay unchanged.
    const sequence = rows.reduce((max, row) => {
      const match = /^EXP-(\d{1,12})$/.exec(row.reference)
      return match ? Math.max(max, Number(match[1])) : max
    }, 0) + 1
    rows.unshift({ ...values, reference: 'EXP-' + String(sequence).padStart(6, '0'), recordedBy: user })
  }
  localStorage.setItem(expenseKey(station), JSON.stringify(rows))
  return rows
}
