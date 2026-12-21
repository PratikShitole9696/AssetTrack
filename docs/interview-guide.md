# AssetTrack interview guide

## One-minute introduction

Small IT teams often use a spreadsheet for equipment, with separate messages to track returns. Two people can assign the same laptop, and updating the owner can erase the previous assignment. AssetTrack gives an administrator a searchable inventory, an employee directory and a history for each asset. A return can release equipment or open a repair immediately. The dashboard shows availability, overdue loans and utilization. React handles the screens, Express validates requests and MongoDB transactions keep asset status and history consistent. A useful demonstration is to send two assignment requests for the same laptop. One succeeds and the other gets a conflict. The tests also simulate a failure halfway through the transaction and check that the asset remains available.

## Demonstration route

1. Show the status distribution and explain why retired equipment is excluded from utilization.
2. Create a test laptop and employee. Allocate the laptop and inspect both detail pages.
3. Try deactivating the employee. Explain the conflict and return the laptop directly to maintenance with an issue description.
4. Resolve the issue, check the new condition, then show why deleting the asset would lose history.
5. Refresh the dashboard and explain the changes. Use server/tests.js to demonstrate the two concurrency tests.

## Questions to practice

1. **Why a single administrator?** The target is a small inventory desk. One identity keeps setup simple, but individual staff accountability would require separate accounts.
2. **Why use React Router?** Lists and details have stable URLs. Search parameters retain filters on refresh and can be bookmarked.
3. **How does a list load?** Listing builds a query from URL parameters. useData sends it through Axios, then renders loading, error, empty or populated states.
4. **How do you prevent stale search results?** Cleanup aborts the previous request. The hook also matches responses to the requested URL and refresh counter.
5. **Why centralize Axios?** One instance sets the base URL, credentials and timeout, unwraps response data and reports 401 responses to the app.
6. **What prevents double submission?** A busy flag disables controls during a write. Server-side constraints still protect against repeated or concurrent requests.
7. **What happens on a failed edit?** The modal retains inputs and displays the error. For a version conflict, close the modal, refresh and compare the new data before reapplying edits.
8. **Why separate app.js and server.js?** Tests can mount the same Express application with a temporary database and a test port without starting the normal server.
9. **Where are business rules enforced?** Zod checks input shape in validation.js. workflows.js checks the current state and performs multi-record changes. Indexes enforce uniqueness.
10. **What does an asset reference?** The asset stores its state. Allocation and maintenance documents point back to it. Assignments also point to the employee.
11. **Why keep separate history collections?** Each event has its own dates, condition or resolution and can be queried across the organization without expanding one asset document indefinitely.
12. **How can serial numbers be optional and unique?** A sparse unique index covers present values. Empty serials are omitted, and clearing one removes the field.
13. **How do tags avoid races?** The administrator supplies a validated tag. The server normalizes case and a unique index resolves simultaneous duplicate inserts.
14. **Why use a replica set locally?** The application needs multi-document transactions. A one-member set supports them locally but has no redundancy.
15. **How does allocation work?** Read the available asset, check both open histories, verify the employee is active, update the employee version and asset status, then insert the assignment with the original condition.
16. **Why write to the employee on assignment?** A transaction that only reads the employee could miss simultaneous deactivation. Both operations now write the same document and conflict.
17. **What stops two active assignments?** Both transactions update the same asset. A partial unique index also permits at most one Active record for its ID. Returned rows remain unrestricted.
18. **How does each operation join the transaction?** Mongoose async local session propagation associates database operations with the current connection transaction. The callback awaits writes in order.
19. **What if allocation insertion fails?** The transaction aborts. The rollback test forces this error and checks both asset status and employee version.
20. **What is optimistic concurrency?** An edit includes the version read by the user. The API rejects stale versions with 409 and Mongoose checks the version at save time.
21. **Why forbid status in the asset edit form?** Arbitrary transitions could make an assigned device appear available. Only dedicated actions coordinate history and status.
22. **How does a return preserve history?** The active record gains return date, condition and notes. Its original assignment metadata stays intact.
23. **Why combine return and repair?** The same transaction closes the assignment and opens maintenance. Another request cannot claim the device between these steps.
24. **What ends maintenance?** An open service record, a valid completion date and resolution notes are required. An optional new condition and cost can be recorded.
25. **How is utilization computed?** With 11 allocated and 2 retired out of 24 assets, the calculation is 11 / 22 = 50%. With zero non-retired assets the result is zero.
26. **Which loans count as overdue?** Active records with a real expected date earlier than the current UTC day. An undated loan is excluded.
27. **How is login protected?** The setup command stores a bcrypt hash. Login checks the password and creates a random token. The browser receives an HttpOnly cookie and the database stores its digest.
28. **Why check Origin as well as CORS?** CORS governs browser access to responses. The API separately rejects writes from missing or untrusted origins. SameSite Strict adds protection.
29. **How are injection and errors handled?** Strict schemas reject unexpected fields and incorrect types. Search strings are escaped. Known conflicts have stable codes, and unexpected errors omit internal details.
30. **What should change at larger scale?** Page long histories, replace substring scans with indexed search, add per-user audit records and test backups. Consider a snapshot for dashboard queries that must represent exactly one instant.

## Personal verification before submission

Run the commands in README.md, including the hidden administrator setup on a fresh database. Explain a request from the form through the validator to MongoDB without reading this guide. Recalculate the utilization and overdue examples, inspect the rollback assertions, and reproduce a conflict using two tabs. Review each Code0 recommendation against the repository and record actual test evidence. Be ready to distinguish personal contributions, Codex assistance and genuine Code0 feedback. Replace the candidate placeholder only with the correct name.
