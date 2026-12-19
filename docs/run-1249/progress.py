from pathlib import Path
import sys,re
p=Path(__file__).parents[1]/'SPENDLY-STATUS.md'
s=p.read_text()
for group in sys.argv[1:]:
 for id in group[1:].split(','):
  s=re.sub(r'\[.\] S'+re.escape(id)+r'\b','['+group[0]+'] S'+id,s)
p.write_text(s)
