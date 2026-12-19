# Spendly • Product and engineering contract

## Product promise

Open the calculator, type 500, tap Spend, put the phone away. Four taps from a ready screen. A person who wants details can add them before or after posting. Recording never depends on a network response. Android is the first release candidate. Deliver iPhone, iPad and a responsive installable Mac web experience from the same domain layer. Keep this a personal ledger. Transfers record movements the user already made. There is no bank connection or movement of real money.

## Locked home layout

Use Home-reference.png as a visual baseline. Implement actual components, never a screenshot background. The three views show light, dark and the More sheet. Preserve order and muscle memory across themes and languages.

1. Safe area then horizontally snapping wallet cards. Each has icon, wallet name, remaining balance, days left, Spent today and Avg/day. Show a sliver of the next card and accessible page position if multiple exist. Tap opens wallet detail. Swipe only on cards. Also provide a list switcher via Wallets. Announce selected wallet and use it consistently for totals and posting. Selecting another wallet keeps the expression, refreshes currency and clears incompatible metadata. Disable posting while switching, then name the destination in feedback. Hide carousel decoration with one wallet.
2. Right-aligned live expression with accent operators above a larger result. Show a single typed number only once. Display zero while empty. Long expressions scroll horizontally, keeping the last input visible. Use tabular numbers. The display doubles as a reserved status area for validation and receipt feedback without moving keys.
3. One compact labeled row immediately above keys, in order History, Wallets, Insights, More. Icons plus text, generous hit areas. No second navigation bar. Back returns to the same expression and wallet. A cold launch returns to the calculator after onboarding.
4. Five fixed rows of circular keys. Maintain the exact order below. No memory row, equals, 00, mode toggle, ads, required categories or popups during normal posting.

| 1 | 2 | 3 | 4 |
|---|---|---|---|
| AC | Backspace | Note and category icon | ÷ |
| 7 | 8 | 9 | × |
| 4 | 5 | 6 | − |
| 1 | 2 | 3 | + |
| Income | 0 | . | Spend |

5. Note opens optional details with category, short note, date/time and wallet. Apply changes only to draft. Cancel restores it. Spend and Income post directly. Use mint for Income and coral for Spend with dark readable labels. Provide Bangla \u0986\u09df and \u0996\u09b0\u099a. Never use color alone.
6. Follow System by default. Light uses white, subtle gray numbers, pale mint wallet card. Dark uses pure black, charcoal keys, deep forest wallet card and mint figures. Start with light #FFFFFF/#F2F3F4/#E2F9EB and dark #000000/#252525/#153827. Suggested actions #A4F2BF and #FF947F. Check contrast. Reuse current tokens when appropriate. Use 16–20 dp outer margins, 8–12 dp gaps and 48 dp minimum tap targets. Adapt spacing before reducing type. Respect font scaling, reduced motion, screen readers, insets and landscape. Allow scroll or collapse secondary stats if needed to preserve reachability. On tablets and desktop keep keypad comfortably sized beside wallet overview or history. Support pointer, keyboard digits, operators, Escape and Backspace. Enter alone must never post money.
7. Every screen needs meaningful empty, populated, loading, offline, validation and failure states as applicable. No fake balances or placeholder buttons in release. Navigation dismissals and backgrounding retain in-progress entry in memory. Do not mix drafts between accounts.

## Onboarding and accounts

Welcome offers Get Started and Already have an account? Sign In. Wallet creation defaults to Cash, BDT, 30 days including today and device timezone, falling back to Asia/Dhaka. Name and currency are editable. Allow an explicit zero opening amount. Show the exact end date. Save once locally. Offer Google, Apple, email or clearly visible Continue Offline. Optional auth cancellation returns to the local wallet. Persist completion across restarts. Existing account login restores its workspace before offering new setup. If restore fails offer retry and isolated offline use, never overwrite remote data.

Email flow includes registration, verification when required, sign-in, reset and recovery. Handle provider cancellation, expired links, app return, session refresh, sign-out, account switch and explicit account deletion with reauthentication and a clear scope preview. Account deletion testing uses disposable accounts only. Offer data export first. Support offline guest mode with device-only data warning. Never silently attach guest records to an existing account. Preview counts, let the app user import or keep separate, and preserve the source until verified. This consent is a product interaction, not a coding milestone.

