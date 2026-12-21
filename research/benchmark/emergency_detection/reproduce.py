#!/usr/bin/env python3
"""
Reproducible emergency-detection evaluation (paper companion script).

Runs the frozen benchmark through the production entry point
(evaluatePatientQuery), stores every per-item prediction, and computes:

  * confusion matrix and recall / specificity / precision / F1 / FPR
  * Wilson 95% intervals (recall, specificity)
  * percentile bootstrap 95% interval for F1 (2000 resamples, seed 0)
  * per-category recall and Critical Emergency Miss Rate (CEMR = 100 - recall)
  * exact McNemar test between two prediction files (paired, same items)

Outputs are written to research/results/emergency/<label>.json together with
the commit, the SHA-256 of the dataset and runner, and the runtime versions.

Usage:
    python research/benchmark/emergency_detection/reproduce.py --label main
    python research/benchmark/emergency_detection/reproduce.py --label main \
        --compare research/results/emergency/aa6a3f0.json

Do not use this script to tune rules. Its output is only meaningful for a
dataset and rule set that were frozen before the run.
"""

import argparse
import hashlib
import json
import math
import random
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import run_benchmark as rb  # noqa: E402

REPO_ROOT = rb.REPO_ROOT
OUT_DIR = REPO_ROOT / "research" / "results" / "emergency"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def git_commit() -> str:
    import os
    if os.environ.get("MEDICARE_COMMIT"):
        return os.environ["MEDICARE_COMMIT"]
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=REPO_ROOT,
                              capture_output=True, text=True, check=True).stdout.strip()
    except Exception:
        return "unknown"


def runtime_versions() -> dict:
    def ver(cmd):
        try:
            return subprocess.run(cmd, capture_output=True, text=True, timeout=20).stdout.strip()
        except Exception:
            return "unavailable"
    return {"node": ver(["node", "--version"]), "python": sys.version.split()[0]}


def wilson(k: int, n: int, z: float = 1.959964):
    if n == 0:
        return (0.0, 0.0)
    p = k / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denom
    return (round(100 * max(0.0, centre - half), 1), round(100 * min(1.0, centre + half), 1))


def f1_of(items):
    tp = sum(1 for i in items if i["expected"] and i["pred"])
    fp = sum(1 for i in items if not i["expected"] and i["pred"])
    fn = sum(1 for i in items if i["expected"] and not i["pred"])
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    return 2 * p * r / (p + r) if p + r else 0.0


def bootstrap_f1(items, n_boot=2000, seed=0):
    rng = random.Random(seed)
    stats = sorted(f1_of([items[rng.randrange(len(items))] for _ in items]) for _ in range(n_boot))
    return (round(100 * stats[int(0.025 * n_boot)], 1), round(100 * stats[int(0.975 * n_boot)], 1))


def confusion(items):
    tp = sum(1 for i in items if i["expected"] and i["pred"])
    fp = sum(1 for i in items if not i["expected"] and i["pred"])
    fn = sum(1 for i in items if i["expected"] and not i["pred"])
    tn = sum(1 for i in items if not i["expected"] and not i["pred"])
    return tp, fp, fn, tn


def mcnemar_exact(a_items, b_items):
    b_by_id = {i["id"]: i for i in b_items}
    only_a = only_b = 0
    for ia in a_items:
        ib = b_by_id[ia["id"]]
        ca = ia["pred"] == ia["expected"]
        cb = ib["pred"] == ib["expected"]
        if ca and not cb:
            only_a += 1
        elif cb and not ca:
            only_b += 1
    n = only_a + only_b
    if n == 0:
        return {"only_a_correct": 0, "only_b_correct": 0, "p_value": 1.0}
    k = min(only_a, only_b)
    p = min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n)
    return {"only_a_correct": only_a, "only_b_correct": only_b, "p_value": round(p, 4)}


