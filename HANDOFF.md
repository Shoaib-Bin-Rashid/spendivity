# Spendly — AI Agent Handoff & Context Ledger

> **Last Updated:** `2026-12-18 12:20 +06:00`
> **Project Root:** `/Users/shoaib/Development/projects/spendly` (renamed from `money_manager`)
> **Owner:** Shoaib
> **Status:** Core Android + Web v1 complete, 3 rounds of EGM adversarial audits completed (**42 loopholes fixed**), automated verification 100% green (`30/30` tests, `0` TS errors, Android & Web bundles verified). Ready for Physical Android Testing Stages 1–3.

---

## 1. Non-Negotiable Agent Operating Rules
1. **Address User:** Always start every response with `Shoaib, ...`.
2. **Script Policy:** **ZERO Bangla/Bengali Unicode (`U+0980`–`U+09FF`)** anywhere (chat, code, comments, UI, docs). Always use ASCII `Tk` / `BDT` (never the Taka Unicode symbol).
3. **Hardware Ceiling:** Apple Silicon **M1 8 GB RAM** — zero local Docker, zero local Android Studio emulator, zero orphaned background workers. Prefer physical Android phone + Supabase Cloud + Expo EAS cloud builds.
4. **Engineering Discipline:** TypeScript `strict: true`, zero `any`, Zod runtime validation (`z.infer`), integer minor units only (zero floating-point money), surgical edits, empirical verification before marking anything done.
5. **Governance:** Never push to git remote, deploy, publish, or edit `/Users/shoaib/Profile/UNIVERSAL_PROFILE.md` without Shoaib's explicit confirmation. Never mark untested physical-device flows as verified.

---

## 2. Locked Product Decisions (From `/grill-me` & `docs/SPEC.md`)
- **Brand:** **Spendly** (`com.shoaib.spendly`, URL scheme `spendly://`, default currency `BDT` / `Tk`).
- **Budget Model:** **Wallet balance + duration** (`budget_start_date` to `budget_end_date`), auto-dividing remaining balance by remaining days (inclusive of today).
- **Home Screen = Calculator (< 3s entry):**
  - Live expression evaluator (`60 + 20` -> `Tk 80`) using exact BigInt rational math.
  - Top metrics: `Balance Left`, `Today`, `Avg / Day`, `Left / Day`, `Days Left`, daily pace progress bar, Under-Budget Streak pill.
  - One-tap `- Expense` and `+ Income`; optional category/note chips; smart amount->category memory; 1-tap frequent-amount quick chips; 1-tap repeat on recent rows (blocked for transfers and `Opening Balance`); instant Undo.
- **Onboarding (Setup-First, 15–20s, zero tutorial slides):**
  1. Minimal Welcome (`Get Started` + `Already have an account? Sign In`).
  2. Quick Wallet Setup (name, currency, starting balance, budget duration).
  3. Optional Cloud Sync (`Continue with Google`, `Continue with Apple`, `Email`, and clearly visible `Continue Offline`).
  - Returning users open directly into the Calculator. Gated in `app/(tabs)/_layout.tsx` so the tab bar cannot bypass onboarding.
- **Auth & Sync:** Supabase Auth (Email + Google + Apple PKCE OAuth via `expo-web-browser` + `spendly://auth/callback`) + offline-first local SQLite (native) / `localStorage` (`sqlite.web.ts` on Web) + Supabase Postgres Realtime bidirectional sync.
- **3-Stage Physical Android Testing:**
  - **Stage 1:** Expo Go over Wi-Fi (UI/UX, calculator, onboarding, offline persistence).
  - **Stage 2:** EAS Development Build (`expo-dev-client` + ADB USB) for real Google/Apple OAuth deep links & cross-device Realtime sync.
  - **Stage 3:** Standalone EAS Preview `.apk` for independent offline/cold-start verification.

---

## 3. Architecture & File Map

