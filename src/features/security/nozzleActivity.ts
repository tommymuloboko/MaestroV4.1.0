import {seconds, titles, type Incident, type Reading, type Rules} from './nozzleWatch'

export const activityLabels = {
  liftedNozzle: 'Nozzle lifted', docked: 'Nozzle returned', started: 'Dispensing started',
  paused: 'Flow stopped', flowingAgain: 'Flow resumed', completed: 'Sale completed',
  restored: 'Communication restored',
}
export type Activity = Omit<Incident, 'kind'> & {kind: keyof typeof activityLabels}
export type LogEntry = Activity | Incident
export const eventLabels = {...titles, ...activityLabels}

export function elapsed(value: number) {
  const minutes = Math.floor(value / 60)
  return minutes ? minutes+'m '+String(value % 60).padStart(2, '0')+'s' : value+'s'
}

// The incident ledger is independent of routine changes observed on this device.
// Do not invent transitions on initial load, during an outage, or between sales.
export function observedChanges(previous: Reading[], rows: Reading[], gap: number): Activity[] {
  const events: Activity[] = []
  for (const r of rows) {
    const old = previous.find(p => p.pump === r.pump)
    if (!old || r.offline || r.seen <= old.seen) continue
    function record(kind: Activity['kind'], source = r) {
      events.push({
        kind, pump:r.pump, at:r.seen, id:[r.pump,r.seen,kind].join('-'),
        nozzle:source.nozzle, attendant:source.attendant, transaction:source.transaction,
        litres:source.litres, amount:source.amount, interruptions:source.interruptions,
        idle:source.quiet === undefined ? 0 : seconds(r.seen,source.quiet),
        duration:source.started === undefined ? undefined : seconds(source.ended ?? r.seen, source.started),
      })
    }
    if (old.offline) { record('restored'); continue }
    // The station ledger records the outcome of forced closure, including failures.
    if (r.closure || old.closure) continue
    if (r.ended !== undefined && old.ended === undefined) {
      record('completed')
      continue
    }
    if (r.position === 'Down' && old.position === 'Up' && old.ended === undefined) {
      if (r.started === undefined && old.started !== undefined && (old.litres ?? 0) > 0) record('completed', old)
      else record('docked', old)
      continue
    }
    if (old.position === 'Down' && r.position === 'Up') record('liftedNozzle')
    const newSale = r.started !== old.started || (r.transaction && old.transaction && r.transaction !== old.transaction)
    const paused = (row:Reading) => row.flow === 'No flow' && row.lastFlow !== undefined &&
      row.quiet !== undefined && seconds(row.seen,row.quiet) >= gap
    if (r.flow === 'Flowing' && (newSale || old.lastFlow === undefined)) record('started')
    else if (!newSale && r.flow === 'Flowing' && paused(old)) record('flowingAgain')
    else if (!newSale && paused(r) && !paused(old)) record('paused')
  }
  return events.reverse()
}

export const statusLabels = {
  dispensing:'Dispensing', idle:'No Flow', inactivity:'Inactivity', blocked:'Blocked',
  offline:'Offline', checking:'Checking', suspicious:'Suspicious',
}

// This label is for the monitor only. Permission to start a sale is checked by
// the station driver, independently of whether fuel is currently moving.
export function authorisationLabel(row: Reading) {
  if (row.offline) return '—'
  if (row.closure) return row.closure==='closeFailed'?'Check pump':'Closing'
  if (row.authorization !== 'Unknown') return row.authorization
  if (row.ended !== undefined) return 'Closing'
  if (row.flow === 'No flow' && row.started === undefined && !row.transaction && !row.blocked) {
    if (row.position === 'Down') return 'Idle'
    if (row.position === 'Up') return 'Pending'
  }
  return 'Unconfirmed'
}

export function pumpActivity(row: Reading, now: number, rules: Rules, shared: boolean) {
  const idle = row.flow === 'No flow' && row.quiet !== undefined ? seconds(now,row.quiet) : undefined
  const lifted = row.position === 'Up' && row.since !== undefined ? seconds(now,row.since) : undefined
  const current = !row.offline && row.ended === undefined
  // An ordinary open transaction locks the next authorisation. Only a safety
  // interlock on the station counts as a blocked delivery in this view.
  const closing = shared && !row.offline ? row.closure : undefined
  const blocked = !!closing || (current && shared && (row.safetyBlock ?? (row.alert === 'nonzero' || row.alert === 'stop')))
  const suspicious = current && ((idle ?? 0) >= rules.suspicious ||
    row.interruptions >= rules.interruptions || row.alert === 'resumed' || row.alert === 'nonzero')
  const inactivity = current && (idle ?? 0) >= rules.warning
  const prolonged = current && (lifted ?? 0) >= rules.lifted
  const status = row.offline ? 'offline' : blocked ? 'blocked' : inactivity ? 'inactivity' :
    suspicious ? 'suspicious' : row.flow === 'Flowing' ? 'dispensing' : row.flow === 'No flow' ? 'idle' : 'checking'
  const alert = row.offline ? 'communication' : closing ? closing : !current ? undefined :
    row.alert === 'nonzero' ? 'nonzero' : row.alert === 'stop' || row.safetyBlock ? 'stop' :
    prolonged ? 'lifted' : (idle ?? 0) >= rules.suspicious ? 'suspicious' :
    row.interruptions >= rules.interruptions ? 'interruptions' : row.alert === 'resumed' ? 'resumed' :
    inactivity ? 'warning' : undefined
  return {row, idle, lifted, blocked, suspicious, status, alert, authorisation:authorisationLabel(row)} as const
}
export type PumpActivity = ReturnType<typeof pumpActivity>
