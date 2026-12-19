# Spendly — Product & Architecture Specification (M0)

## 1. Product Vision
**Spendly** is a cross-platform personal money manager (Android-first, sharing one codebase with iOS, iPadOS, and Mac/Web) built around a **calculator-first home screen** that lets a user log any expense or income in **under 3 seconds**, even completely offline.

- **Brand Name**: Spendly
- **Default Currency**: BDT (`Tk`, minor unit = `paisa`, `100 paisa = 1 Tk`)
- **Primary Target (v1)**: Android physical device (Expo Go + Expo EAS `.apk`), ready for iOS/iPadOS/Web.

## 2. Core UX Invariants
1. **Home Screen = Calculator**:
   - Top status header shows:
     - Active wallet selector (`Main Wallet`, `Cash`, `Bank`, `bKash`, `Nagad`, custom)
     - **Balance Left** (derived strictly from ledger)
     - **Budget Duration** (`X days left` based on wallet period start/end dates)
     - **Today's Expense** (sum of today's expenses in active wallet)
     - **Avg Daily Budget** (`starting_or_period_pool / total_days`)
     - **Avg Daily Budget Left** (`max(0, balance_left) / remaining_days_inclusive`)
   - Live calculator display: evaluates `60 + 20` -> `80`, supports `+`, `-`, `*`, `/`, decimal up to 2 places, backspace, clear.
   - One-tap commit: **`- Expense`** and **`+ Income`**.
   - Optional metadata chips (Category, Note, Wallet) — **never required** to commit a transaction.
   - Recent transactions preview right below with instant tap/undo support.
2. **First-Run Onboarding**:
   - Sign in / Sign up with Supabase Auth (email/password) OR continue immediately in local-first mode and link account anytime.
   - Initial setup prompts only for: **Starting Balance** + **Budget Duration (days)** -> creates `Main Wallet` with an opening balance transaction (`type = 'income'`, `category = 'Opening Balance'`).

## 3. Non-Negotiable Financial & Sync Invariants
1. **Integer Minor Units Only**:
   - All monetary amounts are stored and computed as signed/unsigned **integers in minor units** (`amount_minor`, e.g., `Tk 80.50` = `8050`).
   - Zero floating-point arithmetic on money anywhere in the app or database.
2. **Ledger-Derived Balances**:
   - A wallet's balance is **never** mutated directly.
   - `wallet_balance = SUM(+income, -expense, +transfer_in, -transfer_out)` for all non-deleted transactions referencing that wallet.
3. **Budget Model (Wallet Balance + Duration)**:
   - Each wallet holds `budget_start_date` (ISO `YYYY-MM-DD`) and `budget_end_date` (ISO `YYYY-MM-DD`).
   - `remaining_days = max(1, days_between(today, budget_end_date) + 1)` (inclusive of today).
   - `avg_daily_budget_left = floor(max(0, balance_left_minor) / remaining_days)`.
   - `avg_daily_budget = floor(max(0, period_inflow_minor) / max(1, total_duration_days))`.
4. **Offline-First + Idempotent Cloud Sync**:
   - Every local write commits immediately to `expo-sqlite` with a client-generated **UUIDv4** `id` and `sync_status = 'pending'`.
   - Sync engine pushes `pending` rows to Supabase Postgres using `upsert(..., { onConflict: 'id' })` (idempotent — duplicate retries never double-count).
   - Deletions use soft-delete tombstones (`deleted_at TIMESTAMPTZ`) so deletions propagate across devices.
   - Pull sync fetches rows with `updated_at > last_synced_at` and merges by `updated_at` (Last-Write-Wins on editable fields, immutable `id`).
5. **Security (Supabase RLS)**:
   - Every table has `user_id UUID NOT NULL REFERENCES auth.users(id)` and Row Level Security enabled with strict `auth.uid() = user_id` policies for `SELECT`, `INSERT`, `UPDATE`, `DELETE`.

## 4. Tech Stack (M1 8GB RAM Friendly)
- **App Framework**: Expo + React Native + Expo Router + TypeScript (`strict: true`)
- **Validation**: Zod (`z.infer` for all domain & boundary types)
- **Local DB**: `expo-sqlite`
- **Cloud Backend**: Supabase (`@supabase/supabase-js` + `expo-secure-store` session persistence)
- **Testing**: `vitest` for pure domain, calculator, ledger, and sync logic
- **Build/Deploy**: Expo Go (dev on physical Android) + Expo EAS Build (cloud `.apk`)
