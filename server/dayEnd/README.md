# Run Day End station integration

The Electron app and the station server are separate deployments. The desktop calls the authenticated station API under its existing base URL. In the absence of the station module, the screen offers a calendar-day preview only. It cannot certify a close or confirm delivery to head office.

## Station setup

Use Node 24 with a synchronous SQLite connection in the existing station backend. Keep the shared module at `src/features/dayEnd/closing.ts` relative to this folder, or compile it and adjust the import. The backend owns station identity, permissions, source completeness and posting dates. Leave the desktop free of service tokens.

```js
import { dayEndService } from './server/dayEnd/service.mjs'
import { readStation } from './server/dayEnd/reader.mjs'
import { deliveryTo } from './server/dayEnd/delivery.mjs'

const dayEnd = dayEndService(db, {
  readStation,
  sendReport: deliveryTo(process.env.CENTRAL_CLOSINGS_URL, process.env.CENTRAL_TOKEN),
  notifyManagement: deliveryTo(process.env.MANAGEMENT_ALERT_URL, process.env.ALERT_TOKEN)
})
dayEnd.setup(stationId, oldestUnclosedDate, scheduledClosingTime)
for (const table of postingTables) dayEnd.guardTable(table.name, table.stationColumn, table.businessDayColumn)
const stopWorker = dayEnd.mount(authenticatedApiRouter, identity)
```

- Provision each station from the actual oldest open business date. Setup is idempotent. Dates use YYYY-MM-DD and closing time uses HH:mm CAT. The scheduled time controls reminders. Manager confirmation determines the actual cutoff. Keep the server clock synchronized.
- Mount on the JSON router after authentication. `identity(req)` returns the authenticated user's `{id,station,canView,canClose}` from server-side permissions. Grant canClose to authorized station managers only. Reject requests with no matching station. The client supplies no role, manager ID, totals or authority.
- Install the guards on every posting table before traffic starts. Each guarded row must have a non-null station and a normalized business date. Keep controller ingestion append-only in its own buffer. Assign new sales to the current open business day inside the posting transaction. Route late corrections to an open day with a reference to the original. For other posting paths call `dayEnd.assertWritable(station,day)` inside the same write transaction. Raw PTS fueling must continue during an overdue close.
- `readStation(db,station,day,opening)` is a synchronous adapter to the station's authoritative tables. Return `{station,day,complete:true,...data}` using the ClosingData fields in closing.ts. Use a stable ordering and include the station ledger revision so revalidation detects changes. Never build this input from a browser submission. The service re-reads it under BEGIN IMMEDIATE before committing. Pull controller and payment data into station tables outside that transaction.
- Include all shifts and cashier declarations, fuel tickets with status Completed, Voided or outstanding, gross shop lines, completed payment parts after discounts and before refunds, expenses, approved discounts, refunds, posted account movements, offloads and closing readings. Payment and shift totals cover fuel and shop together. Each pump meter ID is pump/nozzle. Tank IDs are strings. Read every configured tank and nozzle even with zero sales. Include each tank's sold allocation once. Opening contains the preceding close's tanks and meters keyed by ID. Use it as the opening balance for the next business day. Preserve measured differences for review.
- Set complete false if the station snapshot cannot be certified. Populate missing with unavailable sources, including disconnected terminals, unposted local registers, unavailable suppliers or incomplete settlement coverage. Empty arrays mean verified zero activity. The local preview cannot establish that guarantee. Use the station's configured acceptable stock variance percentage as allowance.

## API and delivery

The module mounts GET /day-end/status with optional day, POST /day-end/schedule with closing, POST /day-end/validate with day, and POST /day-end/close with day, version, approvals and confirm. The close operation checks record freshness and records manager identity, approvals and the frozen report. The station database stores that report, the next opening and a pending Central delivery in one transaction.

The worker runs at startup and every minute. It queues a reminder ten minutes before close and an overdue escalation at the scheduled time for each unclosed date. Configure the management gateway to route reminder events to the station manager and overdue events to management. It retries unacknowledged messages with the same ID. Run a single worker per station database. Maintain the outbox through station restarts.

The optional HTTPS gateway sends JSON with id and payload. Acknowledge after durable acceptance with HTTP 2xx and JSON containing accepted true and the same id. Deduplicate retries at the receiver. If Central uses a different protocol, supply callbacks returning true only after acknowledgment. The included gateway contract is not a verified Maestro Central API. No external messages are sent by installing the desktop changes alone.

Run `node --test server/dayEnd/service.test.mjs` against isolated in-memory databases. Verify adapters, alert recipients, receipt acknowledgments and all station posting paths in staging before enabling production closes.

## SQLite source views

The included reader uses read-only views over the backend's own records. Map those views on the station server. This repository does not contain the station database or its production schema. A custom reader can use the same input contract.

The closing_control view returns one row per station_id and business_date with revision, refunds, discounts, allowance and coverage. Coverage is a JSON object with one boolean for each feed below. Set a value to true only after verifying the corresponding source is complete. A missing or false flag blocks closure. The revision must change for all relevant postings, corrections and coverage changes.

Each closing_shifts, closing_fuel, closing_shop, closing_tenders, closing_tanks, closing_meters, closing_deliveries, closing_accounts and closing_expenses view provides station_id, business_date and payload. The payload column holds a JSON object matching the corresponding ClosingData array element, using JSON booleans for flags. Missing meter or tank openings use the previous frozen closing where available. The reader returns all matching records in deterministic order. Missing views abort validation.
