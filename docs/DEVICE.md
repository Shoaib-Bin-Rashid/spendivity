# Local Android testing

Keep the Expo Go Metro terminal open. Scan the project QR in Expo Go on the same network. Use synthetic data, dismiss the developer menu and hide notifications. Set ANDROID_SERIAL to the phone serial reported by adb devices. From the project directory in another terminal with USB access run

```sh
adb -s "$ANDROID_SERIAL" get-state
python3 scripts/phone-shot.py --serial "$ANDROID_SERIAL" --app go
```

The Expo Go capture checks for the English home screen. It does not open apps, change settings or send taps. Screenshots in dist/phone include system UI. Keep them local. For other screens use the isolated preview or development app and replace go with preview or development.

## Native testing

Install the Android SDK platform and build tools required by the Expo template in Android Studio. Export ANDROID_HOME if using a custom location. The local build selects Homebrew JDK 17 when installed. Gradle needs dependency access on first build.

```sh
npm run apk
npm run apk -- --development
```

The preview embeds a guest bundle. The development APK is an Android debug build requiring Metro. It uses a separate package and scheme. Use an isolated Supabase test project, apply the migrations and allow spendly-development://auth/callback. With only the test project's public URL and anon key exported in this shell, run

```sh
adb -s "$ANDROID_SERIAL" install -r dist/Spendly-development.apk
adb -s "$ANDROID_SERIAL" reverse tcp:8082 tcp:8082
EXPO_NO_DOTENV=1 SPENDLY_VARIANT=development npx expo start --localhost --port 8082
```

Use port 8082 in the app developer server settings if necessary. Test login, cancel, logout, account switching and offline edits with two test accounts. Verify each edit appears exactly once after reconnect. Remove the port mapping after testing with `adb -s "$ANDROID_SERIAL" reverse --remove tcp:8082`. Never uninstall or clear storage to fix a signature mismatch.
