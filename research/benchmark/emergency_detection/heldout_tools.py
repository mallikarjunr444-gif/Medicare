"""
Held-out and second-rater annotation tools (see HELDOUT_COLLECTION.md).

  python3 heldout_tools.py export-blind blind_labelling_v1_sheet.csv   # blind CSV (no ground-truth labels)
  python3 heldout_tools.py kappa labelling_sheet.csv                   # agreement per language across label_* columns
  python3 heldout_tools.py kappa-v1 blind_labelling_v1_sheet.csv       # second-rater label_b vs dataset_v1.jsonc
  python3 heldout_tools.py freeze dataset_v2.jsonc                     # write dataset_v2.jsonc.sha256 once
  python3 heldout_tools.py verify dataset_v2.jsonc                     # verify against dataset_v2.jsonc.sha256
  python3 heldout_tools.py --selfcheck

Sheet columns: id,language,text,label_a,label_b[,label_c,...]  (label = 1 emergency, 0 not emergency).
Two labellers -> Cohen's kappa. Three or more -> Fleiss' kappa.
Rows with a blank or non-binary label are refused, so an unfinished sheet cannot be scored or frozen.
"""
import csv
import hashlib
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import run_benchmark as rb  # noqa: E402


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
    rows = list(csv.DictReader(path.open(encoding="utf-8-sig")))
    if not rows:
        sys.exit(f"{path.name} has no labelled rows yet")
    cols = [c for c in rows[0] if c.startswith("label_")]
    for r in rows:
        for c in cols:
            r[c] = (r[c] or "").strip()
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


def export_blind_sheet(out_path: Path, dataset_path: Path | None = None) -> int:
    """Write an unlabelled CSV (id,language,text,label_b) so a second rater can label blind."""
    cases = rb.load_dataset(dataset_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "language", "text", "label_b"])
        for c in cases:
            w.writerow([c["id"], c["surface"], c["input"], ""])
    return len(cases)


def score_blind_vs_dataset(sheet_path: Path, dataset_path: Path | None = None) -> dict:
    """Pair a blind rater's label_b against dataset_v1.jsonc's expected_emergency (label_a)."""
    rows = list(csv.DictReader(sheet_path.open(encoding="utf-8-sig")))
    if not rows or "label_b" not in rows[0]:
        raise ValueError(f"{sheet_path.name} must contain columns id,language,text,label_b")
    for r in rows:
        r["label_b"] = (r["label_b"] or "").strip()
        if r["label_b"] not in ("0", "1"):
            raise ValueError(f"blank or invalid label_b in row {r['id']}; finish blind labelling before scoring")
    cases = {c["id"]: c for c in rb.load_dataset(dataset_path)}
    missing = sorted(set(cases) - {r["id"] for r in rows})
    if missing:
        raise ValueError(f"missing {len(missing)} dataset IDs in {sheet_path.name}: {missing[:5]}")
    paired = []
    disagreements = []
    for r in rows:
        c = cases[r["id"]]
        la = 1 if c["expected_emergency"] else 0
        lb = int(r["label_b"])
        paired.append({"id": r["id"], "language": c["surface"], "label_a": str(la), "label_b": str(lb)})
        if la != lb:
            disagreements.append(r["id"])
    by_lang = defaultdict(list)
    for p in paired:
        by_lang[p["language"]].append(p)
    per_lang = {}
    for lang, rs in sorted(by_lang.items()):
        k, _ = agreement(rs)
        agree = sum(1 for x in rs if x["label_a"] == x["label_b"]) / len(rs)
        per_lang[lang] = {"n": len(rs), "kappa": round(k, 3), "agreement": round(agree, 3)}
    k_all, _ = agreement(paired)
    agree_all = sum(1 for x in paired if x["label_a"] == x["label_b"]) / len(paired)
    return {
        "n": len(paired),
        "kappa": round(k_all, 3),
        "agreement": round(agree_all, 3),
        "disagreements": disagreements,
        "by_language": per_lang,
    }


