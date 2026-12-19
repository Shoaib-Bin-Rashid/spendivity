# Local verification 2026-12-19T10:48:20+06:00

Source SHA256 `2227344216e4153303562397f46090c49de1d0e8b90b117f5dda30cf57b7ec52`

| Command | Exit | Full evidence |
|---|---:|---|
| `npm ls --depth=0 --omit=optional` | 0 | [dependencies](dependencies.log) |
| `npm ci --offline --dry-run --legacy-peer-deps --no-audit --no-fund` | 0 | [lock](lock.log) |
| `bash scripts/check-install.sh` | 1 | [clean](clean.log) |
| `npm run lint` | 0 | [lint](lint.log) |
| `npm run typecheck` | 0 | [types](types.log) |
| `node_modules/.bin/vitest run --maxWorkers=2 --reporter=verbose` | 0 | [tests](tests.log) |
| `node_modules/.bin/vitest run src/domain/soak.test.ts --maxWorkers=1` | 0 | [restart-0](restart-0.log) |
| `node_modules/.bin/vitest run src/domain/soak.test.ts --maxWorkers=1` | 0 | [restart-1](restart-1.log) |
| `node_modules/.bin/vitest run src/domain/soak.test.ts --maxWorkers=1` | 0 | [restart-2](restart-2.log) |
| `npm run benchmark` | 0 | [benchmark](benchmark.log) |
| `npm run test:db` | 1 | [database](database.log) |
| `node scripts/config.mjs` | 0 | [config](config.log) |
| `npm run apk -- --prebuild-only` | 0 | [native](native.log) |
| `npm run build` | 0 | [exports](exports.log) |
| `shasum -a 256 -c --quiet dist/SHA256SUMS` | 0 | [hashes](hashes.log) |
| `npm run test:web` | 1 | [browser](browser.log) |
| `npm run apk` | 2 | [apk](apk.log) |

Node SQLite with Expo adapter, simulated Supabase, server-rendered React Native Web components. Separate browser, PostgreSQL and Android results above. No live services or publication.

Test Files  20 passed | 1 skipped (21)
Tests  111 passed | 2 skipped (113)
Desktop 100 synthetic writes after warmup over 10,000 rows. Milliseconds p50 / p95.
- commitMs 2.21 / 2.42
- commitReadMetricsMs 28.42 / 34.03
- openAndReadMs 25.54 / 32.91
