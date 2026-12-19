# Spendly execution checklist

Copy to docs/SPENDLY-STATUS.md once. Keep IDs stable, split large items into subtasks and preserve prior history. Work through all phases. Start backend contracts early even while UI is local. Cross-cutting tests run throughout.

For every item record TODO, ACTIVE, VERIFIED, FAILED or BLOCKED plus evidence path, command or device, revision and next action. Check a box only when its stated outcome has evidence. A phase with a blocked requirement stays open while independent work continues.

## 01 • Baseline

- [x] S01.1 Inventory repository and protect existing changes
- [x] S01.2 Run existing checks and record baseline failures
- [x] S01.3 Map every existing feature to this plan
- [x] S01.4 Reconcile status and dependency order
- [!] S01.5 Reproducible clean development start

## 02 • Architecture

- [x] S02.1 Pin compatible dependencies and scripts
- [x] S02.2 Separate pure domain from adapters and UI
- [~] S02.3 Create local-only and connected configurations
- [!] S02.4 Set up isolated backend, migrations and synthetic seeds
- [~] S02.5 Boot without any cloud configuration

## 03 • Design system

- [~] S03.1 Implement shared theme and spacing tokens
- [~] S03.2 Build wallet carousel and adaptive display
- [~] S03.3 Implement exact keypad and navigation row
- [~] S03.4 Build accessible sheets and localized strings
- [!] S03.5 Capture home and More in both themes

## 04 • Arithmetic

- [x] S04.1 Normalize digits and operator input
- [x] S04.2 Implement exact calculations and one-time rounding
- [x] S04.3 Implement AC, backspace, limits and validation
- [x] S04.4 Preserve expression through posting
- [x] S04.5 Pass every calculator fixture

## 05 • Persistence

- [x] S05.1 Migrate existing schemas safely
- [x] S05.2 Implement ledger, constraints, indexes and durable outbox
- [~] S05.3 Implement aggregate queries and recovery
- [~] S05.4 Build web persistence adapter
- [x] S05.5 Restart, failed-write and upgrade tests pass

## 06 • Onboarding

- [~] S06.1 Implement new guest and existing user paths
- [~] S06.2 Create wallet and inclusive duration
- [~] S06.3 Persist completion and active wallet
- [~] S06.4 Handle canceled login and interrupted setup
- [!] S06.5 Airplane mode restart returns to correct screen

## 07 • Quick entry

- [~] S07.1 Wire live preview to keypad
- [~] S07.2 Implement optional details and metadata
- [x] S07.3 Commit both directions once per draft
- [~] S07.4 Implement receipt, Edit, Undo and haptics
- [~] S07.5 Run complete worked sequence and rapid tap tests

## 08 • Wallets and periods

- [~] S08.1 Implement wallet management and selection
- [~] S08.2 Compute daily totals, expiry and renewal
- [~] S08.3 Implement atomic transfer lifecycle
- [~] S08.4 Handle currency and timezone restrictions
- [x] S08.5 Pass calendar and transfer invariants

## 09 • History

- [~] S09.1 Build searchable grouped and filtered history
- [~] S09.2 Implement edit, move, delete and recovery
- [~] S09.3 Implement categories, bulk assignment and suggestions
- [~] S09.4 Implement repeat and reusable templates
- [~] S09.5 All affected dates, wallets and reports reconcile

## 10 • Insights

- [~] S10.1 Implement date ranges and comparison baselines
- [~] S10.2 Build trends, category totals and drill-down
- [x] S10.3 Separate currencies and handle zero data
- [~] S10.4 Add optional pace, streak and accessible summaries
- [~] S10.5 Compare displayed numbers to independent ledger sums

## 11 • Advanced money tools

- [~] S11.1 Implement goals and progress
- [~] S11.2 Implement recurring rules, reminders and catch-up
- [~] S11.3 Implement debt, lending and partial settlement
- [~] S11.4 Wire More sheet to all real destinations
- [x] S11.5 Duplicate occurrence and principal flow tests pass

## 12 • Settings and portability

- [~] S12.1 Implement English, Bangla, themes and privacy settings
- [~] S12.2 Implement device lock, fallback and reminders
- [x] S12.3 Build safe CSV export and import preview
- [~] S12.4 Build backup, validation, restore and rollback
- [x] S12.5 Round trip multilingual fixtures and reject corrupt data

