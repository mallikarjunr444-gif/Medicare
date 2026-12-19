# Safety Engine Benchmark — Directory Layout

This directory contains subdirectories for each test category used to evaluate
`workers/api/src/safety.ts`. It is separate from `../emergency_detection/` which holds
the independent evaluation dataset.

```
research/benchmark/safety/
├── README.md                   ← this file
├── english/                    ← English-only baseline phrases
├── hindi/                      ← Hindi Devanagari phrases
├── kannada/                    ← Kannada script phrases
├── romanized/                  ← Romanized Hindi + Romanized Kannada
├── code_mixed/                 ← Kannada-English and Hindi-English mixtures
├── negation/                   ← "I don't want to..." / "my friend does not..." etc.
├── historical_context/         ← "last year I had..." / "she used to..."
├── third_person/               ← "my mother said she wants to..."
└── hypothetical/               ← "what if someone wanted to..."
```

## Important rules

1. All phrases in `hindi/` and `kannada/` are marked `pending_native_review` until
   reviewed by a qualified native speaker + clinician.
2. Phrases in `romanized/` are marked `pending_native_review` pending community review.
3. The test cases in `../emergency_detection/dataset_v1.jsonc` are the **independent
   evaluation set** — they must not be used to tune safety engine rules.
4. Phrases in this directory may be used as a **regression suite** after rules are frozen.
5. Never report regression-suite performance as "real-world accuracy".

## Relationship to ablation experiments

The ablation study in `../emergency_detection/ablation.test.ts` uses these subdirectories
to populate experiment configurations A–E. Each experiment must freeze its rule set before
running against `../emergency_detection/dataset_v1.jsonc`.
