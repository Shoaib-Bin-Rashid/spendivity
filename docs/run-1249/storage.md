# Spendly persistence evidence

2026-12-18 12:56 Dhaka, working directory without Git metadata.

- npm run typecheck exited 0.
- npx vitest run src/data exited 0, 10 passed in 2 files. Node 22 experimental in-memory SQLite executes real SQL under a mocked Expo interface. Supabase mocked. Initial two SQLite tests failed before changes.
- SQLite tests cover rollback, draft retry, rejection of deleted or conflicting retries, restore, owner isolation, stale writes, plan CAS, guest import deduplication and rollback. Sync tests cover preserving guest and pending records, retries, quarantine, server revision handling, and concurrent deletion resolution. The old destructive account-switch assertion was replaced by retention and nonattachment assertions per T23.
- Apply migrations 0001 and 0002 in order to a disposable Supabase project before using connected mode. Upgrade all clients together. 0002 backfills monotonic revisions, gates updates by previous revision and checks owner, currency and transfer rules. No PostgreSQL server or psql available. Validate actual trigger behavior, RLS with two users and anonymous access, pagination, lost acknowledgement, realtime and two-device races before release. Use database snapshot and coordinated app rollback for migration recovery.
- Local records remain on device partitioned by user ID after sign-out. Device guests are separate and are never automatically uploaded. Guest-to-cloud consent import still open. IndexedDB imports untouched legacy keys on first open. Browser quota failure, interrupted upgrades, BroadcastChannel, performance and physical device remain separate checks. Cloud conflict snapshots are retained locally. Local storage is not encrypted by this app.
- Known risks include concurrent sync across multiple browser tabs, migration from old cloud clients, stale callbacks during auth transition, and unverified native exclusive-transaction semantics. No device or live backend claims.
