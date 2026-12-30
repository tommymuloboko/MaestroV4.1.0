import { validate, type AccountBook } from '../../accounts/chartBook'
import { emptyBook, type Book } from '../../inventory/stockroom'

export type Scope = { station: string, company: string | null, server: string, demo: boolean }
export type Row = Record<string, unknown>
export type Data = Record<string, string>
export const deposits = 'maestro_banking_deposits'
export const closings = 'closingStockReports'
export const practice = 'practice-station'
export const inventory = (s: Scope) => 'maestro.stockroom.v1:' + JSON.stringify([s.server,s.company,s.station])
export const lockKey = (s: Scope) => 'maestro-locked-before-' + s.station
export const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim()
const rows = (v: unknown): v is Row[] => Array.isArray(v) && v.every(isRow)
const day = /^\d{4}-\d\d-\d\d$/
const id = /^[a-zA-Z0-9_-]{1,128}$/
export function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message)
}
export function parse(raw: string): unknown {
  return JSON.parse(raw, (key,v) => {
    ensure(!['__proto__','prototype','constructor'].includes(key),'Unsupported property in backup.')
    return v
  })
}
function unique(list: Row[], field: string) {
  return list.every(r => text(r[field])) && new Set(list.map(r => r[field])).size === list.length
}
function products(list: Row[]) {
  const codes = new Set<string>()
  for (const p of list) {
    if (!text(p.sku) || !text(p.name) || !text(p.unit) || typeof p.category!=='string' ||
        typeof p.barcode!=='string' || typeof p.brand!=='string' || !Number.isFinite(p.price) || Number(p.price)<0 ||
        !Number.isFinite(p.min) || Number(p.min)<0) return false
    for (const code of new Set([p.sku,p.barcode].map(v=>v.trim().toUpperCase()))) {
      if (!code) continue
      if (codes.has(code)) return false
      codes.add(code)
    }
    if (p.image && (typeof p.image!=='string' || p.image.length>32768 || !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(p.image))) return false
  }
  return true
}
export function goodBook(v: unknown): v is Book {
  return isRow(v) && Number.isSafeInteger(v.revision) && Number(v.revision) >= 0 &&
    Object.keys(emptyBook()).every(k => k==='revision' || Array.isArray(v[k])) &&
    ['categories','brands','units','locations'].every(k => (v[k] as unknown[]).every(x => typeof x === 'string')) &&
    rows(v.products) && products(v.products) &&
    rows(v.lots) && v.lots.every(l => text(l.sku) && text(l.location) && Number.isFinite(l.qty)) &&
    rows(v.suppliers) && v.suppliers.every(s => text(s.name)) &&
    rows(v.events) && unique(v.events,'id') && v.events.every(e => text(e.kind) && text(e.date) &&
      (e.lines===undefined || rows(e.lines)) && (e.receiptIds===undefined || Array.isArray(e.receiptIds)))
}
function expenses(v: unknown) {
  return rows(v) && unique(v,'reference') && v.every(r => text(r.description) && text(r.category) &&
    text(r.date) && day.test(r.date) && new Date(r.date).toISOString().startsWith(r.date) &&
    Number.isFinite(r.amount) && Number(r.amount)>0 && Math.round(Number(r.amount)*100)/100===r.amount)
}
function legacyShop(v: unknown) {
  return isRow(v) && rows(v.products) && unique(v.products,'sku') &&
    v.products.every(p => text(p.name) && Number.isFinite(p.stock)) && rows(v.batches) && rows(v.movements)
}
function practiceData(v: unknown) {
  return isRow(v) && goodBook(v.book) && rows(v.shifts) && v.shifts.length && rows(v.staff) &&
    v.staff.some(r => r.active && r.role==='admin') && rows(v.people) &&
    rows(v.events) && rows(v.stock) && Array.isArray(v.cards) && isRow(v.tanks)
}
const container = (v: unknown) => isRow(v) || Array.isArray(v)
type Check = (v: unknown) => unknown
export type Rule = { name: string, check: Check, identity?: (row: Row) => string,
  owner?: 'station' | 'station_id', plain?: boolean, legacy?: boolean }
const byId = (r: Row) => String(r.id)
const reference = (r: Row) => String(r.reference).trim().toLowerCase()

