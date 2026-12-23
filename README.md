# Spendivity

Offline-first personal & shared group expense tracker with a 3-second calculator entry, built with **Expo + React Native + TypeScript (strict) + SQLite / IndexedDB + optional Supabase (Auth, Postgres, RLS, Realtime)**.

> Provisional display name is **Spendivity**; technical identifiers (`slug`, `scheme`, `com.shoaib.spendly`, storage keys, DB schema) remain unchanged to preserve existing installs, updates, and backups.

## Core Highlights
- **3-Second Calculator Home**: Type `60 + 20` -> live evaluates to `Tk 80` using exact BigInt rational math -> tap `Spend` or `Income`.
- **Zero Floating-Point Money**: Every amount is stored and computed in integer minor units (`paisa` / cents).
- **Ledger-Derived Balances**: Wallet balances are strictly derived from immutable transactions + soft-delete tombstones.
- **Wallet Balance + Duration Pace**: Tracks `Balance Left`, `Today`, `Avg / Day`, `Left / Day`, `Days Left`, and start-of-day pace status (`On track` / `Tight` / `Over`).
- **Offline-First + Cloud Sync**: Works with zero internet via native SQLite (Android/iOS) or `IndexedDB` (`sqlite.web.ts` on Web/Mac), syncing idempotently to Supabase when online.
- **Full CRUD, Insights & Safe Export**: Edit/delete/undo transactions, multi-wallet transfers (Main, Cash, Bank, bKash, Nagad, custom), 7-day trend & burn-rate runway, Obsidian/Light theme toggle, and formula-injection-safe CSV export.

## Local start

Use Node 22.22.3. Leave .env absent for guest mode.

```sh
npm ci --legacy-peer-deps
npm run verify
npm run web
```

See [installation, Supabase migrations and release gates](docs/RELEASE.md), [current checklist](docs/SPENDLY-STATUS.md) and [testing workflow](docs/TESTING_WORKFLOW.md). Run `npm run release:check -- --apk` for logged sequential checks on a configured Mac. Production distribution requires explicit approval.