## 13 • Identity and access

- [~] S13.1 Configure optional Supabase client and auth callbacks
- [~] S13.2 Implement Google, Apple and email lifecycle
- [~] S13.3 Implement account isolation, export and deletion
- [~] S13.4 Enforce ownership in schema and server functions
- [~] S13.5 Run owner boundary tests and track provider evidence separately

## 14 • Synchronization

- [x] S14.1 Implement retryable push and paged pull
- [~] S14.2 Implement reconnect, resume and realtime reconciliation
- [~] S14.3 Implement guest import and account switching
- [~] S14.4 Implement conflict UI, diagnostics and recovery
- [x] S14.5 Pass two-client convergence matrix

## 15 • Platform completion

- [!] S15.1 Build Android preview with native features
- [!] S15.2 Validate iPhone and iPad adaptation
- [~] S15.3 Build Mac web shell, keyboard and offline reload
- [!] S15.4 Exercise deep links, accessibility, tablet and large text
- [x] S15.5 Record platform evidence and gaps separately

## 16 • Quality and CI

- [x] S16.1 Wire deterministic tests, lint, types and builds into CI
- [~] S16.2 Run end-to-end, migration and privacy regressions
- [~] S16.3 Measure responsiveness with large dataset
- [!] S16.4 Review screenshots, fix regressions and repeat
- [x] S16.5 Record physical device results separately from simulations

## 17 • Release and handoff

- [!] S17.1 Verify environment docs and clean install
- [x] S17.2 Produce feasible release artifacts and hashes
- [x] S17.3 Prepare release, support, backup and rollback docs
- [x] S17.4 Reconcile all statuses, residual risks and evidence
- [x] S17.5 Report readiness per platform without publishing

## Evidence for local working tree, 18 Dec 2026
12:49 Dhaka. No Git metadata. Existing Expo router, domain tests, SQLite, web localStorage, Supabase migration, EAS profiles and CI preserved as starting points. Baseline npm run typecheck and npm test exit 0, 30 tests. No lint script. New work ordered by financial risk, then home, secondary flows and release checks. Prior home, history, onboarding, analytics, sync and wallet management partial. No prior planning tools, restore or offline shell. ADB listener denied, hc lock denied, registry ENOTFOUND.
12:51 npm test -- src/domain/acceptance.test.ts exit 0, 25 checks including all expression fixtures and full seven-step pure sequence. Storage journey still separate. Legacy permissive preview kept separate from strict posting. ASCII escaped fixture strings decode unchanged.

12:58 local tree. Markers [ ] pending, [~] in progress, [x] implemented and verified, [!] blocked, [F] failed. IDs with partial evidence stay open. See run-1249/{storage,tools,history}.md for the baseline feature map and evidence. Domain separated from data and views. Native indexes, constraints, pending rows and tombstones exercised in sqlite.test.ts and restart.test.ts. Report sums are per wallet in reports.test.ts. npm run verify exit 0, 76 tests, custom Babel checks and TypeScript. Initial exports Android, iOS and Web exit 0 before principal work. Rerun required. Chromium SIGABRT, adb denied, no psql, SDK or Xcode. Node SQLite reopens on disk at every golden step. Post-review change supersedes tools.md for debts and schedules. Reserved categories encode money direction with local plan data committed atomically on the same database transaction. Concurrent repayment rollback verified, UI and IDB pending. Open screens remain unverified on device.

13:07 local tree, npm run verify exit 0. 84 deterministic passes, two opt-in tests. Logs in run-1249/stale.log and performance.log. CI updated, remote CI not run. Configuration validation via node scripts/config.mjs exit 0. npm ci offline dry run exit 0, isolated clean install ENOTCACHED for zod 4.6.7. Actual PG18 initdb denied shared memory, overriding earlier PATH observation. DB script ready. SQLite CAS on edit/delete and restored active row verified. Reopen and consent copy tests cover device-local duplicate prevention only. Zone and effective date persisted on new records, legacy records retain device-local fallback. Romanized labels used for calculator actions per script constraint. More settings added. Android signing, real providers and device evidence unavailable.

13:08 local tree. npm run verify exit 0 in run-1249/post.log, 87 passes. T03, T04, T06 command tests in src/domain/posting.test.ts use the home posting guard. All fixture inputs drive the real command, invalid inputs never invoke storage. Simulated storage exception preserves the original ID and direction. Repeated identical intentional drafts remain distinct. Device rapid taps unverified.

