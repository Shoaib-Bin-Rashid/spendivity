"""Run sequential local checks, retaining full diagnostics and updating evidence."""
from pathlib import Path
from datetime import datetime
import hashlib, os, re, subprocess, sys, json, tempfile
root=Path(__file__).resolve().parents[1]
os.chdir(root)
stamp=datetime.now().astimezone()
folder=Path('docs')/stamp.strftime('qa-%Y%m%d-%H%M%S')
folder.mkdir()
env=dict(os.environ,TZ='Asia/Dhaka',EXPO_NO_DOTENV='1',EXPO_OFFLINE='1',CI='1')
for name in list(env):
    if name.startswith('EXPO_PUBLIC_'):env.pop(name)
results=[]
def check(name,args,timeout=300):
    filename=folder/(name+'.log')
    with filename.open('wb') as log:
        try:
            result=subprocess.run(args,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=timeout)
            code=result.returncode
        except subprocess.TimeoutExpired:code=124
        except OSError as error:
            log.write(str(error).encode())
            code=127
    print(name,code,flush=True)
    results.append((name,code,' '.join(args)))
    return code==0

def fingerprint():
    digest=hashlib.sha256()
    for path in sorted([p for d in ['app','src','scripts','supabase','.github'] for p in Path(d).rglob('*') if p.is_file() and '__pycache__' not in p.parts]+list(Path('.').glob('*.json'))+[Path('app.config.js'),Path('vitest.config.mts'),Path('docs/Spendly-Codex/acceptance.json')]):
        digest.update(str(path).encode()+b'\0'+path.read_bytes()+b'\0')
    return digest.hexdigest()
revision=fingerprint()
check('dependencies',['npm','ls','--depth=0','--omit=optional'])
check('lock',['npm','ci','--offline','--dry-run','--legacy-peer-deps','--no-audit','--no-fund'])
check('clean',['bash','scripts/check-install.sh'])
check('lint',['npm','run','lint'])
check('types',['npm','run','typecheck'])
check('tests',['node_modules/.bin/vitest','run','--maxWorkers=2','--reporter=verbose'])
with tempfile.TemporaryDirectory(prefix='spendly-soak-',dir='/private/tmp') as tmp:
    env['SPENDLY_SOAK']=tmp+'/test.db'
    for step in range(3):
        env['SPENDLY_STEP']=str(step)
        if not check('restart-'+str(step),['node_modules/.bin/vitest','run','src/domain/soak.test.ts','--maxWorkers=1']):break
    env.pop('SPENDLY_SOAK')
    env.pop('SPENDLY_STEP')
check('benchmark',['npm','run','benchmark'])
check('database',['npm','run','test:db'])
check('config',['node','scripts/config.mjs'])
check('development',['npm','run','apk','--','--development','--prebuild-only'])
check('native',['npm','run','apk','--','--prebuild-only'])
if check('exports',['npm','run','build'],600):
    check('hashes',['shasum','-a','256','-c','--quiet','dist/SHA256SUMS'])
    check('browser',['npm','run','test:web'],150)
if '--apk' in sys.argv:check('apk',['npm','run','apk'],3000)
if revision!=fingerprint():results.append(('source-changed',1,'rerun with unchanged files'))
def output(key):
    return re.sub(r'\x1b\[[0-9;]*m','',(folder/(key+'.log')).read_text(errors='replace'))
report=['# Local verification '+stamp.isoformat(timespec='seconds'),'','Source SHA256 `'+revision+'`','','| Command | Exit | Full evidence |','|---|---:|---|']
for name,code,args in results:
    report.append(f'| `{args}` | {code} | [{name}]({name}.log) |')
report+=['','Node SQLite with Expo adapter, simulated Supabase, server-rendered React Native Web components. Separate browser, PostgreSQL and Android results above. No live services or publication.','']
for line in output('tests').splitlines():
    if re.match(r'\s*(Tests|Test Files)\s+\d',line):report.append(line.strip())
for line in output('benchmark').splitlines():
    if line.startswith('{"node":'):
        stats=json.loads(line)
        report.append('Desktop 100 synthetic writes after warmup over 10,000 rows. Milliseconds p50 / p95.')
        for key in ['commitMs','commitReadMetricsMs','openAndReadMs']:
            report.append(f"- {key} {stats[key]['p50']:.2f} / {stats[key]['p95']:.2f}")
(folder/'REPORT.md').write_text('\n'.join(report)+'\n')
with Path('docs/SPENDLY-STATUS.md').open('a') as status:
    status.write(f'\n{stamp.isoformat(timespec="seconds")} [Batch evidence]({folder.name}/REPORT.md) for source {revision[:12]}. Nonzero exits '+', '.join(k for k,c,_ in results if c)+'.\n')
print(folder/'REPORT.md',flush=True)
sys.exit(int(any(code for _,code,_ in results)))