### Expo Router Screens (`app/`)
- `app/_layout.tsx` — Root `SafeAreaProvider` -> `SpendlyProvider` -> `PinLockGate` -> `<Stack>`.
- `app/(tabs)/_layout.tsx` — Gates `<OnboardingSetup />` until `onboardingCompleted`; otherwise renders 4 tabs (`Calculator`, `History`, `Wallets`, `Insights`).
- `app/(tabs)/index.tsx` — Calculator Home (haptic keypad, BigInt live preview, daily pace bar, streak, smart category memory, 1-tap quick chips, 1-tap repeat, Note modal, scrollable WalletPicker modal).
- `app/(tabs)/history.tsx` — Search (source + transfer destination wallets), type filters, Edit Transaction modal, soft-delete + Undo banner.
- `app/(tabs)/wallets.tsx` — Multi-wallet list (Main, Cash, Bank, bKash, Nagad, custom), Create Wallet modal, Edit/Rename Wallet modal, same-currency Transfer modal, soft-delete wallet, quick duration reset (`7d`, `15d`, `30d`).
- `app/(tabs)/analytics.tsx` — Time-range filters (`Today`, `7D`, `30D`, `All`), 7-day pure-RN bar trend chart, active-day burn-rate runway, category breakdown, Appearance (`System`/`Obsidian`/`Light`), formula-safe CSV Export, 4-digit App PIN Lock toggle, Supabase Sync & Google/Apple/Email Auth card.
- `app/auth/callback.tsx` — Deep-link route for `spendly://auth/callback` redirecting cleanly to `/(tabs)`.

### Components (`src/components/`)
- `OnboardingSetup.tsx` — Setup-First 3-step onboarding + returning-user sign-in sync screen.
- `PinLockGate.tsx` — Optional 4-digit local App PIN overlay with auto-lock on background resume and exponential brute-force cooldown.

### Pure Domain Engine (`src/domain/`) — 100% Unit Tested
- `types.ts` — Zod schemas (`WalletSchema`, `TransactionSchema`), types, CSPRNG `generateUuidV4()`.
- `money.ts` — Exact string-to-minor-unit parser (supports leading decimals like `.50`), ASCII `Tk` formatter, calendar date math + `isValidCalendarIsoDate()` (rejects `2026-02-31`).
- `calculator.ts` — Exact BigInt rational arithmetic evaluator (`1/3*3 = 100` minor), operator precedence, trailing operator stripping (`cleanedExpression`), keypad state machine.
- `ledger.ts` — Ledger-derived balances, period-netted `avgDailyBudgetMinor`, start-of-day pace check (`on_track`/`tight`/`over`), bounded `remainingDays`.
- `analytics.ts` — Time-range filtering, 7-day daily spend series, active-day burn-rate runway, `computeFrequentExpenseAmounts()`.
- `habits.ts` — Bounded `computeUnderBudgetStreak()` (uses `avgDailyBudgetMinor` for past days + `todayAllowanceMinor` for today, stops after `budgetEndDate`) and `inferCategoryForAmount()`.
- `export.ts` — RFC 4180 CSV serializer with whitespace-hardened OWASP CSV formula-injection neutralization and separate `Amount` vs `NetCashflow` columns.
- `pinLock.ts` — 4-digit PIN validation, 10,000-round salted hash, constant-time compare, exponential lockout after 5 misses.