13:11 npm run verify exit 0 in wallets.log, 89 passes and two separately invoked suites. S08 archive, move first, restore, prior period display, month-end renewal and distinct adjustments wired. Tests exercise active-wallet requirement and archive persistence, renewal bounds and historical balance effects. Additive 0004 migration for connected clients. Archived wallets remain in reports. Browser and device interaction pending.

18:01 final working tree. See RELEASE.md for platform status and device gates. Final logs in run-1249/final.log, final-bench.log and final-build.log. All 143 dist/SHA256SUMS entries verified. No signed binaries or real device evidence. The separate elapsed-time run passed 83 fresh process cycles, with delayed catch-up cycles. No active timer remains.

## 19 Dec 2026 working tree

10:42. docs/qa-1219/gate1.log covers 101 passing checks. S04.3-4 input limits latch until corrected and expression persists across disk reopen. T24-27 use separate SQLite clients and simulated revision server (src/data/replication.test.ts). Short server pages originally dropped five rows, now fetch until empty. S14.5 verified at simulation level only. No real Supabase or RLS claim. T09-12 covered by calendar, periods, SQLite and transfer acceptance checks. Component server renders at 360, 412, 1024 and 1440 px with mocked native providers. T18-19 reports and SQLite tests passed, including planning backup, repeated restore and guarded rollback. S12.4 remains partial because restore uses atomic guest merge. S15.1 preview prebuild validates isolated ID, actual APK build lacks Android SDK. Logs in qa-1219.

2026-12-19T10:48:20+06:00 [Batch evidence](qa-20261219-104820/REPORT.md) for source 2227344216e4. Nonzero exits clean, database, browser, apk.

### Scope of the 10:48 verification

- S02.1 installed dependency tree and offline lock dry run passed. S01.5 still blocked on uncached zod 4.6.7.
- S05.1 and S05.5 native SQLite adapter with Node SQLite. Populated schema upgrade and failure retry, failed writes and three process launches with a shared synthetic file passed. IndexedDB and device restarts remain open.
- S03 and S07 server rendering covers keypad, updated wallet data and More in both themes. Draft memory follows the provider lifetime. No pixel review or device gestures verified.
- S09.3 category rename, stale write rejection and exact suggestions tested. Exercise the manager and bulk selection on device.
- S11.5 occurrence retry and principal settlement rollback passed in planning.storage and restart. S12.3 T18 and export tests cover read-only preview, bad rows and spreadsheet escaping.
- S12.4 guest merge with plans, conflict rejection and transactional rollback passed on SQLite. Verify web and recovery UI. S13 email flows use mocked SDK responses only.
- S17.2 through S17.4 see RELEASE.md and qa-20261219-104820/REPORT.md. 143 export checksums passed. Release remains on hold.

2026-12-19T11:15:02+06:00 [Batch evidence](qa-20261219-111502/REPORT.md) for source 9bfb2af9ae29. Nonzero exits clean, database, browser, apk.

S03.1–3, S06.2 and S15.3 remain partial. The [December 19 run](qa-20261219-111502/REPORT.md) covers nine layout calculations and setup date boundaries, including leap day. See [reference samples](../design/KIT.md). Browser rendering and actual device input remain unverified. S15.1 and S16.4 remain blocked. ADB could not start its listener. Four simulated capture checks passed with python3 docs/qa-1219/test-phone.py. S13–14 still require an isolated reachable backend. The configured hostname failed DNS lookup.

2026-12-19T11:46:25+06:00 [Batch evidence](qa-20261219-114625/REPORT.md) for source 975b4b061d36. Nonzero exits clean, database, browser, apk.

S13.1–2 remain partial. Eight simulated provider tests passed after fixing three callback failures. Native PKCE now requires one query code at the expected destination. S15.1 remains blocked after both isolated prebuilds passed. Six simulated capture checks passed via python3 docs/qa-1219/test-phone.py. The V2061 was visible in the owner's terminal only. The sandbox denied ADB listener startup and could not reach Metro. No phone interaction, live login or screenshot verified. See [device steps](DEVICE.md) and [regression evidence](qa-20261219-114625/REPORT.md).
