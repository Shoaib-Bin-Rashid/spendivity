#!/usr/bin/env bash
set -euo pipefail
root="$PWD"
dir=$(mktemp -d "${TMPDIR:-/tmp}/spendly-preview.XXXXXXXX")
trap 'rm -rf -- "$dir"' EXIT
cp -R app src assets plugins package*.json app.json app.config.js tsconfig.json "$dir/"
ln -s "$root/node_modules" "$dir/node_modules"
cd "$dir"
variant=preview
mode=release
task=assembleRelease
if [[ "${1:-}" = --development ]]; then
  variant=development
  mode=debug
  task=assembleDebug
  shift
fi
export SPENDLY_VARIANT="$variant" EXPO_NO_DOTENV=1 EXPO_OFFLINE=1 CI=1
if [[ -x /opt/homebrew/opt/openjdk@17/bin/java ]]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
fi
unset EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY
node_modules/.bin/expo prebuild --template "$root/node_modules/expo/template.tgz" --platform android --no-install
grep -F "com.shoaib.spendly.$variant" android/app/build.gradle
grep -F "spendly-$variant" android/app/src/main/AndroidManifest.xml
if [[ "${1:-}" = --prebuild-only ]]; then exit 0; fi
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
[[ -d "$sdk/platforms" ]] || { echo "Android SDK platforms unavailable"; exit 2; }
export ANDROID_HOME="$sdk"
cd android
./gradlew --no-daemon --max-workers=2 :app:"$task"
apk="app/build/outputs/apk/$mode/app-$mode.apk"
tools=$(find "$sdk/build-tools" -name apksigner -type f | sort | tail -1)
"$tools" verify "$apk"
"$(dirname "$tools")/aapt" dump badging "$apk" > "$dir/badging.txt"
grep -F "package: name='com.shoaib.spendly.$variant'" "$dir/badging.txt"
unzip -l "$apk" > "$dir/contents.txt"
if [[ $mode = release ]]; then grep 'assets/index.android.bundle' "$dir/contents.txt"; fi
mkdir -p "$root/dist"
cp "$apk" "$root/dist/Spendly-$variant.apk"