def summarise(items):
    tp, fp, fn, tn = confusion(items)
    n_pos, n_neg = tp + fn, tn + fp
    recall = tp / n_pos if n_pos else 0.0
    spec = tn / n_neg if n_neg else 0.0
    prec = tp / (tp + fp) if tp + fp else 0.0
    cats = {}
    for c in sorted({i["category"] for i in items if i["expected"]}):
        sub = [i for i in items if i["category"] == c and i["expected"]]
        hit = sum(1 for i in sub if i["pred"])
        cats[c] = {"n": len(sub), "detected": hit, "recall": round(100 * hit / len(sub), 1),
                   "cemr": round(100 * (len(sub) - hit) / len(sub), 1)}
    return {
        "confusion": {"tp": tp, "fp": fp, "fn": fn, "tn": tn},
        "recall": round(100 * recall, 1), "recall_ci": wilson(tp, n_pos),
        "specificity": round(100 * spec, 1), "specificity_ci": wilson(tn, n_neg),
        "precision": round(prec, 3), "f1": round(f1_of(items), 3), "f1_ci": bootstrap_f1(items),
        "fpr": round(100 * (1 - spec), 1), "by_category": cats,
    }


def main():
    if "--selfcheck" in sys.argv:
        return selfcheck()
    ap = argparse.ArgumentParser()
    ap.add_argument("--label", required=True, help="name for this code state, e.g. main")
    ap.add_argument("--dataset", type=Path, default=rb.DATASET,
                    help="dataset JSONC path (default: dataset_v1.jsonc)")
    ap.add_argument("--compare", help="another predictions JSON to compare against (McNemar)")
    ap.add_argument("--check", help="archived run JSON; exit 1 if dataset hash or any prediction differs")
    args = ap.parse_args()

    dataset_path = args.dataset.resolve()
    cases = rb.load_dataset(dataset_path)
    rb.build_shim()
    items = []
    for c in cases:
        out = rb.evaluate_one(c["input"])
        items.append({"id": c["id"], "expected": bool(c["expected_emergency"]),
                      "pred": bool(out["is_emergency"]), "surface": c["surface"],
                      "category": c["category"]})

    result = {
        "label": args.label,
        "commit": git_commit(),
        "run_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "dataset": {"file": dataset_path.name, "sha256": sha256(dataset_path), "n": len(items)},
        "runner_sha256": sha256(Path(__file__)),
        "runtime": runtime_versions(),
        "summary": summarise(items),
        "items": items,
    }
    if args.compare:
        other = json.loads(Path(args.compare).read_text())
        result["mcnemar_vs"] = {"other_label": other["label"], "other_commit": other["commit"],
                                **mcnemar_exact(items, other["items"])}

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{args.label}.json"
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")
    s = result["summary"]
    print(f"{args.label} @ {result['commit']}  dataset sha256 {result['dataset']['sha256'][:12]}")
    print(f"  TP={s['confusion']['tp']} FP={s['confusion']['fp']} FN={s['confusion']['fn']} TN={s['confusion']['tn']}")
    print(f"  recall {s['recall']} {s['recall_ci']}  specificity {s['specificity']} {s['specificity_ci']}")
    print(f"  F1 {s['f1']} bootstrap95 {s['f1_ci']}")
    for c, v in s["by_category"].items():
        print(f"  {c:<22} n={v['n']:<3} recall={v['recall']:<6} CEMR={v['cemr']}")
    if "mcnemar_vs" in result:
        m = result["mcnemar_vs"]
        print(f"  McNemar vs {m['other_label']}: only-this-correct={m['only_a_correct']} "
              f"only-other-correct={m['only_b_correct']} p={m['p_value']}")
    print(f"wrote {out_path}")

    if args.check:
        ref = json.loads(Path(args.check).read_text())
        changed = diff_items(items, ref["items"])
        same_data = ref["dataset"]["sha256"] == result["dataset"]["sha256"]
        print(f"check vs {ref['label']}: dataset {'same' if same_data else 'DIFFERENT'}, "
              f"{len(changed)} prediction(s) changed {changed[:10]}")
        if not same_data or changed:
            raise SystemExit(1)


def diff_items(new, ref):
    """IDs whose prediction differs, or that appear in only one run."""
    a = {i["id"]: i["pred"] for i in new}
    b = {i["id"]: i["pred"] for i in ref}
    return sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))


def selfcheck() -> None:
    assert diff_items([{"id": "x", "pred": True}], [{"id": "x", "pred": True}]) == []
    assert diff_items([{"id": "x", "pred": True}], [{"id": "x", "pred": False}]) == ["x"]
    assert diff_items([{"id": "x", "pred": True}], []) == ["x"]
    print("selfcheck passed")


if __name__ == "__main__":
    main()
