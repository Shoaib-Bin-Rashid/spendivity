#!/usr/bin/env python3
"""Standard-library executable tracker for Spendivity (197 registered requirements)."""
from __future__ import annotations

import argparse
import datetime as dt
import fcntl
import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROMPT_PATH = Path("/Users/shoaib/Downloads/Spendivity-Codex-Master-Prompt.md")
TRACK_DIR = ROOT / "docs" / "spendivity"
EVENTS_FILE = TRACK_DIR / "events.jsonl"
STATUS_FILE = TRACK_DIR / "STATUS.md"
RESUME_FILE = TRACK_DIR / "RESUME.md"
LOCK_FILE = TRACK_DIR / ".tracker.lock"

VALID_SCOPES = {"NOW", "LATER", "EXPERIMENT", "RESEARCH"}
VALID_STATES = {"TODO", "ACTIVE", "VERIFIED", "FAILED", "BLOCKED"}
VALID_DISCOVERY = {"EXISTING", "PARTIAL", "PENDING", "DEFERRED"}


def dhaka_now() -> str:
    tz = dt.timezone(dt.timedelta(hours=6))
    return dt.datetime.now(tz).isoformat(timespec="seconds")


def atomic_write(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=f".{path.name}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(content)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, path)
    except Exception:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def parse_register(prompt_path: Path) -> list[dict[str, str]]:
    text = prompt_path.read_text(encoding="utf-8")
    m = re.search(r"### REGISTER\s+```text\s*\n(.*?)\n```", text, re.S)
    if not m:
        raise ValueError("REGISTER fenced block not found in master prompt")
    lines = [ln.strip() for ln in m.group(1).splitlines() if ln.strip()]
    header = lines[0].split("|")
    if header != ["id", "scope", "link", "priority", "route", "objective", "acceptance"]:
        raise ValueError(f"Unexpected REGISTER header: {header}")
    rows: list[dict[str, str]] = []
    seen: set[str] = set()
    for ln in lines[1:]:
        parts = ln.split("|")
        if len(parts) != 7:
            raise ValueError(f"Malformed REGISTER line ({len(parts)} cols): {ln}")
        rid, scope, link, priority, route, objective, acceptance = parts
        if rid in seen:
            raise ValueError(f"Duplicate ID in REGISTER: {rid}")
        if scope not in VALID_SCOPES:
            raise ValueError(f"Invalid scope {scope} for {rid}")
        seen.add(rid)
        rows.append({
            "id": rid,
            "scope": scope,
            "link": link,
            "priority": priority,
            "route": route,
            "objective": objective,
            "acceptance": acceptance,
        })
    return rows


def load_events() -> list[dict]:
    if not EVENTS_FILE.exists():
        return []
    events: list[dict] = []
    for idx, line in enumerate(EVENTS_FILE.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        try:
            events.append(json.loads(line))
        except json.JSONDecodeError as exc:
            raise ValueError(f"Corrupt JSONL at line {idx}: {exc}") from exc
    return events


def append_events(new_events: list[dict]) -> None:
    if not new_events:
        return
    TRACK_DIR.mkdir(parents=True, exist_ok=True)
    with open(EVENTS_FILE, "a", encoding="utf-8") as fh:
        fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
        for ev in new_events:
            fh.write(json.dumps(ev, ensure_ascii=True) + "\n")
        fh.flush()
        os.fsync(fh.fileno())
        fcntl.flock(fh.fileno(), fcntl.LOCK_UN)


def derive_state(events: list[dict]) -> dict[str, dict]:
    items: dict[str, dict] = {}
    for ev in events:
        kind = ev.get("kind")
        rid = ev.get("id")
        if not rid:
            continue
        if kind == "register":
            if rid not in items:
                items[rid] = {
                    "id": rid,
                    "scope": ev["scope"],
                    "link": ev.get("link", ""),
                    "priority": ev.get("priority", ""),
                    "route": ev.get("route", ""),
                    "objective": ev.get("objective", ""),
                    "acceptance": ev.get("acceptance", ""),
                    "discovery": "DEFERRED" if ev["scope"] != "NOW" else "PENDING",
                    "state": "TODO",
                    "evidence": "",
                    "provenance": "",
                    "note": "",
                    "updatedAt": ev.get("ts", ""),
                }
        elif kind == "update" and rid in items:
            row = items[rid]
            for fld in ("state", "discovery", "evidence", "provenance", "note"):
                if fld in ev and ev[fld] is not None:
                    row[fld] = ev[fld]
            row["updatedAt"] = ev.get("ts", row["updatedAt"])
    return items


def counts(items: dict[str, dict]) -> dict[str, int]:
    now_items = [r for r in items.values() if r["scope"] == "NOW"]
    by_state = {s: sum(1 for r in now_items if r["state"] == s) for s in VALID_STATES}
    by_scope = {s: sum(1 for r in items.values() if r["scope"] == s) for s in VALID_SCOPES}
    return {
        "total": len(items),
        "now_total": len(now_items),
        **{f"now_{k.lower()}": v for k, v in by_state.items()},
        **{f"scope_{k.lower()}": v for k, v in by_scope.items()},
    }


def render_docs(items: dict[str, dict], events: list[dict]) -> None:
    c = counts(items)
    ts = dhaka_now()
    next_rows = [
        r for r in items.values()
        if r["scope"] == "NOW" and r["state"] in ("ACTIVE", "FAILED", "TODO")
    ][:12]

    summary_line = (
        f"NOW {c['now_verified']}/{c['now_total']} · "
        f"ACTIVE {c['now_active']} · FAILED {c['now_failed']} · "
        f"BLOCKED {c['now_blocked']} · TODO {c['now_todo']} · "
        f"TOTAL {c['total']}"
    )

    status_lines = [
        "# Spendivity · Canonical Status",
        "",
        f"**Updated:** {ts}",
        f"**Summary:** `{summary_line}`",
        f"**Scopes:** NOW={c['scope_now']}, LATER={c['scope_later']}, EXPERIMENT={c['scope_experiment']}, RESEARCH={c['scope_research']}",
        f"**Events logged:** {len(events)}",
        "",
        "## Counts by State (NOW Scope)",
        f"- VERIFIED: {c['now_verified']}",
        f"- ACTIVE: {c['now_active']}",
        f"- FAILED: {c['now_failed']}",
        f"- BLOCKED: {c['now_blocked']}",
        f"- TODO: {c['now_todo']}",
        "",
        "## Active / Verified Items",
        "| ID | Scope | State | Discovery | Evidence | Note |",
        "|---|---|---|---|---|---|",
    ]
    for r in items.values():
        if r["state"] != "TODO" or r["evidence"]:
            status_lines.append(
                f"| {r['id']} | {r['scope']} | {r['state']} | {r['discovery']} | {r['evidence'] or '-'} | {r['note'] or '-'} |"
            )
    atomic_write(STATUS_FILE, "\n".join(status_lines) + "\n")

    resume_lines = [
        "# Spendivity · Resume Checkpoint",
        "",
        f"**Updated:** {ts}",
        f"**Progress:** `{summary_line}`",
        "",
        "## Next Eligible NOW Items",
    ]
    for r in next_rows:
        resume_lines.append(f"- `{r['id']}` ({r['route']}, {r['state']}): {r['objective']}")
    resume_lines.extend([
        "",
        "## Commands",
        "- `python3 scripts/spendivity-tracker.py status`",
        "- `python3 scripts/spendivity-tracker.py next`",
        "- `python3 scripts/spendivity-tracker.py validate`",
    ])
    atomic_write(RESUME_FILE, "\n".join(resume_lines) + "\n")


def validate(items: dict[str, dict]) -> list[str]:
    errors: list[str] = []
    if len(items) < 197:
        errors.append(f"Expected >= 197 registered IDs, found {len(items)}")
    for rid, r in items.items():
        if r["state"] not in VALID_STATES:
            errors.append(f"{rid}: invalid state {r['state']}")
        if r["discovery"] not in VALID_DISCOVERY:
            errors.append(f"{rid}: invalid discovery {r['discovery']}")
        if r["scope"] not in VALID_SCOPES:
            errors.append(f"{rid}: invalid scope {r['scope']}")
        if r["state"] == "VERIFIED" and not r["evidence"].strip():
            errors.append(f"{rid}: VERIFIED without evidence")
        if r["scope"] != "NOW" and r["state"] == "VERIFIED":
            errors.append(f"{rid}: non-NOW scope {r['scope']} cannot be VERIFIED")
    return errors


def cmd_intake(prompt_path: Path) -> int:
    rows = parse_register(prompt_path)
    events = load_events()
    existing = {ev["id"] for ev in events if ev.get("kind") == "register"}
    ts = dhaka_now()
    to_add = [
        {"kind": "register", "ts": ts, **r}
        for r in rows
        if r["id"] not in existing
    ]
    append_events(to_add)
    events = load_events()
    items = derive_state(events)
    render_docs(items, events)
    c = counts(items)
    print(f"intake: added={len(to_add)} total={c['total']} now={c['now_total']} later={c['scope_later']} exp={c['scope_experiment']} research={c['scope_research']}")
    return 0


def cmd_log(args: argparse.Namespace) -> int:
    events = load_events()
    items = derive_state(events)
    if args.id not in items:
        print(f"Unknown ID: {args.id}", file=sys.stderr)
        return 1
    if args.state == "VERIFIED" and not (args.evidence or "").strip():
        print("Refusing VERIFIED without --evidence", file=sys.stderr)
        return 1
    ev = {
        "kind": "update",
        "eventId": hashlib.sha1(f"{args.id}:{dhaka_now()}:{args.state}".encode()).hexdigest()[:10],
        "ts": dhaka_now(),
        "id": args.id,
        "state": args.state,
        "discovery": args.discovery,
        "evidence": args.evidence,
        "provenance": args.provenance,
        "note": args.note,
    }
    append_events([ev])
    events = load_events()
    items = derive_state(events)
    render_docs(items, events)
    c = counts(items)
    print(f"logged {args.id} -> {args.state} | NOW {c['now_verified']}/{c['now_total']}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_in = sub.add_parser("intake")
    p_in.add_argument("--prompt", type=Path, default=PROMPT_PATH)
    sub.add_parser("status")
    sub.add_parser("next")
    sub.add_parser("validate")
    sub.add_parser("resume")
    p_log = sub.add_parser("log")
    p_log.add_argument("id")
    p_log.add_argument("state", choices=sorted(VALID_STATES))
    p_log.add_argument("--discovery", choices=sorted(VALID_DISCOVERY), default=None)
    p_log.add_argument("--evidence", default=None)
    p_log.add_argument("--provenance", choices=["NEW", "REUSED"], default="NEW")
    p_log.add_argument("--note", default=None)

    args = parser.parse_args()
    if args.cmd == "intake":
        return cmd_intake(args.prompt)
    events = load_events()
    items = derive_state(events)
    if args.cmd == "status":
        render_docs(items, events)
        c = counts(items)
        print(f"NOW {c['now_verified']}/{c['now_total']} | ACTIVE {c['now_active']} | FAILED {c['now_failed']} | BLOCKED {c['now_blocked']} | TODO {c['now_todo']} | TOTAL {c['total']}")
        return 0
    if args.cmd == "next":
        nxt = [r for r in items.values() if r["scope"] == "NOW" and r["state"] in ("ACTIVE", "FAILED", "TODO")][:10]
        for r in nxt:
            print(f"{r['id']}|{r['state']}|{r['route']}|{r['objective']}")
        return 0
    if args.cmd == "validate":
        errs = validate(items)
        if errs:
            for e in errs:
                print(f"ERROR: {e}", file=sys.stderr)
            return 1
        print(f"OK: {len(items)} IDs validated, 0 errors")
        return 0
    if args.cmd == "resume":
        print(RESUME_FILE.read_text(encoding="utf-8") if RESUME_FILE.exists() else "No RESUME.md yet")
        return 0
    if args.cmd == "log":
        return cmd_log(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
