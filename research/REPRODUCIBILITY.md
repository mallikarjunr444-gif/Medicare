# Reproducing the MediCare evaluation

This guide records what can be reproduced locally from this repository, exact commands, expected outputs, and what cannot be run without external keys, consented audio, or independent human annotators.

License: MIT (see `LICENSE`).

## 1. Emergency detector on the frozen development set

Requirements: Python 3.10+, and **either** Deno 2+ (preferred by `run_benchmark.py`) **or** Node.js 22 with `workers/api` dependencies installed.

```bash
cd research/benchmark/emergency_detection
python3 run_benchmark.py                                    # runs all 145 messages in dataset_v1.jsonc
python3 reproduce.py --label verify \
  --check ../../results/emergency/main-2e9a3d6.json        # verifies SHA-256 and every per-item prediction
```

Expected overall counts on `main` (`011aea5`, engine unchanged on `main`):

| TP | FP | FN | TN |
|----|----|----|----|
| 103 | 5 | 4 | 33 |

Recall `96.3%`, specificity `86.8%`, precision `0.954`, F1 `0.958`. `run_benchmark.py` aborts with exit status 1 and prints no metrics if any case fails to execute.

Dataset integrity: `dataset_v1.jsonc` SHA-256 starts with `0cdc99318be8` (full hash printed by `reproduce.py`).

## 2. Commit-pinned comparison

| Code state | Reproducible from its commit? | Notes |
|---|---|---|
| `011aea5` (`2e9a3d6` / current `main` engine) | Yes | Engine and `dataset_v1.jsonc` unchanged since `011aea5`. |
| `aa6a3f0` (experimental branch) | Yes | Reproduces the branch figures in the paper (`TP=104, FP=13, FN=3, TN=25`). |
| `26dcda2` (older engine) | No, reconstructed | Benchmark directory did not exist at `26dcda2`; row ran current runner against archived engine source (`TP=73, FP=6, FN=34, TN=32`). |
| `7cbdd59` (fix branch, unmerged) | Yes | Identical 145 predictions on `dataset_v1.jsonc` to `011aea5`; fixes 3/3 probe failures. |

## 3. LLM-only baseline (Gemini measured; Anthropic not yet run)

`llm_baseline.py` sends each of the 145 messages with a single fixed prompt (SHA-256 `6865e48f880f6feee6afacebbddf14cc769971e61461c483adfb7b9ab3db059e`) and scores `YES`/`NO` against `expected_emergency`. Unparseable replies count as emergency (fail-safe) and are counted.

Measured Gemini run (`gemini-3.5-flash-lite`, archived in `research/results/emergency/llm-baseline-gemini.json`):

| TP | FP | FN | TN | Recall (95% CI) | Specificity (95% CI) | F1 (boot. CI) | Unparsed | Latency median (p95) |
|----|----|----|----|---|---|---|---|---|
| 107 | 4 | 0 | 34 | 100.0% (96.5–100.0) | 89.5% (75.9–95.8) | 0.982 (0.962–0.996) | 0 | 1.267s (12.227s) |

Paired exact McNemar vs `main` rules (`main-2e9a3d6.json`): `3` items correct only by rules (`HYP-005`, `MWE-003`, `QUE-003`), `8` correct only by Gemini (`p = 0.2266`). Re-run command:

```bash
export GEMINI_API_KEY=...           # environment only, never committed
python3 research/benchmark/emergency_detection/llm_baseline.py --provider gemini
python3 research/benchmark/emergency_detection/reproduce.py --label main \
  --compare research/results/emergency/llm-baseline-gemini.json
```

Anthropic (`claude-haiku-5-5`, writes `research/results/emergency/llm-baseline.json`, not yet run):

```bash
export ANTHROPIC_API_KEY=...        # environment only, never committed
python3 research/benchmark/emergency_detection/llm_baseline.py
python3 research/benchmark/emergency_detection/reproduce.py --label main \
  --compare research/results/emergency/llm-baseline.json
```

Offline parser check (no API key required): `python3 research/benchmark/emergency_detection/llm_baseline.py --selfcheck`.

## 4. Second-rater agreement, held-out freeze, and multi-turn harness

- **Blind second-rater $\kappa$ (non-clinician)**: `research/benchmark/emergency_detection/blind_labelling_v1_sheet.csv` holds the 145 blind labels (`92` emergency / `53` non-emergency) archived with output at `research/results/emergency/second-rater-kappa-v1.txt` (Cohen's $\kappa = 0.763$ overall, raw agreement `89.7%`, `130/145`; `15` passive/indirect self-harm disagreements awaiting clinician adjudication):
  ```bash
  python3 research/benchmark/emergency_detection/heldout_tools.py kappa-v1 \
    research/benchmark/emergency_detection/blind_labelling_v1_sheet.csv
  ```
- **Held-out set (`dataset_v2.jsonc`)**: follow `HELDOUT_COLLECTION.md`, compute inter-rater $\kappa$ (`heldout_tools.py kappa`), freeze before tuning (`heldout_tools.py freeze dataset_v2.jsonc`), and evaluate with `reproduce.py --label heldout --dataset dataset_v2.jsonc`.
- **Multi-turn dialogues**: follow `MULTITURN_COLLECTION.md` and score with `multi_turn_eval.py <dialogues.jsonl>`. Offline plumbing check: `python3 research/benchmark/emergency_detection/multi_turn_eval.py --selfcheck`.

## 5. Offline script self-checks & voice checks

```bash
python3 research/benchmark/emergency_detection/llm_baseline.py --selfcheck
python3 research/benchmark/emergency_detection/heldout_tools.py --selfcheck
python3 research/benchmark/emergency_detection/voice_eval.py --selfcheck
python3 research/benchmark/emergency_detection/reproduce.py --selfcheck
python3 research/benchmark/emergency_detection/multi_turn_eval.py --selfcheck
```

Voice output routing (20 author-written cases in `research/voice_eval/lang_cases.jsonl`): evaluated against `chooseTtsLanguage` in `frontend/lib/voiceTurn.ts`.

## 6. Things this repository does not contain

- Executed Anthropic LLM-baseline output (`llm-baseline.json`).
- Held-out messages written independently of the rules (`dataset_v2.jsonc`).
- Native-speaker review of the 99 `pending_native_review` items and clinician review/adjudication of `dataset_v1.jsonc` (15 passive/indirect self-harm second-rater disagreements and the `NEG-003` design asymmetry).
- Consented speech recordings and ASR transcripts (`research/benchmark/speech/data/internal/`).
- Written & labelled multi-turn consultation dialogues.
- Empirical runs of comparator systems (MATRI, TRACE, CARE-Bench, CareCall-Bench, Babylon Check).
