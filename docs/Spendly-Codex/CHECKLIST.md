# Spendly execution checklist

Copy to docs/SPENDLY-STATUS.md once. Keep IDs stable, split large items into subtasks and preserve prior history. Work through all phases. Start backend contracts early even while UI is local. Cross-cutting tests run throughout.

For every item record TODO, ACTIVE, VERIFIED, FAILED or BLOCKED plus evidence path, command or device, revision and next action. Check a box only when its stated outcome has evidence. A phase with a blocked requirement stays open while independent work continues.

## 01 • Baseline

- [ ] S01.1 Inventory repository and protect existing changes
- [ ] S01.2 Run existing checks and record baseline failures
- [ ] S01.3 Map every existing feature to this plan
- [ ] S01.4 Reconcile status and dependency order
- [ ] S01.5 Reproducible clean development start

## 02 • Architecture

- [ ] S02.1 Pin compatible dependencies and scripts
- [ ] S02.2 Separate pure domain from adapters and UI
- [ ] S02.3 Create local-only and connected configurations
- [ ] S02.4 Set up isolated backend, migrations and synthetic seeds
- [ ] S02.5 Boot without any cloud configuration

## 03 • Design system

- [ ] S03.1 Implement shared theme and spacing tokens
- [ ] S03.2 Build wallet carousel and adaptive display
- [ ] S03.3 Implement exact keypad and navigation row
- [ ] S03.4 Build accessible sheets and localized strings
- [ ] S03.5 Capture home and More in both themes

## 04 • Arithmetic

- [ ] S04.1 Normalize digits and operator input
- [ ] S04.2 Implement exact calculations and one-time rounding
- [ ] S04.3 Implement AC, backspace, limits and validation
- [ ] S04.4 Preserve expression through posting
- [ ] S04.5 Pass every calculator fixture

## 05 • Persistence

- [ ] S05.1 Migrate existing schemas safely
- [ ] S05.2 Implement ledger, constraints, indexes and durable outbox
- [ ] S05.3 Implement aggregate queries and recovery
- [ ] S05.4 Build web persistence adapter
- [ ] S05.5 Restart, failed-write and upgrade tests pass

## 06 • Onboarding

- [ ] S06.1 Implement new guest and existing user paths
- [ ] S06.2 Create wallet and inclusive duration
- [ ] S06.3 Persist completion and active wallet
- [ ] S06.4 Handle canceled login and interrupted setup
- [ ] S06.5 Airplane mode restart returns to correct screen

## 07 • Quick entry

- [ ] S07.1 Wire live preview to keypad
- [ ] S07.2 Implement optional details and metadata
- [ ] S07.3 Commit both directions once per draft
- [ ] S07.4 Implement receipt, Edit, Undo and haptics
- [ ] S07.5 Run complete worked sequence and rapid tap tests

## 08 • Wallets and periods

- [ ] S08.1 Implement wallet management and selection
- [ ] S08.2 Compute daily totals, expiry and renewal
- [ ] S08.3 Implement atomic transfer lifecycle
- [ ] S08.4 Handle currency and timezone restrictions
- [ ] S08.5 Pass calendar and transfer invariants

## 09 • History

- [ ] S09.1 Build searchable grouped and filtered history
- [ ] S09.2 Implement edit, move, delete and recovery
- [ ] S09.3 Implement categories, bulk assignment and suggestions
- [ ] S09.4 Implement repeat and reusable templates
- [ ] S09.5 All affected dates, wallets and reports reconcile

## 10 • Insights

- [ ] S10.1 Implement date ranges and comparison baselines
- [ ] S10.2 Build trends, category totals and drill-down
- [ ] S10.3 Separate currencies and handle zero data
- [ ] S10.4 Add optional pace, streak and accessible summaries
- [ ] S10.5 Compare displayed numbers to independent ledger sums

## 11 • Advanced money tools

- [ ] S11.1 Implement goals and progress
- [ ] S11.2 Implement recurring rules, reminders and catch-up
- [ ] S11.3 Implement debt, lending and partial settlement
- [ ] S11.4 Wire More sheet to all real destinations
- [ ] S11.5 Duplicate occurrence and principal flow tests pass

## 12 • Settings and portability

- [ ] S12.1 Implement English, Bangla, themes and privacy settings
- [ ] S12.2 Implement device lock, fallback and reminders
- [ ] S12.3 Build safe CSV export and import preview
- [ ] S12.4 Build backup, validation, restore and rollback
- [ ] S12.5 Round trip multilingual fixtures and reject corrupt data

## 13 • Identity and access

- [ ] S13.1 Configure optional Supabase client and auth callbacks
- [ ] S13.2 Implement Google, Apple and email lifecycle
- [ ] S13.3 Implement account isolation, export and deletion
- [ ] S13.4 Enforce ownership in schema and server functions
- [ ] S13.5 Run owner boundary tests and track provider evidence separately

## 14 • Synchronization

- [ ] S14.1 Implement retryable push and paged pull
- [ ] S14.2 Implement reconnect, resume and realtime reconciliation
- [ ] S14.3 Implement guest import and account switching
- [ ] S14.4 Implement conflict UI, diagnostics and recovery
- [ ] S14.5 Pass two-client convergence matrix

## 15 • Platform completion

- [ ] S15.1 Build Android preview with native features
- [ ] S15.2 Validate iPhone and iPad adaptation
- [ ] S15.3 Build Mac web shell, keyboard and offline reload
- [ ] S15.4 Exercise deep links, accessibility, tablet and large text
- [ ] S15.5 Record platform evidence and gaps separately

## 16 • Quality and CI

- [ ] S16.1 Wire deterministic tests, lint, types and builds into CI
- [ ] S16.2 Run end-to-end, migration and privacy regressions
- [ ] S16.3 Measure responsiveness with large dataset
- [ ] S16.4 Review screenshots, fix regressions and repeat
- [ ] S16.5 Record physical device results separately from simulations

## 17 • Release and handoff

- [ ] S17.1 Verify environment docs and clean install
- [ ] S17.2 Produce feasible release artifacts and hashes
- [ ] S17.3 Prepare release, support, backup and rollback docs
- [ ] S17.4 Reconcile all statuses, residual risks and evidence
- [ ] S17.5 Report readiness per platform without publishing
