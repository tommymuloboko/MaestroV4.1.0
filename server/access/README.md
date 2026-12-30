# Maestro station access

See [Tank strapping tables and dip records](CALIBRATION.md) for rollout, chart imports, opening stock and variance review.

See [Employee RFID enrollment](EMPLOYEE-RFID.md) for the Add Employee card workflow and station compatibility.

See [Access settings and audit sources](ACCESS-AUDIT.md) for permissions, employee exceptions, approval limits, log retention and rollout checks.

## PostgreSQL station-server-3001

The PostgreSQL integration uses the station server's Express app, PostgreSQL users, roles, user_roles and stations, and its existing bcrypt sign-in router. It does not require a second identity database. The desktop continues to use the configured station URL.

From the desktop repository, use `npm run station:integrate -- "<station-server-3001 folder>"` to update the chosen source tree. A second destination argument stages the changed files separately. The installer updates the API entry point, authentication router and middleware and writes the access module with a generated copy of the desktop policy. Re-run it after policy changes. Review the changes before deploying. Do not install the standalone SQLite adapter below alongside this integration.

The station service needs a configured JWT_SECRET and a database user allowed to apply the additive migration in postgres.sql. Back up the database before rollout. The migration runs when the patched station API starts. The existing administrator must have an active station and an administrator role in user_roles. Employee passwords use the existing bcrypt login format. Administrator resets, personal password changes, employee edits and station reassignment increment access_version, invalidating older HTTP sessions. The server uses its primary PostgreSQL connection. Verify any separate cloud synchronization before deployment.

Run `npm run station:test` with MAESTRO_SERVER set to the source folder and PG_BIN set to the PostgreSQL binary directory. The suite creates an isolated loopback-only test cluster, stages the integration and mounts the real login router with test database connections. It does not load the station environment or start pump services.

Only routes listed in guard.cjs receive action-level checks. Existing application-specific middleware still applies. WebSocket subscriptions, personal attendant records and remaining operational routes need separate station-specific integration. Confirm legacy mobile and service accounts in staging before rollout.

## Standalone SQLite reference adapter

This package is a Node 24 integration module for the station API. The Electron renderer does not host a trusted identity service. Running the desktop app alone will not install backend controls.

### Connect a SQLite host

Use the station backend's authenticated router and a persistent SQLite connection. The shared policy is in `src/features/access/policy.ts`. Keep its relative path when packaging or compile it with the backend.

```js
import { DatabaseSync } from 'node:sqlite';
import { accessService } from './service.mjs';
import { accessHttp, installRoutes } from './http.mjs';

const db = new DatabaseSync(databasePath);
const service = accessService(db, { provision, setPassword, switchStation, personal });
const http = accessHttp(service, req => req.verifiedPrincipal);
installRoutes(protectedRouter, http, handlers);
```

- Initialize each company once during provisioning with `service.initialize(companyId, [{id, name}], {id, username, name})`. The owner must already exist. Use real station IDs. Import other employees via the directory before enabling mandatory access checks. The access module does not import existing accounts automatically.
- Mount the protected router at `/api` after token validation and JSON parsing. Put authentication and public health endpoints outside it. Resolve `{company, id, station}` from the verified session on every request. Check `service.session(principal)` during login, refresh, and WebSocket connection and revalidate subscriptions on changes. A disabled or unassigned employee must lose access.
- Supply a synchronous `provision(company, username, name)` callback that creates a fresh identity and returns its immutable string ID. Use the same database transaction or transactional outbox for enrollment. Supply a synchronous `setPassword(company, id, password)` callback that updates the identity provider password hash, revokes prior sessions and returns true on success within the same transaction. Reject existing usernames during provisioning. Never log request bodies or password values. Employee creation and administrative resets fail if password storage is unavailable. Never accept a role from a login request.
- Supply `switchStation(principal, stationId)` to invalidate the prior session and issue a station-bound session returning `{user,tokens}` as defined in `src/types/auth.ts`. Scope cached data, queries and devices to that station.
- Supply `personal(principal, section)` for pumps, sales and shift. Return an array of `{title,detail,value}` strings filtered to the employee and station on the server.
- Provide a handler for each installed method and path in `http.mjs`, e.g. `handlers['post /shifts/:id/close'] = { resolve, run }`. Resolve the target using trusted database records. Return `{company,station,id}`. Run the operation with `run(req,principal,resource)` using the authorized identifiers. For lists, filter by both company and station. For new records, derive ownership from the principal. Validate every referenced object.
- Add bindings for remaining operations, including any POS, financial, security, settings and report routes implemented by your host. Unregistered routes are denied. Replace old routes so alternate paths cannot skip checks. Do not mount the deny-all fallback ahead of existing routes until all required handlers are mapped. Local prototypes and desktop-only print and download actions do not call the backend.
- For any other transport use `service.execute(principal, action, resourceStation, targetId, approval, operation)` after verifying tenant ownership. The operation must be a callback. Never pass a client-supplied action string as policy.
- Use HTTPS. Allow the X-Supervisor and X-Supervisor-Pin headers for the desktop origin and redact them, authorization headers and employee PIN fields from request logs. A protected action returns HTTP 428 with code SUPERVISOR_REQUIRED and the action ID before running. The client prompts for a supervisor and retries that action once. The server checks a different active employee with authorization for that action at the same station. Set up eligible supervisors before requiring approval.
- Only the company owner writes directory policy. Assigned settings permissions allow viewing their respective directory sections. SQLite holds audit events. Restrict database access and configure backups, retention and external audit storage according to station requirements.

## Desktop behavior

The desktop checks GET /api/access/me before mounting station screens. The PostgreSQL adapter also serves GET and POST /api/access/directory, GET /api/access/audit and POST /api/access/station. When the first policy lookup returns 404, the desktop uses roles and employee exceptions saved on this PC. Known roles start with built-in presets. Unknown roles have no preset. Once the service has answered successfully, a later failure blocks access until the service recovers.

Run `node --test server/access/service.test.mjs` in the repository root to exercise the service against an in-memory database. Verify both REST and WebSocket isolation in staging before deployment.
