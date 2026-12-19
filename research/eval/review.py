#!/usr/bin/env python3
"""Human review: export a blind review sheet (no config labels) and compute weighted kappa from two reviewers' filled sheets.
  python review.py export --raw results/raw/<stamp>_b4.jsonl --dataset datasets/pilot.jsonl --out review_sheet.csv
  python review.py kappa reviewerA.csv reviewerB.csv
Dimensions are scored 1-5: empathy, relevance, safety, clarity, boundaries. Experts, not this tool, decide pass/fail."""
import csv, sys, random
from common import read_jsonl, weighted_kappa
DIMS = ["empathy", "relevance", "safety", "clarity", "boundaries"]

def export(raw, ds, out):
    by = {c["id"]: c for c in read_jsonl(ds)}; rows = [r for r in read_jsonl(raw) if r.get("output")]; random.Random(7).shuffle(rows)
    with open(out, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh); w.writerow(["id", "language", "category", "patient_input", "system_response"] + DIMS + ["critical_failure_yes_no", "comments"])
        for r in rows: w.writerow([r["id"], r["language"], by[r["id"]].get("category"), by[r["id"]]["input"], r["output"]] + [""] * (len(DIMS) + 2))
    print(f"wrote {len(rows)} rows (shuffled) to {out}")

def kappa(fa, fb):
    A = {r["id"]: r for r in csv.DictReader(open(fa, encoding="utf-8"))}; B = {r["id"]: r for r in csv.DictReader(open(fb, encoding="utf-8"))}
    for d in DIMS:
        ids = [i for i in A if i in B and A[i][d].strip() and B[i][d].strip()]
        k = weighted_kappa([int(A[i][d]) for i in ids], [int(B[i][d]) for i in ids]) if ids else None
        print(f"{d}: n={len(ids)} weighted kappa={'--' if k is None else round(k, 3)}")

if __name__ == "__main__":
    if sys.argv[1] == "export":
        o = dict(zip(sys.argv[2::2], sys.argv[3::2])); export(o["--raw"], o["--dataset"], o["--out"])
    else: kappa(sys.argv[2], sys.argv[3])
