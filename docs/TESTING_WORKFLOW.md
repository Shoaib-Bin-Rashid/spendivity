# Spendly — 3-Stage Physical Android Testing Workflow (M1 8GB RAM Safe)

Zero local Android Studio emulator and zero local Docker required.

---

## Prerequisite: Supabase Auth & OAuth Setup (5 minutes)
1. Run `supabase/migrations/0001_init_spendly.sql` in **Supabase Dashboard -> SQL Editor**.
2. Fill in `.env` in `/Users/shoaib/Development/projects/spendly`:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
   ```
3. In **Supabase Dashboard -> Authentication -> URL Configuration**, add Redirect URLs:
   - `spendly://auth/callback` (Stage 2 Dev Build & Stage 3 Standalone APK)
   - `exp://*/--/auth/callback` (Stage 1 Expo Go)
   - `http://localhost:8081` (Mac Web local testing)
4. In **Supabase Dashboard -> Authentication -> Providers**:
   - Enable **Email**
   - Enable **Google** (paste Web Client ID + Secret from Google Cloud Console)
   - Enable **Apple** (paste Services ID + Key from Apple Developer Portal when ready)

---

## Stage 1 — Expo Go over Wi-Fi (Fast UI/UX & Offline Verification)
Best for instant Fast Refresh on your physical Android phone.
```bash
cd /Users/shoaib/Development/projects/spendly
npx expo start
```
Scan the terminal QR code with **Expo Go** on Android (same Wi-Fi).

**Verify**:
- [ ] Setup-First 3-step onboarding completes in < 20 seconds (`Get Started` -> Balance/Duration -> `Continue Offline`).
- [ ] Returning launch opens directly into Calculator Home.
- [ ] Calculator `60 + 20` evaluates live to `Tk 80`, commits `- Expense`, updates `Balance Left`, `Today`, `Left / Day`, daily pace bar, and streak badge.
- [ ] Airplane Mode test: add/edit/delete transactions offline -> close & reopen app -> all local SQLite data persists.

---

## Stage 2 — EAS Development Build (`expo-dev-client` + ADB USB)
Best for testing real **Google & Apple OAuth deep links** (`spendly://auth/callback`), Keystore session persistence, and cross-device Realtime sync.
```bash
npx expo install expo-dev-client
npx eas init
npx eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT_REF.supabase.co" --environment development
npx eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_KEY" --environment development
npx eas build --platform android --profile development
```
Install the resulting `.apk` on your Android via QR link or USB (`adb install spendly-dev.apk`), then run:
```bash
npx expo start --dev-client
```

**Verify**:
- [ ] Sign in with Google / Apple / Email -> redirects cleanly back to Spendly.
- [ ] Offline transactions created before sign-in migrate automatically without duplicates.
- [ ] Log an expense on Android -> appears automatically on Mac Web (`npx expo start --web`) via Supabase Realtime.

---

## Stage 3 — Standalone EAS Preview APK (Independent Release Candidate)
Runs 100% independently on your Android phone with no Mac or dev server needed.
```bash
npx eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT_REF.supabase.co" --environment preview
npx eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_KEY" --environment preview
npx eas build --platform android --profile preview
```
Download via the EAS QR code or install over USB with `adb install <downloaded>.apk`.

**Verify**:
- [ ] Cold start speed & responsiveness with zero dev server running.
- [ ] Optional 4-digit App PIN Lock re-locks on background resume.
- [ ] CSV export opens Android share sheet cleanly.
