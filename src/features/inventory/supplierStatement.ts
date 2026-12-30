import { postings } from '../accounts/ledger';
import type { Book } from './stockroom';

// Use the same payable entries and reversal rules as Accounting. Credits
// increase what the station owes. Keep balances in minor units until display.
export function supplierStatement(book: Book, supplier: string, from: string, to: string) {
  const entries = postings({
    journal: {payments: [], refunds: []}, entries: [], expenses: [],
    events: book.events.filter(e => e.supplier === supplier),
  }).sort((a, b) => a.date.localeCompare(b.date));
  let opening = 0;
  let balance = 0;
  const rows: (string | number)[][] = [];
  // The stock journal posts one entry per returned product.
  const returns = new Set(book.events.filter(e => e.supplier === supplier && e.kind === 'return').map(e => e.returnNumber || e.id));
  let returnTotal = 0;
  for (const entry of entries) {
    if (entry.date > to) break;
    const credit = entry.credit === 'suppliers';
    balance += credit ? entry.value : -entry.value;
    if (entry.date < from) {
      opening = balance;
      continue;
    }
    const previous = rows.at(-1);
    const isReturn = entry.debit === 'suppliers' && entry.credit === 'stock' && returns.has(entry.ref);
    if (isReturn && previous && previous[0] === entry.date && previous[1] === entry.memo && previous[2] === entry.ref) {
      returnTotal += entry.value;
      previous[3] = returnTotal / 100;
      previous[5] = balance / 100;
      continue;
    }
    returnTotal = isReturn ? entry.value : 0;
    rows.push([entry.date, entry.memo, entry.ref, credit ? '' : entry.value / 100,
      credit ? entry.value / 100 : '', balance / 100]);
  }
  rows.unshift([from, 'Opening balance', '', '', '', opening / 100]);
  rows.push([to, 'Closing balance', '', '', '', balance / 100]);
  return rows;
}