## Calculator and ledger

- Parse normalized Latin or Bangla digits with a constrained decimal grammar. No runtime evaluation of user code. Use exact rational or equivalent decimal arithmetic through the full expression. Multiplication and division precede addition and subtraction. Equal precedence evaluates left to right. Leading decimal inserts zero. Replace a trailing operator if another is pressed. Ignore a second decimal point within an operand. Backspace removes one character. AC clears draft and optional details only.
- Reject empty, incomplete, zero, negative, invalid, division by zero, overflow and rounded-to-zero posts with a helpful inline reason. Allow a positive expense larger than balance and explicitly show shortfall. Limit new drafts to 120 characters and 12 fractional digits per operand. Reject overflow visibly without silent truncation. Default maximum transaction is 9,000,000,000,000,000 minor units or a smaller existing safe storage limit. Keep totals exact too.
- Round half up once at final currency precision. Persist positive integer minor units and a separate kind. Use exact strings at JSON boundaries. BDT has 100 poisha per taka. Format localized output without binary floating-point drift. Save original expression and normalized result. Never reevaluate a past record to obtain its posted value.
- Use one stable draft ID per intended commit. Lock synchronously on press, atomically write ledger and sync intent, then refresh all views and clear draft. On uncertain outcome reread by ID before retry. On failure preserve input and offer Retry. Do not discard legitimate identical consecutive purchases. Brief haptic only after success if enabled.
- Nonblocking receipt for about six seconds with amount, wallet, Edit and Undo. Undo targets that ID once, including after sync, and preserves new input. Editing requires fresh record version. Reports and all affected wallets/dates update on edits, moves, deletions and reversals. Never both remove a row and count a reversal twice.

## Budgets, wallet lifecycle and reporting

- Each wallet owns currency, timezone, opening amount and dated budget periods. Durations 7, 15, 30 days, end of month or custom inclusive end. No separate mandatory spending cap. Show exact dates and prevent overlapping periods. Opening amount is never earned income. Correct it through a distinct adjustment with history.
- Balance = opening + adjustments + income − expenses + inbound transfers − outbound transfers. Only active, committed effects count. Spent today sums expenses for the selected wallet's local calendar date. A period controls daily guidance, never historical balance. Average = current balance divided by inclusive remaining calendar days. Show a shortfall instead of negative guidance. Recalculate on local midnight, resume, sync and changes. Expired periods show Period ended and Renew. Continue recording. Renewal preserves money without creating income. Last day divisor is one.
- Store UTC timestamps plus effective local date and wallet timezone for reproducible daily grouping. Preserve explicit backdated dates. Disallow future posted records and dates before wallet creation unless importing valid historical data with a matching opening date. Use calendar math across DST, leap days and month ends. Keep timezone changes explicit.
- Create, reorder, rename, switch, change icon, archive and restore wallets. Keep a usable active wallet. Block destructive deletion of wallets with history, allow empty wallet removal after confirmation. Currency changes after posting require a new wallet. Same-currency transfers between different wallets have one canonical record with source and destination. Create, edit, undo or delete atomically. Derive both wallet effects from it. Never count as income or expense. Group totals by currency, no pretend conversion.
- History groups by date with search, date range, type, wallet, amount, category and Uncategorized filters. Offer detail, edit, move, delete with recovery, duplicate into draft and bulk categorization. Preserve filters on return. Show original expression and notes. Use indexed, paginated lists. One-tap repeat loads a draft for explicit posting. Optional category suggestions use prior confirmed choices and context, never amount alone.
- Insights provides Today, 7 days, 30 days, custom and all-time filters. Show income, expenses, net, trend, category share including Uncategorized, average daily spend including zero days, highest expense, prior equal-period change and per-wallet comparison. Handle empty periods and zero baselines. Distinguish average spent from remaining daily guidance. Provide accessible text equivalents. Optional pace and streaks live here only. Allow opt-out. No notifications by default.

## More sheet and connected features

Use a dismissible, scrollable sheet with handle, close control, Android Back, focus management and labeled rows. Match reference grouping. Expose additional features below the initial fold or in the indicated parent screen. All items must work.

