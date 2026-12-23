#!/usr/bin/env python3
"""Bounded ADB calculator QA for an isolated Spendivity guest wallet.

Requires the currently foreground calculator and an active QA_TEST_* wallet.
No Spend, Income, transfer, archive or delete actions are ever sent.
Each case batches all taps in a single device shell call, then verifies one UI snapshot.
Run ONLY case IDs affected by a change, or final regression; see PERSONAL-DEVICE-QA.md.
Example: python3 scripts/spendivity-device-qa.py --device 5583d1d9 --wallet QA_TEST_2312 --case rapid150 --repeat 5
"""
import argparse
import json
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parents[1]
EVIDENCE=ROOT/"docs/spendivity/evidence/device-batch-results.jsonl"
CASES={
 "rapid150": (["1","2","3","4","5"],0.15,"12345"),
 "rapid0": (["1","2","3","4","5"],0,"12345"),
 "repeat": (["1","1","1","1","1"],0.15,"11111"),
 "decimal": (["1","2",".","5","Add","7",".","2","5"],0.20,"19.75"),
 "division": (["5","0","0","Divide","5"],0.25,"100"),
 "zero": (["1","Divide","0"],0.25,"Cannot divide by zero"),
 "backspace": (["1","2","3","Backspace"],0.25,"12"),
}
class Device:
 def __init__(self,serial): self.base=["adb","-s",serial,"shell"]
 def run(self,cmd,timeout=18):
  return subprocess.check_output(self.base+[cmd],timeout=timeout,text=True)
 def snapshot(self):
  self.run("uiautomator dump /sdcard/spendivity-qa-window.xml >/dev/null")
  return ET.fromstring(self.run("cat /sdcard/spendivity-qa-window.xml"))
 @staticmethod
 def center(node):
  x1,y1,x2,y2=map(int,re.findall(r"\d+",node.get("bounds","")))
  if x2<=x1 or y2<=y1: raise RuntimeError("Control is not visible")
  return (x1+x2)//2,(y1+y2)//2
 @classmethod
 def control(cls,tree,label):
  # Content-desc is the app's accessible button label. Decimal sometimes uses descriptive name.
  aliases={".":(".","Decimal","Decimal point")}
  matches=[n for n in tree.iter("node") if n.get("content-desc","") in aliases.get(label,(label,))]
  if len(matches)!=1: raise RuntimeError(f"Expected one accessible control: {label}, found {len(matches)}")
  return cls.center(matches[0])
 @staticmethod
 def guard(tree,wallet):
  active=[n for n in tree.iter("node") if n.get("content-desc","").startswith(wallet+", wallet ")]
  if len(active)!=1: raise RuntimeError("Wrong active wallet or calculator not visible; no taps issued")
  if any(n.get("content-desc","")=="Dismiss" for n in tree.iter("node")): raise RuntimeError("Modal is open; no taps issued")
  return active[0]
 def display(self,tree,wallet):
  anchor=self.guard(tree,wallet)
  y0=int(re.findall(r"\d+",anchor.get("bounds",""))[-1])
  quick=[n for n in tree.iter("node") if n.get("content-desc")=="More categories"]
  if len(quick)!=1: raise RuntimeError("Expected calculator quick categories")
  y1=int(re.findall(r"\d+",quick[0].get("bounds",""))[1])
  values=[]
  for n in tree.iter("node"):
   text=n.get("text","")
   b=re.findall(r"\d+",n.get("bounds",""))
   if text and len(b)==4 and y0<=int(b[1])<y1: values.append(text)
  return values
 def batch(self,tree,wallet,keys,gap):
  self.guard(tree,wallet)
  # Only exact known, non-posting calculator buttons.
  allowed={"0","1","2","3","4","5","6","7","8","9",".","Add","Subtract","Multiply","Divide","Backspace","Clear all"}
  if any(k not in allowed for k in keys): raise RuntimeError("Unexpected action; aborted")
  taps=[self.control(tree,k) for k in keys]
  x,y=self.control(tree,"Clear all")
  seq=[f"input tap {x} {y}","sleep .8"]
  for a,b in taps:
   seq.append(f"input tap {a} {b}")
   if gap: seq.append(f"sleep {gap:.2f}")
  seq.append("sleep .6")
  self.run("; ".join(seq))
 def screenshot(self,tree,wallet,path):
  self.guard(tree,wallet)
  raw=subprocess.check_output(self.base[:-1]+['exec-out','screencap','-p'],timeout=15)
  if not raw.startswith(b'\x89PNG\r\n\x1a\n'): raise RuntimeError('Invalid screenshot capture')
  path.parent.mkdir(parents=True,exist_ok=True); path.write_bytes(raw)
  return str(path)
 def clear(self,tree,wallet):
  self.guard(tree,wallet)
  x,y=self.control(tree,"Clear all")
  self.run(f"input tap {x} {y}")
def main():
 ap=argparse.ArgumentParser()
 ap.add_argument("--device",required=True);ap.add_argument("--wallet",required=True)
 ap.add_argument("--case",action="append",choices=CASES,required=True)
 ap.add_argument("--repeat",type=int,default=1)
 ap.add_argument("--screenshot-dir",type=Path,default=Path.home()/"Documents/Spendivity-QA-Evidence",help="Private local evidence folder outside the repo; captures include wallet UI.")
 a=ap.parse_args()
 if not re.fullmatch(r"QA_TEST_[A-Za-z0-9_]+",a.wallet): ap.error("explicit QA_TEST_* wallet required")
 if not 1<=a.repeat<=20: ap.error("repeat must be 1..20")
 d=Device(a.device);t=d.snapshot();d.guard(t,a.wallet)
 batch=datetime.now(ZoneInfo('Asia/Dhaka')).strftime('%Y%m%d-%H%M%S-%f')
 rows=[]
 for case in a.case:
  keys,gap,expected=CASES[case]
  for attempt in range(1,a.repeat+1):
   start=time.monotonic()
   before=d.screenshot(t,a.wallet,a.screenshot_dir/batch/f'{case}-{attempt}-before.png')
   d.batch(t,a.wallet,keys,gap);t=d.snapshot()
   vals=d.display(t,a.wallet)
   after=d.screenshot(t,a.wallet,a.screenshot_dir/batch/f'{case}-{attempt}-after.png')
   matched=any(v.strip().replace(",","") in (expected,"Tk "+expected) for v in vals)
   row={"case":case,"attempt":attempt,"expected":expected,"actual_display":vals,"pass":matched,
        "screenshots":[before,after],"elapsed_s":round(time.monotonic()-start,2),"device":a.device,"wallet":a.wallet,
        "timestamp":datetime.now(ZoneInfo("Asia/Dhaka")).isoformat(timespec="seconds")}
   print(json.dumps(row,ensure_ascii=False),flush=True); rows.append(row)
 d.clear(t,a.wallet)
 EVIDENCE.parent.mkdir(parents=True,exist_ok=True)
 with EVIDENCE.open("a",encoding="utf-8") as out:
  for row in rows: out.write(json.dumps(row,ensure_ascii=False)+"\n")
 return 0 if all(r["pass"] for r in rows) else 1
if __name__=="__main__":raise SystemExit(main())
