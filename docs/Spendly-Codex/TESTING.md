# Spendly verification and release protocol

## Evidence rules

Implement runnable tests in the repository. The included JSON is a set of independent expectations. Write a data-driven adapter against the real parser and repository. Never implement application behavior by reading fixtures. Use the existing test runner and phone automation stack where available. Add equivalent tooling for missing layers. Use test-only clock and ID injection. Use synthetic accounts and empty test environments only. Never run reset scripts on a linked live database.

Before edits capture baseline commands and exit codes. Per slice run affected tests, type checking and lint. After major integrations run the whole suite including migration, access policy, offline and platform build checks. For each failure reproduce, fix, add a regression, rerun affected checks and then the complete gate. Do not weaken checks to produce green results. Record unresolved environment failures with precise reproduction steps. Report skips, flakes and mock-only results.

## Golden flow

Freeze at local noon on 18 December 2026 in Asia/Dhaka. Cash starts at \u09f33,000, end date 27 December inclusive. Use the app's real command handlers in order. Repeat with network disabled, reopening after each durable operation. For the restart variant use History to undo income when the short receipt has expired.

| Step | Operation | Balance | Today | Avg/day |
|---|---|---:|---:|---:|
| 0 | Open Cash | 3,000 | 0 | 300 |
| 1 | 500 Spend | 2,500 | 500 | 250 |
| 2 | 30 + 50 Spend | 2,420 | 580 | 242 |
| 3 | 12 × 120 Spend | 980 | 2,020 | 98 |
| 4 | 2000 Income | 2,980 | 2,020 | 298 |
| 5 | Undo step 4 | 980 | 2,020 | 98 |
| 6 | Edit step 3 to 12 × 100 | 1,220 | 1,780 | 122 |
| 7 | Advance one day | 1,220 | 0 | 135.56 |

The screenshot is a separate display fixture. To show \u09f33,000 left and \u09f3250 spent today, open with \u09f33,250 and post \u09f3250. Type 350+300+300+40. Preview is \u09f3990. Before pressing Spend balance stays \u09f33,000. After pressing Spend expect \u09f32,010, today \u09f31,240 and average \u09f3201. Undo restores all three numbers.

## Required scenarios

Automate deterministic scenarios at the lowest meaningful layer and cover the main journeys end to end. Include negative assertions, database counts and accessibility labels. Keep an evidence table keyed to these IDs.

| ID | Exercise | Required outcome |
|---|---|---|
| T01 | New guest, zero opening, force quit before and after setup | Resume safely, one wallet, no repeat onboarding after success |
| T02 | Existing sign-in, provider cancellation, failed restore | No empty remote overwrite or duplicate default wallet |
| T03 | All acceptance.json expressions, trailing operators, repeated decimal, AC, backspace, 121 characters | Correct preview or inline rejection, no automatic ledger write |
| T04 | Rapid double Spend and simultaneous Income, then type and post identical value again | First draft writes once, second intentional draft succeeds |
| T05 | Kill app before local commit, after commit before receipt, then retry | Zero or one complete durable record per intent, never partial |
| T06 | Simulate full storage or failed local write | Draft intact, no success feedback or changed totals, retry once |
| T07 | Add category and note, cancel, post, edit, Undo while typing next amount | Correct row affected, new draft survives, optional metadata reset |
| T08 | Switch wallet mid-expression, switch rapidly, archive active wallet | Visible stable destination matches only posted wallet |
| T09 | End date today, next midnight, DST boundary, leap February, renewal, backdating | Calendar-day counts correct, no invalid division or added money |
| T10 | Spend beyond balance and then receive income | Negative balance displayed, guidance recovers, expenses unchanged by income |
| T11 | Transfer \u09f3400 from Cash \u09f31,000 to Bank \u09f3200, then edit and undo | \u09f3600 and \u09f3600 after transfer, combined \u09f31,200 throughout, no report income |
| T12 | Try same wallet, incompatible currency, archived destination | No partial transfer or misleading conversion |
| T13 | Search Bangla notes, filter date, bulk categorize, move and delete | All historic summaries and category totals reconcile |
| T14 | Compare 7 and 30 days, no spending, baseline zero, mixed currencies | No fabricated percentage, NaN or currency mixing |
| T15 | January 31 monthly recurrence, February, March, offline catch-up on two devices | February clamps, March returns to 31, one posted record per occurrence |
| T16 | Borrow 1000, repay 400, try 601, then repay 600 | Outstanding 600 after partial, excess blocked, final principal zero, no income inflation |
| T17 | Lend and recover, edit goal, use template twice, deny notifications | Cash effects correct, planning edits inert, app remains usable |
| T18 | CSV commas, quotes, line breaks, Bengali, formula-like note, leading zeros | Valid safe text export, amounts preserved, imported fields preview correctly |
| T19 | Restore complete backup twice, malformed version and broken references | Stable totals, no duplicates, failure leaves previous workspace intact |
| T20 | Upgrade a populated prior schema, interrupted migration and retry | IDs, balances, dates and pending edits retained |
| T21 | Email registration, verification, reset, expiry, Google and Apple return paths | Verify actual configured providers individually, no stuck routes |
| T22 | Two disposable owners and unauthenticated client exercise normal reads and writes | Own rows work, nonowned and unauthenticated access denied, no leaked subscriptions |
| T23 | Switch A to B with pending A changes, switch back, guest import interrupted | B sees no A data, A resumes safely, import once |
| T24 | Two offline devices add equal expenses, reconnect in both orders | Both intentional records retained, all balances converge |
| T25 | Duplicate delivery, lost acknowledgement, offline Undo, paginated reconnect | Exactly one effect per operation, no missing pages or resurrection |
| T26 | Concurrent edit/edit and edit/delete, long-offline stale device | Visible conflict, both versions preserved, chosen resolution converges |
| T27 | Transfer sync interrupted and resumed | Both wallets always agree on a single transfer, no split application |
| T28 | Sign out, lock, background, export, review logs and delete disposable account | Correct isolation, redacted output, no credentials in backup, deletion verified |
| T29 | Light, dark, system change, English and Bangla, large text, reduced motion | No clipped critical actions, keys reachable and announced, sensible focus |
| T30 | More dismiss, Android Back, tablet rotate, Mac keyboard, reload offline | Draft preserved through navigation, no accidental posting or lost committed rows |
| T31 | Installed Android preview launched offline with Metro stopped | Setup, arithmetic, spend, income, history and restart work independently |
| T32 | New installation, upgrade, backup restore and web cache update | Old records preserved, no test fixtures or stale private pages in production |

