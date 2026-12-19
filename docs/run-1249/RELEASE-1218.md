# Spendly release review, 18 Dec 2026

**Hold release.** Local working tree without Git metadata. Downloaded specifications in Spendly-Codex, supplied second image in run-1249/inspiration.png. SPENDLY-STATUS.md is the current checklist. Prior HANDOFF.md and workflow notes predate these changes.

## Local verification

Use Node 22.22.3 and npm ci --legacy-peer-deps in a clean checkout. Leave .env absent for guest mode. Start with npm run web or npm start for an Expo-compatible device. The installed dependency tree worked. Clean offline installation failed ENOTCACHED for zod, network lookup failed ENOTFOUND. Recheck CI with registry access.

- npm run verify exited 0. Custom Babel source checks and strict TypeScript passed. 89 tests passed, 0 failed. Two opt-in tests were skipped in this command and run separately. See run-1249/final.log. SQLite tests run app SQL via a Node adapter. Supabase uses test doubles.
- All 23 fixtures, the seven-step sequence, receipt retries, failed storage and disk reopen checks passed at command or repository level. See src/domain/acceptance.test.ts, posting.test.ts and restart.test.ts. These checks do not establish actual button behavior.
- npm run benchmark exited 0. On Darwin arm64 Node SQLite, 10,000 synthetic entries, five warmups and 100 measured writes, commit p50/p95 0.37/0.44 ms. Commit plus reread and one wallet calculation 26.13/32.52 ms. Ten database reopen/read cycles 24.70/27.13 ms. Worker RSS samples 150 to 233 MiB. Device launch, scrolling and tap-to-screen times unmeasured. See run-1249/final-bench.log.
- scripts/soak.py with a deadline ISO string within three hours exercises a disposable database. 83 successful cycles, including delayed catch-up runs. Initial temporary path validation failed and was fixed. See run-1249/soak-fixed.log.
- npm run build exited 0 with cloud configuration excluded. Verify using shasum -a 256 --quiet -c dist/SHA256SUMS from project root. All 143 files passed. See run-1249/final-build.log.

## Platform gates

Android partial. dist/android is an Expo bundle. No APK or AAB. ADB listener denied, no local SDK at default location, no EAS CLI, development client missing. On an authorized build host install the compatible expo-dev-client for development, configure EAS project and signing, then use eas build --platform android --profile preview for internal APK or production for AAB. Development and preview have separate IDs. Verify a preview install offline, then upgrade a disposable installation. No publish or paid build authorized.

iOS and iPad partial. dist/ios bundle only. No Xcode installation or signing verification. Use an authorized Mac or EAS iOS preview profile with registered device. Verify tablet rotation, insets and accessibility.

Mac web partial. Serve dist/web at the origin root over HTTPS or localhost with SPA fallback. Test via npm run test:web with Python Playwright and Chrome. Chromium exited SIGABRT here. No screenshots captured. Check IndexedDB migration, cross-tab updates, quota errors, keyboard, service worker installation and offline reload. No human pilot performed.

## Connected setup

Copy .env.example to .env in private development storage. Configure EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY with public client values only. The current URL is a placeholder. Use a disposable Supabase project. Snapshot first. Apply 0001 through 0004 in supabase/migrations in order, once, with all clients upgraded together. Enable Email, Google and Apple plus authorized callback URLs spendly://auth/callback, spendly-preview://auth/callback, spendly-development://auth/callback and the exact local web origin. Keep providers off until configured. npm run test:db uses a temporary socket-only PostgreSQL cluster and simulated auth identity. Homebrew PG18 initdb failed shared memory permissions here. Validate owner policies and revisions, provider cancellation, two real clients, pagination, loss of acknowledgement and offline conflicts before shipping.

## Data handling and recovery

Wallets, notes, dates, categories, amounts and expressions live in SQLite or IndexedDB. These stores are not app encrypted. PIN is a UI barrier. Native sessions use SecureStore, web sessions use localStorage. Sign-out retains pending data by owner. Guest copy requires explicit selection and keeps originals. Copy receipts are device-local. Plans and settings stay local. Export files contain private financial data. Protect them separately and avoid sharing personal logs.

Before any upgrade export JSON and retain the old installation and cloud snapshot. Test restore via More → Export data in a separate empty guest installation. Compare wallet balances, transfers and row counts. Import merges active rows only and rejects conflicting IDs. JSON omits plans, settings and deleted records. CSV preview is read-only. There is no automatic rollback after a successful merge. On errors stop writes, retain storage, capture redacted symptoms and restore a tested matching client/database snapshot in isolation. Never clear the original installation to fix startup errors.

Open work includes full restore and rollback, category lifecycle, plan replication and reminders, password recovery and account deletion, biometrics, full localization, indexed history pagination, extreme aggregate limits and real accessibility checks. New records retain wallet time zone and effective day. Legacy rows fall back to device dates. Loan principal and corrections use reserved categories with direction stored in type. Review these conventions before integrating external reporting.

**Verified (16)** S01.1, S01.2, S01.3, S01.4, S02.2, S04.1, S04.2, S04.5, S05.2, S07.3, S10.3, S15.5, S16.1, S16.5, S17.2, S17.5

**Partial (60)** S02.1, S02.3, S02.5, S03.1, S03.2, S03.3, S03.4, S04.3, S04.4, S05.1, S05.3, S05.4, S05.5, S06.1, S06.2, S06.3, S06.4, S07.1, S07.2, S07.4, S07.5, S08.1, S08.2, S08.3, S08.4, S08.5, S09.1, S09.2, S09.3, S09.4, S09.5, S10.1, S10.2, S10.4, S10.5, S11.1, S11.2, S11.3, S11.4, S11.5, S12.1, S12.2, S12.3, S12.4, S12.5, S13.1, S13.2, S13.3, S13.4, S13.5, S14.1, S14.2, S14.3, S14.4, S14.5, S15.3, S16.2, S16.3, S17.3, S17.4

**Blocked (9)** S01.5, S02.4, S03.5, S06.5, S15.1, S15.2, S15.4, S16.4, S17.1

**Failed (0)** 

**Pending (0)** 
