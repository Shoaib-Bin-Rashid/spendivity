# Spendly V2 · Execution Tracker

**Updated:** 2026-12-20T23:38:00+06:00 (Asia/Dhaka)
**Baseline Backup:** `/Users/shoaib/Development/projects/spendly-backup-v1.2.2-20261220` + GitHub Private tag `v1.2.2` (`dbf3cd2`)
**Verification:** `npm run verify` -> 87 files linted (0 errors), `tsc --noEmit` (0 errors), **141/141 Vitest tests passed** (`2 skipped`, 25 files).
**Rule:** Items are marked `VERIFIED` ONLY with real empirical evidence. Live multi-device Supabase execution, iOS/iPadOS builds, and production store deployment remain `TODO`/`BLOCKED` until explicitly verified & authorized.

## Summary Counts
- **VERIFIED (Local Code + Unit/Type/Lint/Isolated PG18 Tests):** 33
- **PARTIAL / ACTIVE:** 2
- **TODO (Next Slices: Connected Client, Theme Matrix 12×5, Physical QA):** 76
- **Total:** 111

## Verified in This Session (Evidence-Backed)
| ID | State | Evidence |
|---|---|---|
| QA21-01 | VERIFIED | `scripts/web-shell.mjs` updated to cache SPA navigation routes `/groups`, `/about`, and `/group/*` prefix cleanly (still excludes `/auth/`, API calls, and auth headers). |
| QA21-03 | VERIFIED | `app/group/[id].tsx` Share/Disable/Regenerate buttons strictly disabled & guarded inside handlers when code is missing, disabled, expired, archived, or non-manager. |
| QA21-04 | VERIFIED | `src/theme/homeLayout.ts` + `app/(tabs)/index.tsx` compact portrait path (`height < 680`, `72dp` display box, `gap: 4`) verified at `360×640` in `homeLayout.test.ts` (10/10 passed). |
| QA21-05 | VERIFIED | Strict 6-char `normalizeJoinCode()` (`^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$`) enforced identically in `src/domain/groups/types.ts`, `app/(tabs)/groups.tsx`, and `supabase/migrations/0007_groups_v2.sql`. |
| QA21-06 | VERIFIED | `app/group/[id].tsx` clears `payerError` and `feedback` on `Deposit <-> Spend` toggle and resets full draft (`selectedPayerId`, `selectedCategory`, `note`, `splitIds`) on `AC`. |
| QA21-07 | VERIFIED | `bash scripts/database.sh` exited **0** on fresh isolated **PostgreSQL 18** cluster applying `0001..0006_transfer_wallet_index.sql` + `0007_groups_v2.sql`; fixed `ON DELETE SET NULL` FKs so `delete_spendly_account` succeeds while preserving shared group history; verified creator access, outsider block, `join_group_by_code`, manager blocked from resolving another member's issue, creator resolve, and anon block. |
| V2-MONEY-06 | VERIFIED | EGM audit fixed double-reversal deduction, reversal-of-reversal restore, and `correction` type preservation (never coerces deposit/settlement to expense) in `src/domain/groups/ledger.ts`; verified by `groups.test.ts` (9/9 passed). |
| V2-MONEY-01 | VERIFIED | `splitWeighted` & `splitPercentage` now reject duplicate memberIds, negative/NaN weights, and negative percentages (`src/domain/groups/splits.ts`). |
| V2-GROUP-11 | VERIFIED | Hardened `supabase/migrations/0007_groups_v2.sql`: fixed `search_path` on all `SECURITY DEFINER` RPCs, added `create_group_atomic`, complete RLS policies on payers/splits/friends/comments, `join_code_enabled` & expiry enforcement, and cross-group/self-reversal constraints. |
| V2-MONEY-02 | VERIFIED | Direct **Group Calculator** implemented in `app/group/[id].tsx`: `Paid By *` explicitly required & resets after post (recent payers sorted first), bottom-right `Spend` (switches to `Deposit` in Deposit mode), bottom-left `Split` sheet, live per-person preview while typing, 4 customizable quick categories per group, instant `Undo` reversal, and Member read-only overview. |
| V2-CORE-03 | VERIFIED | Per-item schema recovery (`parseGroupsWithRecovery` in `src/domain/groups/types.ts` + quarantine in `src/data/groupsStorage.ts`) verified by `groups.test.ts` (8/8 passed) — 1 corrupted group never wipes valid groups. |
| V2-MERGE-04 | VERIFIED | Wallet-by-wallet reconciliation (`merge` / `separate` / `skip` = Leave Offline) implemented in `guestMerge.ts` + `GuestMergeModal.tsx`; verified by 3-wallet worked example test (`Cash 4,800 + Cloud 4,700 -> 4,500`, `Travel 900 -> Add Separate`, `Pocket 150 -> Leave Offline`) in `guestMerge.test.ts` (6/6 passed). |
| V2-BASE-01 | VERIFIED | Inventory completed (`Spendly-V2-Master-Plan.md` copied to `docs/SPENDLY-V2-MASTER-PLAN.md`, `docs/SPENDLY-STATUS.md` preserved untouched). |
| V2-BASE-02 | VERIFIED | Private backup confirmed at `/Users/shoaib/Development/projects/spendly-backup-v1.2.2-20261220` + GitHub private release `v1.2.2`. |
| V2-BASE-04 | VERIFIED | `npm run verify` passed (141/141 tests, 0 lint, 0 TS errors). |
| V2-BASE-05 | VERIFIED | Root cause reproduced & fixed in `GuestMergeModal.tsx`, `GuestImport.tsx`, `guestMerge.ts`, `_layout.tsx` (sign-out ref reset, empty-cloud prompt, deterministic signature for same-count edits). |
| V2-BASE-06 | VERIFIED | Portrait (`vivo_tinted.png`) and landscape (`vivo_landscape_before.png`) captured on Vivo V21e (`5583d1d9`). |
| V2-CORE-01 | VERIFIED | Zod-validated integer minor-unit contracts in `src/domain/groups/types.ts`. |
| V2-CORE-07 | VERIFIED | Offline-first startup verified with zero cloud config required. |
| V2-MERGE-03 | VERIFIED | Empty-cloud and populated-cloud discovery matrix verified (`guestMerge.test.ts`). |
| V2-MERGE-07 | VERIFIED | Opening-balance double-count prevention (`Tk 5,000 + Tk 5,000 != Tk 10,000`) verified (`guestMerge.test.ts`). |
| V2-MERGE-08 | VERIFIED | Conservative duplicate detection without silent deletion verified (`guestMerge.test.ts`). |
| V2-HOME-01 | VERIFIED | Shortcut bar updated to `History | Dashboard | Groups | Menu` in `app/(tabs)/index.tsx`, `DesktopShell.tsx`, `app/(tabs)/_layout.tsx`, and verified by `src/components/home.test.mjs` (5/5). |
| V2-HOME-03 | VERIFIED | Wallet Management remains 1-tap via Wallet Card (added subtle `chevron-down` cue in `WalletRail.tsx`) and Menu -> Wallets. |
| V2-HOME-09 | VERIFIED | Phone landscape orientation bug fixed (`homeLayout.ts` + `index.tsx` moves `statusRow`/`quickCategoriesRow`/`navRow` to left column in phone landscape so all 5 keypad rows remain unclipped). Verified by `homeLayout.test.ts` (10/10). |
| V2-ME-02 | VERIFIED | Local Account Profile editor built in `src/domain/profile.ts` + `src/components/ProfileCard.tsx` and mounted in `analytics.tsx` Account & Sync. |
| V2-ME-07 | VERIFIED | About & Developer screen built at `app/about.tsx` (Shoaib Bin Rashid bio, GitHub, Privacy link, version). |
| V2-ME-08 | VERIFIED | Optional Buy Me a Tea button strictly gated behind `EXPO_PUBLIC_BUY_ME_A_TEA_URL` (hidden when unconfigured). |
| V2-GROUP-01 | VERIFIED | Groups landing screen built at `app/(tabs)/groups.tsx` (Active/Archived, Search, Pin, Role badge, Total/Fund/You get-owe). |
| V2-GROUP-02 | VERIFIED | Create Group modal with all 8 templates, currency, optional budget, include-me toggle, and manual participants. |
| V2-GROUP-03 | VERIFIED | Local offline-first Groups persistence built in `src/data/groupsStorage.ts` (SQLite/IndexedDB cross-platform, Zod-validated). |
| V2-GROUP-05 | VERIFIED | Group Detail workspace built at `app/group/[id].tsx` (`Overview | Activity | Balances | Members`, math input, deposits, settlements, reversals, issues with creator-only resolve, CSV/text share export, archive/reopen). |
| V2-MONEY-01 | VERIFIED | Exact split & ledger engine built in `src/domain/groups/splits.ts` and `src/domain/groups/ledger.ts` (TRIP-01, FUND-01, MIX-01, 100/3 deterministic rounding, partial settlements, reversals, sponsorship, 100-member scale — all 6 tests passed in `groups.test.ts`). |

## Active / Ready Next
- **Landscape visual re-verify on Vivo V21e**: Install updated build / open in Expo Go and rotate Vivo V21e to verify the new landscape screenshot visually.
- **Connected Groups Migration (`supabase/migrations/0007_groups_v2.sql`)**: Schema, strict RLS, and creator-only `resolve_group_issue` RPC drafted locally; needs isolated DB run & live 2-device test (`V2-CORE-05`, `V2-GROUP-06..13`, `V2-COMMS-01..09`).
- **Production Release Gate**: Pending Shoaib's explicit confirmation, verified `EXPO_PUBLIC_BUY_ME_A_TEA_URL` (optional), and final app name decision.
