# Nozzle monitoring

Select **Monitoring** in the Maestro sidebar to open **Nozzle Monitoring**. The header identifies the source. **Live** means the station process is publishing the readings. **Live · Local** means the desktop can only monitor the data it receives while open. Local settings and alerts stay on that device. Simulation uses separate storage. A disconnected desktop cannot confirm what the station service is doing.

## Station installation

Follow START-HERE.txt in the update package. Stage the changes against the PostgreSQL station-server-3001 source. Review index.js, routes/pts.routes.js and the generated access files together. Test on an isolated station copy with a simulated controller. Back up code and data before deploying during a maintenance window with no deliveries open.

Use one controller-facing process with PTS_POLLING_ENABLED=true, OFFLINE_COMPANY_ID and OFFLINE_STATION_ID set to the correct company and station UUIDs. The sync service must report a configured scope. Confirm JWT_SECRET, database migration permissions and the station administrator account. If station identity is missing, the protected driver refuses authorisations. A cloud-only API cannot run this controller integration.

On startup the driver waits for a fresh pump reading. It checks both normal and RFID authorisations. A pending request, a dispensing or unclosed transaction, an offline reading or expired data prevents new authorisation. An idle reading with the nozzle down clears the previous delivery. The operator can still stop a pump. The guard applies to authorisation through this station service. Check any independent authorisation sources with the controller installer.

Before refusing because a reading is old, unconfirmed or still shows the last sale, the driver asks the controller for that pump and judges the answer by the same rules. If the controller does not confirm an idle pump, the request is refused. The station log gives the reason after **previous transaction incomplete**. Repeat reads of one card within 5 seconds are logged as **Repeat read ignored** and do not count as refusals. In RFID mode the reader beeps green only after a pump accepts, and gives the denied beep when none does.

## Configure rules

Select **Configure rules** with both pump configuration and stop permissions. Station approval rules also apply. All times use seconds. Changes apply to current and future deliveries. Choose limits appropriate for the controller polling rate, delivery speed and legitimate pauses.

| Setting | Default | Meaning |
| --- | ---: | --- |
| Warning | 15 | Show inactivity in Maestro. |
| Suspicious | 30 | Record a suspicious transaction alert. |
| No-flow limit | 120 | Request a stop only after the no-flow interval exceeds this limit. Close the matching transaction on controller confirmation. |
| Resumption | 30 | Flag resumed dispensing for investigation. |
| Minimum pause | 4 | Count an interruption once after actual flow. |
| Interruption count | 3 | Flag possible manipulation on reaching this count. |
| Lift duration | 120 | Alert the station manager in Maestro even if dispensing is continuous. |
| Communication timeout | 12 | Alert on missing readings. Set above the usual interval between packets. |

## Automatic closure after no flow

Check **Monitoring → Configure Rules → No-flow limit** on the station. The default and minimum are 120 seconds. The updated service and desktop raise shorter saved limits to 120 seconds on load and keep longer ones. The heading shows the active station limit when the station driver supports automatic closure. **Live · Local** provides alerts only. Pausing pop-ups does not suspend the station rule.

1. A delivery can keep flowing for any duration. At exactly the limit, no automatic stop is requested. The first fresh reading beyond the limit must still confirm inactivity. Increases in litres or amount restart the timer. A positive flow rate on an unsuspended delivery also delays the stop, even if the meter readings stall. Warnings about stalled meters remain visible. Missing or incomplete telemetry cannot trigger a stop. A lifted nozzle waiting without flow can still time out, but cannot close a previous sale. A newly started delivery gets its own interval.
2. While stopping, the station blocks authorisation, resume and unlock. If the controller returns PumpEndOfTransactionStatus for the same pump and transaction, Maestro requests PumpCloseTransaction once. A controller that auto-closes can report PumpIdleStatus directly with the matching LastTransaction.
3. Maestro records **Transaction closed after no flow** only after the controller reports idle for that sale. Closing the dispenser leaves the delivered litres and amount payable through the normal cashier workflow.
4. A refusal, missing transaction number, changed sale, communication loss or unconfirmed result requires operator review. Check **Monitoring → View Activity Log** and the controller. The communication timeout applies separately while waiting for the end and for idle. Maestro does not repeat commands against an unidentified sale. If the station restarts mid-closure, verify the open transaction at the controller before resuming service. The incident history persists, but pending commands are never replayed on startup.

After a delivery, the POS shows **Nozzle down · Closed** for three seconds, then **Online (Idle)**. A return signal alone does not release the authorisation lock. The controller must confirm idle. Interleaved totals keep the last sale on screen and do not refresh the communication timer.

In the Authorisation column, **Idle** means the nozzle is down with no open delivery. **Pending** means the nozzle is up and awaiting confirmation. A pause can retain the confirmed status of the same sale. **Unconfirmed** means the monitor has no reliable authorisation information for this delivery. These labels do not grant permission to dispense.

An explicit offline report marks the affected pump offline immediately. When readings stop, the communication timeout applies. The POS footer shows the number of offline pumps if others still respond, or **Controller Disconnected** if the whole feed is lost. Live alerts clear when communication returns. The incident history remains available in Nozzle Monitoring.

The station uses controller packets for decisions. A lifted nozzle can have zero flow. Increasing litres indicate dispensing. Repeated identical readings with a stale positive flow rate do not restart the inactivity clock. The monitor pauses enforcement on incomplete dispensing data or communication loss. It starts timing again after valid packets return. Controller startup without any pump readings also generates a communication alert. Pump timers restart on station service restart.

An explicit nonzero opening volume or amount triggers an immediate normal stop request and blocks new authorisation. Supported evidence includes InitialVolume, StartVolume, InitialAmount, StartAmount and a transaction-start packet with opening counters. A first poll mid-delivery cannot establish an opening value. Stops depend on controller support. A request acknowledgement alone does not confirm physical shutdown. Check the pump status and follow station procedures for any unconfirmed stop.

## Review and verify

Check the pump list, nozzle positions, transaction numbers, attendant names and update times. Fields depend on the controller and available attendant assignment. Times without a timezone on this station use UTC+02. Manage incidents through the desktop alert bell and monitoring screen. Manager notifications are in-app. The screen shows the latest 100 events. PostgreSQL keeps the station history in maestro_nozzle_incidents and the thresholds in maestro_nozzle_rules.

On an isolated simulator, exercise a normal delivery, a long pause and resumption, a nonzero opening, repeated interruptions, a rejected stop, a second authorisation and disconnected telemetry. Verify a stop request occurs only with a current reading and that an idle pump can start a new delivery. Check history after restart and confirm cashier logins cannot edit thresholds. When restoring a previous version, restore its corresponding database backup as well.