### Offline Storage, Auth & Sync (`src/data/` & `src/store/`)
- `sqlite.ts` — Native `expo-sqlite` (WAL mode, CHECK/FK constraints, atomic wallet+opening-tx creation, `updateLocal*IfActive`, active-wallet-checked `restoreLocalTransaction`, version-checked `mark*Synced`, `clearAllLocalData` preserving `ui_theme`).
- `sqlite.web.ts` — Metro Web platform module (`localStorage`-backed, identical API, zero WASM/COOP issues).
- `supabase.ts` — Supabase PKCE client with chunked `expo-secure-store` adapter (<= 1,800-byte chunks to avoid Android/iOS 2,048-byte Keystore limit).
- `oauth.ts` — Shared `expo-web-browser` Google & Apple OAuth PKCE handler with safe URL decoding.
- `sync.ts` — Pull-before-push, paginated 1,000-row pulls, per-table server-clock watermarks, numeric `Date.parse()` LWW, deterministic-only error quarantine (`/^(22|23|42501|PGRST)/`), account-switch wipe, Realtime subscription.
- `SpendlyContext.tsx` — Reactive state store, queued sync (`syncQueuedRef`), `authEpochRef` sign-out race guard, `AppState` midnight `todayIso` refresh, same-currency transfer & currency-edit guards, upgrade-safe `onboardingCompleted`.

### Backend, CI & Release Config
- `supabase/migrations/0001_init_spendly.sql` — `wallets` & `transactions` tables, composite same-tenant FKs `(wallet_id, user_id)`, strict RLS (`auth.uid() = user_id` + wallet ownership checks), hard `DELETE` disallowed (tombstone-only), Realtime publication.
- `eas.json` — `development` (APK dev client), `preview` (standalone APK), `production` (AAB).
- `.github/workflows/ci.yml` — Runs `npm ci --legacy-peer-deps`, `typecheck`, `test`, and Android export.
- `docs/SPEC.md` & `docs/TESTING_WORKFLOW.md` & `README.md`.

---

## 4. Key EGM Invariants Already Fixed (Do NOT Regress)
1. **Never bypass `updateLocal*IfActive`** for user edits (prevents resurrecting soft-deleted rows).
2. **Never quarantine transient network/5xx errors** in `sync.ts` (only deterministic DB codes).
3. **Never wipe `ui_theme`** in `clearAllLocalData()`.
4. **Never allow cross-currency 1:1 transfers** or currency edits on wallets with transfer history.
5. **Never compare ISO timestamps lexicographically** (`Date.parse()` only) and **never use client clock** for pull watermarks.
6. **Never drop `app/auth/callback.tsx`** or the tab-bar onboarding gate in `app/(tabs)/_layout.tsx`.
7. **Always use synchronous `useRef` submit guards** on financial/auth actions to prevent Android double-tap duplicates.

---

## 5. Current Verification Status
### Verified Automatically (All Passing on `2026-12-18`)
- `npm run typecheck` (`tsc --noEmit`): **0 errors**
- `npm test` (`vitest run`): **30/30 tests passed** across 6 test files (`domain.test.ts`, `export.test.ts`, `analytics.test.ts`, `habits.test.ts`, `pinLock.test.ts`, `sync.test.ts`), **0 warnings**
- `npx expo export --platform android`: **1,405 modules, exit 0**
- `npx expo export --platform web`: **1,046 modules (including `auth/callback`), exit 0**

### Pending Manual / Physical Device Verification (Needs Shoaib)
1. **`.env` completion**: `EXPO_PUBLIC_SUPABASE_ANON_KEY` is already in `.env`, but `EXPO_PUBLIC_SUPABASE_URL` still has the placeholder `https://YOUR_PROJECT_REF.supabase.co`.
2. **Supabase SQL & Auth Dashboard**:
   - Run `supabase/migrations/0001_init_spendly.sql` in Supabase SQL Editor.
   - Add redirect URLs (`spendly://auth/callback`, `exp://*/--/auth/callback`, `http://localhost:8081`) and enable Email / Google / Apple providers.
3. **Physical Android Stages 1–3**: Follow `docs/TESTING_WORKFLOW.md` (Stage 1 Expo Go Wi-Fi -> Stage 2 `expo-dev-client` + ADB USB -> Stage 3 standalone EAS Preview `.apk`).
   - Note: `eas.json` still needs `npx eas init` + `npx eas env:create` when Shoaib is ready for Stage 2/3 cloud builds.
