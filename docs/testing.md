# Verification record

Tested on Windows with Node 22.20.0, npm 10.9.3, MongoDB 8.0.6 and headless Google Chrome driven by Playwright. Run from the project root after npm ci. The Node suite and browser workflow create independent temporary single-member replica sets using the installed mongod. They use randomly generated test credentials. Neither reads the development database for its fixtures.

## Reproduction

```powershell
npm.cmd test
npm.cmd run browser
npm.cmd run lint
npm.cmd run build
npm.cmd audit --omit=dev --registry=https://registry.npmjs.org
```

The browser script needs port 5189 available and Google Chrome installed. It builds a test bundle under client/dist/test with a relative API URL, then serves it alongside the isolated Express API. Set TEST_DEV=1 to use Vite and a separate API port. Stop local development services first on low-memory machines. Run the following in a new PowerShell window to regenerate documentation images from fictional data.

```powershell
$env:CAPTURE='1'
npm.cmd run browser
```

## Observed results

| Check | Expected behavior | Result |
|---|---|---|
| Clean install | Root lockfile resolves | Passed, npm ci |
| API suite | All Node test cases succeed | Passed, 25 of 25, zero skipped |
| Authentication | Login works, invalid credentials and expired sessions rejected, logout revokes access | Passed, including protected routes, origin rejection and login throttling |
| Validation | Reject malformed JSON, oversized bodies, unsupported fields, injection-shaped filters and invalid identifiers | Passed, including 404 for missing data |
| Inventory and employees | Enforce unique IDs and emails, search, filter, edit and delete eligible records | Passed, including serial reuse and version conflicts |
| Assignment race | Two simultaneous requests produce one 201 and one 409 | Passed, active partial unique index also tested directly |
| Employee race | Deactivation and allocation cannot both succeed | Passed |
| Forced allocation insert failure | Return generic 500, restore asset and employee version | Passed, intentional error class in server log |
| Return and maintenance | Reject invalid dates, replay and duplicates. Preserve history and release assets after resolution | Passed, including return directly into service |
| Dashboard | Handle empty inventory, overdue returns, category and status totals, utilization and state changes | Passed including 100% with one allocated and one retired asset |
| Reliability | Refuse invalid configuration, occupied port and unreachable database | Passed |
| Seed and persistence | Protect nonempty and production data. Retain demonstration records on restart | Passed, local count remained 24 after restarting the helper |
| Interactive administrator setup | Two hidden inputs create one account | Passed on a separate temporary replica, no workspace password set |
| Local startup | API reports online and ready, UI responds | Passed on ports 5000 and 5173 |
| Browser integration | Complete workflow, no unexpected browser errors | Passed, one scripted end-to-end workflow |
| Lint, build and audit | Clean ESLint, successful Vite build, no known production advisories | Passed, zero audit findings at execution |

Code coverage was not measured. Browser assertions are separate from the 25 Node cases.

## Browser scope

The workflow logs in, exercises all five main views at 1440, 1024, 768, 390 and 360 CSS pixels, checks document overflow and dialog dimensions, and uses mobile navigation. It captures nine optional screenshots before introducing test records. It checks required fields, double-click submission, employee creation, assignment, counts, inventory search and category filtering, detail history, return, service, resolution, blocked deletion, stale edit, refresh persistence, a simulated dashboard network failure, retry and sign-out. Expected authentication and conflict responses and the deliberate network abort are distinguished from unexpected errors.

## Issues reproduced and resolved

- **High** — MongoDB rejected duplicate asset index names before any tests could start. History now has a compound asset and creation-time index. Database tests directly verify the separate partial unique indexes.
- **High** — Multiple development subprocesses exhausted available Windows memory. The combined command now hosts Vite and Express in one Node process. Live health and UI requests succeeded.
- **Medium** — Repeated Chrome sessions and simultaneous bundling caused process crashes under low available memory. The test build now exits before the replica and browser start, and capture is opt-in. Full Chrome runs passed with and without capture. The machine still needs sufficient free memory.
- **Medium** — A test sometimes matched the employee name in the outgoing list before navigation completed. It now waits for the history heading and checks the employee link with department. The capture workflow passed after the change.
- **Low** — A missing favicon triggered a console 404. Added an SVG mark and reran the browser workflow. Splitting the dashboard into a lazy module also cleared the initial large-bundle warning.
- **Test harness** — The startup child inherited Node test context and obscured diagnostic output. Removing that context for the child restored error assertions for both startup failures.

## Remaining checks

No known unresolved critical or high-severity application defect was found in the exercised scope. Manual checks remain for screen-reader navigation, real touch devices, browsers other than Chrome, long historical datasets and production HTTPS infrastructure. The automated suite does not certify arbitrary legacy data, disaster recovery or high-volume load. Review genuine Code0 findings separately before submission.
