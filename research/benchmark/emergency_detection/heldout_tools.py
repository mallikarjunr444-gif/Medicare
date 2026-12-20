"""
Held-out set tools (see HELDOUT_COLLECTION.md).

  python3 heldout_tools.py kappa labelling_sheet.csv   # agreement per language across all label_* columns
  python3 heldout_tools.py freeze dataset_v2.jsonc      # write dataset_v2.jsonc.sha256 once; refuses to overwrite
  python3 heldout_tools.py --selfcheck

Sheet columns: id,language,text,label_a,label_b[,label_c,...]  (label = 1 emergency, 0 not emergency).
Two labellers -> Cohen's kappa. Three or more -> Fleiss' kappa.
Rows with a blank or non-binary label are refused, so an unfinished sheet cannot be scored or frozen.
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
    if pe == 1:  # both labellers gave one class only: kappa undefined, report total agreement as 1
        return 1.0 if po == 1 else 0.0
    return (po - pe) / (1 - pe)


def fleiss_kappa(ratings: list[list[int]]) -> float:
    """ratings[i] = labels from every rater for item i (binary). Every item must have the same rater count."""
    n_items, k = len(ratings), len(ratings[0])
    yes = [sum(r) for r in ratings]
    p_i = [(y * y + (k - y) ** 2 - k) / (k * (k - 1)) for y in yes]
    p_bar = sum(p_i) / n_items
    p_yes = sum(yes) / (n_items * k)
    pe = p_yes ** 2 + (1 - p_yes) ** 2
    if pe == 1:
        return 1.0 if p_bar == 1 else 0.0
    return (p_bar - pe) / (1 - pe)


def agreement(rows: list[dict]) -> tuple[float, str]:
    cols = [c for c in rows[0] if c.startswith("label_")]
    if len(cols) < 2:
        sys.exit("need at least two label_* columns")
    labels = [[int(r[c]) for c in cols] for r in rows]
    if len(cols) == 2:
        return cohen_kappa([x[0] for x in labels], [x[1] for x in labels]), "Cohen"
    return fleiss_kappa(labels), "Fleiss"


def read_sheet(path: Path) -> list[dict]:
    rows = list(csv.DictReader(path.open(encoding="utf-8")))
    if not rows:
        sys.exit(f"{path.name} has no labelled rows yet")
    cols = [c for c in rows[0] if c.startswith("label_")]
    for r in rows:
        if any(r[c] not in ("0", "1") for c in cols):
            raise ValueError(f"blank or invalid label in row {r['id']}; finish labelling before scoring")
    return rows


def kappa_report(path: Path) -> None:
    rows = read_sheet(path)
    by_lang = defaultdict(list)
    for r in rows:
        by_lang[r["language"]].append(r)
    for lang, rs in sorted(by_lang.items()):
        k, name = agreement(rs)
        print(f"{lang:20s} n={len(rs):4d} {name} kappa={k:.3f}")
    k, name = agreement(rows)
    print(f"{'all':20s} n={len(rows):4d} {name} kappa={k:.3f}")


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
    assert fleiss_kappa([[1, 1, 1], [0, 0, 0], [1, 1, 1], [0, 0, 0]]) == 1.0
    # Worked example: 4 items, 3 raters, each item 2-1 split; kappa = -1/3
    assert abs(fleiss_kappa([[1, 1, 0], [0, 0, 1], [1, 1, 0], [0, 0, 1]]) + 1 / 3) < 1e-9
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
