from unittest.mock import patch
from pathlib import Path
import tempfile, os, runpy
script=Path('scripts/phone-shot.py').resolve()
focused=b'mCurrentFocus=Window{123 u0 com.shoaib.spendly.preview/.MainActivity}'
other=b'mCurrentFocus=Window{123 u0 other/.MainActivity}'
png=b'\x89PNG\r\n\x1a\nIEND\xaeB\x60\x82'
go=b'mCurrentFocus=Window{123 u0 host.exp.exponent/.MainActivity}'
tree=('<hierarchy>'+''.join('<node package="host.exp.exponent" content-desc="'+v+'"/>' for v in ['Wallets','History','Insights','More','Clear all'])+'</hierarchy>').encode()
capture=runpy.run_path(str(script))['capture']
for replies,expected in [([go,tree,go,png,go],True),([go,b'<hierarchy></hierarchy>'],False),([other],False),([focused,png,other],False),([focused,b'bad',focused],False),([focused,png,focused],True)]:
 with tempfile.TemporaryDirectory() as tmp, patch('subprocess.check_output',side_effect=replies) as adb:
  old=os.getcwd()
  try:
   os.chdir(tmp)
   try:capture('test-device','go' if replies[0]==go else 'preview')
   except SystemExit:assert not expected
   assert all(call.args[0][:3]==["adb","-s","test-device"] for call in adb.call_args_list)
   assert bool(list(Path(tmp).rglob('*.png')))==expected
  finally:os.chdir(old)
print('6 simulated ADB capture checks passed')