## Automation, devices and performance

- Standardize one documented local verification entry point using the repository package manager. Include deterministic install instructions, type check, lint, unit, component, database, integration, policy tests, platform exports and separate device profiles. Add stable accessibility IDs for wallet, expression, keys, receipt and navigation. Include CI for clean installs and isolated tests without production secrets. Make missing mandatory suites visible in the report.
- Run Android UI automation on small 360×640 and typical 412×915 logical screens, iPhone compact and regular, iPad portrait and landscape, and Mac web at narrow and wide sizes. Compare screenshots to the supplied reference in both themes, with More open, details sheet, long numbers, empty states and validation. Verify contrast, font scaling, screen reader order, keyboard-only use and 48 dp targets. Inspect results visually. Record actual devices and OS versions.
- Use compatible Expo Go only for early visual checks. Use a development client for native integrations and OAuth. Exercise a release-like standalone APK on a connected physical Android phone if present. Never wipe the device or overwrite a real personal installation. Use a separate test application ID. Cloud builds only with existing permission and no new cost. A bundle export does not establish successful native runtime behavior.
- Benchmark a release-like build on a named phone with 10,000 synthetic transactions across multiple wallets. Measure at least 100 local commits after warmup. Report p50 and p95 from final tap to durable confirmation, target p95 below 150 ms. Record cold launch to interactive over 10 launches, sustained scrolling and repeated memory observations. No artificial sleeps to simulate speed. Check for main-thread network waits.
- Proposed human pilot with five first-time users using synthetic data. Ask them to record 500, receive 2000, buy 12 tickets at 120, calculate without recording and categorize lunch later. Aim for four of five unassisted, zero unnoticed direction mistakes, practiced median under two seconds from first key for 500 and 15–20 seconds guest setup. Record actual results only. Leave external recruitment and seven-day pilot pending if unavailable. Do not contact people.

## Release gates and final report

Classify each platform separately as verified candidate, partial or blocked. Block release for balance errors, loss, duplication, owner isolation failure, crashes, irreversible migration defects, untested required native behavior or missing release configuration. Provide useful verified artifacts even when distribution remains blocked. Keep all publication steps manual.

Final report must include the following.

1. Revision, changed files, implementation summary and deviations from the brief.
2. Counts of verified, failed and blocked checklist tasks. List all remaining IDs.
3. Commands, exit codes, pass/fail/skip totals and evidence locations. Distinguish simulated, local backend, real provider, browser, simulator and physical-device runs.
4. Screenshot paths, performance numbers and test device details. If missing, write unmeasured.
5. Artifact paths, hashes, install instructions and exact rebuild commands. Include development, preview and production profile status separately.
6. Setup guide covering environment variable names only, provider redirect configuration, local migrations, backup/restore, rollback and unresolved release prerequisites. No passwords, keys, tokens or private financial data.
7. One consolidated list of remaining external actions with reasons, impact and how to rerun verification. If there are no blockers, say so. Never equate implementation with release approval.
