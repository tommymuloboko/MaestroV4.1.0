# Maestro Lite access and audit logs

## Find an event

Open **Settings → Audit Logs** with the **View audit logs** permission. Search by action, employee, station, reference or outcome, then filter by employee, source or local calendar date. **Print page** and **Export CSV** require their own report permissions. CSV includes all matching loaded rows. Timestamps in CSV are UTC. Payments and refunds entered with a date alone retain that date. An orange message warns about unreadable device journals or incomplete station history.

Use **Source** to distinguish the station's decision from a cashier's request and from an entry in a business journal. One operation may appear in several sources. Use the original register or station receipt to confirm settlement. An approval event records permission to proceed. Check the final outcome separately.

## Set up access

1. In **Settings → Roles & Permissions**, choose a role or create one. Search for an action, then tick individual permissions or the matching group. Save the role. Administrator stays protected. Existing saved broad roles expand into the corresponding individual permissions on first use. Subsequent removals persist.
2. Open **When, where and limits** for allowed days, hours, stations, tills, shop discount, stock price reduction and recorded refund limits. An overnight shift belongs to its starting weekday. The end time is exclusive. Check the clock and time zone on the PC and station service. The till shown is a locally generated identifier reported by the app. It can change if the device profile is cleared.
3. In **User Management**, choose **Edit** or **Edit access**. Employee exceptions apply on top of the role. Individual removals take precedence. Blank condition fields inherit the role. Review exceptions when changing an employee's role. Station restrictions can only narrow the assigned stations.
4. On a station with the updated service, configure a different active employee at the same station with **Authorize with PIN**, the action permission and a supervisor PIN. Then select the operations requiring a second employee under **Approval Rules**. Over-limit operations can request approval or be refused. Local reports cannot verify a supervisor PIN and refuse protected entries. A refund in the reporting journal records an event only.
5. Verify one allowed action and one denied action with a test employee. Check **Audit Logs** after each. Check both an ordinary amount and an over-limit amount before allowing sales.

The desktop uses permissions for supported Maestro Lite features. It does not import employees, passwords, personal records or unrelated retail modules from another product.

## Log locations and retention

| Source | Where to look | Coverage |
| --- | --- | --- |
| Station | PostgreSQL `maestro_access_log`, GET `/api/access/audit` | Known-account sign-ins, directory changes, protected operations, denials and approvals. Pages of up to 500 events. Company administrators can see their company. Other authorised readers see their current station. No automatic purge in this migration. |
| This PC | `maestro.activity.v1:<scope>` | Latest 5,000 events for the API, company and station. Includes sign-in and sign-out, navigation, permission changes, actions, and request summaries. Repeated polling failures are throttled. |
| POS journal | `maestro.pos.v1:<scope>:<shift>` | Available local shift actions, including holds and cash entries. Shared station sales have separate records in `maestro_pos` and `maestro_pos_fuel`. |
| Shop | `maestro.stockroom.v1:<scope>` | Local stock events. Shared inventory is stored in `maestro_stockroom`. |
| Nozzles | `nozzles\|<api>\|<company>\|<station>\|live` | Last 100 saved local incidents. Shared incidents use `maestro_nozzle_incidents`. See Monitoring for live transitions. |
| Pump history | `maestro_pump_log_<station>_<day>` | Pump and connection status observations, up to 3,000 per day. The first write for a new day prunes days older than the current day and preceding six days. |
| Review rules | `maestro_fraud_rules_<station>` | Changes to local fraud report thresholds. |
| Cash journal | `maestro_report_cash_<station>_<shift>` | Recorded shift cash movements. |
| Payment journal | `maestro_payments_records_<station>` | Device report payments and refunds. Simulation records are excluded. |

Device entries use the current app profile's local storage. Scope includes the API URL, company and station for newer journals. Older journals use the station identifier. The app reads the available history in place. Local data can be cleared or edited on that computer. Export and protect records according to the site's retention policy. Do not distribute the profile, unredacted logs, request bodies, authorisation headers or PINs.

**Other records are separate.** The station's price history uses `price_change_log`. Shift handovers use `maestro_handovers`. The station API logger writes `station-server-3001/logs/server.log`. The PM2 configuration also names `logs/pm2-error.log` and `logs/pm2-out.log` when PM2 runs the service. These reside on the computer hosting that process. Desktop console output may only exist in the launch terminal or developer console. Chromium storage files ending in `.log` are database journals.

The reference retail app defines `audit_log`, `fuel_audit` and `fuel_calibration_log` in `react-app/electron/db.cjs`. It uses a PostgreSQL business schema and supports importing legacy SQLite data. Those records remain in the reference installation. Its access model is in `react-app/electron/access.cjs`. The retail app writes diagnostics to `%USERPROFILE%\MaestroPOS\logs\maestro.log` and rotates to `maestro.log.old` above 1 MiB. A data reset can also create `%USERPROFILE%\MaestroPOS\reset-history.log`.

## Rollout boundary

An older server can register accounts while Maestro keeps permissions, exceptions and history on this PC. The legacy directory lists the administrator and accounts registered on this PC. Other tills do not inherit those local changes. Record local settings and export history before upgrading. Reapply the desired roles and employee exceptions in the station directory after deployment. Previously unknown custom roles may need assignment by an administrator.

The full PostgreSQL update stores policies in `maestro_access_policy` and exceptions in `maestro_access_users.overrides`. It protects the operations mapped in `guard.cjs`. Review custom API routes, WebSockets, mobile clients and service accounts separately. Use the full update for station-wide checks. Standalone checkout alone does not provide this directory or audit API.

See [the station guide](README.md), [nozzle controls](NOZZLES.md) and [inventory](STOCKROOM.md) before staging. Do not combine the full update with the checkout-only adapter. Test with a disposable database and simulator before any live rollout.
