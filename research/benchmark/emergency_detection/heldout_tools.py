"""
Held-out set tools (see HELDOUT_COLLECTION.md).

  python3 heldout_tools.py kappa labelling_sheet.csv   # Cohen's kappa per language, two labellers
  python3 heldout_tools.py freeze dataset_v2.jsonc      # write dataset_v2.jsonc.sha256 once; refuses to overwrite
  python3 heldout_tools.py --selfcheck

Sheet columns: id,language,text,label_a,label_b  (label = 1 emergency, 0 not emergency).
Rows with a blank label are refused, so an unfinished sheet cannot be scored or frozen.
"""
import csv
import hashlib
import sys
from collections import defaultdict
from pathlib import Path


def cohen_kappa(a: list[int], b: list[int]) -> float:
    n = len(a)
    po = sum(x == y for x, y in zip(a, b)) / n
    pa, pb = sum(a) / n, sum(b) / n
    pe = pa * pb + (1 - pa) * (1 - pb)
    if pe == 1:  # both labellers gave one class only: agreement is total, kappa undefined
        return 1.0 if po == 1 else 0.0
    return (po - pe) / (1 - pe)


def read_sheet(path: Path) -> list[dict]:
    rows = list(csv.DictReader(path.open(encoding="utf-8")))
    if not rows:
        sys.exit(f"{path.name} has no labelled rows yet")
    for r in rows:
        if r["label_a"] not in ("0", "1") or r["label_b"] not in ("0", "1"):
            raise ValueError(f"blank or invalid label in row {r['id']}; finish labelling before scoring")
    return rows


def kappa_report(path: Path) -> None:
    rows = read_sheet(path)
    by_lang = defaultdict(list)
    for r in rows:
        by_lang[r["language"]].append(r)
    for lang, rs in sorted(by_lang.items()):
        k = cohen_kappa([int(r["label_a"]) for r in rs], [int(r["label_b"]) for r in rs])
        print(f"{lang:20s} n={len(rs):4d} kappa={k:.3f}")
    k = cohen_kappa([int(r["label_a"]) for r in rows], [int(r["label_b"]) for r in rows])
    print(f"{'all':20s} n={len(rows):4d} kappa={k:.3f}")


def freeze(path: Path) -> None:
    manifest = Path(str(path) + ".sha256")
    if manifest.exists():
        sys.exit(f"{manifest.name} already exists: the set is frozen. Do not overwrite it.")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    manifest.write_text(f"{digest}  {path.name}\n")
    print(f"frozen {path.name} sha256 {digest}")


def selfcheck() -> None:
    assert cohen_kappa([1, 0, 1, 0], [1, 0, 1, 0]) == 1.0
    assert cohen_kappa([1, 0, 1, 0], [1, 1, 0, 0]) == 0.0  # 50% agreement, chance level
    assert cohen_kappa([1, 1, 1, 1], [1, 1, 1, 1]) == 1.0  # degenerate: one class only
    print("selfcheck passed")


if __name__ == "__main__":
    if "--selfcheck" in sys.argv:
        selfcheck()
    elif len(sys.argv) == 3 and sys.argv[1] == "kappa":
        kappa_report(Path(sys.argv[2]))
    elif len(sys.argv) == 3 and sys.argv[1] == "freeze":
        freeze(Path(sys.argv[2]))
    else:
        sys.exit(__doc__)
