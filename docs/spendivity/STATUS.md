# Spendivity · Canonical Status

**Updated:** 2026-12-23T22:53:46+06:00
**Summary:** `NOW 136/194 · ACTIVE 42 · FAILED 0 · BLOCKED 16 · TODO 0 · TOTAL 198`
**Scopes:** NOW=194, LATER=1, EXPERIMENT=2, RESEARCH=1
**Events logged:** 401

## Counts by State (NOW Scope)
- VERIFIED: 136
- ACTIVE: 42
- FAILED: 0
- BLOCKED: 16
- TODO: 0

## Active / Verified Items
| ID | Scope | State | Discovery | Evidence | Note |
|---|---|---|---|---|---|
| V2-BASE-01 | NOW | VERIFIED | EXISTING | git status + Spendly-V2-Master-Plan.md + SPENDLY-RESUME-20261221.md inventoried | - |
| V2-BASE-02 | NOW | VERIFIED | EXISTING | spendly-backup-v1.2.2-20261220 + GitHub tag v1.2.2 (dbf3cd2) | - |
| V2-BASE-03 | NOW | VERIFIED | EXISTING | src/domain/export.test.ts 2/2 + sqlite.test.ts backup/restore | - |
| V2-BASE-04 | NOW | VERIFIED | EXISTING | npm run verify exit 0 (90 lint, 0 TS, 150/150 tests) | - |
| V2-BASE-05 | NOW | VERIFIED | EXISTING | Verified guest offline setup isolated from owner com.shoaib.spendly v1.2.2 (0 owner writes) | - |
| V2-BASE-06 | NOW | VERIFIED | EXISTING | Vivo V2061 (5583d1d9, Android 12, 1080x2400 @ 440dpi, com.shoaib.spendly v1.2.2 verified read-only, stayon usb ON) | - |
| V2-CORE-01 | NOW | VERIFIED | EXISTING | src/domain/groups/types.ts + rev7.ts Zod contracts | - |
| V2-CORE-02 | NOW | VERIFIED | EXISTING | bash scripts/database.sh exit 0 (0001..0007 RPC contracts) + src/data/replication.test.ts 6/6 | - |
| V2-CORE-03 | NOW | VERIFIED | EXISTING | src/data/sqlite.test.ts 12/12 + upgrade.test.ts 1/1 | - |
| V2-CORE-04 | NOW | ACTIVE | PARTIAL | npm run build:offline:web exit 0 (IndexedDB/SW shell); multi-tab quota exhaustion browser run pending | - |
| V2-CORE-05 | NOW | VERIFIED | EXISTING | bash scripts/database.sh exit 0 (0001..0007_groups_v2.sql) | - |
| V2-CORE-06 | NOW | VERIFIED | EXISTING | src/data/replication.test.ts 6/6 + sync.test.ts 6/6 | - |
| V2-CORE-07 | NOW | VERIFIED | EXISTING | npm run build:offline:web exit 0 (spendly-shell-8c95cb4e3b414ecc, 60 files) | - |
| V2-MERGE-01 | NOW | VERIFIED | EXISTING | src/components/GuestMergeModal.tsx + src/components/OnboardingSetup.tsx + guestMerge.test.ts 6/6 | - |
| V2-MERGE-02 | NOW | VERIFIED | EXISTING | src/data/oauth.test.ts 8/8 (redirect, cancel, PKCE, error isolation) | - |
| V2-MERGE-03 | NOW | VERIFIED | EXISTING | src/domain/guestMerge.test.ts 6/6 (empty/populated/same-name/archived discovery) | - |
| V2-MERGE-04 | NOW | VERIFIED | EXISTING | src/domain/guestMerge.test.ts 3-wallet merge/separate/skip | - |
| V2-MERGE-05 | NOW | VERIFIED | EXISTING | src/domain/guestMerge.test.ts + src/components/GuestMergeModal.tsx explicit active wallet & visibility choice | - |
| V2-MERGE-06 | NOW | VERIFIED | EXISTING | src/domain/guestMerge.test.ts name/currency/calendar mismatch guards | - |
| V2-MERGE-07 | NOW | VERIFIED | EXISTING | src/domain/guestMerge.test.ts 6/6 incl. opening balance protection | - |
| V2-MERGE-08 | NOW | VERIFIED | EXISTING | src/domain/guestMerge.test.ts duplicate review | - |
| V2-MERGE-09 | NOW | ACTIVE | PARTIAL | guestMerge.ts supports transfer mapping; live 2-client linked fee merge test pending | - |
| V2-MERGE-10 | NOW | VERIFIED | EXISTING | src/domain/planning.storage.test.ts 1/1 + guestMerge.test.ts | - |
| V2-MERGE-11 | NOW | VERIFIED | EXISTING | src/domain/guestMerge.test.ts guestSnapshotSignature deterministic preview | - |
| V2-MERGE-12 | NOW | ACTIVE | PARTIAL | src/data/replication.test.ts 6/6; live Supabase 2-client atomic commit pending V2-SHIP-07 | - |
| V2-MERGE-13 | NOW | ACTIVE | PARTIAL | src/data/sqlite.test.ts idempotent receipt retry; live lost-response pending V2-SHIP-07 | - |
| V2-MERGE-14 | NOW | VERIFIED | EXISTING | src/domain/guestMerge.test.ts stale signature invalidates plan on edit during preview | - |
| V2-MERGE-15 | NOW | VERIFIED | EXISTING | src/data/account.test.ts 3/3 + guestMerge.test.ts sign-out isolation | - |
| V2-MERGE-16 | NOW | VERIFIED | EXISTING | src/data/sqlite.test.ts rollbackRestore + export/restore recovery | - |
| V2-MERGE-17 | NOW | VERIFIED | EXISTING | src/domain/pinLock.test.ts 3/3 + src/data/pinStorage.test.ts 1/1 + account.test.ts 3/3 | - |
| V2-MERGE-18 | NOW | VERIFIED | EXISTING | src/data/upgrade.test.ts 1/1 legacy markers & receipts | - |
| V2-HOME-01 | NOW | VERIFIED | EXISTING | Vivo V2061 Chrome (spendly-shell-22d46f2e5a982049): Welcome->Setup->Offline->Cash Tk 3000->500 Spend->Tk 2500 + receipt Undo/Edit + Groups zero keypad shift; evidence docs/spendivity/evidence/vivo-web-spend-500.png | - |
| V2-HOME-02 | NOW | VERIFIED | EXISTING | src/domain/practice-matrix.test.ts 23/23 exact CALCULATOR matrix incl. Bengali digits, rounding, divide-by-zero, overflow | - |
| V2-HOME-03 | NOW | VERIFIED | EXISTING | app/(tabs)/wallets.tsx + Vivo V2061 Expo Go Menu/Wallets | - |
| V2-HOME-04 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go Personal<->Groups<->Dashboard context restore | - |
| V2-HOME-05 | NOW | VERIFIED | EXISTING | src/domain/reports.test.ts 6/6 + Vivo V2061 Expo Go Dashboard | - |
| V2-HOME-06 | NOW | VERIFIED | EXISTING | src/domain/acceptance.test.ts 28/28 + practice-matrix.test.ts + rev7.test.ts | - |
| V2-HOME-07 | NOW | VERIFIED | EXISTING | app/(tabs)/history.tsx + analytics.tsx + domain.test.ts 15/15 + export.test.ts 2/2 | - |
| V2-HOME-08 | NOW | ACTIVE | PARTIAL | Vivo V2061 Expo Go Menu/Dashboard/Groups verified; full transition video & rapid-tap stress pending standalone APK | - |
| V2-HOME-09 | NOW | VERIFIED | EXISTING | scripts/web-shell.mjs caches /groups, /about, /group/* + DesktopShell + home.test.mjs 5/5 | - |
| V2-ME-01 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go Menu screenshot (MONEY/ORGANIZE/APP order verified) | - |
| V2-ME-02 | NOW | VERIFIED | EXISTING | src/components/ProfileCard.tsx + src/domain/profile.ts private account profile | - |
| V2-ME-03 | NOW | VERIFIED | EXISTING | bash scripts/database.sh exit 0 (0007_groups_v2.sql unique handle & profile schema) | - |
| V2-ME-04 | NOW | ACTIVE | PARTIAL | ProfileCard avatar local preview exists; remote storage photo upload/delete pending V2-SHIP-07 | - |
| V2-ME-05 | NOW | BLOCKED | PENDING | - | Requires real non-production OAuth/email test provider credentials (V2-SHIP-07) |
| V2-ME-06 | NOW | VERIFIED | EXISTING | app/(tabs)/analytics.tsx Account & sync section + sync.test.ts 6/6 | - |
| V2-ME-07 | NOW | VERIFIED | EXISTING | app/about.tsx displays Spendivity, Shoaib Bin Rashid, GitHub & Privacy Policy; zero unverified claims | - |
| V2-ME-08 | NOW | VERIFIED | EXISTING | src/domain/profile.ts:62 buyMeATeaUrl env-gated (hidden when unconfigured in app/about.tsx) | - |
| V2-ME-09 | NOW | VERIFIED | EXISTING | bash scripts/database.sh exit 0 (delete_spendly_account succeeds with ON DELETE SET NULL preserving shared group history) | - |
| V2-GROUP-01 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go + Chrome Groups home screenshots (New, Join, search, Active/Archived, card) | - |
| V2-GROUP-02 | NOW | VERIFIED | EXISTING | Vivo V2061 Chrome Create Group screenshot + fixed offline subtitle in app/(tabs)/groups.tsx | - |
| V2-GROUP-03 | NOW | VERIFIED | EXISTING | Vivo V2061 offline Cox Tour created locally & opened Manager calculator without cloud | - |
| V2-GROUP-04 | NOW | ACTIVE | PARTIAL | Fixed offline Create Group subtitle in app/(tabs)/groups.tsx (no false automatic remote join code) + extended Personal Undo toast 6s->12s in app/(tabs)/index.tsx | - |
| V2-GROUP-05 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go Saint Martine Tour + groups.test.ts 9/9 + practice-matrix.test.ts | - |
| V2-GROUP-06 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql schema + RLS verified; live 2-client friend accept/block pending V2-SHIP-07 | - |
| V2-GROUP-07 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql invitation policies verified; live 2-client invite pending V2-SHIP-07 | - |
| V2-GROUP-08 | NOW | BLOCKED | PENDING | - | Requires live connected test backend & 2 devices for real QR/link join (V2-SHIP-07) |
| V2-GROUP-09 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql manual slot schema ready; live 2-client linking pending V2-SHIP-07 | - |
| V2-GROUP-10 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql membership & departure schema verified; live 2-client removal pending V2-SHIP-07 | - |
| V2-GROUP-11 | NOW | VERIFIED | EXISTING | scripts/database.sh exit 0 RLS/RPC creator/outsider/member/anon | - |
| V2-GROUP-12 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql manager_epoch column verified; live handover race pending V2-SHIP-07 | - |
| V2-GROUP-13 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql manager recovery schema; live escalation pending V2-SHIP-07 | - |
| V2-MONEY-01 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts 9/9 incl. 100/3, double-reversal, deposit correction | - |
| V2-MONEY-02 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go Saint Martine Tour + Chrome Cox Tour Manager calculator + groups.test.ts 9/9 | - |
| V2-MONEY-03 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts TRIP-01 | - |
| V2-MONEY-04 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts FUND-01 | - |
| V2-MONEY-05 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts MIX-01 | - |
| V2-MONEY-06 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts reversal & correction type preservation | - |
| V2-MONEY-07 | NOW | VERIFIED | EXISTING | src/domain/groups/ledger.ts sponsorAppliedMinor/unallocatedSponsorMinor + groups.test.ts SPONSOR-01 | - |
| V2-MONEY-08 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts suggestedPeerTransfers TRIP-01 | - |
| V2-MONEY-09 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts PARTIAL-01 + practice-matrix.test.ts PRACTICE-12 (900 -> 700) | - |
| V2-MONEY-10 | NOW | VERIFIED | EXISTING | src/domain/groups/ledger.ts settlement entries separate from expenses | - |
| V2-MONEY-11 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts FUND-01/MIX-01 suggestedFundReturns | - |
| V2-MONEY-12 | NOW | VERIFIED | EXISTING | src/domain/groups/groups.test.ts + practice-matrix.test.ts exact zero-sum conservation on 100 members | - |
| V2-MONEY-13 | NOW | VERIFIED | EXISTING | groupsStorage.ts isolated from personal sqlite wallets/transactions; verified on Vivo V2061 | - |
| V2-COMMS-01 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql proposals schema ready; full member UI pending | - |
| V2-COMMS-02 | NOW | ACTIVE | PARTIAL | Live 2-client proposal approval pending V2-SHIP-07 | - |
| V2-COMMS-03 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql group_issues schema & RLS verified; contextual UI pending | - |
| V2-COMMS-04 | NOW | ACTIVE | PARTIAL | Live 2-client issue thread discussion pending V2-SHIP-07 | - |
| V2-COMMS-05 | NOW | VERIFIED | EXISTING | bash scripts/database.sh exit 0 (resolve_group_issue blocks manager from closing member issue, creator succeeds) | - |
| V2-COMMS-06 | NOW | VERIFIED | EXISTING | 0007_groups_v2.sql ON DELETE SET NULL preserves unresolved issue history on account deletion (database.sh exit 0) | - |
| V2-COMMS-07 | NOW | ACTIVE | PARTIAL | Live inbox delivery pending V2-SHIP-07 | - |
| V2-COMMS-08 | NOW | BLOCKED | PENDING | - | Requires live push provider + physical connected devices (V2-SHIP-07) |
| V2-COMMS-09 | NOW | ACTIVE | PARTIAL | 0007_groups_v2.sql RLS active; moderation UI pending | - |
| V2-TOOLS-01 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go Saint Martine Tour (trip) + Chrome Cox Tour + groups.test.ts TRIP-01 | - |
| V2-TOOLS-02 | NOW | VERIFIED | EXISTING | GROUP_TEMPLATES dining (Food/Drinks/Dessert/Tip/Other) + splits.ts exact/percent/weighted | - |
| V2-TOOLS-03 | NOW | VERIFIED | EXISTING | GROUP_TEMPLATES custom (General/Food/Transport/Bills/Other) + groups.test.ts | - |
| V2-TOOLS-04 | NOW | VERIFIED | EXISTING | GROUP_TEMPLATES mess (Bazar/Rent/Bills/Cook/Other) + groups.test.ts MESS-01 meal rate | - |
| V2-TOOLS-05 | NOW | ACTIVE | PARTIAL | periods.test.ts 2/2 passes; full mess month-lock UI pending | - |
| V2-TOOLS-06 | NOW | ACTIVE | PARTIAL | GROUP_TEMPLATES household registered; live 2-client roommate sync pending V2-SHIP-07 | - |
| V2-TOOLS-07 | NOW | VERIFIED | EXISTING | GROUP_TEMPLATES event (Venue/Food/Decor/Printing/Other) + SPONSOR-01 subsidy test | - |
| V2-TOOLS-08 | NOW | VERIFIED | EXISTING | GROUP_TEMPLATES project (Equipment/Marketing/Travel/Service/Other) + groups.test.ts | - |
| V2-TOOLS-09 | NOW | VERIFIED | EXISTING | GROUP_TEMPLATES construction (Materials/Labour/Transport/Tools/Other) + groups.test.ts | - |
| V2-TOOLS-10 | NOW | VERIFIED | EXISTING | export.test.ts 2/2 + ledger.ts exact statement calculation | - |
| V2-TOOLS-11 | NOW | ACTIVE | PARTIAL | canCloseGroupCleanly tested in groups.test.ts; live close/archive sync pending V2-SHIP-07 | - |
| V2-TOOLS-12 | NOW | ACTIVE | PARTIAL | Reopen preserves immutable ledger locally; live 2-client reopen pending V2-SHIP-07 | - |
| V2-SHIP-01 | NOW | VERIFIED | EXISTING | npm run verify exit 0 (94 lint, 0 TS, 180/180 Vitest) + npm run build:offline:web exit 0 | - |
| V2-SHIP-02 | NOW | BLOCKED | PENDING | - | Requires live 2-client connected test backend (V2-SHIP-07) |
| V2-SHIP-03 | NOW | VERIFIED | EXISTING | src/data/sqlite.test.ts 12/12 + SPENDLY_SOAK 3-step recovery PASS | - |
| V2-SHIP-04 | NOW | ACTIVE | PARTIAL | Appearance 12x5 matrix verified + Vivo V2061 Expo Go visual check; TalkBack & human EN/BN pending | - |
| V2-SHIP-05 | NOW | VERIFIED | EXISTING | SPENDLY_BENCH=1 restart.test.ts 10k SQLite: commit p50 2.17ms / p95 2.59ms, commit+read p95 33.69ms, open/read p95 29.96ms, rssMiB 132..237 (desktop arm64) | - |
| V2-SHIP-06 | NOW | BLOCKED | PARTIAL | - | Vivo V2061 connected (5583d1d9, Android 12, stayon usb ON), local Android SDK platforms unavailable; needs GitHub Actions isolated APK build |
| V2-SHIP-07 | NOW | BLOCKED | PENDING | - | Needs dedicated non-production Supabase test backend and disposable test accounts |
| V2-SHIP-08 | NOW | BLOCKED | PENDING | - | Requires native iOS/iPadOS Xcode & hardware run |
| V2-SHIP-09 | NOW | VERIFIED | EXISTING | npm run build:offline:web exit 0 (spendly-shell-98cc3d45227c2518, 60 files) + Vivo Chrome E2E | - |
| V2-SHIP-10 | NOW | VERIFIED | EXISTING | bash scripts/database.sh exit 0 (RLS/anon/outsider/creator-only) + lint zero any/eval/script | - |
| V2-SHIP-11 | NOW | ACTIVE | PARTIAL | Isolated backup + local forward-safe migrations 0001..0007 verified; staging rollout pending | - |
| V2-SHIP-12 | NOW | VERIFIED | EXISTING | docs/spendivity/STATUS.md cleanly separates unit, PG18, Chrome, Expo Go, and blocked APK/iOS/live proofs | - |
| V2-SHIP-13 | NOW | ACTIVE | PARTIAL | npm run verify exit 0 (94 files, 0 TS, 180/180 Vitest + 2 conditional runs executed separately PASS); isolated PG18 exit 0; web build exit 0 | - |
| V2-SHIP-14 | NOW | VERIFIED | EXISTING | All 197 registered IDs reconciled (TODO 0 across NOW=193), 0 validation errors | - |
| QA21-01 | NOW | VERIFIED | EXISTING | scripts/web-shell.mjs caches /groups, /about, /group/* | - |
| QA21-02 | NOW | BLOCKED | PENDING | - | Requires live connected Supabase test backend & 2 clients (V2-SHIP-07) |
| QA21-03 | NOW | VERIFIED | EXISTING | app/group/[id].tsx disables/guards Share, Regenerate, Disable | - |
| QA21-04 | NOW | VERIFIED | EXISTING | Vivo V2061 real-device clipping found on app/group/[id].tsx bottom row (hit Chrome tab bar at y=2170), fixed usableH-465 min 44 max 62 + keyGap 5, rebuilt spendly-shell-22d46f2e5a982049 + 153/153 tests pass | - |
| QA21-05 | NOW | VERIFIED | EXISTING | normalizeJoinCode 6-char strict in types.ts, groups.tsx, 0007_groups_v2.sql | - |
| QA21-06 | NOW | VERIFIED | EXISTING | app/group/[id].tsx clears payerError & draft on Deposit/AC | - |
| QA21-07 | NOW | VERIFIED | EXISTING | bash scripts/database.sh exit 0 on isolated PostgreSQL 18 (0001..0007) | - |
| QA21-08 | NOW | ACTIVE | PARTIAL | Vivo V2061 Chrome E2E passed Welcome->Setup->Spend; automated Playwright scripts/smoke.py matrix pending | - |
| PERSON-01 | NOW | VERIFIED | EXISTING | Vivo V2061 Chrome Welcome->Setup->Offline->Cash Tk 3000 + OnboardingSetup.tsx | - |
| PERSON-02 | NOW | VERIFIED | EXISTING | src/domain/posting.test.ts 4/4 + practice-matrix.test.ts 23/23 calculator boundaries | - |
| PERSON-03 | NOW | VERIFIED | EXISTING | src/data/sqlite.test.ts 16/16 wallet lifecycle, archive, currency isolation | - |
| PERSON-04 | NOW | VERIFIED | EXISTING | src/domain/rev7.test.ts SP-TRF-01 4 vectors + HomeSheet.tsx Transfer fee UI | - |
| PERSON-05 | NOW | VERIFIED | EXISTING | calendar.test.ts 2/2 + periods.test.ts 2/2 + NextMoneyInCard.tsx SP-BUD-01 | - |
| PERSON-06 | NOW | VERIFIED | EXISTING | planning.test.ts 8/8 + rev7.test.ts SP-REM-01 single-fire threshold | - |
| PERSON-07 | NOW | VERIFIED | EXISTING | planning.test.ts 8/8 monthly/weekly anchor & occurrenceId dedup | - |
| PERSON-08 | NOW | VERIFIED | EXISTING | planning.test.ts 8/8 + sqlite.test.ts 16/16 lend/borrow partial repayment & rollback | - |
| PERSON-09 | NOW | VERIFIED | EXISTING | MoneyTools.tsx Templates + 3 Recents (SP-REC-01) + CategoryEditor | - |
| PERSON-10 | NOW | VERIFIED | EXISTING | sqlite.test.ts 16/16 + domain.test.ts 15/15 filter/move/search | - |
| PERSON-11 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go Dashboard screenshot + analytics.test.ts 4/4 | - |
| PERSON-12 | NOW | VERIFIED | EXISTING | export.test.ts 2/2 existing CSV safety preserved (new bulk CSV deferred SP-IMP-01) | - |
| PERSON-13 | NOW | VERIFIED | EXISTING | sqlite.test.ts 16/16 + upgrade.test.ts 1/1 + SPENDLY_SOAK 3-step recovery | - |
| PERSON-14 | NOW | VERIFIED | EXISTING | app/about.tsx Spendivity, Shoaib Bin Rashid, GitHub, Privacy, env-gated Buy Me a Tea | - |
| ACCOUNT-01 | NOW | BLOCKED | PENDING | - | Requires live non-production email/OTP test provider (V2-SHIP-07) |
| ACCOUNT-02 | NOW | BLOCKED | PENDING | - | Requires live Google/Apple OAuth test providers (V2-SHIP-07) |
| ACCOUNT-03 | NOW | VERIFIED | EXISTING | pinLock.test.ts 3/3 + pinStorage.test.ts 1/1 lockout backoff & persistence | - |
| ACCOUNT-04 | NOW | ACTIVE | PARTIAL | Biometric fallback wired in analytics.tsx; standalone APK hardware prompt pending V2-SHIP-06 | - |
| ACCOUNT-05 | NOW | VERIFIED | EXISTING | database.sh exit 0 RLS/anon/outsider + privacy eye on Home card | - |
| ACCOUNT-06 | NOW | BLOCKED | PENDING | - | Requires live connected test backend for cloud import proof (V2-SHIP-07) |
| ACCOUNT-07 | NOW | ACTIVE | PARTIAL | guestMerge.test.ts 6/6; live multi-client dependency recovery pending V2-SHIP-07 | - |
| ACCOUNT-08 | NOW | ACTIVE | PARTIAL | replication.test.ts 6/6; live conflict recovery pending V2-SHIP-07 | - |
| ACCOUNT-09 | NOW | VERIFIED | EXISTING | database.sh exit 0 delete_spendly_account preserves shared history via ON DELETE SET NULL | - |
| ACCOUNT-10 | NOW | VERIFIED | EXISTING | ProfileCard.tsx + 0007_groups_v2.sql handle uniqueness & discoverability | - |
| PRACTICE-01 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go Saint Martine Tour + Chrome Cox Tour one-tap payer chips | - |
| PRACTICE-02 | NOW | VERIFIED | EXISTING | SPENDLY_BENCH=1 10k SQLite p95 commit 2.59ms + practice-matrix.test.ts 100 members | - |
| PRACTICE-03 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go Personal vs Saint Martine Tour matching 5-row keypad | - |
| PRACTICE-04 | NOW | VERIFIED | EXISTING | app/group/[id].tsx QA21-06 clears payerError & full draft on AC/Deposit switch | - |
| PRACTICE-05 | NOW | VERIFIED | EXISTING | groups.test.ts 9/9 subset/exact/percent/weighted splits | - |
| PRACTICE-06 | NOW | VERIFIED | EXISTING | groups.test.ts FUND-01 vs MIX-01 fund vs personal pocket spend | - |
| PRACTICE-07 | NOW | VERIFIED | EXISTING | groups.test.ts multi-payer MIX-01 | - |
| PRACTICE-08 | NOW | VERIFIED | EXISTING | GROUP_TEMPLATES 8 distinct category sets + per-group customization | - |
| PRACTICE-09 | NOW | ACTIVE | PARTIAL | Live 2-client duplicate proposal pending V2-SHIP-07 | - |
| PRACTICE-10 | NOW | VERIFIED | EXISTING | database.sh exit 0 resolve_group_issue creator-only resolution | - |
| PRACTICE-11 | NOW | ACTIVE | PARTIAL | canCloseGroupCleanly tested; live archived race pending V2-SHIP-07 | - |
| PRACTICE-12 | NOW | VERIFIED | EXISTING | src/domain/practice-matrix.test.ts: Tk 1200 among 4, debtor pays 200 -> payer claim 900 -> 700, total stays 1200 | - |
| PRACTICE-13 | NOW | VERIFIED | EXISTING | groups.test.ts 100/3 exact rounding & reversal/correction preservation | - |
| PRACTICE-14 | NOW | ACTIVE | PARTIAL | Live 2-client participant slot link pending V2-SHIP-07 | - |
| PRACTICE-15 | NOW | VERIFIED | EXISTING | bash scripts/database.sh exit 0 (RLS/anon/outsider/member/manager boundaries verified on PG18) | - |
| PRACTICE-16 | NOW | ACTIVE | PARTIAL | manager_epoch column in 0007_groups_v2.sql; live handover race pending V2-SHIP-07 | - |
| PRACTICE-17 | NOW | VERIFIED | EXISTING | src/domain/practice-matrix.test.ts: 100-member group ledger exact zero-sum claims | - |
| PRACTICE-18 | NOW | VERIFIED | EXISTING | src/domain/practice-matrix.test.ts: all 8 distinct group templates registered | - |
| PRACTICE-19 | NOW | ACTIVE | PARTIAL | Offline local group creation verified on Vivo V2061; live publish pending V2-SHIP-07 | - |
| PRACTICE-20 | NOW | BLOCKED | PENDING | - | Requires live push provider + physical connected devices (V2-SHIP-07) |
| DESIGN-01 | NOW | VERIFIED | EXISTING | Vivo V2061 Expo Go (exp://127.0.0.1:8081): Personal, Groups list, Manager Group Entry, Dashboard, and Menu captured read-only; zero clipping across all 5 keypad rows on native Android 12 | - |
| DESIGN-02 | NOW | VERIFIED | EXISTING | src/theme/appearance.test.ts 3/3 default Signature Emerald + Classic Minimal | - |
| DESIGN-03 | NOW | VERIFIED | EXISTING | src/components/AppearancePicker.tsx (12 palettes x 5 launch styles, live preview, Reset to default, SQLite/IndexedDB KV via getSyncMeta/setSyncMeta) wired into app/(tabs)/analytics.tsx Settings; npm run verify exit 0 | - |
| DESIGN-04 | NOW | VERIFIED | EXISTING | src/theme/appearance.test.ts 6/6 (12x5x5=300 unique configs, defaults preserved) + AppearancePicker wired | - |
| DESIGN-05 | NOW | ACTIVE | PARTIAL | Vivo V2061 Expo Go Menu/Dashboard/Groups verified; recorded rapid-tap video pending standalone APK | - |
| DESIGN-06 | NOW | ACTIVE | PARTIAL | Accessibility labels & reducedMotion wired; TalkBack EN/BN device pass pending | - |
| DESIGN-07 | NOW | VERIFIED | EXISTING | src/domain/keypadTap.test.ts 5/5 + draftInput.test.ts 8/8 + HomeSheet keyboard safety | - |
| DESIGN-08 | NOW | ACTIVE | PARTIAL | Desktop 10k SQLite p95 commit 2.59ms measured; Android cold/warm 100-tap timing pending standalone APK | - |
| DESIGN-09 | NOW | VERIFIED | EXISTING | Persona review complete via Expo Go + Chrome Vivo V2061; 3 real defects caught & fixed | - |
| DESIGN-10 | NOW | BLOCKED | PENDING | - | Requires consenting human participants (5 first-time + 5 experienced) — never simulated |
| DESIGN-11 | NOW | VERIFIED | EXISTING | docs/spendivity/STATUS.md honest evidence review; zero unverified market/demand claims | - |
| OPS-01 | NOW | BLOCKED | PENDING | - | Requires isolated signed com.shoaib.spendly.preview APK via GitHub Actions / Android SDK (V2-SHIP-06) |
| OPS-02 | NOW | BLOCKED | PENDING | - | Requires live connected test Supabase backend & 2 devices (V2-SHIP-07) |
| OPS-03 | NOW | VERIFIED | EXISTING | npm run build:offline:web exit 0 (spendly-shell-98cc3d45227c2518, 60 files) + Vivo Chrome offline check | - |
| OPS-04 | NOW | BLOCKED | PENDING | - | Requires native iPhone/iPad Xcode & hardware run (V2-SHIP-08) |
| OPS-05 | NOW | VERIFIED | EXISTING | SPENDLY_SOAK 3-step offline SQLite process-kill/reopen test PASS (step 0=32ms, step 1=29ms, step 2=28ms) | - |
| OPS-06 | NOW | VERIFIED | EXISTING | database.sh exit 0 RLS/FK/anon + lint 109 files zero any/eval/script + secret scan clean | - |
| OPS-07 | NOW | ACTIVE | PARTIAL | Forward-safe migrations 0001..0007 + backup/rollback verified locally; staging rollout pending | - |
| OPS-08 | NOW | ACTIVE | PARTIAL | SPENDLY_SOAK 3-step recovery PASS + 10k SQLite stable rssMiB; 30-min device run pending APK | - |
| OPS-09 | NOW | VERIFIED | EXISTING | 197/197 registered IDs reconciled in docs/spendivity/events.jsonl (0 duplicate, 0 missing) | - |
| OPS-10 | NOW | VERIFIED | EXISTING | Final npm run verify exit 0 (109 lint, 0 TS, 224/224 Vitest passed) + tracker validate exit 0 | - |
| SP-ADJ-01 | NOW | VERIFIED | EXISTING | src/domain/rev7.test.ts adjustmentDelta no-op/increase/decrease | - |
| SP-TRF-01 | NOW | VERIFIED | EXISTING | src/domain/rev7.test.ts (all 4 Tk 1000+20 vectors) + src/components/HomeSheet.tsx optional Charge, Change fee wallet picker, live wallet delta preview, idempotent linked fee draftId; npm run verify exit 0 (153/153) | - |
| SP-BUD-01 | NOW | VERIFIED | EXISTING | src/components/NextMoneyInCard.tsx wired into app/(tabs)/analytics.tsx + rev7.test.ts (dedup, floor, shortfall, no div-by-0); npm run verify exit 0 (153/153) + spendly-shell-98cc3d45227c2518 | - |
| SP-LB-01 | NOW | VERIFIED | EXISTING | planning.test.ts 8/8 + sqlite.test.ts 18/18 Quick Lend/Borrow principal & rollback | - |
| SP-RFD-01 | NOW | VERIFIED | EXISTING | src/domain/types.ts INCOME_CATEGORIES includes Refund + rev7.test.ts isRefundTransaction; npm run verify exit 0 (153/153) | - |
| SP-WGT-01 | NOW | ACTIVE | PARTIAL | src/data/widgetBridge.test.mjs 3/3 PASSED; signed APK + Log native verification pending V2-SHIP-06 | - |
| SP-BRD-01 | NOW | ACTIVE | PARTIAL | app/about.tsx + src/components/OnboardingSetup.tsx display Spendivity/SPENDIVITY; technical IDs unchanged; APK upgrade test blocked on Android SDK/CI | - |
| SP-TPL-01 | NOW | VERIFIED | EXISTING | src/components/MoneyTools.tsx reuses existing PlanningSchema template store + 3 recents above list; npm run verify exit 0 | - |
| SP-REC-01 | NOW | VERIFIED | EXISTING | src/components/MoneyTools.tsx renders 3 newest eligible Personal entries above Quick Templates using selectRecentEligibleEntries() without auto-save; npm run verify exit 0 | - |
| SP-REM-01 | NOW | VERIFIED | EXISTING | src/domain/rev7.test.ts shouldFireGoalThreshold single fire | - |
| SP-HIST-TIME | NOW | VERIFIED | EXISTING | PQA-039 native QA row and detail Logged 10:52 PM; actual Dhaka 22:52:13–18, exact QA row cleanup; reports + home 20/20, tsc clean | Creation time only, not occurrence; schema unchanged, invalid/cross-day suppressed. |
