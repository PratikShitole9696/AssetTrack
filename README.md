# AssetTrack — IT Asset Inventory and Allocation Management System

**Developer** — [Candidate name]

AssetTrack gives a small IT team one place to answer three questions. Which devices are available? Who has each device? What happened to it during past assignments and repairs?

Spreadsheets make it easy to assign the same laptop twice or overwrite a return date. AssetTrack links inventory, people, assignments and maintenance. A conflicting operation fails without leaving a partially updated asset.

![Dashboard with fictional inventory](docs/screenshots/dashboard.png)

## Features

- Search and filter paginated inventory and employee records. Inspect a device's assigned employee and both histories.
- Assign available equipment, track overdue returns, record condition on receipt and optionally send a return directly to maintenance.
- Resolve service issues with notes, condition and cost. Retire equipment while keeping history. Delete only eligible records.
- Review live database counts, recent activity, category and status distribution, purchase estimates and utilization. Refresh after changes in another session.
- Sign in as a single administrator. Use the responsive interface on desktop or mobile.

## Run locally

Use Node.js 22.20 or later on an LTS line, npm and MongoDB Community Server 8 with **mongod** on PATH. Tested on Windows with Node 22.20 and MongoDB 8.0.6. No Docker or cloud account is needed. Run all commands from the repository root. PowerShell users can use npm.cmd if script execution is restricted.

In the first terminal, install all dependencies and create missing local configuration files. On an existing installation keep your current configuration.

```powershell
npm.cmd ci
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
if (!(Test-Path client/.env)) { Copy-Item client/.env.example client/.env }
npm.cmd run db
```

Wait for **Development replica ready**. This starts a dedicated single-node replica set on loopback port 27028. Data persists under ignored .data. Leave this terminal open. If mongod is outside PATH, set the terminal variable $env:MONGOD_PATH to the full executable path first. Use a trusted machine because local database access is unauthenticated.

In a second terminal, create the administrator once. Enter a private password twice at the hidden prompt, at least 12 nonblank characters and at most 72 UTF-8 bytes. The command refuses to replace an existing admin.

```powershell
npm.cmd run admin
npm.cmd run seed
npm.cmd run dev
```

Seeding is optional. Skip it if the workspace already has demo records. It inserts 24 fictional assets, 10 employees, 12 assignments and 4 maintenance records in one transaction. It refuses production or nonempty inventory collections. Run it before admitting users. It never creates an administrator or resets data.

Open [AssetTrack](http://127.0.0.1:5173) using that exact host. Check [API health](http://127.0.0.1:5000/api/health). On later starts use only **npm run db** and **npm run dev** in separate terminals. Stop each with Ctrl+C. Alternatives for separate processes are **npm run api** and **npm run client**. Vite serves the development UI. The API does not serve the static build.

### Configuration

| File | Variable | Meaning |
|---|---|---|
| server/.env | HOST, PORT | Loopback 127.0.0.1 and API port 5000 |
| server/.env | MONGODB_URI | Required URI with database name assettrack. Default local testset replica is shown in the example |
| server/.env | CLIENT_ORIGIN | Exact allowed browser origin, no trailing slash |
| server/.env | NODE_ENV | development or production. Production requires HTTPS origin and Secure cookies |
| client/.env | VITE_API_URL | Public API base including /api. Defaults to http://127.0.0.1:5000/api |
| Terminal | MONGOD_PATH | Optional system executable override for the local helper and tests |

For an existing replica set or Atlas, supply a dedicated assettrack database in server/.env and skip the local db command. Keep the URI private. Transactions require a replica set. A standalone database is rejected. The administrator uses database sessions, so no signing key belongs in frontend configuration.

## Design

React, Vite, Tailwind CSS, React Router, Axios, Lucide and Recharts power the UI. Express, Zod, Mongoose and MongoDB handle the API and persistence. Helmet, restricted CORS, Origin checks and rate limiting protect HTTP routes.

```mermaid
flowchart LR
    UI[React frontend] --> API[Express REST API]
    API --> Auth[Administrator session]
    Auth --> Logic[Validation and workflows]
    Logic --> DB[(MongoDB replica set)]
    Auth --> DB
```

```mermaid
erDiagram
    ASSET ||--o{ ALLOCATION : has
    EMPLOYEE ||--o{ ALLOCATION : receives
    ASSET ||--o{ MAINTENANCE : requires
```

Utilization is allocated assets divided by all non-retired assets, rounded to a whole percentage. It is zero when there are no eligible assets. A return is overdue if still active and due before today in UTC. Costs use INR. See [architecture and trade-offs](docs/architecture.md).

```text
client/
  src/        main.jsx, api.js, records.jsx, forms.jsx, dashboard.jsx, index.css
  browser.js  Playwright workflow
server/
  app.js, server.js, config.js           HTTP and startup
  models.js, validation.js, read.js, workflows.js
  admin.js, local.js, replica.js, demo.js, seed.js
  fixture.js, tests.js
shared.js     shared enums and UTC day helper
docs/         guides and screenshots
```

## API overview

All paths below follow /api. Health and login are public. Send the configured Origin on writes and include the session cookie. Success returns success and data. Errors return success false, code, message and optional fields.

| Method | Path | Purpose |
|---|---|---|
| GET | /health | Server and database readiness |
| POST | /auth/login, /auth/logout | Start or invalidate the session |
| GET | /auth/me | Check the administrator |
| GET | /dashboard | Statistics, recent activity, open service summary |
| GET, POST | /assets, /employees | List or create |
| GET, PATCH, DELETE | /assets/:id, /employees/:id | Inspect, edit with version, or remove |
| POST | /assets/:id/retire | Permanently retire an available asset |
| GET, POST | /allocations, /maintenance | List or start an activity |
| GET | /allocations/:id, /maintenance/:id | Inspect one event |
| POST | /allocations/:id/return | Record receipt. Include issueDescription for direct maintenance |
| POST | /maintenance/:id/complete | Record resolution and release the asset |

Lists accept search, status, page, limit (1–100), sort and order (asc or desc). Additional filters include category, condition and location for assets, department for employees, asset for both histories, employee and overdue for allocations. Dates use YYYY-MM-DD. See server/validation.js for exact payloads.

## Verification

Run **npm test**, **npm run lint**, **npm run build** and **npm run browser**. The isolated Node tests passed 25/25. The browser workflow passed in Chrome at five widths. See [test evidence and browser setup](docs/testing.md) for environment details and limitations. The production build goes to client/dist.

## Screenshots

[Sign in](docs/screenshots/login.png) · [Inventory](docs/screenshots/asset-inventory.png) · [Add asset](docs/screenshots/add-asset.png) · [Asset details](docs/screenshots/asset-details.png) · [Employees](docs/screenshots/employees.png) · [Allocations](docs/screenshots/allocations.png) · [Maintenance](docs/screenshots/maintenance.png) · [Mobile](docs/screenshots/mobile-view.png)

## Scope and assessment

One organization and one administrator. No self-service password reset, background push updates, automatic backups or production deployment are included. Future work could add audit identities, paginated history and backup restoration tests.

Codex assisted with development, review and testing. Genuine Code0 activities are pending. Open the repository in VS Code and run the [five review prompts](docs/code0-review-prompts.md) in [Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0). Record and verify responses in the [activity log](docs/code0-usage.md). Review the [interview guide](docs/interview-guide.md) and replace the developer placeholder before submission.
