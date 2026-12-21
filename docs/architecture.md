# Architecture and decisions

## Request flow

React Router selects a list, a detail page or the dashboard. main.jsx checks the session before mounting the workspace. api.js attaches credentials, unwraps successful envelopes and broadcasts session expiry. List filters live in the URL. The data hook cancels superseded requests and ties results to the URL and refresh counter. A successful dialog action invalidates the current view. Navigation fetches fresh data. The dashboard refresh button repeats the query.

Express startup lives in server/server.js. The app factory in app.js can listen on an ephemeral port in tests. Helmet, explicit credentialed CORS, throttling and bounded JSON parsing run before application routes. Writes require the exact configured Origin, including login. Protected routes resolve the opaque cookie against an unexpired session. Zod validates route IDs, payloads and list filters before constructing database queries. The client and server share lifecycle choices through shared.js. Unexpected failures log the error class and return a generic envelope.

## Storage

- Assets have unique uppercase tags. An omitted or cleared serial is absent from the sparse unique index. API null clears an optional field. Costs are numbers in INR, suitable for inventory estimates with no accounting guarantees.
- Employees have separate unique normalized email and employee ID indexes. Both people and assets carry a numeric version for stale-edit detection.
- Allocations reference one asset and one employee. Maintenance references one asset. The asset and creation time index supports history. Partial unique indexes on asset apply only to Active allocations and Open maintenance. These indexes enforce uniqueness within each collection. The shared asset write serializes activity across collections.
- History preserves event dates, notes and recorded conditions. Current names and identifiers are populated from referenced records. Deletion checks include completed history. MongoDB has no foreign keys here, so direct database edits can break invariants.
- Admin holds one bcrypt hash. Sessions store a SHA-256 digest of a random 256-bit token with an expiry index. Access checks the timestamp even before TTL cleanup. Logout deletes the digest. The eight-hour cookie is HttpOnly, SameSite Strict, path /api and Secure in production. Use a trusted same-site HTTPS reverse proxy for production. Avoid untrusted local users because the development MongoDB instance has no database authentication.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Available
    Available --> Allocated: Assign
    Allocated --> Available: Return
    Allocated --> Maintenance: Return with issue
    Available --> Maintenance: Start service
    Maintenance --> Available: Resolve
    Available --> Retired: Retire
```

Retirement is permanent. Resolve open maintenance before retiring. Delete only available assets with no history or employees with no allocation records. Deactivate employees through Edit after all returns.

## Race handling

1. workflows.js enters a Mongoose connection transaction. Async local session propagation is enabled before any application work, including seeding. Operations inside a transaction run sequentially.
2. Assignment checks availability and both types of open history. It reads the employee and increments the employee version. This deliberate write conflicts with a concurrent deletion or deactivation. It can also serialize simultaneous allocations to the same employee.
3. The action saves the asset and inserts history with the original condition. A failed insert aborts all writes. A retry sees the latest status and rejects the losing request. Database uniqueness remains a second safeguard.
4. Return checks the existing active record, date and matching asset state. It completes that same record, changes condition and optionally opens service in the same transaction. Completion validates the resolution, releases the asset and retains service history. Replays encounter closed states.
5. PATCH compares the supplied version with the stored document and Mongoose checks the version again on save. A conflict requires a fresh read. Index initialization finishes before listening.

## Limits and alternatives

Dates are UTC calendar days. A due date becomes overdue the following UTC day. Status changes happen immediately, even with a manually entered future date. Validation checks dates within a workflow, without reconstructing a chronological ledger across historical events. The dashboard uses a facet for category, status and purchase totals plus independent queries for people, allocations and recent records. A simultaneous change can cause a momentary difference between panels. Refresh reconciles them.

The app targets a small directory. Escaped substring searches, reference lookups and complete per-record history favor clarity over large-scale performance. At higher volume consider indexed search, paged history, snapshots of identifiers, and consistent dashboard snapshot reads. A single-node replica set enables transactions but provides no failover. A standalone MongoDB instance is rejected.
