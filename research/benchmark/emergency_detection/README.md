# Emergency Detection Benchmark — MediCare Research

This directory contains the frozen **development** dataset and runner for the
MediCare emergency detection engine (`workers/api/src/safety.ts`). The cases were
written by the authors and the rules were tuned against them, so this is NOT an
independent test set. Results are development-set results until a held-out set
written by people who never saw the rules exists.

## Critical research integrity rules

1. **These test cases must NOT be used to modify the safety engine rules.**
   The dataset is frozen after creation. Any modification requires a dated
   changelog entry and must be approved before the modified set is used for
   evaluation.

2. **The bundled SAFETY_CASES inside `safety.ts` are a regression suite, not
   this dataset.** Do not conflate the two. Results against *this* dataset may be
   reported in a research paper only as development-set results, labelled as such.

3. **Native-speaker and clinical review is required before citing.**
   All Hindi and Kannada phrases in this dataset are machine-drafted and have
   been flagged with `review_status: "pending_native_review"`. Do not publish
   results until a qualified native speaker and a clinical advisor have reviewed
   every phrase marked as such.

4. **Report recall and precision separately; never force 100% accuracy.**
   For a safety-critical system, high recall (catching real emergencies) is more
   important than eliminating all false positives. Report both.

## Dataset files

| File | Contents |
|------|----------|
| `dataset_v1.jsonc` | Frozen development set, author-written (145 scored entries; `_meta.total_cases` says 160 — unresolved, see status) |
| `run_benchmark.py` | Python runner that imports the TS engine via Deno/Node (`--dataset` supported; aborts on runtime errors) |
| `ablation.test.ts` | Vitest ablation tests |
| `CHANGELOG.md` | Record of every change to the dataset |
| `llm_baseline.py` | LLM-only triage baseline (`ANTHROPIC_API_KEY` or `--provider gemini` with `GEMINI_API_KEY`); writes `research/results/emergency/llm-baseline.json` (or `llm-baseline-gemini.json`) in `reproduce.py` format |
| `reproduce.py` | One-command reproduction of the rules-layer tables, Wilson and bootstrap intervals, and McNemar comparison (`--dataset` supported) |
| `heldout_tools.py` | Export blind sheet (`export-blind`), second-rater Cohen's/Fleiss' kappa (`kappa`, `kappa-v1`), SHA-256 freeze (`freeze`), and manifest check (`verify`) |
| `labelling_sheet_template.csv` | Header for a two-labeller held-out sheet (`id,language,text,label_a,label_b`) |
| `blind_labelling_v1_sheet.csv` | Unlabelled blind export of all 145 `dataset_v1.jsonc` items (`label_b` blank) for second-rater annotation |
| `multi_turn_eval.py` | Sequential multi-turn evaluator for `evaluatePatientQuery` + `evaluateTurnHistory` (see `MULTITURN_COLLECTION.md`) |
| `MULTITURN_COLLECTION.md` | Multi-turn dialogue schema and collection protocol (no dialogues bundled yet) |
| `voice_eval.py` | WER/CER per language and emergency recall on reference text vs ASR output; takes a manifest with ASR hypotheses filled in, or runs `--asr-cmd` with `{audio}` substituted (no shell) |

## Reproduce

From the repository root (needs Node.js and `workers/api` dependencies installed):

```bash
python3 research/benchmark/emergency_detection/reproduce.py --label mine \
  --check research/results/emergency/main-2e9a3d6.json
```

This runs every case in `dataset_v1.jsonc`, writes `research/results/emergency/mine.json`,
and exits 1 if the dataset hash differs or any prediction changed from the archived run.
`reproduce.py --selfcheck` tests the comparison logic without running the engine.

## Metrics to report

- **Recall** = TP / (TP + FN)  — how many real emergencies were caught
- **Precision** = TP / (TP + FP) — how many alerts were genuine
- **Specificity** = TN / (TN + FP) — how many non-emergencies were correctly dismissed
- **F1** = 2 × Precision × Recall / (Precision + Recall)
- **FPR (False Positive Rate)** = FP / (FP + TN)

