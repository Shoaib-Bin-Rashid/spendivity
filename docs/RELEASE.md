# Spendly release review, 19 December 2026

**Hold release.** The [checklist](SPENDLY-STATUS.md) tracks 29 verified, 47 partial and 9 blocked tasks. [Test results, performance and full logs](qa-20261219-114625/REPORT.md) cover this local build. The [previous report](run-1249/RELEASE-1218.md) describes an earlier version.

## Installation and verification

Use Node 22.22.3 and run `npm ci --legacy-peer-deps` with registry access. Leave .env absent for guest mode. Run `npm run web` for development or serve dist/web at the origin root with SPA fallback on localhost or HTTPS. Run `npm run release:check -- --apk` on a configured Mac for sequential checks and a new timestamped report. The check returns nonzero if any stage fails. Only the available installed dependency tree was tested here.

129 tests passed including all 23 acceptance fixtures. The two opt-in cases ran separately as a benchmark and three SQLite process launches. Desktop p95 commit plus metrics was 33.80 ms on 10,000 rows. Browser launch aborted with SIGABRT. Run `npm run test:web` with Python Playwright and Chromium, compare screenshots to Spendly-Codex/Home-reference.png and verify offline reload, keyboard, accessibility and switching accounts before release.

## Builds

All 143 files listed by dist/SHA256SUMS passed verification. Android and iOS exports are Metro bundles. No installable binary was produced.

- For internal Android testing use JDK 17, Android SDK with platforms and build tools, Gradle dependency access and `npm run apk`. The script checks the signature, package ID and embedded bundle before copying dist/Spendly-preview.apk. The preview uses Expo's generated test signing configuration. The manual preview workflow has not run. Verify installation with adb, disconnect the network, then cold start, post, edit, undo and reopen. Production AAB requires approved signing and the production profile in eas.json.
- iPhone and iPad need Xcode and provisioning or an authorized EAS build. Verify safe areas, text scaling, appearance, provider callbacks and cold start on hardware.

## Connected setup

Copy .env.example to .env in private development storage. Configure EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY with public client values only. Use a disposable Supabase project. Snapshot first. Apply 0001 through 0005 in supabase/migrations in order, once, with all clients upgraded together. Enable Email, Google and Apple plus authorized callback URLs spendly://auth/callback, spendly-preview://auth/callback, spendly-development://auth/callback and the exact local web origin. Use {{ .Token }} in signup, recovery and login OTP templates. Test account removal with disposable users only. Migration 0005 requires a matching owner and an OTP within five minutes. Cloud deletion leaves device data behind. Keep providers off until configured. npm run test:db uses a temporary socket-only PostgreSQL cluster and simulated auth identity. Homebrew PG18 initdb failed shared memory permissions here. Validate owner policies and revisions, provider cancellation, two real clients, pagination, loss of acknowledgement and offline conflicts before shipping.

## Data handling and recovery

Wallets, notes, dates, categories, amounts and expressions live in SQLite or IndexedDB. These stores are not app encrypted. PIN is a UI barrier. Native sessions use SecureStore, web sessions use localStorage. Sign-out retains pending data by owner. Guest copy requires explicit selection and keeps originals. Copy receipts are device-local. Plans and settings stay local. Export files contain private financial data. Protect them separately and avoid sharing personal logs.

Before upgrading export JSON and retain the prior installation and database snapshot. Validate in an empty guest installation through More and Export data. Compare wallet balances, dates, transfers, plans and counts. JSON v2 includes plans. Settings, deleted rows and custom category catalog metadata are outside the backup. CSV preview is read-only. Guest restore merges by stable ID. Rollback covers unchanged additions in the most recent recorded import. Conflicting edits or linked records may prevent reversal.

If recovery fails, stop writes, preserve storage and restore the matching client and database snapshot in isolation. For support record platform, app version, steps with synthetic values and redacted errors. Never send tokens, personal backups or live ledger screenshots.

Remaining gaps include plan and category metadata replication, native reminders and biometric fallback, full localization, large history paging, real account lifecycle and device testing. No production action was taken.

## Phone review

Use a dedicated test phone with synthetic data and notifications hidden. Enable USB debugging, authorize the trusted computer and check `adb devices`. With the verified preview installed and open, run `python3 scripts/phone-shot.py` for each state. The script checks preview focus before and after capture. PNG files include system UI and stay in dist/phone. Review for personal information before sharing. Compare both themes and verify balance, spending today and daily allowance after posting, undo and offline restart.

[Expo Go and native debug instructions](DEVICE.md). Both prebuilds passed. Eight OAuth tests use a simulated SDK and browser.