// Only known business records from this station may cross installations. Do not export sessions,
// access policies, device credentials, sync markers or other stations' data.
export function ruleFor(s: Scope, key: string): Rule | undefined {
  const st = s.station
  const scope = JSON.stringify([s.server,s.company,st])
  if (s.demo && key===practice) return {name:'Simulated station',check:practiceData}
  if (s.demo && key==='practice-accounting') return {name:'Demo accounting',check:rows}
  switch (key) {
    case 'maestro_station_expenses_'+st: return {name:'Expenses',check:expenses,identity:reference,legacy:true}
    case 'maestro_shop_inventory_'+st: return {name:'Inventory register',check:legacyShop,legacy:true}
    case inventory(s): return {name:'Device stock & procurement',check:goodBook,legacy:true}
    case 'maestro.accounts.v1:'+scope: return {name:'Chart & journal',check:v=>validate(v as AccountBook),legacy:true}
    case 'maestro_finance_'+st: return {name:'Finance register',check:v=>rows(v) && v.every(r=>text(r.ref)&&text(r.type)),
      identity:r=>r.type+'|'+r.ref}
    case deposits: return {name:'Bank deposits',owner:'station',identity:byId,legacy:true,
      check:v=>rows(v) && unique(v,'id') && v.every(r=>text(r.bank)&&text(r.reference)&&Number.isFinite(r.amount)&&Number(r.amount)>0)}
    case closings: return {name:'Closing stock',owner:'station_id',identity:byId,legacy:true,
      check:v=>rows(v) && unique(v,'id') && v.every(r=>text(r.shift_id)&&rows(r.tanks))}
    case 'maestro_payments_records_'+st: return {name:'Payments & refunds',check:v=>isRow(v)&&rows(v.payments)&&rows(v.refunds)}
    case 'maestro_offloading_'+st: return {name:'Fuel receipts',check:container}
    case 'maestro_shift_reminders_'+st: return {name:'Shift reminders',check:container}
    case 'maestro_fraud_rules_'+st: return {name:'Exception rules',check:container}
    case 'maestro_variance_limits_'+st: return {name:'Variance limits',check:container}
    case 'pts-pump-configuration-'+st: return {name:'Pump selection',check:v=>Array.isArray(v)&&v.every(Number.isInteger)}
    case 'maestro_settings_'+st+'_document_design_v1': return {name:'Document designs',check:isRow}
    case 'maestro_settings_'+st+'_printer_default':
    case 'maestro_settings_'+st+'_printer_receipt': return {name:'Printers',check:v=>typeof v==='string'}
    case 'maestro-day-end-schedule-'+st: return {name:'Day-end schedule',plain:true,check:v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d\|\d\d:\d\d(:\d\d)?$/.test(v)}
    case lockKey(s): return {name:'Business day lock',plain:true,check:v=>typeof v==='string'&&day.test(v)}
    case 'maestro.device-times.v1:'+JSON.stringify([s.server,st]): return {name:'Device readings',check:container}
  }
  const match = (prefix: string, pattern: RegExp) => key.startsWith(prefix) && pattern.test(key.slice(prefix.length))
  if (match('maestro_pump_log_'+st+'_',day)) return {name:'Pump logs',check:rows}
  if (match('maestro_pump-tests_'+st+'_',day)) return {name:'Test sales',check:rows}
  if (match('maestro_report_cash_'+st+'_',id)) return {name:'Shift cash',check:isRow}
  if (match('closing-pumps:'+st+':',/^[\w-]+:[\w.:+-]+$/)) return {name:'Pump closures',check:container}
  if (!key.endsWith(':connected') && match('maestro.pos.v1:'+scope+':',id)) return {name:'Device POS',check:rows}
  if (!key.endsWith(':connected') && match('maestro.delivery.v1:'+scope+':',id)) return {name:'Delivery register',check:container}
}

export function checked(s: Scope, key: string, raw: string, rule: Rule) {
  try {
    ensure(ruleFor(s,key)?.name===rule.name,'Unexpected record type')
    ensure(typeof raw==='string','Invalid entry')
    const value = rule.plain ? raw : parse(raw)
    ensure(rule.check(value),'Invalid format')
    if (rule.owner) ensure(rows(value) && value.every(row=>row[rule.owner!]===s.station),'Invalid station')
    return value
  } catch {
    throw Error('Invalid '+rule.name.toLowerCase()+' data. Check the station and file format.')
  }
}

export function collect(s: Scope, store: Storage): Data {
  const data: Data = {}
  for (let i=0; i<store.length; i++) {
    const key = store.key(i)!
    const rule = ruleFor(s,key)
    if (!rule) continue
    let raw = store.getItem(key)
    if (raw===null) continue
    if (rule.owner) {
      const all = parse(raw)
      ensure(rows(all),'Cannot read '+rule.name+'.')
      const own = all.filter(row=>row[rule.owner!]===s.station)
      if (!own.length) continue
      raw = JSON.stringify(own)
    }
    // Older inventory on this PC predates batch tracking.
    if (key==='maestro_shop_inventory_'+s.station) raw = normalizeInventory(raw)
    checked(s,key,raw,rule)
    data[key] = raw
  }
  return data
}
export function normalizeInventory(raw: string) {
  const v = parse(raw)
  return isRow(v) && v.batches===undefined ? JSON.stringify({...v,batches:[]}) : raw
}
