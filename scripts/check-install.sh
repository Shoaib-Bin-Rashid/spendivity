#!/usr/bin/env bash
set -euo pipefail
folder=$(mktemp -d /private/tmp/spendly-clean.XXXXXXXX)
trap 'rm -rf -- "$folder"' EXIT
cp package*.json tsconfig.json vitest.config.mts "$folder/"
cp -R app src scripts "$folder/"
mkdir -p "$folder/docs/Spendly-Codex"
cp docs/Spendly-Codex/acceptance.json "$folder/docs/Spendly-Codex/"
cd "$folder"
npm ci --offline --legacy-peer-deps --no-audit --no-fund --loglevel=error
npm run verify