| Location | Required workflows |
|---|---|
| Money / Transfers | Source, destination, amount, date, note, preview and confirm. Link to both wallets. |
| Money / Budgets | All periods, edit dates, renew, pace, and savings goals with name, target, due date and manual progress. Goal allocation is planning metadata with no duplicate expense. |
| Money / Recurring payments | Income and expense schedules, weekly or monthly, start/end, next due, pause, resume, skip, edit, delete. Clamp to last valid day and restore original day next month. Default to due reminders with manual confirm. Each occurrence can post once across devices. Catch up missed dates on resume. |
| Money / Debt and lending | Person alias, borrowed or lent amount, due date, partial payments, amount outstanding and history. Record principal flows once as dedicated wallet effects, separate from ordinary income and expense. Borrow and recover increase cash, lend and repay reduce it. Prevent overpayment. Extend balance formula with these signed movements. |
| Organize / Categories | Defaults such as Food, Transport, Bills and Salary. Custom categories, rename, merge, archive and reassignment. Keep historical totals intact. |
| Organize / Templates | Save common drafts, edit, load and remove. Reuse with current date and verify the wallet still exists. |
| Organize / Export data | CSV reporting and versioned JSON backup, restore and import. Preview mapping and invalid rows. Deduplicate by stable IDs and file provenance. Never infer duplicates by amount. |
| App / Account & sync | Profile, providers, pending count, last success, retry, conflicts, local-only explanation, sign-out and account deletion. |
| App / Settings | System/light/dark, Bangla/English, numeral style, default currency, privacy mask, biometric or platform lock where available, haptics, reminders, data controls and accessible help. Request notification permission only on opt-in. Mask amounts in notifications by default. |

## Implementation decisions

Prefer existing compatible Expo, React Native, TypeScript, router, local SQLite, Supabase and current test runner. Avoid needless rewrites. Keep calculation, validation, reports and reconciliation pure and shared. Use a durable IndexedDB or equivalent adapter on web, with explicit storage error handling and offline application shell. Cache no private API responses in a shared worker. Test browser reload and multi-tab updates. On Mac target responsive web and installability. Native macOS distribution is outside scope.

Suggested records include workspace, profile, wallet, budget period, category, transaction, transfer, schedule, occurrence, goal, loan, repayment, template, settings, outbox and sync cursor. Map these to existing data without duplicating sources of truth. Give every replicated entity an owner, stable ID, version, timestamps and deletion marker. Enforce ownership across references and write paths. Index wallet/date, owner/version, category, pending work and unique occurrence identity. Maintain migration and restore tests from existing versions. Preserve IDs and precision. Avoid destructive resets.

Use durable outbox plus idempotent server operations. Keep transaction and outbox write in one local transaction. Push dependent records in order. Pull by server-issued monotonic cursor with pagination and resumable checkpoints. Acknowledge only after durable apply. Realtime signals trigger catch-up. Also reconcile on startup, resume, reconnect and manual refresh. Retry transient failures with bounded exponential delay and jitter. Expose persistent errors. Never rely on client wall clocks for ordering. Retain tombstones or force full reconciliation for stale clients. On edit/edit or edit/delete preserve both versions and require explicit resolution before applying conflicting money changes. No silent resurrection or balance duplication. Handle a transfer as one operation. Guest import and recurrence use deterministic idempotency keys.

Apply Supabase ownership policies to every relevant table and operation, including server functions. Validate input on both sides. Use public client configuration only. Keep native session material in secure platform storage. Document actual storage protections and limitations. Isolate caches, local partitions and sync queues on sign-out. Preserve unresolved changes for the original account. Redact sensitive logs and crash reports. Use safe CSV quoting and spreadsheet formula protection for text, typed money columns, explicit currency and UTF-8 Bangla. Backup excludes credentials, sessions and diagnostics. Validate schema and references before atomic restore into an isolated workspace. Warn about sensitive exported files. Provide restore rollback and no silent overwrite.

Release deliverables include a reproducible Android preview APK and production AAB where tooling and signing permit, an iOS build or simulator evidence, tablet layouts, a Mac web build, environment template, local backend setup, migrations, verification scripts, CI, release notes, privacy/data inventory, support and recovery guide, and a rollback plan. Do not publish. AI advice, bank integrations, third-party ad tracking, public sharing and paid dependencies are outside scope.
