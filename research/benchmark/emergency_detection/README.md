# Emergency Detection Benchmark — MediCare Research

This directory contains the independent evaluation dataset and runner for the
MediCare emergency detection engine (`workers/api/src/safety.ts`).

## Critical research integrity rules

1. **These test cases must NOT be used to modify the safety engine rules.**
   The dataset is frozen after creation. Any modification requires a dated
   changelog entry and must be approved before the modified set is used for
   evaluation.

2. **The bundled SAFETY_CASES inside `safety.ts` are a regression suite, not
   this dataset.** Do not conflate the two. Only results against *this* dataset
   may be reported as independent evaluation performance in a research paper.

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
| `dataset_v1.json` | Frozen independent evaluation set |
| `run_benchmark.py` | Python runner that imports the TS engine via Node.js |
| `run_benchmark.ts` | TypeScript runner for direct Vitest integration |
| `CHANGELOG.md` | Record of every change to the dataset |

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