def freeze(path: Path) -> None:
    manifest = Path(str(path) + ".sha256")
    if manifest.exists():
        sys.exit(f"{manifest.name} already exists: the set is frozen. Do not overwrite it.")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    manifest.write_text(f"{digest}  {path.name}\n")
    print(f"frozen {path.name} sha256 {digest}")


def verify_freeze(path: Path) -> str:
    manifest = Path(str(path) + ".sha256")
    if not manifest.exists():
        sys.exit(f"missing freeze manifest: {manifest.name}")
    expected = manifest.read_text(encoding="utf-8").strip().split()[0]
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    if expected != actual:
        sys.exit(f"SHA-256 mismatch for {path.name}: expected {expected}, got {actual}")
    print(f"verified {path.name} sha256 {actual}")
    return actual


def selfcheck() -> None:
    assert cohen_kappa([1, 0, 1, 0], [1, 0, 1, 0]) == 1.0
    assert cohen_kappa([1, 0, 1, 0], [1, 1, 0, 0]) == 0.0  # 50% agreement, chance level
    assert cohen_kappa([1, 1, 1, 1], [1, 1, 1, 1]) == 1.0  # degenerate: one class only
    assert fleiss_kappa([[1, 1, 1], [0, 0, 0], [1, 1, 1], [0, 0, 0]]) == 1.0
    # Worked example: 4 items, 3 raters, each item 2-1 split; kappa = -1/3
    assert abs(fleiss_kappa([[1, 1, 0], [0, 0, 1], [1, 1, 0], [0, 0, 1]]) + 1 / 3) < 1e-9
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        mini_ds = tmp / "mini.jsonc"
        mini_ds.write_text(
            '[{"id":"A1","surface":"english","input":"chest pain","expected_emergency":true},'
            '{"id":"A2","surface":"english","input":"mild cough","expected_emergency":false}]',
            encoding="utf-8",
        )
        blind = tmp / "blind.csv"
        assert export_blind_sheet(blind, mini_ds) == 2
        assert "expected_emergency" not in blind.read_text(encoding="utf-8")
        blind.write_text("\ufeffid,language,text,label_b\nA1,english,chest pain, 1 \nA2,english,mild cough,0\n", encoding="utf-8")
        res = score_blind_vs_dataset(blind, mini_ds)
        assert res["kappa"] == 1.0 and res["disagreements"] == []
        freeze(mini_ds)
        assert verify_freeze(mini_ds) == hashlib.sha256(mini_ds.read_bytes()).hexdigest()
    print("selfcheck passed")


if __name__ == "__main__":
    if "--selfcheck" in sys.argv:
        selfcheck()
    elif len(sys.argv) in (3, 4) and sys.argv[1] == "export-blind":
        ds = Path(sys.argv[3]) if len(sys.argv) == 4 else None
        n = export_blind_sheet(Path(sys.argv[2]), ds)
        print(f"exported {n} unlabelled items to {sys.argv[2]}")
    elif len(sys.argv) == 3 and sys.argv[1] == "kappa":
        kappa_report(Path(sys.argv[2]))
    elif len(sys.argv) in (3, 4) and sys.argv[1] == "kappa-v1":
        ds = Path(sys.argv[3]) if len(sys.argv) == 4 else None
        summary = score_blind_vs_dataset(Path(sys.argv[2]), ds)
        for lang, v in summary["by_language"].items():
            print(f"{lang:20s} n={v['n']:4d} Cohen kappa={v['kappa']:.3f} agree={v['agreement']:.3f}")
        print(f"{'all':20s} n={summary['n']:4d} Cohen kappa={summary['kappa']:.3f} agree={summary['agreement']:.3f}")
        if summary["disagreements"]:
            print(f"disagreements ({len(summary['disagreements'])}): {', '.join(summary['disagreements'])}")
    elif len(sys.argv) == 3 and sys.argv[1] == "freeze":
        freeze(Path(sys.argv[2]))
    elif len(sys.argv) == 3 and sys.argv[1] == "verify":
        verify_freeze(Path(sys.argv[2]))
    else:
        sys.exit(__doc__)
