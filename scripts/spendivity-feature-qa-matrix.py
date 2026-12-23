#!/usr/bin/env python3
"""Build a full feature/acceptance-to-device-QA index from the canonical events.
Read only canonical events; update only FEATURE-TEST-MATRIX.md.
Physical verification remains in PERSONAL-DEVICE-QA.md. No status promotion.
"""
from pathlib import Path
import json
from collections import Counter
from datetime import datetime
from zoneinfo import ZoneInfo
ROOT = Path(__file__).resolve().parents[1]
DOC = ROOT / "docs/spendivity"
events = [json.loads(line) for line in (DOC / "events.jsonl").read_text().splitlines() if line.strip()]
registrations = {}
states = {}
for event in events:
    if event.get("kind") == "register":
        registrations[event["id"]] = event
        states.setdefault(event["id"], "TODO")
    elif event.get("kind") == "update" and event.get("state"):
        states[event["id"]] = event["state"]
# QA links are coverage targets, not evidence that every nested behavior passed.
links = {
"V2-BASE-01":"PQA-038","V2-BASE-02":"PQA-033 / PQA-038","V2-BASE-03":"PQA-029","V2-BASE-04":"PQA-038","V2-BASE-05":"PQA-034","V2-BASE-06":"PQA-001 / PQA-036",
"V2-CORE-01":"PQA-002–007 / PQA-019–022","V2-CORE-02":"PQA-029 / PQA-034","V2-CORE-03":"PQA-033","V2-CORE-04":"PQA-033 / PQA-038","V2-CORE-05":"PQA-033 / PQA-038","V2-CORE-06":"PQA-034","V2-CORE-07":"PQA-033",
"V2-HOME-01":"PQA-002–013 / PQA-036","V2-HOME-02":"PQA-002–007 / PQA-009–013 / PQA-022","V2-HOME-03":"PQA-008 / PQA-030","V2-HOME-04":"PQA-036","V2-HOME-05":"PQA-031","V2-HOME-06":"PQA-031","V2-HOME-07":"PQA-010 / PQA-031","V2-HOME-08":"PQA-006–007 / PQA-022 / PQA-036","V2-HOME-09":"PQA-036",
"V2-ME-01":"PQA-036","V2-ME-02":"PQA-037","V2-ME-03":"PQA-034","V2-ME-04":"PQA-034","V2-ME-05":"PQA-034","V2-ME-06":"PQA-034","V2-ME-07":"PQA-037","V2-ME-08":"PQA-037","V2-ME-09":"PQA-029 / PQA-034",
"PERSON-01":"PQA-008 / PQA-033","PERSON-02":"PQA-002–007 / PQA-009–013 / PQA-022","PERSON-03":"PQA-008 / PQA-017 / PQA-030","PERSON-04":"PQA-015–016 / PQA-019–021","PERSON-05":"PQA-002 / PQA-023–024","PERSON-06":"PQA-028","PERSON-07":"PQA-027","PERSON-08":"PQA-025","PERSON-09":"PQA-026 / PQA-032","PERSON-10":"PQA-010 / PQA-031","PERSON-11":"PQA-031","PERSON-12":"PQA-029","PERSON-13":"PQA-029 / PQA-033","PERSON-14":"PQA-037",
"SP-HIST-TIME":"PQA-039","SP-ADJ-01":"PQA-017","SP-TRF-01":"PQA-015–016 / PQA-019–021","SP-BUD-01":"PQA-023–024","SP-LB-01":"PQA-025","SP-RFD-01":"PQA-014 / PQA-031–032","SP-WGT-01":"PQA-035","SP-BRD-01":"PQA-037","SP-TPL-01":"PQA-026","SP-REC-01":"PQA-026","SP-REM-01":"PQA-028","SP-IMP-01":"PQA-029 (LATER)",
"QA21-01":"PQA-036","QA21-04":"PQA-036","QA21-07":"PQA-038","QA21-08":"PQA-038",
}
for i in range(1,19): links[f"V2-MERGE-{i:02}"] = "PQA-034"
for i in range(1,11): links[f"ACCOUNT-{i:02}"] = "PQA-035" if i in (3,4,5) else "PQA-034"
for i in range(1,12): links[f"DESIGN-{i:02}"] = "PQA-036 / PQA-037"
for i in range(1,15): links[f"V2-SHIP-{i:02}"] = "PQA-038"
for i in range(1,11): links[f"OPS-{i:02}"] = "PQA-038"
def esc(s):
    return str(s or "—").replace("|","\\|").replace("\n","<br>")