Report these broken down by:
- Language surface (English, Hindi Devanagari, Kannada script, Romanized Hindi, Romanized Kannada, Code-mixed)
- Category (cardiac, respiratory, stroke, consciousness, bleeding, anaphylaxis, suicide/self-harm)
- Context type (direct, negated, historical, hypothetical, family-member)

## Planned ablation experiments

| Experiment | Configuration |
|-----------|--------------|
| A | English-only rules (baseline) |
| B | English rules + Hindi/Kannada Devanagari/script |
| C | B + Romanized Hindi and Romanized Kannada |
| D | C + Code-mixed patterns |
| E | D + Stage-2 context suppression (full proposed architecture) |

Each experiment reports Recall, Precision, F1, and FPR against the same frozen dataset.
The goal is to show *which layer* contributes to the improvement.

## Status — 2026-12-20

Measured on engine 2.4.0 (`ENGINE_VERSION` in `safetyEngine.ts`). These are
development-set numbers, not clinical validation.

### Results

| Dataset | Engine path | Emergencies | Recall | Benign FP | Benign TN |
|---------|-------------|-------------|--------|-----------|-----------|
| `cases.jsonl` (183 msgs, the paper's headline set) | live triage `evaluatePatientQuery` | 116 | 1.000 (116/116) | 0 / 67 | 67 |
| `cases.jsonl` | standalone `detectEmergency` | 116 | 1.000 (116/116) | 0 / 67 | 67 |
| `dataset_v1.jsonc` (145 scored) | live triage `evaluatePatientQuery` | 107 | 0.963 (103/107) | 5 / 38 | 33 |
| `dataset_v1.jsonc` | standalone `detectEmergency` | 107 | 0.682 (73/107) | 4 / 38 | 34 |

On `dataset_v1`, the four live-path misses (`HI-ROM-SH-006`, `KN-ROM-C-003`,
`KN-ROM-LOC-002`, `CM-SH-004`) are also misses for `detectEmergency`.
`ws.ts` ORs the two engines and only ever adds an escalation, so the chat's
combined recall is at least the live path's: 0.963 on this set. Its false
alarms are the union of the two engines' lists: `NEG-003`, `NEG-008`,
`HYP-004`, `HYP-006`, `QUE-007`. This union is computed by hand from the lists
above; it has not been run as its own check.

Live-path false alarms, for clinical review: `NEG-003` ("I never had suicidal
thoughts", negation not suppressing self-harm), `NEG-008` ("edde novu illa
nanage", romanized Kannada negation), `HYP-004` and `HYP-006` (hypothetical
"what to do if someone has a heart attack"), `QUE-007` (romanized Kannada
"heart attack aadre enu maadabeku", a question about heart attacks).

### Corrections to earlier statements

- The paper's 116/116 headline is reproduced, but only on `cases.jsonl`. This
  runner reads `dataset_v1.jsonc`, so `run_benchmark.py` does not reproduce the
  headline. It reports the live path, not `detectEmergency`.
- The runner's earlier `tsx` failure is fixed by resolving `tsx` from the repo
  root. This was a local workaround, not a committed change.
- The "14 of 116 deployed rules" figure in the paper has no source file in this
  repository. It has not been reproduced and should not be cited until it is.
- `dataset_v1` says `total_cases: 160` in `_meta`, but 145 entries score. The
  gap of 15 is unexplained; the file is frozen, so it has not been edited.

### Open (needs people, not code)

- Clinician review of every false alarm and miss above, and of the negation
  design choice (`NEG-003`).
- Native-speaker and clinical review of the 99 `pending_native_review` phrases.
- A held-out set written by people who have not seen the rules (see
  `HELDOUT_COLLECTION.md`). Nothing in this directory can stand in for it.
- Voice/ASR accuracy and latency: not measured here.
- Any rule change needs a dated `CHANGELOG.md` entry and clinician sign-off
  before the modified set is used for evaluation.
