import time,subprocess,datetime,pathlib,os
base=pathlib.Path(__file__).parent
start=datetime.datetime.fromisoformat('2026-12-18T12:49:07+06:00').timestamp()
with (base/'ticks.log').open('a',buffering=1) as log:
 print(os.getpid(),datetime.datetime.now(),file=log)
 for i in range(1,19):
  time.sleep(max(0,start+i*600-time.time()))
  s=(base.parent/'SPENDLY-STATUS.md').read_text()
  print(datetime.datetime.now(),i,s.count('[x]'),(base/'PLAN_AND_CHECKLIST.md').stat().st_mtime,file=log)
  for cmd in [['sysctl','vm.swapusage'],['vm_stat'],['hc','ls']]:
   subprocess.run(cmd,stdout=log,stderr=log,timeout=5)
