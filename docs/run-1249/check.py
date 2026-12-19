from pathlib import Path
import datetime,re
folder=Path(__file__).parent
plan=(folder/'PLAN_AND_CHECKLIST.md').read_text()
s=(folder.parent/'SPENDLY-STATUS.md').read_text()
soak=(folder/'soak-fixed.log').read_text().splitlines()
ticks=(folder/'ticks.log').read_text().splitlines()
print(datetime.datetime.now(),len(plan),re.findall(r'\[.\] S\d+\.\d',s).__len__(),soak[-1])
for line in ticks[-27:]:
 if line.startswith(('2026-','Pages free','Swapouts','Swapins','sysctl')):print(line)
