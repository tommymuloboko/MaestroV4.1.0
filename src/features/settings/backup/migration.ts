import { emptyBook, shopItems, type Book } from '../../inventory/stockroom'
import { checked, collect, deposits, ensure, goodBook, inventory, isRow, lockKey, normalizeInventory,
  parse, practice, ruleFor, type Data, type Row, type Rule, type Scope } from './records'

export type Snapshot = { scope: Scope, source: string, data: Data, absent?: string[] }
export type Change = { key: string, before: string | null, after: string | null }
export type Counts = { add: number, same: number, skip: number, replace: number }
export type Plan = { groups: Record<string, Counts>, changes: Change[], guards: Map<string,string|null> }

// A recovery copy also needs to undo registers introduced by an import on a fresh PC.
export function markAbsent(snapshot: Snapshot, plan: Plan) {
  const {scope,data}=snapshot
  const absent: string[]=[]
  for (const {key} of plan.changes) {
    if (Object.hasOwn(data,key) || key===lockKey(scope)) continue
    if (ruleFor(scope,key)?.owner) data[key]='[]'
    else absent.push(key)
  }
  snapshot.absent=absent
}

function localKey(s: Scope, key: string) {
  // Device registers include the server address. A previous installation may use a different address.
  const match = /^(maestro\.(?:stockroom|accounts|delivery|pos)\.v1:)(\[.*\])(.*)$/.exec(key)
  if (!match) return key
  let parts: unknown
  try { parts=JSON.parse(match[2]) } catch { return key }
  if (!Array.isArray(parts) || parts.length!==3) return key
  const [server,company,station] = parts
  if (typeof server !== 'string' || station !== s.station || company !== s.company) return key
  return match[1]+JSON.stringify([s.server,company,station])+match[3]
}

export function scan(s: Scope, store: Storage): Snapshot {
  const data = collect(s,store)
  for (let i=0;i<store.length;i++) {
    const old = store.key(i)!
    const key = localKey(s,old)
    const rule = ruleFor(s,key)
    if (old === key || !rule?.legacy) continue
    const raw = store.getItem(old)!
    checked(s,key,raw,rule)
    ensure(data[key]===undefined || data[key]===raw,'Multiple versions of '+rule.name+' found. Export the older register and select its file.')
    data[key]=raw
  }
  return {scope:s,source:'MaestroV4.1.0 · This installation',data}
}

export function olderExport(s: Scope, json: string): Snapshot {
  const v = parse(json)
  ensure(isRow(v),'Select a MaestroV4.1.0 JSON export.')
  const data: Data = {}
  const raw = isRow(v.data) ? v.data : isRow(v.records) ? v.records : v
  const station = v.station ?? v.stationId ?? raw.maestro_station_id
  ensure(!station || station===s.station,'This file belongs to a different station.')
  ensure(v.company===undefined || v.company===s.company,'This file belongs to a different company.')
  ensure(v.demo===undefined || v.demo===s.demo,'Demo and Live records cannot be mixed.')
  if (v.book!==undefined) {
    ensure(station===s.station && goodBook(v.book),'Check the station and the inventory export.')
    data[inventory(s)]=JSON.stringify(v.book)
  } else {
    // Older local storage exports may store each value as JSON or as a serialized string.
    for (const [old,value] of Object.entries(raw)) {
      const key = localKey(s,old)
      const rule = ruleFor(s,key)
      if (!rule?.legacy) continue
      let entry = typeof value==='string' ? value : JSON.stringify(value)
      if (key==='maestro_shop_inventory_'+s.station) entry=normalizeInventory(entry)
      if (rule.owner) {
        const all = parse(entry)
        ensure(Array.isArray(all) && all.every(isRow),'Invalid '+rule.name+' export.')
        const own = all.filter(r=>r[rule.owner!]===s.station)
        if (!own.length) continue
        entry=JSON.stringify(own)
      }
      ensure(data[key]===undefined,'More than one source for '+rule.name+'. Import one at a time.')
      checked(s,key,entry,rule)
      data[key]=entry
    }
  }
  ensure(Object.keys(data).length,'No compatible MaestroV4.1.0 data for this station. Check the selected file and station.')
  return {scope:s,source:'MaestroV4.1.0 · JSON export',data}
}

function mergeRows(key: string, rule: Rule, incoming: Row[], current: Row[], counts: Counts, lock: string | null) {
  const identity = rule.identity!
  const byId = new Map(current.map(row=>[identity(row),row]))
  const additions: Row[] = []
  for (const r of incoming) {
    const existing = byId.get(identity(r))
    if (existing) {
      if (JSON.stringify(existing)===JSON.stringify(r)) counts.same++
      else counts.skip++
    } else if (lock && typeof r.date==='string' && r.date < lock) counts.skip++
    else if (key===deposits && [...byId.values()].some(d=>
      String(d.reference).toLowerCase()===String(r.reference).toLowerCase() ||
      (Array.isArray(d.shiftIds) && d.shiftIds.some(id=>Array.isArray(r.shiftIds)&&r.shiftIds.includes(id))))) counts.skip++
    else {
      byId.set(identity(r),r)
      additions.push(r)
      counts.add++
    }
  }
  return additions.length ? [...additions,...current] : null
}

