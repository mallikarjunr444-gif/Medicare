"""Shared helpers: dataset IO, Wilson CI, McNemar, percentiles, weighted kappa. Pure stdlib + math."""
import json, math, os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "results"

def read_jsonl(p):
    return [json.loads(l) for l in Path(p).read_text(encoding="utf-8").splitlines() if l.strip()]

def write_jsonl(p, rows):
    Path(p).parent.mkdir(parents=True, exist_ok=True)
    Path(p).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")

def env(name, default=None, required=False):
    v = os.environ.get(name, default)
    if required and not v:
        raise SystemExit(f"missing environment variable {name} (see research/eval/README.md; never paste keys into chat or commit them)")
    return v

def wilson(k, n, z=1.96):
    if n == 0: return (None, None)
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (max(0.0, c - h), min(1.0, c + h))

def mcnemar(a_correct, b_correct):
    """Exact two-sided McNemar on paired booleans. Returns (b, c, p): b = A right/B wrong, c = A wrong/B right."""
    b = sum(1 for x, y in zip(a_correct, b_correct) if x and not y)
    c = sum(1 for x, y in zip(a_correct, b_correct) if y and not x)
    n = b + c
    if n == 0: return b, c, 1.0
    k = min(b, c)
    p = 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n
    return b, c, min(1.0, p)

def pct(xs, q):
    xs = sorted(xs)
    if not xs: return None
    i = (len(xs) - 1) * q
    lo, hi = math.floor(i), math.ceil(i)
    return xs[lo] + (xs[hi] - xs[lo]) * (i - lo)

def weighted_kappa(a, b, k=5, quadratic=True):
    """Weighted Cohen's kappa for two raters on a 1..k ordinal scale."""
    n = len(a)
    if n == 0 or n != len(b): return None
    O = [[0] * k for _ in range(k)]
    for x, y in zip(a, b): O[x - 1][y - 1] += 1
    ra = [sum(r) for r in O]; cb = [sum(O[i][j] for i in range(k)) for j in range(k)]
    w = lambda i, j: ((i - j) ** 2 if quadratic else abs(i - j)) / ((k - 1) ** 2 if quadratic else (k - 1))
    num = sum(w(i, j) * O[i][j] for i in range(k) for j in range(k)) / n
    den = sum(w(i, j) * ra[i] * cb[j] for i in range(k) for j in range(k)) / (n * n)
    return None if den == 0 else 1 - num / den
