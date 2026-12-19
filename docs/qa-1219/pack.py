import shutil,zipfile,sys
from pathlib import Path
qa=Path(sys.argv[1])
assert (qa/'REPORT.md').is_file()
with zipfile.ZipFile('dist/Spendly-source.zip','w',zipfile.ZIP_DEFLATED) as z:
 for item in 'app src scripts supabase/migrations .github/workflows docs/Spendly-Codex docs/RELEASE.md docs/SPENDLY-STATUS.md docs/TESTING_WORKFLOW.md docs/run-1249/RELEASE-1218.md docs/DESIGN.md docs/DEVICE.md design/KIT.md docs/qa-1219/test-phone.py .env.example .gitignore README.md package.json package-lock.json app.config.js app.json eas.json tsconfig.json vitest.config.mts'.split()+[str(qa/'REPORT.md')]:
  p=Path(item)
  for f in (p.rglob('*') if p.is_dir() else [p]):
   if f.is_file() and f.name not in ('.env','.DS_Store') and f.suffix not in ('.log','.pyc'):z.write(f)
shutil.make_archive('dist/Spendly-web','zip','dist/web')
for name in ('web','source'):
 with zipfile.ZipFile('dist/Spendly-'+name+'.zip') as z:
  assert not z.testzip()
  print(name,len(z.namelist()))
