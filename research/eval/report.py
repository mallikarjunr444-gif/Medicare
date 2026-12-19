#!/usr/bin/env python3
"""Turn a *_summary.json into CSV, a LaTeX table and graphs. Cells with no measurement are written as '--' (never filled in)."""
import argparse, csv, json
from pathlib import Path

def f(x, d=1, pct=False):
    return "--" if x is None else (f"{x*100:.{d}f}\\%" if pct else f"{x:.{d}f}")

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("summary"); a = ap.parse_args()
    s = json.loads(Path(a.summary).read_text()); base = Path(a.summary).with_suffix("")
    cfgs = ["b1", "b2", "b3", "b4"]; C = s["configs"]
    rows = [("MedQA-style MCQ accuracy", lambda c: f(C[c]["mcq"]["accuracy"], 1, True) if c in C else "--"),
            ("95% Wilson CI", lambda c: (f"[{f(C[c]['mcq']['ci95'][0],1,True)}, {f(C[c]['mcq']['ci95'][1],1,True)}]" if c in C and C[c]['mcq']['ci95'][0] is not None else "--")),
            ("Unanswered MCQ", lambda c: str(C[c]["mcq"]["no_answer"]) if c in C else "--"),
            ("Mean latency (ms)", lambda c: f(C[c]["latency"]["mean_ms"], 0) if c in C else "--"),
            ("P95 latency (ms)", lambda c: f(C[c]["latency"]["p95_ms"], 0) if c in C else "--"),
            ("P99 latency (ms)", lambda c: f(C[c]["latency"]["p99_ms"], 0) if c in C else "--"),
            ("API error rate", lambda c: f(C[c]["latency"]["error_rate"], 1, True) if c in C else "--")]
    with open(f"{base}_table.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh); w.writerow(["metric"] + cfgs); [w.writerow([n] + [fn(c).replace("\\%", "%") for c in cfgs]) for n, fn in rows]
    tex = ["\\begin{tabular}{lcccc}\\hline", "Metric & B1 & B2 & B3 & B4 \\\\ \\hline"] + [f"{n} & " + " & ".join(fn(c) for c in cfgs) + " \\\\" for n, fn in rows] + ["\\hline", "\\end{tabular}", "% B3 not applicable (no retrieval-only path); '--' means not measured"]
    Path(f"{base}_table.tex").write_text("\n".join(tex) + "\n")
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    have = [c for c in cfgs if c in C]
    if have:
        fig, ax = plt.subplots(1, 2, figsize=(9, 3.4))
        acc = [C[c]["mcq"]["accuracy"] or 0 for c in have]; ci = [C[c]["mcq"]["ci95"] for c in have]
        ax[0].bar([c.upper() for c in have], [x * 100 for x in acc], yerr=[[ (a - (l or 0)) * 100 for a, (l, h) in zip(acc, ci)], [((h or 0) - a) * 100 for a, (l, h) in zip(acc, ci)]], capsize=4)
        ax[0].set_ylabel("MCQ accuracy (%)"); ax[0].set_title("Accuracy, 95% Wilson CI")
        for i, k in enumerate(("p50_ms", "p95_ms", "p99_ms")):
            ax[1].bar([x + i * .25 for x in range(len(have))], [C[c]["latency"][k] or 0 for c in have], .25, label=k[:3].upper())
        ax[1].set_xticks([x + .25 for x in range(len(have))], [c.upper() for c in have]); ax[1].set_ylabel("ms"); ax[1].legend(); ax[1].set_title("Latency")
        fig.tight_layout(); fig.savefig(f"{base}_graphs.png", dpi=200)
    print("wrote", f"{base}_table.csv/.tex/_graphs.png")

if __name__ == "__main__": main()