def group(id):
    if id.startswith(("V2-GROUP-", "V2-MONEY-", "V2-COMMS-", "V2-TOOLS-", "PRACTICE-")): return "Groups / shared money"
    if id.startswith(("V2-MERGE-", "ACCOUNT-")): return "Account, sync, merge, security"
    if id.startswith(("PERSON-", "SP-", "V2-HOME-", "V2-ME-")): return "Personal product and money"
    return "Foundations, design, QA and release"
counts=Counter((r.get("scope","NOW"),states.get(k,"TODO")) for k,r in registrations.items())
head = ["# Spendivity — Full Feature & Acceptance Test Matrix","",
f"Generated {datetime.now(ZoneInfo('Asia/Dhaka')).isoformat(timespec='seconds')} from canonical events. **{len(registrations)} registered items**. Canonical states are copied, not promoted by this report.",
"", "Source of truth: [STATUS.md](STATUS.md), [events.jsonl](events.jsonl). Real device evidence, defects, input/expected/actual, and cleanup: [PERSONAL-DEVICE-QA.md](PERSONAL-DEVICE-QA.md). Rebuild: `/usr/bin/python3 scripts/spendivity-feature-qa-matrix.py` from repo root. Do not change the master tracker from this generated report.",
"", "## Coverage controls", "- Every registered objective and acceptance criterion appears once. Retain stable IDs. A PQA link is a planned or executed coverage location, not a PASS; inspect that case. For Groups/shared features, verify using the canonical ID in the dedicated group pass after Personal. No release or live production actions without owner authorization.",
"- Each test record should retain environment/build, fixture, action, expected/actual, evidence, result, defect/repair/retest and cleanup. Subdivide an acceptance into independent checkboxes in the device tracker when needed. Keep TODO/BLOCKED visible and record why. Re-run only changed/dependent tests and final smoke.",
"- Scope NOW is release requirement, LATER and EXPERIMENT remain deferred, RESEARCH is non-production. A canonical VERIFIED state may reflect unit tests only and does not certify native/UI or cloud acceptance.",
"", "## Canonical scope/state counts", "", "| Scope | State | Count |","|---|---|---:|"]
for (scope,state),count in sorted(counts.items()): head.append(f"| {scope} | {state} | {count} |")
for g in ("Personal product and money","Account, sync, merge, security","Groups / shared money","Foundations, design, QA and release"):
    head += ["",f"## {g}","", "| Canonical ID | Scope | Feature / subfeature | Acceptance test | Canonical state | Physical coverage |","|---|---|---|---|---|---|"]
    for id,r in registrations.items():
        if group(id)!=g: continue
        scope=r.get("scope","NOW")
        target=links.get(id, "Deferred / research" if scope!="NOW" else "Dedicated group/release pass; use canonical ID")
        head.append("| "+" | ".join(map(esc,[id,scope,r.get("objective"),r.get("acceptance"),states.get(id,"TODO"),target]))+" |")
head += ["","## Checkpoint","Read the device QA tracker, then take the next eligible unresolved IDs. Avoid re-running unchanged cases; inspect relevant diffs before retest. Record blockers and resume when they resolve.",""]
output=DOC/"FEATURE-TEST-MATRIX.md"
output.write_text("\n".join(head),encoding="utf-8")
print(f"{len(registrations)} unique canonical IDs; {len(head)} lines; {output.name}")
