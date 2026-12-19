# History, Insights and portability

2026-12-18 12:56 Dhaka. No Git revision available. Changes in app/(tabs)/history.tsx, app/(tabs)/analytics.tsx, src/domain/reports.ts, reports.test.ts and reportsBackup.ts.

- T13 and S09 partial. Grouped history and combined filters, expression edit, same-currency wallet move, version check, multi-delete undo stack, repeat to draft, category reassignment via Select. Bulk updates commit individually and keep unsaved rows selected on failure. The list virtualizes rendered rows, with in-memory filtering. Category archive and indexed paging remain open.
- T14 and S10 partial. Wallet comparisons use separate currencies, previous equal-period spending, zero-filled average, net and peak, seven-day ending trend, category detail and optional pace. All-time starts with earliest wallet creation. Dates use device time. Extreme aggregate overflow remains unverified.
- T18 and T19 partial. CSV preview validates Spendly report rows. CSV lacks stable IDs, so insertion is intentionally unavailable. Versioned JSON stores active wallets and transactions, excluding owner, sync state, credentials, plans, deleted data and settings. Guest restore adds missing records and rejects conflicts through importGuest. No isolated rollback workspace after a successful merge. Native share uses text up to 250,000 characters. Use synthetic records for validation.
- Account and settings split into direct destinations, conflict review integrated. No live provider or native PIN test.

Observed failing tests before implementation. Final npm run typecheck returned 0. node_modules/.bin/vitest run src/domain/reports.test.ts src/domain/analytics.test.ts src/domain/export.test.ts returned 0 with 11 passing tests in three files. Unit checks only. No device, browser, lint or database run by this worker.
122cdcde8346455a81e71e4b5531b49ede1445d7e6225c3fdfd98eb2c97e6a80  app/(tabs)/history.tsx
cfcc133e2ab8c49b852acaa1ddde7070b86eb8b23a098f8120715647b11d5ab4  app/(tabs)/analytics.tsx
156fe379272c3e6ba4bc69da1bd8c4fd84adcd201004f74197d92f9aec4aff2d  src/domain/reports.test.ts
a6ba140f11d9812117447ba592b04f783d66cd47778995d525ea1e7f3b1d5caa  src/domain/reports.ts
58575fdeda2e81f6ed6ff8968e3908e51957039d059deaf7f160fa7e3eacf954  src/domain/reportsBackup.ts
