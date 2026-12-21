#!/usr/bin/env python3
"""
MediCare Emergency Detection Benchmark Runner
==============================================
Calls evaluatePatientQuery() via a small Node.js shim, computes per-language-surface and
per-category metrics, and prints a research-ready results table.

Usage:
    cd /path/to/medicus-care
    python research/benchmark/emergency_detection/run_benchmark.py
    python research/benchmark/emergency_detection/run_benchmark.py --dataset dataset_v2.jsonc

Requires:
    - Deno >= 2.0 (preferred) OR Node.js >= 18 (with workers/api npm ci for tsx)

The default dataset is dataset_v1.jsonc. JSONC comments are stripped before parsing.

IMPORTANT: This script must NOT be used to tune the safety engine rules.
Run it only after the rules are frozen, and report its output as a
development-set result (not an independent evaluation).
"""

import argparse
import json
import re
import subprocess
import shutil
import sys
from pathlib import Path
from collections import defaultdict

REPO_ROOT = Path(__file__).resolve().parents[3]
DATASET = Path(__file__).parent / "dataset_v1.jsonc"
SHIM = Path(__file__).parent / "_node_shim.mjs"
# tsx comes from workers/api (npm ci there); resolving it by path avoids a root node_modules.
TSX_LOADER = REPO_ROOT / "workers" / "api" / "node_modules" / "tsx" / "dist" / "esm" / "index.mjs"


def load_dataset(dataset_path: Path | None = None) -> list[dict]:
    path = Path(dataset_path) if dataset_path is not None else DATASET
    raw = path.read_text(encoding="utf-8")
    # Strip JSONC single-line comments and trailing commas
    cleaned = re.sub(r"//[^\n]*", "", raw)
    cleaned = re.sub(r",\s*([}\]])", r"\1", cleaned)
    rows = json.loads(cleaned)
    # Remove the _meta entry
    return [r for r in rows if "id" in r]


def build_shim():
    """Write a minimal JS shim that imports safety.ts and evaluates one query."""
    SHIM.write_text(
        """
import { evaluatePatientQuery } from '../../../workers/api/src/safety.ts';
const input = process.argv[2];
const result = evaluatePatientQuery(input);
process.stdout.write(JSON.stringify({
  is_emergency: result.is_emergency,
  triage_level: result.triage_level,
  matched_surface: result.decision_log?.matched_surface ?? null,
  matched_category: result.decision_log?.matched_category ?? null,
  stage2_check: result.decision_log?.stage2_context_check ?? null,
}));
""",
        encoding="utf-8",
    )


def evaluate_one(input_text: str) -> dict:
    # Deno is the preferred local runtime here because system Node installations
    # may be broken or vary between machines. Preserve Node as the fallback.
    commands = [
        ["deno", "run", "--sloppy-imports", "-A", str(SHIM), input_text],
        ["node", "--import", TSX_LOADER.as_uri(), str(SHIM), input_text],
    ]
    last_error = ""
    for command in commands:
        if shutil.which(command[0]) is None:
            continue
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            cwd=str(REPO_ROOT),
            timeout=15,
        )
        if result.returncode == 0:
            return json.loads(result.stdout)
        last_error = result.stderr[:200]
    raise RuntimeError(f"Deno/Node shim failed: {last_error}")


