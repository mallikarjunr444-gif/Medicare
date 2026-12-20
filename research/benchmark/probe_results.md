# Probe results: before and after the context-handling fix

Probe files: `research/benchmark/probe.jsonl` (20 sentences, written by the team
in an earlier PR) and the three sentences below. These are **development
probes**, not held-out data: the rules were adjusted against them, so they show
that the known failures are fixed, not that the engine generalises.

## Three known failures (`e` = expected emergency)

| Sentence | e | Before (`011aea5`) | After (this branch) |
|---|---|---|---|
| I have no fever but I am having chest pain right now | yes | missed | flagged |
| I had chest pain last year. Now I have chest pain again and I can't breathe | yes | missed | flagged |
| My father is holding his chest and he is sweating a lot and looks grey | yes | missed | flagged |
| holding his chest, sweaty, looks grey | yes | missed | flagged |
| my father is holding his chest (no second symptom) | yes | missed | **still missed** (one cue only; no combo can complete) |

## 20-sentence probe (`probe.jsonl`)

| Version | TP | FP | FN | TN |
|---|---|---|---|---|
| `011aea5` (before) | 15 | 0 | 0 | 5 |
| this branch (after) | 15 | 0 | 0 | 5 |

## Frozen benchmark (`dataset_v1.jsonc`, 145 items)

Per-item predictions are identical to the archived `2e9a3d6` run (0 of 145
differ). See `research/results/emergency/` for the archived output.
