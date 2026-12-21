# Paper drafts in this folder

**Canonical file: `medicare_ieee_v23.tex`** (2026-12-21). The other drafts are superseded and kept for history only. Its headline is the current-main engine, commit `011aea5` (same engine source as `2e9a3d6` and `origin/main`): 96.3% recall and 86.8% specificity on `dataset_v1`, development figures only. The 68.2% figure in `medicare_ieee_8p.tex` belongs to the older `26dcda2` engine, not to main.

There are five LaTeX files here, written at different times, with no file marked
canonical and no build workflow that compiles one of them. A reader or reviewer
who opens the wrong one will see a different headline number than someone who
opens another.

| File | Headline production-rule recall | Framing |
|---|---|---|
| `medicare_ieee.tex` | 116/116 on `cases.jsonl` (marked `[UNSOURCED]`); 103/107 on `dataset_v1` for the live path | Most caveated; explicitly separates the two datasets and flags the unreproduced figure |
| `medicare_ieee_6p.tex` | 38.8% on the primary set | States production detection is "currently inadequate for public use" |
| `medicare_ieee_7p.tex` | 38.8% on the primary set | Same figure as 6p; longer discussion |
| `medicare_ieee_8p.tex` | 68.2% (main engine) vs 97.2% (experimental branch) on `dataset_v1` | Reports two engines side by side with a measurement-history and reconciliation table |
| `medicare_ieee_v2.tex` | 38.8% on the primary set | Same figure as 6p/7p |

**None of these numbers measure the same thing.** `cases.jsonl` (183 messages) and
`dataset_v1.jsonc` (145 messages) are different files, and the "production engine"
referred to differs by commit across drafts. A reader citing one of these papers
will cite a number that another draft in the same repository contradicts.

## What this means for citing or submitting

Pick one file before submission or external citation, and delete or clearly
mark the others as superseded drafts. `medicare_ieee_8p.tex` is currently the
most complete: it reports both engines, includes a reconciliation table against
an earlier draft's claims, a reproducibility checklist, and an explicit list of
what is required before any safety claim. It does not yet have independent
verification that it compiles to a clean PDF in this environment (see below).

## Known open items in `medicare_ieee_8p.tex` (2026-12-21)

- Not independently verified: the 26dcda2 and 6a6ed45 per-item results, and
  whether `dataset_v1.jsonc`'s 145-item count has been reconciled with its own
  changelog (the paper states this reconciliation has not happened).
- Not run here: a prompted-LLM baseline on the frozen set, a speech-recognition
  evaluation, and clinician or native-speaker review of the 99 pending items.
- Not verified here: the paper's LaTeX could not be compiled to PDF in this
  environment (IEEEtran.cls is not packaged in this machine's TeX install), so
  table rendering and page layout have not been checked visually.
- One citation (Middleton et al., "Babylon Check", arXiv:1606.02041) was added
  and verified by web search. No other new citations were added without being
  able to verify their bibliographic details.
