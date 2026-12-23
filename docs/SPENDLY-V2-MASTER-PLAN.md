**START-HERE.md**

# Spendly V2 · Implementation handoff

**Planning edition · 20 December 2026 · Asia/Dhaka**  
Product owner and developer · Shoaib Bin Rashid  
[Reviewed public source](https://github.com/Shoaib-Bin-Rashid/spendly/tree/c42dac4c9f8a963bcb8160df9acb75ecf3885f9f) · Expo app version 1.2.1 · commit `c42dac4`. Reconcile the actual checkout before editing. No running app, production database or phone was tested as part of this plan.

## সিদ্ধান্ত এক নজরে

- **Personal** খুললেই আগের calculator। আগে যেভাবে ৫০০ লিখে Spend দেওয়া যেত, সেভাবেই হবে। চারটি shortcut হবে **History · Dashboard · Groups · Menu**। Transfer key থাকবে।
- **Login** করলে ফোন আর account-এর হিসাব পাশাপাশি দেখাবে। একই নাম হলেও দুইটি Cash আলাদা হতে পারে। কোনটা আলাদা থাকবে, কোনটা মিলবে, কোনটা পরে রাখবে, তুমি বাছবে। Confirm-এর আগে চূড়ান্ত balance দেখাবে। অসম্পূর্ণ sync-কে ‘Done’ দেখাবে না।
- **Groups** চাপলে নিজের গ্রুপ, আমন্ত্রণ আর যেসব বিষয়ে উত্তর দরকার সেগুলো দেখা যাবে। গ্রুপে ঢুকলে আগে দেখাবে ‘আমি কত দিয়েছি’, ‘আমার ভাগ’, ‘পাব / দেব’ ও ‘তহবিলে আছে’। কারও জমা আর আসল খরচ আলাদা থাকবে।
- **Manager** হিসাব লিখবে। অন্যরা প্রস্তাব, প্রমাণ ও প্রশ্ন পাঠাতে পারবে। যিনি প্রশ্ন খুলেছেন তিনিই সমাধান হয়েছে বলে চিহ্নিত করতে পারবেন। প্রত্যেকটি পরিবর্তনের ইতিহাস থাকবে।
- **Menu** থেকে Wallets, Account & sync, Profile, Settings এবং About পাওয়া যাবে। Dashboard-এ নির্দিষ্ট wallet বা সব wallet দেখা যাবে। গ্রুপের খরচ নিজে থেকে ব্যক্তিগত বাজেট কমাবে না।

### ট্যুরের হিসাবের সবচেয়ে জরুরি পার্থক্য

রাকিব ৫০০, শোয়েব ১,০০০, রিফা ২০০, রাফি ০ আর জিয়াদ ২,০০০ টাকা দিলে প্রথমেই বোঝা দরকার টাকাটা কোথায় দেওয়া হয়েছে। দোকান বা হোটেলে সরাসরি দিলে **Expense**। সবাই ম্যানেজারের কাছে দিলে **Deposit**। দুই ক্ষেত্রেই মোট টাকা ৩,৭০০ হলেও ফল আলাদা।

| কী ঘটেছে | মোট খরচ | তহবিলে আছে | পাঁচজনের সমান ভাগে খরচ |
|---|---:|---:|---:|
| সবাই সরাসরি বিল দিয়েছে | ৩,৭০০ | ০ | ৭৪০ |
| সবাই শুধু জমা দিয়েছে | ০ | ৩,৭০০ | ০ |
| জমা থেকে ম্যানেজার ৩,০০০ খরচ করেছে | ৩,০০০ | ৭০০ | ৬০০ |

কেউ ৫০০ টাকা খরচের প্রস্তাব পাঠালে Manager অনুমোদন না দেওয়া পর্যন্ত মোট বদলাবে না। একই বিল আগে দেওয়া থাকলে Manager আগের entry-র সঙ্গে প্রস্তাবটি মিলিয়ে দিতে পারবে।

## Give this instruction to the implementation AI

> Work in the actual Spendly checkout. Use this handoff as the V2 specification. Read START-HERE and the tracker first, then read only the relevant sections and acceptance cases for each slice. Preserve the existing app and legacy status history. First take and restore-test a private baseline copy, reproduce guest/account switching, and design the additive sync and group contracts. Implement all phases through release-candidate verification in dependency order, including all templates and platform checks. Follow the explicit defaults. Run focused tests after each slice and cross-cutting regressions throughout. Update SPENDLY-V2-STATUS.md with actual evidence and next actions after every slice. Continue independent work on blockers. Never invent credentials, transactions, release evidence, contacts or approvals. Use local or isolated test environments. Do not publish, deploy to production, spend money, upload real user data or erase existing records. Keep updates short. Finish with evidence, remaining failures and per-platform readiness.

## How to use this packet

The Markdown master is the human-readable edition. The ZIP is the working edition. Choose one edition as the source for the AI. For the ZIP, extract into a private working folder. Copy the chapters once to `docs/spendly-v2/` and the tracker once to `docs/SPENDLY-V2-STATUS.md` if absent. Resume the existing tracker on every later run. Never replace `docs/SPENDLY-STATUS.md`. If using the master alone, split its sections at the file names below. The JSON data is reproduced in the master.

| File | Purpose |
|---|---|
| `01-PERSONAL.md` | Source map, login recovery, navigation, dashboard, menu and developer information |
| `02-GROUPS.md` | Screen behavior, permissions, onboarding, communication and lifecycle |
| `03-MONEY.md` | Split rules, shared funds, rounding, settlement, template rules and personal links |
| `04-ENGINEERING.md` | Contracts, local data, authorization, synchronization, migration, release and fallback |
| `05-ACCEPTANCE.md` | Reproduction steps, expected results, devices and evidence gates |
| `ledger-fixtures.json` | Synthetic acceptance vectors for the future implementation tests |
| `SPENDLY-V2-STATUS.md` | Stable checklist, evidence log and dependencies |

**Readiness rule.** A plan is a specification. Every V2 item starts TODO. A feature may ship separately behind a flag only when its own prerequisites, tests, privacy and rollback checks pass. A disabled or blocked requirement stays open in the full product tracker.

## Order of work

| Wave | Outcomes | Gate |
|---|---|---|
| 0 | Preserve the working source and synthetic upgrade data. Record current behavior. | Restored baseline boots in isolation. |
| 1 | Define contracts for both ledgers. Fix guest reconciliation and existing owner boundaries. | Two clients agree after a crash and a retry. |
| 2 | Ship the personal shell locally, consolidated dashboard, menu and identity. Start group domain tests. | Original calculator sequence and privacy still pass. |
| 3 | Complete local trips, dining and custom splitting. Add connected group roles, invitations, proposals, disputes and handover. | Manager and member devices, plus an outsider, pass every boundary test. |
| 4 | Complete fund returns, mess periods, household, club, project and construction reports, portability and optional personal links. | All templates close, reopen and reconcile. |
| 5 | Hardening, assistive technology, recovery, performance, release artifacts and rollback rehearsal. | Evidence matrix for every target. No publication implied. |

A backend outage can delay connected evidence. It should leave calculator, recovery design, local group math, mock UI, migrations and isolated tests able to progress. Keep sensitive proof outside the repo. Keep each pull request small enough to revert independently.

---

**01-PERSONAL.md**

# 01 · Personal experience and safe sign-in

## P1 · Current implementation and risks

The reported wallet switch is consistent with separate guest and account workspaces. The return of the guest balance after sign-out alone does not establish data loss. Preserve that privacy boundary. Add a deliberate bridge and clearly identify which workspace is on screen. Reproduce on the user's checkout with synthetic data before assigning a root cause.

| Reviewed source at c42dac4 | Finding and work to do |
|---|---|
| `src/store/SpendlyContext.tsx`, `app/auth/callback.tsx` | Owner is the authenticated ID or the guest partition. Auth changes reload that owner. Tie all asynchronous work, retries, onboarding, cached selections and callbacks to the current session generation. |
| `app/(tabs)/_layout.tsx`, `src/components/GuestMergeModal.tsx` | The automatic flow waits for sync and nonempty active wallets on both sides. A checked-user ref and a seen signature based on counts and one ID can suppress later reviews. Cancellation can mark a user checked. Make eligibility durable and data-sensitive. |
| `src/components/GuestImport.tsx`, `OnboardingSetup.tsx`, `app/(tabs)/analytics.tsx` | Onboarding and account entry points coexist. Route all to one coordinator with automatic, manual and recovery entry points. |
| `src/domain/guestMerge.ts` | Same-name candidates, weak duplicate hints and skipped openings or collapsed transfers need explicit treatment. A new adjustment ID in a recomputed preview can defeat retries. |
| `src/domain/effects.ts` | Existing special categories recognize directional adjustments. Audit generic “Balance adjustment” rows before classifying. New corrections must not increase reported earnings or spending. |
| `src/data/commit.ts`, `sqlite.ts`, `sqlite.web.ts` in the same directory | Device import receipts and mapped copies are useful. Modal passes an empty bundle list. Audit every dependent record. Verify SQLite and IndexedDB transaction parity and legacy web migration. |
| `src/data/sync.ts`, `src/store/SyncConflictReview.tsx` | Per-row push and owner conflict handling cannot by themselves prove a whole import has committed. Distinguish local application, remote acknowledgement and verified pull. |
| `app/(tabs)/index.tsx`, `src/components/HomeSheet.tsx`, `GlobalDashboard.tsx`, `DesktopShell.tsx` | Migrate shortcuts, desktop navigation and duplicate report surfaces together. Preserve compatibility with old links. |
| `supabase/migrations/0001…0006`, `scripts/database.sh` | Reviewed migration set ends at 0006. The isolated DB script explicitly loads selected migrations. Ensure it covers 0006 and every new migration, including upgrade fixtures. |

## P2 · One sign-in and recovery flow

**A. Secure the source.** When signing in from a guest session, record a durable local handoff intent with the guest workspace ID, initiated session nonce and source revision. Restore it after provider redirects or process death. Existing authenticated A → B is never a guest import. Unlock first. Never show a prior account's balances or a shared device's guest details to a new login automatically. Ask “Do you want to bring the offline wallets on this device into this account?” Show the masked destination identity. Require local unlock or explicit device-owner confirmation to inspect the guest workspace. Offer “This is a shared phone” to keep it separate. A declined or cancelled login restores the previous screen, expression and wallet.

**B. Establish reliable inputs.** Read a coherent local snapshot with active and archived wallets, periods, deleted records, pending edits, attachments and plan dependencies. Pull the authenticated account through its final page for a known server revision. Reconcile any previously queued account edits first. If unavailable, show “Account data unavailable · Retry / Continue offline”. Unknown is never empty. Onboarding cannot create a placeholder Cash wallet while this review is pending.

| Device | Account | First safe action |
|---|---|---|
| Empty | Empty, confirmed | Quick wallet setup. Ask name, currency, opening balance and inclusive duration. |
| Empty | Populated | Open the last valid account wallet. Recover archived-only accounts explicitly. |
| Populated | Empty, confirmed | Offer “Add my offline wallets” with review, select all eligible by default. Also allow setup separately or later. |
| Populated | Populated | Show both sets and a review. Keep separate by default. No writes yet. |
| Already imported | Same source version | Show account normally with a receipt in Account & sync. No repeated prompt. |
| New or edited guest data after a prior import | Same account | Offer only new, changed, deleted or unresolved items, including same-count edits. |
| Any | Offline, incomplete pull, stale token or conflict | Keep data safe, surface Retry, pending status and workspace choice. No inferred replacements. |

**C. Let the owner choose.** One screen lists “On this phone” and “In your account”. Show wallet name, ID suffix for collisions, currency, opening, current balance, count, last change, period and archived state. Let users expand row details. Provide three top actions.

1. **Review & combine** opens per-wallet choices. “Add separately” keeps both, with an editable unique display name. “Combine with…” opens an explicit target list restricted to the same currency. “Leave on this device” skips the wallet and leaves a recovery path.
2. **Use account only** leaves guest data separate. Save that choice for this destination and source version. Manual review always remains in Menu → Account & sync.
3. **Keep using this device** returns to the offline workspace after an explicit explanation of sign-out. To keep only selected device wallets visible *inside the account*, use Review, add the device wallets and optionally archive selected existing account wallets after preview. Never replace a whole account via sign-out.

Cloud rows default to Keep. Optional Archive preserves history and requires an alternative active wallet, a count summary and separate confirmation. Skipped guest wallets are never uploaded. An archived source keeps its archived state unless explicitly restored. Invalid mappings block only their connected dependency set.

**D. Preview what will actually happen.** Each wallet preview shows before → after, chosen opening, imported income, expenses, transfers, adjustments, archived rows, excluded duplicates, warnings, final balance and daily budget. Show the future selected wallet. Allow Back without losing selections. Confirm with a concrete summary such as “Add 1 wallet and 8 entries to s•••@example.org”. Recheck the authenticated ID and source and target revisions at confirmation.

### Reconciliation rules

| Collision | Required behavior |
|---|---|
| Two “Cash” wallets | Name, case, currency and device hints are suggestions only. Never infer ownership or auto-combine. Show every valid target. No cross-currency merging or silent FX. |
| Openings | Identify actual opening records, including zero. If one exists retain it once. If neither exists use zero. If both exist choose account, device or explicitly add both with a double-count warning. Support an entered target current balance after other choices. Show the resulting directional adjustment and require confirmation. |
| Different budget periods or zones | Prefer target settings with an explicit choice. Keep source historical dates and offsets. Flag overlaps, expired periods and incompatible plans. Save historical periods separately, with exactly one active period. |
| Two expenses with the same day and amount | Show both with notes, times, category, payee and source. Default to keep both unless identical provenance and revision prove replay. “Already counted” records a pairing, never deletes the original. |
| Known previous import | Same source identity and revision is a no-op. For changed content use base, source and target. Take a one-sided change only with preview. Concurrent changes or deletion versus edit require a choice and preserve the prior revision. |
| Transfers | Resolve both endpoints together. If one is skipped, offer include its wallet, choose another valid destination, or defer both sides. If both map to one wallet, show a zero-net historical transfer note with explicit acknowledgement or revise the mapping. No self-transfer or missing leg. |
| Plans and categories | Map all references for debts, repayment principal, recurring rules and occurrences, goals, templates and custom categories. Show collisions and source-local-only items. Preserve reserved semantics. Confirm new reminder schedules once per device. Unsupported items are visibly deferred with export and recovery. |
| Previously imported legacy data | Preserve legacy mappings, receipts and tombstones. Do not trust “seen” as proof of import. Offer a review of uncertain matches without blind replay. Explicitly inventory generic legacy adjustments and migrate only those with verifiable provenance. |

**Worked example in Tk.** Account Cash opened at 5,000 and spent 300, leaving 4,700. Phone Cash opened at 5,000 and spent 200, leaving 4,800. If both describe the same opening and both expenses are real, combine once to **4,500**. Two independent wallets kept separately total **9,500**. If the device opening actually represents the account's *current* 4,700, keep the account opening and import only the 200. A user-set current balance of 4,550 on the combined history requires a +50 adjustment. Gross expenses remain 500.

**Example confirmation screen.** No source is deleted from this screen.

| On this phone | In the account | Selected action | Result |
|---|---|---|---|
| Cash · Tk 4,800 | Cash · Tk 4,700 | Same opening, merge unique purchases | Cash · Tk 4,500 |
| Travel · Tk 900 | No match | Add separately | Travel · Tk 900 |
| Pocket · Tk 150 | No match | Leave on this device | Offline only · Tk 150 |

The account preview is Tk 5,400 across two active wallets assuming no other account wallets or linked transfers. The user can pick Cash as the active wallet and see the skipped Pocket wallet after signing out. A visible warning replaces Confirm if any transfer or dependency is unresolved.

**E. Apply and recover.** Use the durable protocol in E2. Show separate states “Saved on device”, “Waiting for sync”, “Needs review” and “Verified on account”. Do not claim success just because a sync method returned. Persist a receipt showing included, skipped and deferred counts plus per-wallet totals. After verified import, retire only consumed guest versions into a protected recovery snapshot bound to that account. A normal logout opens the remaining guest workspace or a fresh offline setup. It must not reveal the imported copy or return an apparently stale twin. Keep a visible “Recover previous device data” action behind the correct identity and unlock. Keep skipped guest data available with appropriate device protection. Newly entered guest expenses stay independent until explicitly reconciled.

**Undo.** Cancel before confirmation has no financial effect. Before remote commitment, cancel staged work only after confirming the server's state. After commitment prepare a compensating preview that reverses only the import's net effects. Require review when a wallet or imported row has been edited, linked, moved or deleted since. Never restore a whole older cloud snapshot over newer purchases. Show recovery expiry and export options. Proposed default for the private import checkpoint is 30 days after verification, subject to the user's retention settings. Never expire the only copy of unverified or unresolved data.

## P3 · Personal Home and navigation

Retain the current visual hierarchy. Use the supplied screen as the primary portrait regression case.

| Location | Behavior |
|---|---|
| Wallet card | Swipe or tap to select. Show name, privacy eye, balance, period end, inclusive days left, Spent today and Daily budget. Long wallet names truncate accessibly. Wallet picker ends with Manage wallets. No writable Total pseudo-wallet. |
| Calculator area | Right-aligned expression then live answer. Reserve stable vertical space for projected balance and projected daily budget. Hide monetary values consistently in privacy mode. Invalid expressions cannot post. |
| Optional expense chips | Food, Transport, Shopping, Bills, More. More opens categories and search. Optional selection never blocks posting. An expense category cannot leak into an income entry. |
| Shortcuts above keypad | **History · Dashboard · Groups · Menu**. Use clock, chart, people and menu icons with labels. Singular Dashboard is the recommendation because there is one report screen. Groups opens a destination without changing the Personal posting target. |
| Keypad | AC, backspace, Transfer, ÷. Rows 7 8 9 ×, 4 5 6 −, 1 2 3 +. Bottom Income, 0, decimal, Spend. Keep calculator position, one-tap posting, quick receipt, Edit and Undo. |
| History | Start in selected wallet. Search and group by day. Filter date, direction, category and wallet. Edit notes, category, date, wallet or amount with reversal and linked-record safeguards. Retain repeat, bulk actions, delete and recovery. |
| Navigation return | Cold launch returns to Personal after lock/onboarding. Explicit deep links check identity and membership. Back from group detail returns to list. A pinned Personal action from group screens returns directly to the original wallet, draft and category. Preserve drafts per owner and group, clear posted drafts and protect them on lock. |

**Movement.** Open Menu as an anchored bottom sheet. Push Settings, About and Account within the same navigation stack. Keep the source visible until the destination is ready. Avoid dismiss → Home → push. Use a brief pressed state, 180–240 ms transitions as initial design targets, no artificial posting delay and a reduced-motion path. Disable duplicate navigation while a transition is in flight. On small devices reserve bottom system insets. Use targets at least 48 dp, semantic labels, screen reader focus return, scalable text, light and dark themes. At large text allow reachable scrolling instead of clipping controls.

## P4 · One dashboard

Open in the calculator's selected wallet. The header has a scope picker **Cash ▾ / All wallets / another wallet**, range picker **Current period / Today / 7 days / Month / Custom**, and privacy control. Changing the scope never changes the calculator target. An all-wallet selection uses explicit date boundaries in the reporting zone. Label the period. Do not imply that every wallet has the same budget cycle.

1. Show current balance by currency and, for the chosen range, net income minus consumption, income, spending and previous-period comparison. Separate “now” from “during the period”. Show no percentage trend when prior value is zero.
2. Show balance trend, daily spend, category breakdown, largest entries and optional budget pace. Tap a number or segment to drill into the exact History filter and return with filters intact. Expose a text summary for each chart.
3. In single-wallet scope include daily budget, days remaining and upcoming commitments. Show posted movements separately for transfers, principal, opening balances and adjustments. Never count these as ordinary income or expense.
4. All wallets shows balances and activity by currency. Internal transfers net to zero within a complete scope. Account for a transfer to an excluded wallet in scoped cash flow. Exclude archived balances from active totals by default and label this. Include archived historical spending in all-wallet period reports with an explicit filter. Do not add BDT and USD together. No combined daily figure across differing periods.
5. Personal summaries exclude shared ledgers. Only an explicit, traceable personal link can affect Personal. Define empty, negative, expired, partially synced and offline states. Negative remaining money displays a shortfall with zero available daily spending. Expired shows Renew with no divide-by-zero.

## P5 · Menu, profile, support

| Menu order | Contents |
|---|---|
| Profile header | Avatar or initials, display name, @username, masked account hint and sync status. Guest sees “Offline on this phone” and Sign in. Tap opens Profile. |
| Money | Wallets first, then Lend & Borrow, Goals, Recurring payments and Templates. Transfer stays on the keypad. Preserve the old Transfers route for history and deep links. |
| Organize | Categories, import/export, private backup and restore. Include preview, selected scope and last successful backup. |
| Account & sync | Providers, pending changes, last verified sync, Sync now, Resolve conflicts, Review offline wallets, import receipts, recovery, sessions, sign out and separate account deletion. |
| Preferences | Appearance, English/Bangla, number format, privacy, app lock and fallback, sounds/haptics, reduced motion, notification permissions, personal reminders and group notification defaults. |
| Help & About | Using Spendly, report a problem, privacy policy, terms, version/build, release notes, licenses, developer and optional Buy Me a Tea. |

Do not maintain duplicate financial dashboards or duplicate Groups lists in Menu. Keep old Insights / Financial Dashboard routes as redirects to the unified view with equivalent filters. Preserve non-report settings currently inside analytics. Match the desktop sidebar and mobile routes.

**Profile.** Use auth UUID for ownership. Allow a display name, unique handle, photo with crop/replace/remove, optional short bio and preferred language. An email address comes from the verified provider and stays private. Use provider re-verification for changes. A user may sync personal wallets without claiming a handle. Ask for a handle when using connected discovery. Allow opt-out from lookup, plus block and unblock. Settings show what group members can see. Never display an email, phone, wallet or PIN in a group profile. Logged-out initials use local data only.

**About copy proposed for approval.** “Spendly helps you record money as quickly as you use a calculator. Built by Shoaib Bin Rashid for everyday spending and shared expenses.” Show a developer photo only if supplied separately. [Developer GitHub](https://github.com/Shoaib-Bin-Rashid) is a candidate public contact derived from the supplied repository. Verify it before release. Configure a public support email or contact page separately from the user's personal profile. Do not guess private details.

**Buy Me a Tea.** Place one optional action under About → Support Spendly with “Enjoying Spendly? You can support its development.” Configure by platform and distribution channel. Use a permitted store flow or approved external destination only after policy, recipient and return-path checks. Never bundle it with group settlement, unlock features or create a wallet transaction. A cancelled action returns to About. Hide unconfigured actions in production and keep their release tasks open. No dead buttons. Ask for missing production values only in the final configuration report.

---

**02-GROUPS.md**

# 02 · Groups product specification

## G1 · The first minute

The third shortcut opens **Groups** in one tap. No global “group mode” changes the meaning of the Personal Spend button. Keep the Personal draft alive. The Groups header always shows a direct **‹ Personal** control. Inside a modal, Back first closes the modal. Offer Save draft if needed.

| Screen | First visible information | Primary action |
|---|---|---|
| Groups home | Personal return, title, inbox count, active cards, pending invites, pinned groups, search and Archived filter | New group. Secondary Join by invite and Friends. |
| First use | “Track a trip, a meal or shared bills.” Explain local versus shared in one sentence. | Create on this phone or accept an invite. No login for local calculation. |
| Create | Template, group name, currency, participants. Default creator, current currency and time zone. | Create locally or Share with members after authentication. |
| Group card | Name, template, role, currency, “You owe / You get / Settled”, attention count and last verified status | Tap opens Overview. Long press offers Pin or Mute, with an accessible menu alternative. |
| Group Overview | Group name, role badge and sync state. My balance first. Then total cost, average, members, fund balance and optional budget. | Manager sees Add expense. Member sees Suggest expense. Follow with Add deposit or Report payment, depending on role. |
| Activity | Chronological entries with payer, amount, type, date, entered-by identity, attachment, status and open issue indicator | Filter by person, category, period, pending or disputed. Tap the row to inspect. |
| Balances | Each member's payments, deposits, share, amounts returned, settlements and remaining claim. Fund shown separately. | View breakdown or Settle up. Show the next suggested payment and why. |
| Members | Manager first, then linked accounts, manual participants and invitations in separate sections | Manager can invite, link or hand over. Others see permitted profiles and can raise an issue. |
| Group menu | Requests, Issues, Announcements, Reports, template-specific tools, group settings, exports, audit history, archive/leave | Badge counts show outstanding actions. Only eligible actions are enabled. |

**Inside a group**, use Overview, Activity, Balances and Members as four destinations with a header overflow menu. Keep the Personal return affordance visible. Surface pending approvals and disputes as compact rows on Overview linking directly to their detail screens. Put the inbox at Groups home and in group overflow. Do not add another permanent navigation row to the calculator.

**Example card** for a signed-in Shoaib on the Saint Martin trip after fixture TRIP-01.

| Visible text | Value |
|---|---|
| Saint Martin · Manager · 5 people | Up to date |
| You get back | Tk 260 |
| You paid · Your share | Tk 1,000 · Tk 740 |
| Total expenses · Average per person | Tk 3,700 · Tk 740 |
| Shared fund | Tk 0 |
| Next | View settlement plan |

Show “Your share” from actual allocations. Average is a reference and may differ. A manager who only keeps books can deselect “Include me in expenses”. A nonparticipant manager has no artificial share or claim.

## G2 · Creation and collaboration

1. **Choose a use case.** Trip, Dining, Mess, Household, Event/club, Project, Construction or Custom. One ledger powers every template. Show a one-line description. Ask only for necessary fields. Date range, spending limit, icon, color, default split and receipt threshold live under optional settings.
2. **Add people.** The manager can add names without accounts, pick accepted friends, search exact usernames, or create an invitation link/QR. A local group initially supports only manual participants. Decide who shares costs. Require two participating people for a shared equal split. A recorded individual line in an existing group may have a single beneficiary. A solo group may be saved as a draft.
3. **Decide where records live.** “On this phone” works offline with an obvious “Only you can see this” label. “Shared” requires login and a connected service. Display who can see the ledger and what is shared before invitations are sent.
4. **Create.** The creator becomes the only manager. Immediately land in Overview with Add expense and Add deposit. Offer a short empty-state example without inserting demo money.
5. **Upgrade a local group.** Show a summary of people, entries and files. Require device-owner consent and authenticated ownership. Upload a staged snapshot once with old-to-new mapping and an import receipt. Verify totals and history before switching the local card to Shared. Preserve a protected rollback copy. No duplicate local and shared cards or automatic personal wallet import. Send invites only after successful verification.

**Identity model.** Each group participant has a stable participant ID independent of an optional account UUID. A manual name is a ledger participant with no login rights. A pending invitation has no read access or allocation unless it targets an already-existing manual participant. Invitations to an existing slot can link that exact slot on acceptance. For a generic join link, require explicit manager approval and slot selection if identity is ambiguous. Preview “Link Rafi · 12 entries · owes Tk 740” before either party accepts an identity claim. Never merge solely by name, username or contact address.

| Event | Behavior and guard |
|---|---|
| Friend request | Search by exact normalized handle with opt-in discoverability and limits. Accept, decline, cancel, remove, mute, block and report. Reciprocal requests resolve to a single friendship. Friendship grants no group access. |
| Invite | A targeted friend invite requires acceptance by the target account. A generic link requests to join. Use opaque, expiring, revocable single-use tokens by default, with a suggested 7-day lifetime. Do not include balances or names in URLs. Preserve the intended destination through sign-in. |
| Accept twice | Idempotent membership. Accepting on two phones cannot produce two seats. An account already linked to another slot opens review. Never silently move history. |
| Link guest later | Manager proposes a specific slot. Invitee confirms the identity. Link the existing ID without rewriting past shares or changing totals. A disputed link requires review, notification and an audited correction. |
| Join mid-trip | Default participation starts from the effective join event. Past expense splits stay frozen. Show the history visibility policy before acceptance. Default members can read the group's whole shared ledger, including earlier entries. |
| Remove member | Revocation immediately ends online access. Freeze the participant name or a privacy-safe alias in historical entries. Outstanding balances and issues remain visible to authorized parties. Normal departure includes settlement or an acknowledged handoff of unresolved obligations. Never trap a user in a group. |
| Unfriend or block | Stop discovery, direct invitations and nonessential contact. Shared obligations and history remain. Give safe mute, moderation, export and leave paths. |

## G3 · Permissions and succession

Enforce these rules both in the UI and on the server. An expense payer and the person entering it can be different. A manager can record that Rakib paid while the manager is Shoaib.

| Action | Manager | Linked member | Manual participant / invited outsider |
|---|---|---|---|
| See shared entries and balances | Yes | Yes while authorized | No direct access |
| Create, correct, reverse or post financial entries | Yes | Never | Never |
| Suggest expense, deposit, settlement or missing item | May post directly | Proposal only | Tell manager offline |
| Approve or reject a proposal | Yes | No | No |
| Raise or comment on an issue | Yes | Yes | No direct access |
| Resolve an issue | Only as its creator | Only as its creator | No |
| Confirm own receipt or challenge a settlement | Yes | Yes, no ledger mutation | Manager records manual evidence |
| Invite, manage members, change settings, close or reopen | Yes | No | No |
| Accept manager responsibility | Current manager offers | Eligible linked member accepts | No |
| Export | Whole shared ledger, with privacy filters | Personal statement and group summary | Manager shares a previewed statement explicitly |
| Access personal wallets, private drafts or other groups | Own only | Own only | None |

**Handover.** Require a fully linked active member and current manager reauthentication. Show open requests, fund custody, disputes and offline pending work. Block normal transfer until acknowledged financial writes are reconciled. Send an expiring offer. The current manager stays in charge until acceptance. A single server transaction verifies offer, role version, group revision and recipient membership, changes the manager pointer, increments the manager epoch, emits an audit event and demotes the former manager. Reject or expire leaves authority unchanged. Revoke stale offline privileges immediately on reconnect. Rejected old drafts can become suggestions by explicit consent. Changing manager never transfers cash by itself. Track actual fund custody handoff separately with zero cost.

**Unavailable manager.** Offer a nominated backup contact with no current posting rights. Recovery requires a verified exceptional process with notice, a waiting period, independent approval by the remaining eligible accounts and a dispute hold. Proposed product default is a 7-day notice and unanimous approval of active linked non-manager members, with at least two independent approvers and support verification. Without a valid process or sufficient evidence, keep the group read-only with export and support. Do not grant authority on inactivity alone. Sole local groups can restore from a verified backup. Account deletion must not cascade away other people's financial history. Support verified deletion, pseudonymization and a frozen recovery state when handover is impossible.

## G4 · Fast entry and member requests

**Manager entry.** Tap Add expense. The group name stays visible above a familiar calculator. Amount is focused. Defaults show “Paid by me” for a participating manager and “Split equally · 5 people”. A nonparticipating manager must pick a payer. Tap the payer to select another person, shared fund or multiple sources. Tap Split to change beneficiaries, method or amounts. Optional fields include title, category, date, note, receipt, location text and template-specific tags. A sticky action reads “Save expense · Tk 500”. Display a short summary and remaining unallocated amount before saving. A paid-by default from a previous group must never carry over.

- Selecting **Deposit** asks who added money, the amount and payment method. It increases fund cash and contributor credit. It is excluded from expenses.
- Selecting **Settle** opens named sender and recipient, recommended amount, remaining balance, date and method. Show “Record a payment already made”. No payment is initiated.
- **Multiple payers** validates that all contributions add to the bill. Payers need not be beneficiaries. A fund line cannot exceed actual available cash.
- An offline local group can post immediately. A shared-group manager can save queued drafts, clearly separate provisional totals and see rejection or confirmation after sync. Connected members can queue proposals. No offline client finalizes a role change, invitation, issue resolution or group closure.
- On success show a receipt with View, Correct and Reverse. Preserve failed drafts and selected splits. A repeated tap reuses the same command ID. A deliberate second identical meal gets a fresh ID, with a nonblocking similarity hint.

**Member proposal.** Select type → amount and explanation → optional photo → Submit. Stay at Pending. The manager opens the proposed values and preview. Approve once, Request changes or Reject with reason. Proposed edits create a new version. If approved values differ, disclose the change before submission and notify the proposer. A member can withdraw only before approval. Approval atomically creates one canonical ledger entry and links the proposal. A duplicate manual entry can be linked to the proposal instead of posting again. Two managers' devices racing on the same proposal must obtain the same result or a stale-version error. Proposals never inflate totals.

## G5 · Communication and accountability

Use a group activity feed and contextual threads. Put questions beside the disputed money. A general chat service is unnecessary for the first release.

1. **Raise issue** from an entry, settlement, member calculation, invite mapping or missing expense. Capture title, reason, optional expected amount and photo. Snapshot the exact disputed version and link the current one. Assign a visible case number. Show related open threads before creating another. A similar issue is a suggestion, never an automatic discard.
2. **Discuss.** Manager and authorized members see replies, timestamps, edited markers, visible corrective actions and optional mentions. Pin important announcements. Store read state and unread counts. Restrict receipt access to the group. Hide sensitive information from lock-screen previews by default.
3. **Correct.** Manager can explain or post a linked correction. The original remains visible with its old and new amounts. “Awaiting creator review” is still open. Disputed posted amounts remain in the official totals, marked disputed. Show a separate what-if view only if clearly labeled.
4. **Resolve.** Only the authenticated original issue creator can mark Resolved. They may reopen with a reason. A manager reply, correction, removal, deadline or mute cannot close another person's issue. Record every transition and notify participants. If the creator loses access, preserve an unresolved flag. Allow a frozen archive with unresolved items and a clearly labeled export, never a clean settlement. Reinstatement connects to the same identity where possible.
5. **Notify.** In-app inbox is authoritative. Invite, proposal, approval, rejection, issue reply, resolution, settlement verification, manager change and close/reopen events link to the exact screen. Send optional device push or local reminders only with consent. Deduplicate on event, recipient and channel. Respect per-group mute, quiet hours and time zone. Refresh permissions on open. Support moderation, abuse reporting, blocking and redaction of inappropriate content with a visible audit marker.

### Notification routing

| Trigger | Recipient and deep link | Safe default |
|---|---|---|
| Friend or group invitation | Target → accept or decline preview | No amounts or shared ledger access |
| Expense suggested or proof supplied | Manager → proposal or receipt | One actionable item per request version |
| Approved, linked or rejected | Proposer → official entry or reason | Show who took the action and any difference |
| Expense corrected or reversed | Affected participants → before and after | Mention revised responsibility inside the unlocked app |
| Issue opened, discussed or awaiting review | Manager, author and subscribed participants → thread | Batch nearby replies and suppress self-alerts |
| Handover or removal | Affected accounts → role notice | Clear old cached rights and avoid invalid links |
| Review, settlement or reopen | Relevant members → statement revision | Require fresh membership and server revision |

## G6 · Close a trip or period

| State | Allowed actions | Transition requirement |
|---|---|---|
| Active | Entries, changes, discussions, proposals | Manager starts Review with server-side revision check. |
| Review | Check missing items, funding, unconfirmed payments, membership and disputes | Stop new routine charges. Return to Active for changes. Distribute a statement to each participant. |
| Settling | Record confirmed settlement, reimbursements and fund returns only. Issues remain available. | Use the current balance version. Invalidate stale suggestions after any new posting. |
| Settled | Read-only statement, exports and receipt review | All claims zero to the minor unit, fund and sponsorship reconciled, no unresolved issues, unknown writes, open proposals or pending settlement confirmations. |
| Archived | Read-only history and reports | Manager can archive a settled group. Also allow a visibly separate “Archived · unresolved” path for abandoned work. Never clear balances to force closure. |
| Reopened | A new version points back to the earlier statement | Reauthenticate manager, require reason, notify members, preserve old statement and recorded payments, recalculate only outstanding differences. |

Opening a valid issue after settlement marks the statement under review and blocks a clean new close. Keep a prior statement immutable. Quotes for a settlement are suggestions and have no ledger effect. Outstanding offline commands received after closing return to their author for review. A pending payment awaiting confirmation can be reported as disputed. A clean close must be rechecked in the same transaction as finalization.

---

**03-MONEY.md**

# 03 · Shared money, templates and settlement

## M1 · Define what each number means

Store integer minor units. For BDT, Tk 1 equals 100 poisha. Use exact rational intermediate values for weights and the calculator. Round only when finalizing a monetary result under the existing specified calculator rule. Bound integer conversion at the UI and database boundary. Serialize large integers as decimal strings if the transport cannot represent them safely. Use one frozen currency and precision per group after its first posting. A foreign receipt can store its original amount and a manually confirmed converted amount with rate, date and source. Only the confirmed group currency participates in balances.

**Expense total** is all posted consumption less valid merchant refunds and reversals. **Average** is gross net expense divided by the displayed participant count for that period. Label the denominator. Include participants who paid zero, exclude observers, unaccepted accounts and nonparticipating managers. If nobody participated show an empty state. For changing membership disclose the period's participant set. **My share** is the sum of actual frozen allocations. **Shared fund** is cash held for the group. **Budget left** is a spending limit less expenses. These figures can differ substantially.

For each member i, maintain these signed totals. A reversal has exactly the opposite effects of the original entry.

| Symbol | Meaning |
|---|---|
| Dᵢ | Deposits into the fund, including a debtor paying the group fund |
| Pᵢ | Own money spent on posted group purchases, net of merchant refunds returned to that payer |
| Sᵢ | Allocated gross share of posted costs, less reversed shares |
| Tᵢ | Peer settlements sent minus peer settlements received |
| Rᵢ | Money returned or reimbursed from the fund to the person |
| Aᵢ | Approved external sponsorship allocated against that person's cost |
| E | Net external contributions received into the fund |
| F | Net purchases paid by the shared fund, after refunds to the fund |

- **Person's remaining claim** = Dᵢ + Pᵢ + Tᵢ − Rᵢ − Sᵢ + Aᵢ. Positive means **Gets back**, negative means **Owes**, zero means **Settled**.
- **Fund cash** = ΣD + E − F − ΣR. Fund cash must stay nonnegative. Insufficient cash prompts a separate deposit or a mixed payer.
- **Expense total** = F + ΣP = ΣS. All linked peer payments have ΣT = 0.
- **Unallocated sponsor money** = E − ΣA. Require 0 ≤ Aᵢ ≤ eligible remaining gross share, ΣA ≤ E. Restrict sponsor returns to unallocated funds. Reverse or rebalance affected allocations on a merchant refund.
- **Control test after every change** — Σclaims + unallocated sponsor money equals fund cash. A group without a cash fund or sponsorship must have Σclaims = 0. Keep reserved cash for unallocated sponsor returns or finish subsidy allocation before settlements.

## M2 · Posting behavior

| Command | Financial effect | Safety rule |
|---|---|---|
| Pocket purchase | Increase payer P and beneficiaries' S | Payer and beneficiaries can be different. |
| Fund purchase | Increase F and S | Check available fund cash under lock. |
| Mixed purchase | Split sources between F and multiple P values. Apply S once. | Source sum and allocation sum each equal the bill. |
| Deposit or top-up | Increase D and cash | Never count as a purchase or personal income. |
| Reimburse / return unused deposit | Increase R, reduce cash and person's credit | Cap by available cash and positive claim. Link the reason. |
| Peer payment | Increase T for sender and decrease T for recipient | Cap by sender debt and recipient credit at commit. Never count as a purchase. |
| Sponsor support | Receive E then allocate A under disclosed rules | No invented member or automatic profit classification. Return unused funds or document carry-forward. |
| Merchant refund | Reverse original F or P and S partially or fully | Reference original bill, cap by net outstanding, apportion by eligible original shares, record actual refund destination. If redirected, add a linked custody transfer with zero expense. |
| Correction / cancellation | Add linked reversal and replacement in one transaction | Require expected revision and reason. Never erase a posted entry or automatically erase a real settlement. |
| Fund custodian change | Record old and new holder and evidence | Total cash and shares remain unchanged. Spendly only records money movements. |

**Settlement confirmation.** A member can report “I paid” and another can confirm receipt. Neither action posts money. A manager records a settlement only for a real transfer after confirmation. If the manager starts the workflow, save pending and collect confirmation first. For an unlinked recipient record the manager's explicit manual verification, method and reference or note. When a linked recipient disputes payment, freeze that proposal and open a case. A member confirming receipt does not create an entry by itself. Reversal requires an audit reason and recalculates both balances.

## M3 · Split rules

Freeze beneficiary IDs, weights, monetary allocations, source payers, effective date, zone, split rule version and tie-break order on each posting. A later membership change must not recompute old expenses.

| Method | Rule |
|---|---|
| Equal or subset | Default all active cost participants. Choose only riders for a taxi. Excluded people have zero allocation. |
| Exact | Positive or zero member amounts must sum exactly to the bill. Show the remainder while entering. |
| Percentage | Store fixed precision, e.g. 10,000 basis points. Require exactly 100%. |
| Shares / nights / days | Use nonnegative integer or scaled weights. Reject an all-zero denominator. Support children, guests, rooms and unequal stays. |
| Itemized dining | Assign items to one or more diners. Split discount, service, tax and tip once using selected proportional or equal rules. Ensure item total plus extras equals the confirmed invoice. |
| Meal units | Use scaled units including half meals and guest meals assigned to a host. Compute eligible period cost times individual units divided by total units. Round final member allocations only. |
| Project ratio | Version the agreed ratio. Apply from an effective date. Contributions and cost responsibility are distinct. No automatic profit or ownership inference. |

**Remainder policy.** Allocate floor shares in minor units, distribute leftover units by highest fractional remainder, then by the frozen participant order recorded on that expense. Record the exact recipients of extra units. For Tk 100 divided by three the result is 33.34, 33.33 and 33.33. Reversals reuse original allocations. A full series of partial refunds must exactly restore the original split, with the last one consuming the outstanding remainder. Reject empty selections, invalid decimal precision, overflow, duplicated member lines and inconsistent sums before saving.

## M4 · Settlement algorithm and examples

Start from one confirmed revision. Resolve external balances first. Use available fund cash towards positive claims, then match remaining debtors and creditors by descending absolute balance, ties by stable participant ID. Each recommendation is the smaller of what the sender owes and what the receiver is owed. Offer fewer transfers as a convenience without promising mathematical optimality. Never force payments between people who did not agree. Provide a fund-mediated alternative where debtors deposit first and the fund reimburses creditors. Recompute after each confirmed payment or correction. A quote has a version and no financial effect.

### TRIP-01 · Saint Martin

Five people paid vendors directly. All five share every cost equally. No money was deposited into a fund.

| Member | Paid in Tk | Share | Owes | Gets back |
|---|---:|---:|---:|---:|
| Rakib | 500 | 740 | 240 | 0 |
| Shoaib | 1,000 | 740 | 0 | 260 |
| Rifa | 200 | 740 | 540 | 0 |
| Rafi | 0 | 740 | 740 | 0 |
| Ziad | 2,000 | 740 | 0 | 1,260 |
| Total | 3,700 | 3,700 | 1,520 | 1,520 |

One valid plan is Rafi → Ziad 740, Rifa → Ziad 520, Rifa → Shoaib 20, Rakib → Shoaib 240. A partial first payment of 300 leaves Rafi owing 440 and Ziad receiving 960. After all four full transfers every balance is zero and total expense remains 3,700.

### FUND-01 and MIX-01 · The frequent double-counting trap

Five participants each deposit 1,000. The manager pays 3,500 from the fund. Cash is 1,500, total expense is 3,500, share is 700 and each person gets 300 back. If Shoaib also pays 500 to a vendor from his own pocket **before** refunds, expenses become 4,000, shares 800, and cash stays 1,500. Shoaib gets 700 and each other member gets 200. Returning those amounts empties the fund. Neither the deposits nor returns add to total expenses.

### MESS-01 · Monthly closing

Meal groceries cost 3,500 and meal counts are 10, 15 and 10. The rate is 100. Add 900 rent shared equally outside the meal pool. Total shares are 1,300, 1,800 and 1,300. Deposits are 1,500 each. The fund holds 100. Claims are +200, −300 and +200. If the debtor contributes 300 to the fund, it can return 200 to each creditor. Gross expense stays 4,400. An empty meal denominator with nonzero costs blocks allocation and explains what needs input.

## M5 · Template behavior and readiness

Every template uses the same posting, issue, report and permission models. The differences below define required functionality. Do not ship a selector whose options simply change an icon.

| Template | Extra fields and screens | Acceptance example |
|---|---|---|
| Trip | Destination, dates, optional daily limit, itinerary-day tags, transport, rooms, meal and activity subsets | Five travel, three take taxi, two stay an extra night. Only actual participants pay each line. Daily total equals trip total across days. |
| Dining | Diners, quantity, shared dishes, discount, service, tax, tip, one-off quick close | Two items 300 and 200, plus 50 service proportionally, cost 330 and 220. |
| Custom | Name, members, payer and split only | A quick equal split can be completed without a budget or dates. |
| Mess | Monthly periods, meal calendar, manager approval for proposed meal counts, half meals, guest meals, market expenses, deposits, utilities, rent, meal rate and period statement | MESS-01 plus half-unit tests. Late meal corrections after close require a new period revision. |
| Household | Occupancy periods, rent shares, utilities, shared groceries and repeat bill proposals | Someone moving in midmonth shares eligible bills only. Each recurring due date generates one proposal. |
| Event / club | Contributions, external sponsor pool, budget lines, vendor expenses, unused sponsor return and event close | A sponsor pays 300 against a 1,000 event. Two members have net responsibility 350 each if evenly subsidized. |
| Project / business | Partners, versioned ratios, contributions, milestones, vendor totals, committed versus actually paid costs | A 60/40 split of 10,000 creates obligations of 6,000 and 4,000. An estimate changes no cash. This is shared cost tracking only. |
| Construction | Project stages, labor/material categories, contractor, quantity and unit price, estimated versus paid and receipt references | A quote, deposit against a supplier bill and final payment reconcile to one recognized cost. Do not post the whole invoice again. |

**Monthly operations.** Local dates are evaluated in the group's fixed zone. For meal-based costs use provisional allocations while counts change. Show outstanding unallocated purchase cash as reserved in the spendable fund figure. Display paid-but-unallocated purchases separately from finalized expense totals and prevent double reservation. When counts become valid, atomically release the reservation and post the purchase with its splits. Where there are no counts, keep purchases in a visible pending allocation queue outside finalized claims and show provisional cash commitments. Block settlement until allocated. Lock the final period snapshot with all approved meal units and an allocation version. A rollover carries only unsettled claims and actual cash, preserving the same cumulative ledger and starting the period report at the previous closing balances. Do not create duplicate deposits or spend. A settled close requires zero balances. A carried period is labeled Carried, never Settled. A recurring rule creates one manager-review proposal per rule, period and occurrence, including after offline catch-up. Avoid running personal and group rules for the same source.

## M6 · Personal links and reports

Default group activity changes zero personal wallets. On a confirmed entry, the linked participant can privately choose “Record in my wallet” after seeing amount, date, currency and effect. The manager cannot do this for someone else. Suggest matching existing transactions first, including one created before group entry. Allow “Already recorded” and pin that pairing. No automatic FX or automatic link from a receipt.

Maintain separate personal **cash movement** and **expense recognition**. Example for TRIP-01, Shoaib pays Tk 1,000 and later receives Tk 260. A linked wallet moves −1,000 and +260. Classification recognizes Tk 740 as consumption and Tk 260 as a recoverable amount whose repayment is excluded from income. A debtor's later repayment clears a liability without duplicating consumption. Group deposits behave as advances. Make the available cash projection depend on actual wallet movements. Clearly label pending, provisional and finalized costs. If existing personal ledger types cannot express this, keep the link disabled until an additive journal and migration pass the tests.

Use a private owner-scoped link with unique group event, component, participant and wallet-operation identity. For a group correction or changed allocation, surface a review for a compensating personal adjustment. Never silently edit someone else's wallet. Unlinking, removing membership or erasing account data must preserve valid personal history without exposing former group details.

**Reports** include expense totals, breakdowns by category, payer, day, milestone or member, fund movements, opening and closing cash, paid/share/owed/received, sponsorship, unresolved items, payment log and correction history. Export UTF-8 CSV with safe spreadsheet handling and a readable PDF statement with embedded Bangla-capable fonts. Each includes currency, period, revision, timezone and provisional/settled status. Default to no personal contact data or attachment URLs. Members can share only a previewed permitted statement. A share action never automatically messages anyone.

---

**04-ENGINEERING.md**

# 04 · Engineering contracts and release safeguards

## E1 · Preserve the baseline before modifying source

1. Record the checkout location, branch, commit, dirty paths, untracked and ignored assets, package manager, lockfile, Expo app version, runtime versions and working build configuration. Compare `app.json` and `package.json` version sources. Current local work takes priority over assumptions made at c42dac4. Inspect repository instructions. Do not reset, clean, overwrite or auto-stash user changes.
2. In a private location outside the project, create a dated baseline containing committed history where available, tracked changes, untracked source, required local assets and a manifest. A Git tag alone misses dirty files. Keep secrets, signing files and private data out of Git, chat, artifacts and shared logs. Protect required private configuration separately. Use a separate working copy for the update.
3. For user data, plan a versioned, consistent export covering guest and each authorized account separately, including attachments, settings, selected wallet and pending work. Use the app's backup path or a transactional database snapshot, including any pending WAL contents. Do not copy a live SQLite main file in isolation. Verify checksums and restore synthetic copies into isolated storage before migrations. Never test a destructive restore on the user's phone.
4. Record current install, lint, typecheck, tests, web smoke and relevant phone behavior. Record baseline failures honestly. Save the existing Home and navigation behavior as the comparator. Keep the prior status log and every legacy ID. Extend any release script that appends legacy evidence so V2 evidence has its own path.
5. Write failing tests for the reported account switch, empty-cloud detection, same-count edits, repeated imports, stale callbacks and current report misclassification. Start the backend contract and local fake service in parallel with the UI design. No production connection is required for this stage.

## E2 · Durable reconciliation between a device and an account

Use one coordinator with a single in-flight operation per account and source snapshot. All entry points call it. Its states are **discovered → inspecting → awaiting choice → previewed → staged → submitting → remotely committed → locally verified → completed**. Durable side paths are Deferred, Needs review, Retryable, Failed and Compensated. Persist state before crossing each network or storage boundary.

| Stage | Durable information and behavior |
|---|---|
| Discover | Guest workspace UUID, auth epoch, intended owner, per-object IDs and revisions, local snapshot revision and server cursor. Include edits, archived state, relationships and deletions. Ignore stale callbacks and never mark a cancelled check complete. |
| Inspect | Load complete account pages at a high-water mark and settle previous account writes. Distinguish a real empty response from timeout or partial data. Legacy “seen” flags can affect UI prompts only. |
| Decide | Store decisions with the source snapshot and target revision. Bind deferral to this account only. Persist user mapping, duplicate pairs, excluded IDs, chosen openings, adjustments and expected totals. Use stable source IDs across restored backups. |
| Stage | A local transaction saves the import ID, line-level provenance, deterministic target mapping, expected result digest, recovery checkpoint and outbox command. The preview function generates no random IDs. Keep staged rows out of ordinary row-sync and totals until the authoritative commit. |
| Submit | An authenticated server transaction revalidates owner, source identity, target revision and every dependent row. Lock affected wallets in deterministic order. Reserve a unique operation receipt, validate all constraints, apply all included rows, update projections and finalize the receipt atomically. Large batches upload to invisible staging pages and become visible only on a single finalization. |
| Unknown result | On timeout query by the original operation ID. If already committed fetch the existing receipt. If absent retry the identical payload with the same key. Reject a different payload under the same key. Never infer failure from a lost response. |
| Verify | Pull through the committed revision. Compare IDs, mappings, counts, money totals and dependent records in a local transaction. Keep pending status if newer changes prevent direct comparison, then reconcile intervening events. A fresh install verifies via server receipt and origin mapping. |
| Finish | Retire only verified guest rows covered by this operation. Preserve newer guest changes as a delta. Set the chosen active wallet, write recovery receipt, release the review lock and announce success once. |
| Compensate | Verify affected revisions again. Reverse only owned imported effects with a linked compensating operation. Restore eligibility without making the same source silently importable a second time. Preserve both original and corrective receipts. |

**Cross-device uniqueness.** Require a unique owner, origin workspace, entity kind and source ID mapping, plus the highest imported source revision. Deduplicate across operations and restored devices, including pending races. Do not use the guest/null partition string as the workspace ID. Different restored forks with equal revision and different payload require review. Use immutable payload comparisons for legacy IDs. If provenance is unavailable, ask through the duplicate preview. Never deduplicate purchases by value alone.

**Failure example.** If the user signs out during commit, invalidate UI callbacks, remove active credentials, hide that account's projections and stop its workers. Do not reinterpret its pending data as guest. The same account can resume by receipt on the next sign-in. A different account cannot claim it. Keep separate “Saved here” and “Verified in cloud” indicators. Support nonblocking manual Retry with an actionable error.

## E3 · Proposed modules and storage

Keep the existing Expo Router, TypeScript, local pure functions and adapter pattern. Names below are design suggestions. Search the current tree before creating equivalents. Prefer a domain command shared by native, web and test adapters. Keep guest, authenticated personal and group partitions separate. Use SQLite on native and IndexedDB on web, including one-time legacy localStorage migration. Validate both with identical contract tests.

| Module or relation family | Minimum contract |
|---|---|
| `reconciliation` | Pure snapshot, dependency graph, matching, deterministic preview, validation and compensation commands. Wrap existing guest-import code with one coordinator. |
| `workspace_imports`, `import_items`, `origin_links` | Owner, workspace, import ID, source and target versions, choices, mapping, state, counts, receipt, conflict, timestamps and retention deadline. Store only consented source data on the server. |
| Personal ledger extensions | Existing wallets and transactions plus owner-scoped plans, categories, templates, linked occurrences and balance semantics. Migrate direction-sensitive adjustments with versioned defaults. Reconcile all resources claimed as cloud-synced. Clearly label local settings such as PIN and notification permission. |
| `profiles`, `friendships`, `blocks` | Immutable account UUID, canonical unique handle, display name, private avatar key, discoverability, approved public fields and one normalized account-pair relationship. Separate provider identity from display metadata. |
| `groups`, `participants`, `memberships` | Group ID, template version, currency, zone, status, current manager membership, manager epoch and group revision. Historical participant ID distinct from authenticated access. Unique active account per group and unique active slot binding. |
| `invitations`, `role_offers` | Group, issuer, recipient or intended slot, single-use token verifier, expiry, status and revision. Preserve accept/decline/revoke history. Never persist raw tokens in analytics. |
| `group_events`, `payers`, `allocations` | Group, event ID, command ID, actor, time, effective date, kind, amount, prior event, correction reason, payer lines, beneficiaries, frozen allocation details and ledger revision. Use group-scoped composite foreign keys. |
| `fund_movements`, `settlements`, `sponsor_allocations` | Event-linked breakdowns only. Derive balances from one canonical event stream. Keep unposted payment verification states separate from financial totals. |
| `periods`, `meal_units`, `template_rules`, `commitments` | Allocations, calendar version, period snapshots, recurrence keys, rule effective dates and outstanding estimates. Only posted costs affect the ledger. |
| `proposals`, `issues`, `messages`, `announcements` | Author, group, linked version, state, assignee where relevant, edit history, resolution author, thread, timestamps, redaction marker and approval-to-event uniqueness. |
| `attachments`, `inbox`, `device_preferences` | Private object path, content type, owner, scope, size, state, authorized item link, event recipient, read cursor and notification choices. |
| `operation_receipts`, `audit_events`, `outbox`, `sync_cursors` | Scope, actor, command ID, payload identity, expected version, accepted revision, response, retry details and client cursor. Apply derived projections and cursor in one transaction. |
| `personal_group_links` | Private ownership, original group event component, participant, matched or created personal record, revision and correction status. No personal wallet ID in shared payloads. |

Use separate financial, membership and communication revisions where useful so a comment does not invalidate an unrelated split. Index owner/group with revision, date and stable ID, participant and period, state and updated time, and group thread plus sequence. Use unique constraints for origin mapping, operations, linked expense approval, occurrence keys and notification delivery. For live groups require exactly one manager via a group-owned active manager reference and transactional invariant checks. A frozen exceptional group may be non-writable until verified recovery.

## E4 · Write and read contracts

For financial mutations pass a command ID, entity IDs, schema version, expected financial revision, role epoch and typed payload. The server derives the actor from the session. Verify active membership and permissions for every write and read. A successful response contains the same command ID, canonical record IDs, new revision, receipt and refresh cursor. Scope idempotency receipts to the authenticated owner or group and actor. Replays recheck access before returning data.

| Operation family | Commit and expected rejection |
|---|---|
| Inspect / stage / finalize / query receipt / compensate import | Consent, account and revision must match. Reject stale plans, bad dependencies or cross-owner references without partial publication. |
| Create, publish local group, invite, accept, link or revoke | Check intended recipient, active manager, unique membership and slot. Reject expired and already claimed invites safely. |
| Post expense / fund movement / reversal / settle | Lock group or affected balances. Validate period state, payer sum, beneficiary sum, funds, prior refunds and latest claims. Atomically append event, lines, receipt, audit and notification intent. |
| Submit / approve / reject proposal | Member can create proposals. Manager approval locks proposal and expected version and creates one event or links an existing one. |
| Open / reply / resolve issue | Check membership, target group, creator and allowed state. Corrections never auto-resolve. Deny direct status mutation. |
| Offer / accept handover, close / reopen | Authenticate parties, revalidate roles, ownership and finance version. Invalidate conflicting offers, record old and new epochs. Verify clean closure inside the same transaction. |
| Read snapshot / list changes / subscribe | Authorize on every fetch. Use ordered server revisions with stable tie-break IDs. Return tombstones and an explicit end cursor. If the cursor expired, rebuild a snapshot while preserving pending commands. |

Return actionable errors such as `OFFLINE`, `AUTH_EXPIRED`, `STALE_VERSION`, `ROLE_CHANGED`, `ALREADY_APPLIED`, `NEEDS_MAPPING`, `INSUFFICIENT_FUND`, `PERIOD_LOCKED`, `ACCESS_REVOKED` and `INVALID_SPLIT`. Retry only transient errors with capped exponential delay and jitter. Pause the affected item and its dependent actions on conflict. Independent wallets and groups continue. Provide Reload changes, Review differences, Retry or Save as draft. No silent last-write-wins for financial amounts.

## E5 · Resilience, privacy and operational controls

- **Synchronization.** Commit local intent and outbox atomically. Resume on boot, reconnect, foreground, manual request and realtime hint. Pull in bounded pages, deduplicate and verify revision continuity. Handle duplicate, lost and reordered messages. Poll on resume if realtime is unavailable. Keep a server watermark sufficient to detect gaps. Do not delete old financial history just to fit a free tier. State clearly which data is local, pending, verified or out of date.
- **Isolation.** Apply least-privilege database grants and row policies to every exposed table, view and object. Prefer checked server functions for protected financial writes. Restrict execution, qualify objects, use a fixed search path if privileged functions are unavoidable, and deny raw client edits to roles, receipts, ledger lines, audit logs and creator-only resolution. Enforce checks on exports, storage, realtime and deep links. Keep administrative keys off all clients.
- **Logout and removal.** Unsubscribe, invalidate old epochs, remove account-specific notifications, hide widgets, clear navigation, memory, drafts, browser tabs and cached images. Retain protected unsynced work only for the correct account. Distinguish local PIN from storage encryption. Use protected platform storage for credentials and a documented independent web policy. End group access on revocation, purge cached group data at the next contact and expire offline viewing after a documented lease. Previously downloaded files cannot be remotely recalled.
- **Files.** Use private avatar and receipt storage with file type, byte and dimension limits, image re-encoding and metadata removal. Authorize previews and use short-lived links. Prevent public listing. Handle interrupted uploads, retry or removal, orphan cleanup and cache purge on replacement. A pending optional receipt cannot duplicate an expense. If policy requires proof, keep the entry visibly pending until satisfied.
- **Profile rules.** Suggested handle format is 3–24 lowercase ASCII letters, digits or underscore with a reserved-name list. Normalize before a unique server write, validate multilingual display names separately, and rate-limit lookup, invitations and reports. No address book upload by default. Provider linking needs explicit reauthentication. Never auto-merge two authenticated accounts by email.
- **Account deletion.** Separate sign-out, remove device copy, leave group and delete account. Reauthenticate, offer export and explain effects on private records, shared entries, active manager duties, files and backups. Update the existing deletion function so removal cannot destroy other people's history. Test handover, abandonment and deletion with real policy enforcement in isolation.
- **Audit and diagnostics.** Capture actor, when, reason, change type and revision on the server. Redact credentials, invite tokens, wallet names, messages, amounts and images from diagnostics. Show a copyable error ID and last verified timestamp. Keep operational totals for sync latency, failed commands, duplicate retries, stale writes and projection inconsistencies without transmitting user financial content.
- **Costs.** Load Groups only on demand. Keep local mode functional without Supabase. Subscribe only to active scopes, paginate lists and compress opted-in images. Define quota warnings and read-only recovery before storage exhaustion. Costs depend on actual usage. Do not promise unlimited free hosted synchronization.

## E6 · Rollout and fallback

Sequence additive changes through separate migrations for import provenance, identity and group access, shared ledger, communication, period templates and personal links. Check existing migration names before numbering. Test clean initialization, upgrade from the reviewed schema, partial migration failure, rerun, downgrade compatibility and restore. Maintain older client behavior or block incompatible financial writes with an update message. No dropping old columns during the first rollout. Separate flags for reconciliation, navigation, local Groups, connected Groups, advanced templates, personal links and support payments.

Release internally in that order. Rehearse a restore using synthetic accounts before enabling shared writes. Stop a rollout on unexplained balance drift, duplicate booking, access leakage, unhandled data loss, a repeatable startup crash or a failed migration. Disable the affected write path, preserve pending commands, keep safe reads and exports available, reconcile by receipt, and use a compatible forward fix or verified restore. A feature switch cannot undo already committed money. Record incident owner, affected revisions, remediation and fresh evidence before resuming.

**Operator decisions still needed for release.** Treat the proposed 30-day checkpoint retention, 7-day invite and recovery defaults, visibility of prior history, receipt retention and offline lease as configurable product choices. For the initial private test use a 24-hour shared-cache viewing lease since last successful authorization. Keep locally owned groups independent of that lease. Tune it with the owner before release. Retain shared receipt proof until group retention or an authorized privacy process removes it. In all cases distinguish a historical record from revoked file access. Keep proposed defaults documented and test both shorter and longer settings.

**Required external inputs for connected release.** A dedicated test Supabase project or local equivalent, redirect URLs and actual provider configuration, private storage policies, optional push credentials, platform signing access, authorized devices, verified developer contact and channel-appropriate support configuration. No embedded secrets. Keep unavailable integration and publication steps BLOCKED while local work continues.

**Primary sources to recheck before distribution.** [Supabase table policies](https://supabase.com/docs/guides/database/postgres/row-level-security), [private file access](https://supabase.com/docs/guides/storage/security/access-control), [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and [Google Play payments guidance](https://support.google.com/googleplay/android-developer/answer/10281818). Verify each actual support flow and regional storefront at release time.

---

**05-ACCEPTANCE.md**

# 05 · Acceptance and proof guide

This chapter defines expected results for **111 work items**. These are planned acceptance criteria. No item has passed by being listed here. Each row can need several automated and physical tests. The tracker uses the same IDs. The reference data is synthetic.

## Evidence routes

| Route | Environment or command for future use | Proof required |
|---|---|---|
| BASE | `git status --short --branch`, `git rev-parse HEAD`, `node --version`, `npm --version`, `npm run verify` | Safe manifest, baseline diff, checks and versioned logs. Isolated locked dependency install must work. |
| UNIT | `npm test -- <actual-test-path>` and `npm run verify` | Deterministic domain tests, invalid inputs, independent expected values, and failure before fix where applicable. |
| DATA | `npm run verify` plus new SQLite and IndexedDB persistence suites | Real disk close/reopen, migrations and fault injection, counts and totals before and after. |
| DB | `npm run test:db` extended for every migration and group role | A disposable PostgreSQL cluster, constraints, permission tests and concurrency. Simulated auth alone cannot prove a live provider works. |
| UI | Targeted interaction test plus relevant native and web evidence | Screens and navigation traces, state changes, empty/error paths and accessibility labels. |
| WEB | `npm run build:offline:web` then `npm run test:web` plus the new connected and offline browser tests | Fresh browser, direct URL, service worker, both storage paths and approved shared test environment. |
| SYNC | New two-client harness using isolated accounts, then a connected validation | Command IDs, server receipts, outbox state, revisions, signed-in identity aliases and independent balance comparisons. |
| SEC | PostgreSQL policy suite plus a separate authorized integration environment | Allowed and denied results across database, files, subscriptions, exports, cache, offline transitions and links. |
| PHONE | `adb devices -l`, `npm run apk -- --prebuild-only`, `npm run apk` as applicable | Verify current authorized device before use. Actual install, cold start, screen video, OS version, variant and build ID. |
| APPLE | `npm run build:offline:ios` then appropriate native Xcode builds on a compatible Mac | Separate JS export, simulator, signed iPhone and iPad evidence. |
| LIVE | Non-production connected variant, real test identities and provider callbacks | Separate provider and notification results, blocked configuration, device model and redacted logs. |
| PERF | `npm run benchmark` and an extended group workload on the real phone | p50/p95 across repeated runs, cold start, dropped frames, working set and exact monetary totals. |
| CONFIG | Manual inspection, `node scripts/config.mjs`, candidate verification and artifact hashes where relevant | Approved values or a precise blocker. Never make a real purchase or publish during verification. |

**Repository-specific cautions.** Inspect scripts before running them on the new revision. At the reviewed revision, the APK helper unsets cloud variables and makes an offline variant. Add an isolated connected test variant with separate application ID, redirect scheme and storage. The web smoke script also targets the guest build and earlier routes. Expand it and store new evidence outside the legacy run folder. The database script names migrations explicitly. The release runner uses a macOS temp path and appends to the legacy status. Route V2 output separately and preserve existing history. `scripts/lint.mjs` checks literal Bangla characters in TypeScript. Use tested translation resources or the repository-compatible escaped representation. Confirm actual Bangla rendering. Do not weaken checks to obtain green output.

## Required end-to-end journeys

1. **Original screen.** Freeze Dhaka local time to Dec 20, 2026. For a Dec 31 inclusive expiry and Tk 13,254 over 12 days, verify today's spend Tk 1,788 and daily Tk 1,104.50. Enter 63−20. Preview 43, after-spend 13,211 and 1,100.92/day. The preview changes no ledger rows. Post once. Today becomes 1,831. Undo returns to the original statement. Compare the supplied screenshot's layout with only the planned navigation change.
2. **Actual onboarding problem.** Start a fresh offline wallet, spend over several simulated dates, kill and reopen, then authenticate into an existing account. Confirm both snapshots and all four mapping branches. Cut network at preview, after server commit and before local refresh. Resume on the same account and use a second clean client. Compare dates, IDs, categories, adjustments, periods, counts and totals. Log out, test a different account and return. Repeat with an empty account and with a deferred review.
3. **A trip with a real disagreement.** Create Saint Martin as Shoaib. Add two manual participants and two linked members. Record TRIP-01. Let a member propose an expense already entered. Manager links it, avoiding duplication. A member disputes one payment. Manager explains or corrects it. Only the author resolves. Hand over to a linked member, confirm a partial payment, finish the remaining payments, export the final statement and reopen for a late correction. Keep Personal unchanged until private consent.
4. **Monthly mess.** Two clients submit simultaneous meal updates. Manager approves the correct version. Attempt a zero-unit period then repair it. Execute MESS-01, settle or carry forward. Close at midnight across month end. Reconnect an old client. No duplicated groceries, opening contribution or scheduled proposal.
5. **Shared device.** Account A has outstanding work, pictures, a private draft and a group invite. Sign out during a delayed response. Account B must not see A's data via search, recent app previews, deep links, widgets, cached files or notifications. Reauthenticate A and check recovery. Confirm removal from a group invalidates pending privilege.
6. **Failure and restore.** Force a failed database write, disk full, denied file access, corrupt backup, failed migration, expired link, stale auth, two tabs and interrupted photo upload. Preserve drafts and the last known good state. Recovery must be explained in the UI and verifiable without editing production data.

## Connected concurrency matrix

| Competing operations | Required outcome |
|---|---|
| Same guest snapshot from two restored devices | One origin mapping and one financial effect. Both devices converge or receive a review request. |
| Import preview versus remote purchase or tombstone | Recalculate or review the stale target. No lost purchase or resurrected deletion. |
| One proposal approved twice, or approved versus withdrawn | Exactly one terminal change and at most one event. |
| Two withdrawals against the last Tk 500 in a fund | No negative cash. One or both fail if together they exceed available funds. |
| Handover versus old-manager offline expense | Order by authoritative transaction. No old-epoch write after handover. Keep the rejected draft available appropriately. |
| Member leaves while opening a stored attachment | Reauthorize. No new download permission. Expire previously issued access and purge caches under policy. |
| Resolve versus concurrent message or correction | Creator-only status transition. Preserve replies and disputed version. |
| Settlement versus changed share | Reject stale quote, show updated statement and require review. |
| Close versus new expense or new dispute | Server serializes operations. Never certify unresolved money as settled. |
| Realtime loss or out-of-order pages | Resume from cursor, detect gaps, de-duplicate, rebuild if expired and converge to an independent server total. |

## Measurable product gates

- **Calculator.** No added required tap for a basic spend. Zero financial writes before explicit action. No duplicate after rapid taps. Show input feedback immediately. Test normal and largest supported text sizes without clipping.
- **Usability.** Observe at least five first-time testers using fake data. Suggested targets are four of five can record Tk 500 unaided within five seconds from a ready calculator, find Groups in one tap, distinguish owe from receive and recover their selected wallet after login. Record observations and revise unclear copy. Do not claim adoption from this small test.
- **Responsiveness.** Proposed targets on the reference Android release build are p95 press-to-display ≤100 ms, local post-to-receipt ≤300 ms and cold launch to usable Personal ≤2.5 s. Measure actual results against a same-device baseline with 10,000 transactions, 20 groups and one 100-person group with 5,000 events. Warm up, record at least 100 interactions and 10 cold launches separately. Test offline and during background sync. Missing measurements remain open.
- **Accessibility.** Check English and Bangla with text scaling, TalkBack and VoiceOver, keyboard navigation, reduced motion, sufficient text contrast, privacy masking and non-color status descriptions. Test long names, negative balances, large amounts, midnight and one-day budgets.
- **Release.** Run the updated isolated clean install, `npm run verify`, `npm run test:db`, `npm run benchmark`, web build and browser tests, platform builds and `npm run release:check -- --apk` where supported. Verify actual artifacts and hashes. Record per-platform gates separately, including connected versus offline. An export, Expo Go or prebuild alone cannot prove a signed install or live service behavior.

## Acceptance cases by stable ID

The route is the primary proof method. Extend it wherever the outcome also needs another platform. The test name and logs must contain the ID or an explicit mapping.

### BASE · Preserve, inventory and reproduce

| ID | Required proof | Route |
|---|---|---|
| V2-BASE-01 | Record branch, commit, changed and untracked paths, app/runtime versions and legacy feature map without losing changes. | BASE |
| V2-BASE-02 | Reopen the copy outside the source tree. Compare manifest and dirty changes. Boot without changing the original. | BASE |
| V2-BASE-03 | Restore a consistent synthetic guest plus account backup with queued changes and attachments in isolation. Check balances and IDs. Reject damaged backup. | DATA |
| V2-BASE-04 | Record each command, exit, toolchain and baseline failure. Separate missing prerequisites from failing behavior. | BASE |
| V2-BASE-05 | Guest Cash 4,800 → account Cash 4,700 → logout. Record owner and safe totals at each step. Reproduce the prompt gap or document the observed difference. | UI |
| V2-BASE-06 | Save light and dark views with calculator, keyboard, wallet swipe and Menu → Settings frames. Note any Home flash, clipping or jump. | PHONE |

### CORE · Contracts and migration safety

| ID | Required proof | Route |
|---|---|---|
| V2-CORE-01 | Round-trip integer minor units, dates, UUIDs, scope, revision, actor and roles with strict invalid input tests. | UNIT |
| V2-CORE-02 | Fake and isolated server return the same success, replay, conflict and permission responses for the same fixtures. | DB |
| V2-CORE-03 | Upgrade old SQLite fixtures without losing owner, wallet, plan, transfer, tombstone, outbox or import receipts. Restart around migration and rerun. | DATA |
| V2-CORE-04 | Import legacy localStorage once. Upgrade IndexedDB atomically. Two tabs, invalid data and quota exhaustion preserve the original. | WEB |
| V2-CORE-05 | Apply all migrations including 0006 and new ones to clean and older databases. Test rollback rehearsal, indexes, foreign keys and grants. | DB |
| V2-CORE-06 | A conflict in wallet A or group X cannot suppress unrelated work. Lost connection retains intent. A failed write restores the draft. | SYNC |
| V2-CORE-07 | Boot with cloud values absent, invalid and disconnected. Local calculator and local groups stay usable with an honest status. | UI |

### MERGE · Guest → account reconciliation

| ID | Required proof | Route |
|---|---|---|
| V2-MERGE-01 | One review coordinator per session. Trigger from onboarding, returning sign-in and Account & sync. There is never a second modal. | UI |
| V2-MERGE-02 | Cancel a provider, kill during redirect and return via callback. Restore only the initiating workspace, selected wallet and draft. | SYNC |
| V2-MERGE-03 | Exercise each P2 row, archived-only records, same-count edits and a cancelled preview. Empty cloud prompts import. An incomplete pull never does. | SYNC |
| V2-MERGE-04 | Import one guest wallet separately, combine another, skip a third. Review a fourth archived wallet. No skipped content reaches the server. | UI |
| V2-MERGE-05 | Archive selected cloud wallets only after preview. Preserve history and at least one usable active wallet or an explicit setup path. | UI |
| V2-MERGE-06 | Two identically named wallets offer all targets. Different currencies cannot combine. Period conflicts preserve original historical dates. | UNIT |
| V2-MERGE-07 | Run OPEN-01, zero and absent openings, unequal openings and explicit target balance. Reported expenses stay unchanged by adjustments. | UNIT |
| V2-MERGE-08 | Two equal same-day real purchases survive. Same provenance replay is a no-op. Source edit versus target edit triggers a comparison. | UNIT |
| V2-MERGE-09 | Map both endpoints, skip one and collapse both to one wallet. Require explicit resolution. No orphan transfer, self-transfer or altered aggregate. | DATA |
| V2-MERGE-10 | Transfer categories, goals, debts, partial repayments, templates and recurring occurrences without duplicate reminders. Declined items stay recoverable. | DATA |
| V2-MERGE-11 | Run identical inputs twice. Mapping, adjustments and totals match. Change a source or target after preview and require review before writes. | UNIT |
| V2-MERGE-12 | Drop connectivity during a multi-page submission. Neither client sees partial money. Retry once to publish exactly the chosen set. | SYNC |
| V2-MERGE-13 | Kill after remote acceptance before local receipt. Retry on two restored devices with the same source. One mapping, one adjustment and one receipt result. | SYNC |
| V2-MERGE-14 | Make a new guest purchase while the earlier snapshot is pending. The new row remains eligible. Concurrent cloud edits require review. | SYNC |
| V2-MERGE-15 | Confirm on device A. Fresh device B agrees on balances and counts. Logout hides consumed versions and leaves explicitly skipped guest wallets intact. | SYNC |
| V2-MERGE-16 | Defer then resume. Undo a committed import after a new unrelated purchase. Preserve that purchase. Edited imported rows require a conflict decision. | SYNC |
| V2-MERGE-17 | Switch A → guest → B while A syncs. B sees no A data, badges, recoveries, drafts or avatar. A can resume safely later. | SEC |
| V2-MERGE-18 | A prior seen count alone cannot suppress an eligible review. Proven imports do not replay. Flag ambiguous old adjustments for review. | DATA |

### HOME · Personal shell and unified dashboard

| ID | Required proof | Route |
|---|---|---|
| V2-HOME-01 | Only History, Dashboard, Groups, Menu appear in that order. Transfer remains in the keypad. No required category or new confirmation. | UI |
| V2-HOME-02 | Run HOME-01 plus 30+50, 12×120, 350+300+300+40, decimals, invalid division, AC, backspace and rapid double tap. One post per intended draft. | PHONE |
| V2-HOME-03 | Tap or swipe the card. Create, rename, archive, renew and select through Menu → Wallets. Active selection survives restart. All wallets is read-only. | UI |
| V2-HOME-04 | Enter Groups with an unfinished expression. Return in one tap. Switch groups and lock the app. No draft changes target or leaks across scopes. | UI |
| V2-HOME-05 | Selected wallet opens first. Change to All wallets then back. Calculator selection stays intact. Both old report routes map to the same view. | UI |
| V2-HOME-06 | Mixed currencies, transfers, archived wallets, principal, adjustments, previous-zero range, refunds and expired periods match an independent ledger sum. | UNIT |
| V2-HOME-07 | Chart tap opens precisely filtered History. Return preserves scope. Edit, move, bulk category, delete and recover update affected reports. | UI |
| V2-HOME-08 | Record repeated Menu → Settings → Back, fast taps and reduced motion. No unrelated Home frame, double push or keypad jump. | PHONE |
| V2-HOME-09 | Update desktop shell, web reload, browser back, keyboard, app and invite deep links, widgets, lock gate and old shortcuts. | WEB |

### ME · Menu, identity and support

| ID | Required proof | Route |
|---|---|---|
| V2-ME-01 | Open every destination, including wallet management and all prior money tools. No duplicate reports, dead buttons or missing settings. | UI |
| V2-ME-02 | Save and edit name, optional bio and language. Verified provider details stay private. Guest initials never use a previous profile. | UI |
| V2-ME-03 | Two users attempt the same normalized name. Only one wins. Handle changes preserve UUID ownership and historical links. | DB |
| V2-ME-04 | Choose, crop, replace, remove, deny permission and retry an interrupted upload. Superseded images become inaccessible under the documented cache policy. | SEC |
| V2-ME-05 | Exercise enabled email, Google and Apple flows individually with sign-in, cancel, expired session, reset or reauth, callback and sign-out. Record each service separately. | LIVE |
| V2-ME-06 | Pending count, last verified time, Retry, conflict review, offline import history, export and device/session management show correct owner state. | UI |
| V2-ME-07 | Review developer copy, version, licenses, help and privacy. Verify developer contact destination with no invented email, photo or link. | CONFIG |
| V2-ME-08 | Confirm recipient, policy review, sandbox success and cancellation. Unconfigured builds hide the action. Never send money or create a ledger entry in QA. | CONFIG |
| V2-ME-09 | Test private export, local removal and account deletion in isolation, including active manager, access revocation, pending work and historical shared rows. | SEC |

### GROUP · Groups home, people and roles

| ID | Required proof | Route |
|---|---|---|
| V2-GROUP-01 | Empty, active, pinned, muted, invited, pending, offline and archived groups are reachable. Personal is one tap away. | UI |
| V2-GROUP-02 | Select a template, name and people. Creator becomes sole manager. Changing an optional budget never changes the posted balance. | UI |
| V2-GROUP-03 | Start in airplane mode with manual names, add expenses and reopen after force-stop. No auth, remote calls or accidental uploads. | PHONE |
| V2-GROUP-04 | Fail mid-conversion then retry. One shared group, one participant mapping, correct history and no leaked data before confirmation. | SYNC |
| V2-GROUP-05 | A manager and a member see the correct primary button and TRIP-01 breakdown. Activity, Balances, Members and overflow are reachable. | UI |
| V2-GROUP-06 | Exact handle search observes visibility. Test reciprocal requests, accept, decline, cancel, unfriend, block and report. No automatic group membership. | SEC |
| V2-GROUP-07 | Wrong recipient, expired invite, cancellation and simultaneous accept on two devices produce at most one valid member. | SEC |
| V2-GROUP-08 | Sign-in preserves invite intent. Generic request requires approval. Replay, revocation and swapping accounts reveal no group data. | LIVE |
| V2-GROUP-09 | Two people share a name. Link only the confirmed slot. All earlier shares, debts, issues and totals remain unchanged. | SYNC |
| V2-GROUP-10 | Join mid-trip, exclude observers and revoke a participant with a balance. No retroactive split. Remove live and cached access under the documented policy. | SEC |
| V2-GROUP-11 | Execute every G3 action as manager, member, unlinked guest, unrelated account and former member, including direct backend calls and files. | DB |
| V2-GROUP-12 | Accept, decline, cancel, expire and race two offers. Exactly one manager remains. A previously queued old-manager write cannot post. | SYNC |
| V2-GROUP-13 | Evidence, notice and dispute checks gate recovery. Insufficient approvals leave read-only export. Account deletion cannot orphan financial history. | SEC |

### MONEY · Ledger and settlement

| ID | Required proof | Route |
|---|---|---|
| V2-MONEY-01 | Run ROUND-01. Fuzz equal, subset, exact, percentage, weight, nights, half meals and itemized splits. Sum of allocations always equals amount. | UNIT |
| V2-MONEY-02 | Tap Add expense, enter digits or arithmetic, change payer or subset, attach note and Save. Failure preserves draft. A rapid double tap posts once. | UI |
| V2-MONEY-03 | Run TRIP-01. Amount paid, share, claim signs, total cost and average match every row, including Rafi who paid zero. | UNIT |
| V2-MONEY-04 | Run FUND-01. Deposits are excluded from expenses. A concurrent attempt to overspend the same fund fails atomically. | DB |
| V2-MONEY-05 | Run MIX-01 and one multi-source bill. Inputs sum to the receipt. A nonbeneficiary payer can be owed money. | UNIT |
| V2-MONEY-06 | Perform partial merchant refunds, a final refund and a replacement. Reconstruct the original revision. No over-refund or erasure of confirmed repayments. | UNIT |
| V2-MONEY-07 | Run SPONSOR-01. Return unused sponsor money. Transfer manager and actual custody separately. No change to gross expense from funding. | UNIT |
| V2-MONEY-08 | Use positive fund first then linked debtors. Verify the TRIP-01 payment list, alternative routing, tie order, versioning and no automatic payment. | UNIT |
| V2-MONEY-09 | Run PARTIAL-01. Recipient confirms, manager posts. Repeated proof has no duplicate effect. Stale or excessive amount cannot finalize. | SYNC |
| V2-MONEY-10 | Store manual proof and manager verification. A linked recipient dispute keeps the payment pending. Notification alone posts nothing. | UI |
| V2-MONEY-11 | Return fund cash only up to available cash and current positive claim. Test no cash after all FUND-01 refunds. | UNIT |
| V2-MONEY-12 | After randomized postings, retries, recoveries, reversals and reopen, rebuild independently and check each M1 identity to the minor unit. | UNIT |
| V2-MONEY-13 | Post and settle in Groups. The personal dashboard, wallet budget, history and widgets remain unchanged. | DATA |
| V2-MONEY-14 | Link Shoaib's existing 1,000 and 260 movements. Cash net −740, consumption 740, income 0. Correct, unlink and retry safely without exposing a private wallet. | SYNC |

### COMMS · Proposals, issues and communication

| ID | Required proof | Route |
|---|---|---|
| V2-COMMS-01 | Expenses, deposits, missing items and payment claims stay outside totals. Withdraw, revise, reject with reason and request changes. | UI |
| V2-COMMS-02 | Manager approves concurrently from two devices or links an existing receipt. Only one ledger event applies. Applicant receives status. | SYNC |
| V2-COMMS-03 | Create from a payment, missing charge and prior expense version. Show snapshot, current figures, related issues and disputed badge. | UI |
| V2-COMMS-04 | Post a reply, edit it, attach proof and correct the entry. Preserve the thread and old figures. Issue stays open until creator acts. | SYNC |
| V2-COMMS-05 | Manager, unrelated member and direct mutation fail for someone else's issue. The creator can resolve and reopen with reason. | DB |
| V2-COMMS-06 | Remove creator while issue open. Status remains unresolved. Only frozen unresolved archival is available until valid resolution. | SEC |
| V2-COMMS-07 | Test event ordering, duplicate delivery, unread count, mention, muted group, group announcement, offline retry and permission-checked deep link. | SYNC |
| V2-COMMS-08 | Test permission denial, quiet hours, changed time zone, revoked token, logout, another device and lock-screen redaction. Inbox works with push disabled. | LIVE |
| V2-COMMS-09 | Check block/report, authorized attachment access, redaction marker and orphan cleanup. Private receipt URLs never appear in shared diagnostics. | SEC |

### TOOLS · Templates, reports and closing

| ID | Required proof | Route |
|---|---|---|
| V2-TOOLS-01 | Subset taxi, room nights, travel dates, participant change, budget and daily report reconcile to total. | UI |
| V2-TOOLS-02 | Reconcile a 300 and 200 meal plus 50 service to 330 and 220. Add shared dishes, discount and final tip without double counting. | UNIT |
| V2-TOOLS-03 | Create and settle a one-off equal split offline with no dates, mandatory budget or accounts. | UI |
| V2-TOOLS-04 | Run MESS-01. Include half meals, guests, missing counts, corrected units, market costs, rent and zero denominator handling. | UNIT |
| V2-TOOLS-05 | Rollover balances and fund once, never duplicate expense or deposit. Reopen creates a new statement without altering the old one. | DATA |
| V2-TOOLS-06 | Prorate occupancy and assign utilities. Offline catch-up on two phones creates a single manager proposal per recurrence. | SYNC |
| V2-TOOLS-07 | Track contributions and sponsor funding. Verify SPONSOR-01 and unused sponsor returns before close. | UI |
| V2-TOOLS-08 | Test future 60/40 ratio on 10,000, a later change and vendor costs. Existing splits stay frozen. Estimates affect no cash. | UNIT |
| V2-TOOLS-09 | Show 10,000 quote, 3,000 paid advance and 7,000 final payment as 10,000 recognized paid cost, never 20,000. | UNIT |
| V2-TOOLS-10 | Verify each role's UTF-8 CSV and Bangla PDF against independent totals. Prevent spreadsheet formula execution. No private profile or receipt URL exposure. | DATA |
| V2-TOOLS-11 | Open issue, pending proposal, nonzero fund, unsettled claim or version race blocks clean close. Zero-balance closure succeeds with one receipt. | SYNC |
| V2-TOOLS-12 | Manager supplies reason. Old statement stays intact. New correction produces only net remaining obligations and notifies members. | SYNC |

### SHIP · Reliability, distribution and handoff

| ID | Required proof | Route |
|---|---|---|
| V2-SHIP-01 | Install in an isolated clean directory from the lockfile. Run lint, types, deterministic tests, DB migrations and build checks. Record local and remote CI separately. | BASE |
| V2-SHIP-02 | Two signed-in devices plus an outsider pass the synchronization matrix, process restarts, delayed auth and realtime loss. Verify every event receipt and total. | SYNC |
| V2-SHIP-03 | Restore old and V2 backup fixtures without duplicating cloud history. Test missing attachment, disk full, corrupt data, recovery cutoff and rollback. | DATA |
| V2-SHIP-04 | English and Bangla, TalkBack, VoiceOver, keyboard, large text, privacy, contrasting themes, reduced motion, long names and negative balances are independently usable. Attach the five-person usability observations and any retests. | PHONE |
| V2-SHIP-05 | Capture cold start, input latency, local commit p50/p95, sync time and memory with the large synthetic sets. Compare with the same-device baseline. | PERF |
| V2-SHIP-06 | Check actual SDK and adb device identity. Compile, verify signature, install isolated preview and exercise airplane mode, deep links, back, app lock and restart. | PHONE |
| V2-SHIP-07 | Use an isolated connected variant. Real callback, group invite, pending retry, reconnect, notification and permission evidence. No production target. | LIVE |
| V2-SHIP-08 | Record iOS build and physical phone and tablet results individually. Include safe areas, compact width, rotation where supported and provider return. | APPLE |
| V2-SHIP-09 | Test keyboard, focus, offline hard reload, two tabs, cache update, IndexedDB upgrade, direct navigation, install and sign-out on supported browsers. | WEB |
| V2-SHIP-10 | Run own, other, outsider, revoked member and anonymous account matrix against real policies and storage. Update in-app and public privacy text. | SEC |
| V2-SHIP-11 | Practice disabling each module while keeping existing work recoverable. An older client cannot overwrite newer rows. Restore evidence matches a known baseline. | DATA |
| V2-SHIP-12 | Capture comparable screens, motion video, API logs, sync state and artifact hashes. Record known defects and rerun changed paths on final revision. | CONFIG |
| V2-SHIP-13 | Version, signed artifact where available, hashes, changelog, support contact, recovery, known gaps and platform go/no-go. No store submission or public deploy. | CONFIG |
| V2-SHIP-14 | Every ID has a current disposition, revision, evidence or blocking reason and actionable next step. No inherited check marks or missing failed attempts. | CONFIG |

---

**SPENDLY-V2-STATUS.md**

# Spendly V2 · Execution tracker

**Initial plan · 111 TODO · 0 ACTIVE · 0 VERIFIED · 0 FAILED · 0 BLOCKED**

Use this file as a living work log. The review used c42dac4. Record the actual tested revision separately. The “Action” cell is the initial next action. “Route” points to planned methods in 05-ACCEPTANCE. Evidence, command/device and tested revision are intentionally empty until work starts.

## Operating rules

1. Preserve the legacy checklist and all existing evidence. Append dated attempts here. Never recycle IDs. Split large items into suffixes such as `V2-MERGE-09.a` and `.b`. Parent verification requires all child outcomes. Keep historical attempts when a task is reopened.
2. For each row read its acceptance case and the referenced chapter. Mark ACTIVE when starting. Record the actual command or device, tested revision, relative evidence path and next action for each attempt. For an uncommitted tree record HEAD and a source fingerprint. Use Dhaka timestamps including offset.
3. Mark VERIFIED and tick only with passing evidence for the named outcome. For FAILED record actual versus expected and a fix or retest. For BLOCKED record the attempted action and exact missing prerequisite, then proceed with independent work. TODO means unattempted. A blocked requirement keeps its phase open.
4. After each slice run focused tests and affected cross-cutting checks. Update the rows and attempt log together, recalculate totals, name the next ID and provide a short progress message. At resume, read current branch status, open rows, recent log entries and relevant sections only. Do not rerun unchanged expensive suites until a dependency or release gate requires it.
5. Before handoff recheck all changed behavior against the final revision. Separate mock, local DB, emulator, physical device and live-provider evidence. No checkboxes inherited from earlier releases. Store redacted evidence under `docs/qa-v2/<date>/<ID>/` and keep sensitive local proof private.

## Implementation sequence

### BASE · Preserve, inventory and reproduce

Read P1, E1. Dependency guidance — Start here.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-BASE-01 | TODO | Inventory current checkout and instructions | BASE | — | — | — | Run V2-BASE-01 |
| [ ] | V2-BASE-02 | TODO | Create private baseline and restore it | BASE | — | — | — | Run V2-BASE-02 |
| [ ] | V2-BASE-03 | TODO | Protect data separately from source | DATA | — | — | — | Run V2-BASE-03 |
| [ ] | V2-BASE-04 | TODO | Run existing checks before edits | BASE | — | — | — | Run V2-BASE-04 |
| [ ] | V2-BASE-05 | TODO | Reproduce the reported wallet switch | UI | — | — | — | Run V2-BASE-05 |
| [ ] | V2-BASE-06 | TODO | Capture existing Home and transitions | PHONE | — | — | — | Run V2-BASE-06 |

### CORE · Contracts and migration safety

Read E1–E5. Dependency guidance — BASE inventory, begin before UI completion.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-CORE-01 | TODO | Define money and identity contracts | UNIT | — | — | — | Run V2-CORE-01 |
| [ ] | V2-CORE-02 | TODO | Define import and group command contracts | DB | — | — | — | Run V2-CORE-02 |
| [ ] | V2-CORE-03 | TODO | Upgrade native local storage | DATA | — | — | — | Run V2-CORE-03 |
| [ ] | V2-CORE-04 | TODO | Upgrade web storage | WEB | — | — | — | Run V2-CORE-04 |
| [ ] | V2-CORE-05 | TODO | Extend migration runner | DB | — | — | — | Run V2-CORE-05 |
| [ ] | V2-CORE-06 | TODO | Partition pending work by owner and scope | SYNC | — | — | — | Run V2-CORE-06 |
| [ ] | V2-CORE-07 | TODO | Preserve zero-config offline startup | UI | — | — | — | Run V2-CORE-07 |

### MERGE · Guest → account reconciliation

Read P1–P2, E2. Dependency guidance — BASE + CORE contracts.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-MERGE-01 | TODO | Unify sign-in, onboarding and manual import | UI | — | — | — | Run V2-MERGE-01 |
| [ ] | V2-MERGE-02 | TODO | Handle auth cancellation and redirects | SYNC | — | — | — | Run V2-MERGE-02 |
| [ ] | V2-MERGE-03 | TODO | Implement complete discovery matrix | SYNC | — | — | — | Run V2-MERGE-03 |
| [ ] | V2-MERGE-04 | TODO | Build per-wallet selection | UI | — | — | — | Run V2-MERGE-04 |
| [ ] | V2-MERGE-05 | TODO | Choose cloud visibility and active wallet | UI | — | — | — | Run V2-MERGE-05 |
| [ ] | V2-MERGE-06 | TODO | Resolve name, currency and calendar mismatches | UNIT | — | — | — | Run V2-MERGE-06 |
| [ ] | V2-MERGE-07 | TODO | Reconcile opening balances | UNIT | — | — | — | Run V2-MERGE-07 |
| [ ] | V2-MERGE-08 | TODO | Detect duplicates conservatively | UNIT | — | — | — | Run V2-MERGE-08 |
| [ ] | V2-MERGE-09 | TODO | Resolve linked transfers | DATA | — | — | — | Run V2-MERGE-09 |
| [ ] | V2-MERGE-10 | TODO | Include all plan dependencies | DATA | — | — | — | Run V2-MERGE-10 |
| [ ] | V2-MERGE-11 | TODO | Make preview durable and deterministic | UNIT | — | — | — | Run V2-MERGE-11 |
| [ ] | V2-MERGE-12 | TODO | Implement atomic staging and finalization | SYNC | — | — | — | Run V2-MERGE-12 |
| [ ] | V2-MERGE-13 | TODO | Recover unknown commit and duplicate submit | SYNC | — | — | — | Run V2-MERGE-13 |
| [ ] | V2-MERGE-14 | TODO | Handle changes during import | SYNC | — | — | — | Run V2-MERGE-14 |
| [ ] | V2-MERGE-15 | TODO | Verify final state and sign-out behavior | SYNC | — | — | — | Run V2-MERGE-15 |
| [ ] | V2-MERGE-16 | TODO | Provide manual recovery and safe undo | SYNC | — | — | — | Run V2-MERGE-16 |
| [ ] | V2-MERGE-17 | TODO | Protect shared-phone sessions | SEC | — | — | — | Run V2-MERGE-17 |
| [ ] | V2-MERGE-18 | TODO | Migrate legacy seen markers and receipts | DATA | — | — | — | Run V2-MERGE-18 |

### HOME · Personal shell and unified dashboard

Read P3–P5. Dependency guidance — BASE, parallel to MERGE.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-HOME-01 | TODO | Replace shortcut row and keep calculator layout | UI | — | — | — | Run V2-HOME-01 |
| [ ] | V2-HOME-02 | TODO | Retain basic arithmetic and receipt flow | PHONE | — | — | — | Run V2-HOME-02 |
| [ ] | V2-HOME-03 | TODO | Move wallet management | UI | — | — | — | Run V2-HOME-03 |
| [ ] | V2-HOME-04 | TODO | Restore navigation context | UI | — | — | — | Run V2-HOME-04 |
| [ ] | V2-HOME-05 | TODO | Consolidate reports and redirects | UI | — | — | — | Run V2-HOME-05 |
| [ ] | V2-HOME-06 | TODO | Verify dashboard totals independently | UNIT | — | — | — | Run V2-HOME-06 |
| [ ] | V2-HOME-07 | TODO | Preserve drill-down and history tools | UI | — | — | — | Run V2-HOME-07 |
| [ ] | V2-HOME-08 | TODO | Remove Home flash and unstable navigation | PHONE | — | — | — | Run V2-HOME-08 |
| [ ] | V2-HOME-09 | TODO | Complete navigation across surfaces | WEB | — | — | — | Run V2-HOME-09 |

### ME · Menu, identity and support

Read P5, E5. Dependency guidance — CORE + HOME routes.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-ME-01 | TODO | Rebuild Menu in documented order | UI | — | — | — | Run V2-ME-01 |
| [ ] | V2-ME-02 | TODO | Implement private account profile | UI | — | — | — | Run V2-ME-02 |
| [ ] | V2-ME-03 | TODO | Reserve unique handles | DB | — | — | — | Run V2-ME-03 |
| [ ] | V2-ME-04 | TODO | Implement photo lifecycle | SEC | — | — | — | Run V2-ME-04 |
| [ ] | V2-ME-05 | TODO | Complete auth provider journeys | LIVE | — | — | — | Run V2-ME-05 |
| [ ] | V2-ME-06 | TODO | Implement account and sync controls | UI | — | — | — | Run V2-ME-06 |
| [ ] | V2-ME-07 | TODO | Publish accurate About content in the candidate | CONFIG | — | — | — | Run V2-ME-07 |
| [ ] | V2-ME-08 | TODO | Configure Buy Me a Tea per channel | CONFIG | — | — | — | Run V2-ME-08 |
| [ ] | V2-ME-09 | TODO | Safeguard export and deletion | SEC | — | — | — | Run V2-ME-09 |

### GROUP · Groups home, people and roles

Read G1–G3, E3–E4. Dependency guidance — CORE and HOME, connected identity depends on ME.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-GROUP-01 | TODO | Build Groups home | UI | — | — | — | Run V2-GROUP-01 |
| [ ] | V2-GROUP-02 | TODO | Build minimal creation | UI | — | — | — | Run V2-GROUP-02 |
| [ ] | V2-GROUP-03 | TODO | Create local-only group | PHONE | — | — | — | Run V2-GROUP-03 |
| [ ] | V2-GROUP-04 | TODO | Convert local to shared once | SYNC | — | — | — | Run V2-GROUP-04 |
| [ ] | V2-GROUP-05 | TODO | Implement Overview and navigation | UI | — | — | — | Run V2-GROUP-05 |
| [ ] | V2-GROUP-06 | TODO | Implement friendship lifecycle | SEC | — | — | — | Run V2-GROUP-06 |
| [ ] | V2-GROUP-07 | TODO | Implement targeted invitations | SEC | — | — | — | Run V2-GROUP-07 |
| [ ] | V2-GROUP-08 | TODO | Implement QR and link join | LIVE | — | — | — | Run V2-GROUP-08 |
| [ ] | V2-GROUP-09 | TODO | Link a manual participant | SYNC | — | — | — | Run V2-GROUP-09 |
| [ ] | V2-GROUP-10 | TODO | Handle joining, departure and removal | SEC | — | — | — | Run V2-GROUP-10 |
| [ ] | V2-GROUP-11 | TODO | Enforce the role matrix | DB | — | — | — | Run V2-GROUP-11 |
| [ ] | V2-GROUP-12 | TODO | Transfer manager authority | SYNC | — | — | — | Run V2-GROUP-12 |
| [ ] | V2-GROUP-13 | TODO | Recover an unavailable manager | SEC | — | — | — | Run V2-GROUP-13 |

### MONEY · Ledger and settlement

Read M1–M4, G4. Dependency guidance — CORE contracts, can start before connected screens.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-MONEY-01 | TODO | Build exact money and split engine | UNIT | — | — | — | Run V2-MONEY-01 |
| [ ] | V2-MONEY-02 | TODO | Build manager calculator entry | UI | — | — | — | Run V2-MONEY-02 |
| [ ] | V2-MONEY-03 | TODO | Validate direct expenses | UNIT | — | — | — | Run V2-MONEY-03 |
| [ ] | V2-MONEY-04 | TODO | Track shared deposits and purchases | DB | — | — | — | Run V2-MONEY-04 |
| [ ] | V2-MONEY-05 | TODO | Combine fund and personal payers | UNIT | — | — | — | Run V2-MONEY-05 |
| [ ] | V2-MONEY-06 | TODO | Track refunds and corrections | UNIT | — | — | — | Run V2-MONEY-06 |
| [ ] | V2-MONEY-07 | TODO | Track sponsors and fund custody | UNIT | — | — | — | Run V2-MONEY-07 |
| [ ] | V2-MONEY-08 | TODO | Generate settlement suggestions | UNIT | — | — | — | Run V2-MONEY-08 |
| [ ] | V2-MONEY-09 | TODO | Record partial and complete payments | SYNC | — | — | — | Run V2-MONEY-09 |
| [ ] | V2-MONEY-10 | TODO | Implement unlinked settlement evidence | UI | — | — | — | Run V2-MONEY-10 |
| [ ] | V2-MONEY-11 | TODO | Support reimbursements and unused cash | UNIT | — | — | — | Run V2-MONEY-11 |
| [ ] | V2-MONEY-12 | TODO | Enforce ledger conservation | UNIT | — | — | — | Run V2-MONEY-12 |
| [ ] | V2-MONEY-13 | TODO | Keep Personal separate by default | DATA | — | — | — | Run V2-MONEY-13 |
| [ ] | V2-MONEY-14 | TODO | Allow opt-in private matching | SYNC | — | — | — | Run V2-MONEY-14 |

### COMMS · Proposals, issues and communication

Read G4–G5. Dependency guidance — GROUP and MONEY contracts.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-COMMS-01 | TODO | Submit and manage proposals | UI | — | — | — | Run V2-COMMS-01 |
| [ ] | V2-COMMS-02 | TODO | Approve or link proposals once | SYNC | — | — | — | Run V2-COMMS-02 |
| [ ] | V2-COMMS-03 | TODO | Open a contextual issue | UI | — | — | — | Run V2-COMMS-03 |
| [ ] | V2-COMMS-04 | TODO | Discuss and correct | SYNC | — | — | — | Run V2-COMMS-04 |
| [ ] | V2-COMMS-05 | TODO | Enforce creator-only resolution | DB | — | — | — | Run V2-COMMS-05 |
| [ ] | V2-COMMS-06 | TODO | Handle an absent creator | SEC | — | — | — | Run V2-COMMS-06 |
| [ ] | V2-COMMS-07 | TODO | Deliver inbox and announcements | SYNC | — | — | — | Run V2-COMMS-07 |
| [ ] | V2-COMMS-08 | TODO | Verify push and reminders | LIVE | — | — | — | Run V2-COMMS-08 |
| [ ] | V2-COMMS-09 | TODO | Moderate content and receipts | SEC | — | — | — | Run V2-COMMS-09 |

### TOOLS · Templates, reports and closing

Read G6, M5–M6. Dependency guidance — MONEY + GROUP + COMMS.

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-TOOLS-01 | TODO | Complete Trip template | UI | — | — | — | Run V2-TOOLS-01 |
| [ ] | V2-TOOLS-02 | TODO | Complete Dining template | UNIT | — | — | — | Run V2-TOOLS-02 |
| [ ] | V2-TOOLS-03 | TODO | Complete Custom template | UI | — | — | — | Run V2-TOOLS-03 |
| [ ] | V2-TOOLS-04 | TODO | Complete Mess template | UNIT | — | — | — | Run V2-TOOLS-04 |
| [ ] | V2-TOOLS-05 | TODO | Lock periods and carry forward | DATA | — | — | — | Run V2-TOOLS-05 |
| [ ] | V2-TOOLS-06 | TODO | Complete Household template | SYNC | — | — | — | Run V2-TOOLS-06 |
| [ ] | V2-TOOLS-07 | TODO | Complete Event and club template | UI | — | — | — | Run V2-TOOLS-07 |
| [ ] | V2-TOOLS-08 | TODO | Complete Project template | UNIT | — | — | — | Run V2-TOOLS-08 |
| [ ] | V2-TOOLS-09 | TODO | Complete Construction template | UNIT | — | — | — | Run V2-TOOLS-09 |
| [ ] | V2-TOOLS-10 | TODO | Implement statements and exports | DATA | — | — | — | Run V2-TOOLS-10 |
| [ ] | V2-TOOLS-11 | TODO | Complete review, settlement and archiving | SYNC | — | — | — | Run V2-TOOLS-11 |
| [ ] | V2-TOOLS-12 | TODO | Reopen without financial drift | SYNC | — | — | — | Run V2-TOOLS-12 |

### SHIP · Reliability, distribution and handoff

Read E5–E6 and all acceptance gates. Dependency guidance — Continuous checks throughout. Final readiness depends on every relevant item..

| Done | ID | State | Action | Route | Evidence | Command or device | Revision | Next |
|---|---|---|---|---|---|---|---|---|
| [ ] | V2-SHIP-01 | TODO | Run CI and reproducible clean installation | BASE | — | — | — | Run V2-SHIP-01 |
| [ ] | V2-SHIP-02 | TODO | Exercise cross-device convergence | SYNC | — | — | — | Run V2-SHIP-02 |
| [ ] | V2-SHIP-03 | TODO | Validate retention and backup recovery | DATA | — | — | — | Run V2-SHIP-03 |
| [ ] | V2-SHIP-04 | TODO | Test accessibility and localization | PHONE | — | — | — | Run V2-SHIP-04 |
| [ ] | V2-SHIP-05 | TODO | Check performance on realistic hardware | PERF | — | — | — | Run V2-SHIP-05 |
| [ ] | V2-SHIP-06 | TODO | Verify Android offline preview | PHONE | — | — | — | Run V2-SHIP-06 |
| [ ] | V2-SHIP-07 | TODO | Verify Android connected build | LIVE | — | — | — | Run V2-SHIP-07 |
| [ ] | V2-SHIP-08 | TODO | Verify iPhone and iPad | APPLE | — | — | — | Run V2-SHIP-08 |
| [ ] | V2-SHIP-09 | TODO | Verify Mac web and PWA | WEB | — | — | — | Run V2-SHIP-09 |
| [ ] | V2-SHIP-10 | TODO | Audit policies and privacy | SEC | — | — | — | Run V2-SHIP-10 |
| [ ] | V2-SHIP-11 | TODO | Check stage rollout and rollback | DATA | — | — | — | Run V2-SHIP-11 |
| [ ] | V2-SHIP-12 | TODO | Record physical and simulated evidence separately | CONFIG | — | — | — | Run V2-SHIP-12 |
| [ ] | V2-SHIP-13 | TODO | Prepare candidate and support runbook | CONFIG | — | — | — | Run V2-SHIP-13 |
| [ ] | V2-SHIP-14 | TODO | Reconcile tracker and hand off | CONFIG | — | — | — | Run V2-SHIP-14 |

## Append-only evidence history

| Date and offset | ID | Old → new | Revision | Command or device | Evidence | Expected / actual | Next action |
|---|---|---|---|---|---|---|---|

## Candidate readiness

| Target | State | Required next proof |
|---|---|---|
| Personal offline | TODO | Restore test, guest boot, calculator, migration and lossless recovery |
| Account and sync | TODO | Empty and populated account imports, verified second device, identity isolation |
| Local Groups | TODO | Zero-network group creation, ledger invariants and restart |
| Connected Groups | TODO | Role boundaries, communications, concurrency, handover, close and reopen |
| Android | TODO | Offline preview and separate connected build on real device |
| iPhone | TODO | Signed install, system callbacks, assistive technology |
| iPad | TODO | Native adaptation, large text and multiwindow |
| Mac web / PWA | TODO | Current supported browsers, persistence, offline reload and keyboard |
| About and support | TODO | Approved developer details and platform-specific channel configuration |
| Overall release | TODO | All required outcomes, evidence, residual risks, operational support and rollback review |

**Next implementation action** — start V2-BASE-01 in the real checkout. This document itself authorizes no external release.

---

**ledger-fixtures.json**

# Synthetic monetary fixtures

```json
{
  "edition": "Spendly V2 synthetic acceptance data",
  "currency": "BDT",
  "unit": "poisha",
  "minorUnitsPerTaka": 100,
  "notes": "All monetary values are integer minor units. T values are sent minus received. Suggested transfers and fund returns are future actions and excluded from expected current balances. Member arrays share index order. Missing components are zero.",
  "ledgers": [
    {
      "id": "TRIP-01",
      "members": [
        "Rakib",
        "Shoaib",
        "Rifa",
        "Rafi",
        "Ziad"
      ],
      "pocket": [50000, 100000, 20000, 0, 200000],
      "deposits": [0, 0, 0, 0, 0],
      "shares": [74000, 74000, 74000, 74000, 74000],
      "fundSpend": 0,
      "expectedClaims": [-24000, 26000, -54000, -74000, 126000],
      "expectedFund": 0,
      "expectedExpense": 370000,
      "suggestedPeerTransfers": [
        [
          "Rafi",
          "Ziad",
          74000
        ],
        [
          "Rifa",
          "Ziad",
          52000
        ],
        [
          "Rifa",
          "Shoaib",
          2000
        ],
        [
          "Rakib",
          "Shoaib",
          24000
        ]
      ]
    },
    {
      "id": "PARTIAL-01",
      "members": [
        "Rakib",
        "Shoaib",
        "Rifa",
        "Rafi",
        "Ziad"
      ],
      "pocket": [50000, 100000, 20000, 0, 200000],
      "deposits": [0, 0, 0, 0, 0],
      "shares": [74000, 74000, 74000, 74000, 74000],
      "fundSpend": 0,
      "expectedClaims": [-24000, 26000, -54000, -44000, 96000],
      "expectedFund": 0,
      "expectedExpense": 370000,
      "confirmedPeerTransfers": [
        [
          "Rafi",
          "Ziad",
          30000
        ]
      ]
    },
    {
      "id": "FUND-01",
      "members": [
        "Rakib",
        "Shoaib",
        "Rifa",
        "Rafi",
        "Ziad"
      ],
      "pocket": [0, 0, 0, 0, 0],
      "deposits": [100000, 100000, 100000, 100000, 100000],
      "shares": [70000, 70000, 70000, 70000, 70000],
      "fundSpend": 350000,
      "expectedClaims": [30000, 30000, 30000, 30000, 30000],
      "expectedFund": 150000,
      "expectedExpense": 350000,
      "suggestedFundReturns": [30000, 30000, 30000, 30000, 30000]
    },
    {
      "id": "MIX-01",
      "members": [
        "Rakib",
        "Shoaib",
        "Rifa",
        "Rafi",
        "Ziad"
      ],
      "pocket": [0, 50000, 0, 0, 0],
      "deposits": [100000, 100000, 100000, 100000, 100000],
      "shares": [80000, 80000, 80000, 80000, 80000],
      "fundSpend": 350000,
      "expectedClaims": [20000, 70000, 20000, 20000, 20000],
      "expectedFund": 150000,
      "expectedExpense": 400000,
      "suggestedFundReturns": [20000, 70000, 20000, 20000, 20000]
    },
    {
      "id": "MESS-01",
      "members": [
        "Rakib",
        "Shoaib",
        "Rifa"
      ],
      "pocket": [0, 0, 0],
      "deposits": [150000, 150000, 150000],
      "shares": [130000, 180000, 130000],
      "fundSpend": 440000,
      "expectedClaims": [20000, -30000, 20000],
      "expectedFund": 10000,
      "expectedExpense": 440000,
      "mealCounts": [10, 15, 10],
      "groceryCost": 350000,
      "rent": 90000,
      "expectedPerMeal": 10000
    },
    {
      "id": "ROUND-01",
      "members": [
        "Rakib",
        "Shoaib",
        "Rifa"
      ],
      "pocket": [10000, 0, 0],
      "deposits": [0, 0, 0],
      "shares": [3334, 3333, 3333],
      "fundSpend": 0,
      "expectedClaims": [6666, -3333, -3333],
      "expectedFund": 0,
      "expectedExpense": 10000,
      "weights": [1, 1, 1]
    },
    {
      "id": "SPONSOR-01",
      "members": [
        "Rakib",
        "Shoaib"
      ],
      "pocket": [70000, 0],
      "deposits": [0, 0],
      "shares": [50000, 50000],
      "fundSpend": 30000,
      "expectedClaims": [35000, -35000],
      "expectedFund": 0,
      "expectedExpense": 100000,
      "externalReceived": 30000,
      "subsidies": [15000, 15000]
    }
  ],
  "personal": [
    {
      "id": "OPEN-01",
      "accountOpening": 500000,
      "deviceOpening": 500000,
      "accountExpenses": [30000],
      "deviceExpenses": [20000],
      "expectedSeparateTotal": 950000,
      "expectedCombinedOneOpening": 450000,
      "chosenClosing": 455000,
      "expectedAdjustment": 5000,
      "expectedExpense": 50000
    },
    {
      "id": "HOME-01",
      "walletBefore": 1325400,
      "days": 12,
      "todayBefore": 178800,
      "expectedDailyBefore": 110450,
      "expression": "63-20",
      "expectedAmount": 4300,
      "expectedAfter": 1321100,
      "expectedDailyAfter": 110092,
      "expectedTodayAfter": 183100
    }
  ]
}
```

## Personal addendum — History timestamp (approved 2026-12-23, 22:45)
**SP-HIST-TIME / PQA-039 (NOW):** Show the saved time in History rows and transaction details, compact 12-hour AM/PM. Use actual stored creation time marked Logged, only when both instants are complete, calendar-valid and correspond to the recorded wallet-local day. An old, date-only, invalid or cross-day historical/imported record must not acquire a guessed occurrence timestamp. Same-day CSV imports may carry synthetic noon for ordering; if a truthful recorded creation instant exists, label it Logged, never purchase time. No schema migration, date, owner, ledger or backup mutations. Preserve wallet/timezone and legacy grouping. Unit tests plus one isolated native QA transaction and exact cleanup.

### REGISTER
```text
id|scope|link|priority|route|objective|acceptance
SP-HIST-TIME|NOW|PERSON-10|M|UI|History logged time|Show wallet-local persisted logged time in 12-hour format in History and details. Reject unsupported or inconsistent timestamps, never infer occurrence time from date-only or import. Verify synthetic new record, timezone boundaries, cleanup and no ledger migration.
```