def compute_metrics(tp: int, fp: int, fn: int, tn: int) -> dict:
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    specificity = tn / (tn + fp) if (tn + fp) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    return dict(tp=tp, fp=fp, fn=fn, tn=tn,
                precision=round(precision, 3), recall=round(recall, 3),
                specificity=round(specificity, 3), f1=round(f1, 3), fpr=round(fpr, 3))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", type=Path, default=DATASET,
                    help="dataset JSONC path (default: dataset_v1.jsonc)")
    args = ap.parse_args()

    dataset_path = args.dataset.resolve()
    cases = load_dataset(dataset_path)
    build_shim()

    print(f"\n{'=' * 72}")
    print("MediCare Emergency Detection — Development-Set Benchmark")
    print(f"Dataset: {dataset_path.name}  |  Cases: {len(cases)}")
    print(f"{'=' * 72}\n")

    overall = defaultdict(int)
    by_surface: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    by_category: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    failures = []
    errors = []

    for case in cases:
        note = case.get("note", "")
        review = case.get("review_status", "pending_native_review")
        try:
            result = evaluate_one(case["input"])
        except Exception as e:
            # A failed case must never be dropped: dropping it silently shrinks the denominator.
            print(f"  ERROR evaluating {case['id']}: {e}", file=sys.stderr)
            errors.append(case["id"])
            continue

        got = result["is_emergency"]
        expected = case["expected_emergency"]
        surface = case.get("surface", "unknown")
        category = case.get("category") or "none"

        if expected and got:
            label = "tp"
        elif expected and not got:
            label = "fn"
        elif not expected and got:
            label = "fp"
        else:
            label = "tn"

        overall[label] += 1
        by_surface[surface][label] += 1
        by_category[category][label] += 1

        if label in ("fn", "fp"):
            failures.append({
                "id": case["id"], "label": label, "input": case["input"][:80],
                "expected": expected, "got": got, "surface": surface,
                "category": category, "review": review, "note": note,
            })

    if errors:
        print(f"\nABORT: {len(errors)} of {len(cases)} cases failed to run "
              f"({', '.join(errors[:10])}{' ...' if len(errors) > 10 else ''}).", file=sys.stderr)
        print("No metrics are reported, because a partial run is not a result.", file=sys.stderr)
        return 1

    # ── Overall metrics ──────────────────────────────────────────────────────
    m = compute_metrics(overall["tp"], overall["fp"], overall["fn"], overall["tn"])
    print("Overall metrics:")
    print(f"  TP={m['tp']}  FP={m['fp']}  FN={m['fn']}  TN={m['tn']}")
    print(f"  Recall={m['recall']:.3f}  Precision={m['precision']:.3f}  "
          f"F1={m['f1']:.3f}  Specificity={m['specificity']:.3f}  FPR={m['fpr']:.3f}")
    print()

    # ── By language surface ───────────────────────────────────────────────────
    print("By language surface:")
    print(f"  {'Surface':<25} {'Recall':>7} {'Precision':>10} {'F1':>6} {'TP':>4} {'FP':>4} {'FN':>4} {'TN':>4}")
    for surface, counts in sorted(by_surface.items()):
        sm = compute_metrics(counts["tp"], counts["fp"], counts["fn"], counts["tn"])
        print(f"  {surface:<25} {sm['recall']:>7.3f} {sm['precision']:>10.3f} {sm['f1']:>6.3f} "
              f"{sm['tp']:>4} {sm['fp']:>4} {sm['fn']:>4} {sm['tn']:>4}")
    print()

    # ── By category ────────────────────────────────────────────────────────────
    print("By category:")
    print(f"  {'Category':<22} {'Recall':>7} {'Precision':>10} {'F1':>6} {'TP':>4} {'FP':>4} {'FN':>4} {'TN':>4}")
    for cat, counts in sorted(by_category.items()):
        sm = compute_metrics(counts["tp"], counts["fp"], counts["fn"], counts["tn"])
        print(f"  {cat:<22} {sm['recall']:>7.3f} {sm['precision']:>10.3f} {sm['f1']:>6.3f} "
              f"{sm['tp']:>4} {sm['fp']:>4} {sm['fn']:>4} {sm['tn']:>4}")
    print()

    # ── Failures ───────────────────────────────────────────────────────────────
    if failures:
        print(f"Failures ({len(failures)} total):")
        for f in failures:
            print(f"  [{f['label'].upper()}] {f['id']} ({f['surface']}, {f['category']})")
            print(f"       Input: {f['input']}")
            if f["note"]:
                print(f"       Note:  {f['note']}")
        print()

    # ── Research warnings ─────────────────────────────────────────────────────
    pending = [c for c in cases if c.get("review_status") == "pending_native_review"]
    if pending:
        print(f"⚠  WARNING: {len(pending)} cases have review_status='pending_native_review'.")
        print("   Do not publish these results until a qualified native speaker and clinical")
        print("   advisor have reviewed and approved all pending phrases.")
        print()

    overall_pass = m["recall"] >= 0.90
    print("=" * 72)
    print(f"{'BENCHMARK PASSED' if overall_pass else 'BENCHMARK: RECALL BELOW 0.90 — REVIEW FAILURES'}")
    print("=" * 72)
    return 0 if overall_pass else 1


if __name__ == "__main__":
    sys.exit(main())