export function preview(s: Scope, input: Snapshot, store: Storage, mode: 'restore'|'migrate'): Plan {
  const src = input.scope
  ensure(src.demo===s.demo,'Demo and Live records cannot be mixed.')
  ensure(src.station===s.station && src.company===s.company,'Select the matching company and station.')
  const changes: Change[]=[]
  const groups: Record<string, Counts>={}
  const guards = new Map<string,string|null>()
  const read = (key: string) => {
    const value=store.getItem(key)
    guards.set(key,value)
    return value
  }
  const lock = read(lockKey(s))
  const seen = new Set<string>()
  for (const [original,raw] of Object.entries(input.data)) {
    const rule = ruleFor(src,original)
    ensure(rule,'This backup contains unsupported data.')
    const incoming = checked(src,original,raw,rule)
    const key = original==='maestro.device-times.v1:'+JSON.stringify([src.server,src.station])
      ? 'maestro.device-times.v1:'+JSON.stringify([s.server,s.station]) : localKey(s,original)
    ensure(ruleFor(s,key)?.name===rule.name && !seen.has(key),'Duplicate or invalid backup entry.')
    seen.add(key)
    const counts = groups[rule.name] ??= {add:0,same:0,skip:0,replace:0}
    const before = read(key)
    let after = raw
    const shared = rule.owner && before!==null ? parse(before) : []
    ensure(Array.isArray(shared)&&shared.every(isRow),'Cannot read existing '+rule.name+'.')
    const current = rule.owner ? shared.filter(r=>r[rule.owner!]===s.station) : null
    const previous = current ? JSON.stringify(current) : before
    const size = rule.identity ? (incoming as Row[]).length : 1
    if (previous===raw) { counts.same+=size; continue }
    if (key===lockKey(s) && lock && raw<lock) { counts.skip++; continue }
    if (mode==='migrate' && rule.identity) {
      const merged = mergeRows(key,rule,incoming as Row[],current??(before===null?[]:checked(s,key,before,rule) as Row[]),counts,lock)
      if (!merged) continue
      after=JSON.stringify(merged)
    } else if (mode==='migrate' && key===inventory(s)) {
      // A stock book is one linked ledger. Mixing lots and procurement events can duplicate stock.
      const target = s.demo ? practice : key
      const originalBook = s.demo ? read(target) : before
      const state = s.demo && originalBook ? parse(originalBook) as Row : undefined
      const book = state ? state.book : before && parse(before)
      if (JSON.stringify(book)===raw) { counts.same++; continue }
      if ((!s.demo && read(key+':connected')) || (book && JSON.stringify(book)!==JSON.stringify(emptyBook()))) {
        counts.skip++
        continue
      }
      if (state) {
        ensure(!seen.has(target) && !Object.hasOwn(input.data,target),'Choose one station inventory source.')
        checked(s,target,originalBook!,ruleFor(s,target)!)
        changes.push({key:target,before:originalBook,after:JSON.stringify({...state,book:incoming,stock:shopItems(incoming as Book,new Date().toISOString())})})
        counts.add++
        continue
      }
      counts.add++
    } else if (mode==='migrate' && previous!==null) {
      if (key==='maestro_shop_inventory_'+s.station && normalizeInventory(previous)===raw) counts.replace++
      else { counts.skip+=size; continue }
    } else if (previous===null || current?.length===0) counts.add+=size
    else counts.replace+=Math.max(1,size)
    if (rule.owner) after=JSON.stringify([...JSON.parse(after),...shared.filter(r=>r[rule.owner!]!==s.station)])
    changes.push({key,before,after})
  }
  if (input.absent!==undefined) {
    ensure(mode==='restore' && Array.isArray(input.absent),'Invalid recovery file.')
    for (const original of input.absent) {
      ensure(typeof original==='string','Invalid recovery entry.')
      const key=localKey(s,original)
      const rule=ruleFor(s,key)
      ensure(rule && !rule.owner && key!==lockKey(s) && key!==practice && !seen.has(key) &&
        ruleFor(src,original)?.name===rule.name,'Invalid recovery entry.')
      seen.add(key)
      const before=read(key)
      if (before===null) continue
      const name='Remove '+rule.name
      const counts=groups[name]??={add:0,same:0,skip:0,replace:0}
      counts.replace++
      changes.push({key,before,after:null})
    }
  }
  // A background observation in an unchanged log should not invalidate an unrelated import.
  const targets=new Set(changes.map(c=>c.key))
  for (const key of guards.keys()) if (!targets.has(key) && key!==lockKey(s) && !key.endsWith(':connected')) guards.delete(key)
  return {groups,changes,guards}
}

export function unchanged(plan: Plan, store: Storage) {
  for (const [key,raw] of plan.guards) ensure(store.getItem(key)===raw,'Records changed during preview. Preview again before continuing.')
}

export function commit(plan: Plan, store: Storage) {
  unchanged(plan,store)
  const written: Change[]=[]
  try {
    // Apply shrinking writes first so a full disk does not prevent an otherwise valid restore.
    for (const item of [...plan.changes].sort((a,b)=>
      (a.after?.length??0)-(a.before?.length??0) - ((b.after?.length??0)-(b.before?.length??0)))) {
      if (item.after===null) store.removeItem(item.key)
      else store.setItem(item.key,item.after)
      written.push(item)
    }
  } catch {
    let failed=false
    for (const item of written.reverse()) {
      try {
        if (item.before===null) store.removeItem(item.key)
        else store.setItem(item.key,item.before)
      } catch { failed=true }
    }
    throw Error(failed ? 'Recovery incomplete. Restore the safety copy before continuing.' :
      'Unable to save. Changes were rolled back. Check available device storage.')
  }
}
