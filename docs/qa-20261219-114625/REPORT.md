# Local verification 2026-12-19T11:46:25+06:00

Source SHA256 `975b4b061d360880d67a54f5849c8969cfef81f9f8ac3930f82f22d3f094c09a`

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
| `npm run apk -- --development --prebuild-only` | 0 | [development](development.log) |
| `npm run apk -- --prebuild-only` | 0 | [native](native.log) |
| `npm run build` | 0 | [exports](exports.log) |
| `shasum -a 256 -c --quiet dist/SHA256SUMS` | 0 | [hashes](hashes.log) |
| `npm run test:web` | 1 | [browser](browser.log) |
| `npm run apk` | 2 | [apk](apk.log) |

Node SQLite with Expo adapter, simulated Supabase, server-rendered React Native Web components. Separate browser, PostgreSQL and Android results above. No live services or publication.

Test Files  22 passed | 1 skipped (23)
Tests  129 passed | 2 skipped (131)
Desktop 100 synthetic writes after warmup over 10,000 rows. Milliseconds p50 / p95.
- commitMs 2.24 / 2.70
- commitReadMetricsMs 28.65 / 33.80
- openAndReadMs 25.67 / 31.45
