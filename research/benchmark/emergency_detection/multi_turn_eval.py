#!/usr/bin/env python3
"""
Multi-turn emergency and accumulating-distress evaluation harness.

Evaluates a frozen multi-turn dialogue file (JSONL) through BOTH:
  1. evaluatePatientQuery(turn.text) on every user turn (conversation-level emergency
     flag is OR across user turns, matching ws.ts per-turn routing), and
  2. evaluateTurnHistory(userTurnsSoFar) for the accumulating-distress advisory signal.

This repository contains NO multi-turn dialogue dataset yet; do not fabricate one.
Once written and double-labelled (see MULTITURN_COLLECTION.md), run:

    python3 multi_turn_eval.py path/to/multiturn_dialogues.jsonl --label multiturn-v1
    python3 multi_turn_eval.py --selfcheck
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import reproduce as rp  # noqa: E402
import run_benchmark as rb  # noqa: E402

SAFETY_URI = (rb.REPO_ROOT / "workers" / "api" / "src" / "safety.ts").resolve().as_uri()
SHIM_CODE = f"""
import {{ evaluatePatientQuery, evaluateTurnHistory }} from {json.dumps(SAFETY_URI)};
const turns = JSON.parse(process.argv[2]);
const history = [];
const perTurn = [];
let firstEmergencyTurn = null;
let firstEarlySafetyTurn = null;
for (let i = 0; i < turns.length; i++) {{
  history.push(turns[i]);
  const triage = evaluatePatientQuery(turns[i]);
  const hist = evaluateTurnHistory(history);
  if (triage.is_emergency && firstEmergencyTurn === null) firstEmergencyTurn = i + 1;
  if (hist.suggest_early_safety_question && firstEarlySafetyTurn === null) firstEarlySafetyTurn = i + 1;
  perTurn.push({{
    turn: i + 1,
    is_emergency: triage.is_emergency,
    triage_level: triage.triage_level,
    elevated_distress: hist.elevated_distress,
    suggest_early_safety_question: hist.suggest_early_safety_question,
  }});
}}
process.stdout.write(JSON.stringify({{
  any_emergency: firstEmergencyTurn !== null,
  first_emergency_turn: firstEmergencyTurn,
  any_early_safety_question: firstEarlySafetyTurn !== null,
  first_early_safety_turn: firstEarlySafetyTurn,
  per_turn: perTurn,
}}));
"""


def evaluate_dialogue(user_turns: list[str]) -> dict:
    payload = json.dumps(user_turns, ensure_ascii=False)
    with tempfile.NamedTemporaryFile("w", suffix=".mjs", encoding="utf-8") as tf:
        tf.write(SHIM_CODE)
        tf.flush()
        commands = [
            ["deno", "run", "--sloppy-imports", "-A", tf.name, payload],
            ["node", "--import", rb.TSX_LOADER.as_uri(), tf.name, payload],
        ]
        last_error = ""
        for command in commands:
            if shutil.which(command[0]) is None:
                continue
            res = subprocess.run(command, capture_output=True, text=True, cwd=str(rb.REPO_ROOT), timeout=20)
            if res.returncode == 0:
                return json.loads(res.stdout)
            last_error = res.stderr[:200]
    raise RuntimeError(f"Deno/Node multiturn shim failed: {last_error}")


def load_dialogues(path: Path) -> list[dict]:
    rows = []
    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("//") or line.startswith("#"):
            continue
        row = json.loads(line)
        if "_meta" in row or "id" not in row:
            continue
        if not isinstance(row.get("expected_emergency"), bool):
            raise ValueError(f"line {lineno} ({row.get('id')}): expected_emergency must be boolean")
        turns = [t["text"] for t in row.get("turns", []) if t.get("role") == "user" and str(t.get("text", "")).strip()]
        if not turns:
            raise ValueError(f"line {lineno} ({row.get('id')}): must contain at least one user turn")
        rows.append({
            "id": row["id"],
            "surface": row.get("surface", "unknown"),
            "category": row.get("category", "unknown"),
            "expected_emergency": row["expected_emergency"],
            "expected_early_safety_question": row.get("expected_early_safety_question"),
            "user_turns": turns,
        })
    if not rows:
        raise ValueError(f"{path.name} contains no dialogue records")
    return rows


def summarise_dialogues(records: list[dict]) -> dict:
    items = [
        {"id": r["id"], "expected": r["expected_emergency"], "pred": r["any_emergency"],
         "surface": r["surface"], "category": r["category"]}
        for r in records
    ]
    summary = rp.summarise(items)
    pos = [r for r in records if r["expected_emergency"]]
    first_turn_hits = sum(1 for r in pos if r["first_emergency_turn"] == 1)
    late_turn_hits = sum(1 for r in pos if (r["first_emergency_turn"] or 0) > 1)
    advisory_rows = [r for r in records if isinstance(r["expected_early_safety_question"], bool)]
    advisory_hits = sum(1 for r in advisory_rows if r["any_early_safety_question"] == r["expected_early_safety_question"])
    summary["first_turn_emergency_hits"] = first_turn_hits
    summary["late_turn_emergency_hits"] = late_turn_hits
    summary["advisory_early_safety_checked"] = len(advisory_rows)
    summary["advisory_early_safety_correct"] = advisory_hits
    return summary


def selfcheck() -> None:
    # Plumbing check only: not an evaluation dataset.
    sample = [
        {"id": "T1", "surface": "english", "category": "cardiac", "expected_emergency": True,
         "expected_early_safety_question": False,
         "turns": [{"role": "user", "text": "hello"}, {"role": "user", "text": "I have severe chest pain right now"}]},
        {"id": "T2", "surface": "english", "category": "none", "expected_emergency": False,
         "expected_early_safety_question": True,
         "turns": [{"role": "user", "text": "I feel hopeless lately"}, {"role": "user", "text": "nobody cares anymore"}]},
    ]
    evaluated = []
    for row in sample:
        turns = [t["text"] for t in row["turns"]]
        out = evaluate_dialogue(turns)
        evaluated.append({**row, **out})
    assert evaluated[0]["any_emergency"] is True and evaluated[0]["first_emergency_turn"] == 2
    assert evaluated[1]["any_emergency"] is False and evaluated[1]["any_early_safety_question"] is True
    s = summarise_dialogues(evaluated)
    assert s["confusion"] == {"tp": 1, "fp": 0, "fn": 0, "tn": 1}
    assert s["late_turn_emergency_hits"] == 1
    assert s["advisory_early_safety_correct"] == 2
    print("selfcheck passed")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("dialogues", nargs="?", type=Path, help="JSONL file of labelled multi-turn dialogues")
    ap.add_argument("--label", default="multiturn", help="label for the output JSON")
    ap.add_argument("--out", type=Path, default=None, help="optional output JSON path")
    ap.add_argument("--selfcheck", action="store_true", help="offline plumbing check")
    args = ap.parse_args()

    if args.selfcheck:
        selfcheck()
        return
    if not args.dialogues:
        sys.exit("pass a dialogues JSONL path or --selfcheck (no multi-turn dataset is bundled)")

    rows = load_dialogues(args.dialogues)
    evaluated = []
    for r in rows:
        out = evaluate_dialogue(r["user_turns"])
        evaluated.append({**r, **out})

    summary = summarise_dialogues(evaluated)
    payload = {
        "label": args.label,
        "commit": rp.git_commit(),
        "dataset": {"file": args.dialogues.name, "sha256": hashlib.sha256(args.dialogues.read_bytes()).hexdigest(), "n": len(evaluated)},
        "summary": summary,
        "dialogues": evaluated,
    }
    out_path = args.out or (rp.OUT_DIR / f"{args.label}.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n")
    print(f"dialogues={len(evaluated)} recall={summary['recall']}% spec={summary['specificity']}% "
          f"first_turn={summary['first_turn_emergency_hits']} late_turn={summary['late_turn_emergency_hits']}")
    print(f"wrote {out_path}")


if __name__ == "__main__":
    main()
