#!/usr/bin/env bash
set -euo pipefail
export EXPO_NO_DOTENV=1 EXPO_OFFLINE=1 CI=1
unset EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY
node scripts/config.mjs
for platform in web android ios; do
  npm run "build:$platform"
done
node --check dist/web/sw.js
python3 - <<'PY'
from pathlib import Path
import hashlib
path=Path('dist')
files=[p for root in ('web','android','ios') for p in (path/root).rglob('*') if p.is_file()]
with (path/'SHA256SUMS').open('w') as f:
 for p in sorted(files):
  f.write(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+str(p)+'\n')
print(len(files),'hashed exports')
PY
