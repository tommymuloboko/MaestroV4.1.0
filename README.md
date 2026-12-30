# Maestro-Lite

**Maestro-Lite** is a Windows desktop back-office application for fuel stations. It is the station-manager front-end to the Maestro Fuel Management System (FMS), built around **PTS-2 fuel controllers** and **RFID-based attendant authorization**.

The app connects to a Maestro backend server whose address is entered on the **login screen** — nothing is hard-coded, so the same installer works for any station.

---

## Features

- **Dashboard & Monitoring** — live pump and tank status (PTS controller data over REST + WebSocket)
- **Shifts & Cash-up** — station shifts, attendant balancing, X-Read / Day-End reports
- **Advanced (RFID) Shifts** — RFID-tag-based attendant shift tracking and enrollment
- **Banking** — cash reconciliation through to bank deposit
- **Fuel POS** — fleet accounts, fuel cards, invoices, statements, OTP fuel orders, POS terminal
- **Reports** — shift summary, daily sales, attendant performance, pump totals, tank inventory, variance, debtors, tank-vs-pump
- **Forecourt** — fuel prices, price scheduler, emergency pump control (PIN-protected)
- **Debtors** — credit customers, vehicles, drivers
- **Internationalization** — English, Spanish, French, Portuguese, Swahili

---

## Tech stack

| Layer            | Technology                                            |
| ---------------- | ----------------------------------------------------- |
| Desktop shell    | Electron 28                                           |
| Build tool       | Vite 7 + `@vitejs/plugin-react-swc`                   |
| UI               | Mantine 8 + Tabler icons                              |
| Routing          | React Router 7 (hash router, for `file://` packaging) |
| Server state     | TanStack React Query 5                                |
| Real-time        | Custom WebSocket client → React Query cache           |
| i18n             | i18next + react-i18next                               |
| Charts           | ECharts                                               |
| Language         | TypeScript (strict)                                   |

---

## Prerequisites

- **Node.js 18+** and npm
- Windows (for building the installer; `electron-builder` targets `--win --x64`)

## Getting started

```bash
npm install
```

### Run in development (Electron + Vite dev server)

```bash
npm run dev:electron
```

This starts the Vite dev server on `http://localhost:5173` and launches Electron once it is ready. DevTools open automatically in development.

### Run the web build only

```bash
npm run dev          # Vite dev server in the browser
```

---

## Building the Windows installer

```bash
npm run build:electron
```

This runs `tsc -b` (type-check), `vite build` (bundles into `dist/`), then `electron-builder --win --x64` to produce a signed-installer-ready **NSIS setup**:

```
release/Maestro-Lite-Setup-<version>.exe
```

Other build targets:

| Command                       | Output                                             |
| ----------------------------- | -------------------------------------------------- |
| `npm run build`               | Type-check + web bundle into `dist/` (no Electron) |
| `npm run build:electron`      | Full NSIS installer in `release/`                  |
| `npm run build:electron:dir`  | Unpacked app directory (no installer) for testing  |
| `npm run build:installers`    | Both Windows x64 installers using one desktop build |
| `npm run build:current-user`  | Current-user installer from an existing `release/win-unpacked` build |

Choose one installer per PC. The standard setup installs for all users, requests administrator access and lets you choose the installation folder. `Maestro-Lite-Current-User-Setup-<version>.exe` installs in one click for the current Windows account. Both use the same app identity and include the offline training station under **Open Demo** at sign-in. Both packages contain the desktop client. Live operations require a configured station server.

The packaging hook sets the Maestro icon and Windows version details. Code signing requires a separately configured certificate.

---

## Project structure

```
electron/          Electron main process, preload, packaging hooks
src/
  config/          Environment + station defaults
  context/         App-wide providers (Auth, WebSocket, Connectivity, …)
  features/        Feature-sliced modules (screens / components / api / types)
  hooks/           Shared React hooks
  layouts/         App shell, side navigation, header
  lib/             API client, endpoints, WebSocket, storage, utils, validators
  routes/          Router + route guards
public/locales/    i18n translation files (en, es, fr, pt, sw)
docs/              Database schema + backend integration guides
```

## Configuration

The backend **API** and **WebSocket** URLs are resolved at runtime from the server address entered on the login screen (stored locally). For local development, defaults fall back to `http://localhost:3000/api` and `ws://localhost:3000/ws`; override with `VITE_API_URL` / `VITE_WS_URL` in a `.env` file if needed.

### Controller pump data

Pump monitoring uses `GET /pts/pumps` for the controller list and live status,
`GET /pts/pumps/{id}` for details, and `GET /pts/pumps/{id}/transactions` for
pump history (with `start` and `end` date/time filters). Paths are relative to the
configured API base URL; IDs are PTS controller pump numbers, not database UUIDs.
Requests use the shared authenticated API client. Monitoring shares its query
cache with dashboard/POS views, applies WebSocket updates, and polls as a backup.
Controller response or connection errors are displayed instead of substituting
database configuration records or mock pumps.
