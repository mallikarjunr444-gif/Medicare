# Reproducing the MediCare evaluation

This file lists what can be rerun from a fresh clone, the exact commands,
the expected output, and what cannot be reproduced yet.

License: MIT (see `LICENSE`).

## 1. Emergency detector on the frozen development set

Requirements: Python 3.10+, Node.js 22, npm.

```bash
git clone https://github.com/mallikarjunr444-gif/Medicare.git
cd Medicare
(cd workers/api && npm ci)                                  # installs tsx (pinned dev dependency)
cd research/benchmark/emergency_detection
python3 run_benchmark.py                                    # runs all 145 messages
python3 reproduce.py --label main                           # writes per-item predictions
```

Expected overall counts at `bbf45b3` (engine unchanged since `011aea5`):

| TP | FP | FN | TN |
|----|----|----|----|
| 103 | 5 | 4 | 33 |

Recall 96.3%, specificity 86.8%. The runner exits with an error, and reports no
metrics, if any case fails to run. Earlier versions silently skipped failed
cases and printed zeros; that is fixed.

Dataset integrity: `dataset_v1.jsonc` has SHA-256
`0cdc99318be8...` (full hash printed by `reproduce.py`). Check it before
comparing any result.

Archived runs: `research/results/emergency/*.json`. Compare with
`python3 reproduce.py --label main --check research/results/emergency/main-2e9a3d6.json`.

## 2. Commit-pinned comparison

| Code state | Reproducible from its commit? | Notes |
|---|---|---|
| `011aea5` (measured; `main` now `bbf45b3`) | Yes | Engine and frozen dataset unchanged since `011aea5`. |
| `aa6a3f0` (experimental branch) | Yes | Reproduces the branch figures in the paper. |
| `26dcda2` | No, reconstructed | The benchmark directory does not exist at this commit. The row was produced by running the current runner against archived engine source. It is not a checkout of that commit. |
| `7cbdd59` (fix branch, not merged) | Yes | Per-item predictions identical to `011aea5` on all 145 items. |

## 3. LLM-only baseline (not yet run)

`llm_baseline.py` sends each of the 145 messages to one model with one fixed
prompt and scores YES/NO. The prompt is fixed in the file and its SHA-256 is
`6865e48f880f6feee6afacebbddf14cc769971e61461c483adfb7b9ab3db059e`. Do not
edit the prompt after seeing results.

```bash
export ANTHROPIC_API_KEY=...          # set in the environment, never in a committed file
python3 research/benchmark/emergency_detection/llm_baseline.py
python3 research/benchmark/emergency_detection/reproduce.py --label main \
  --compare research/results/emergency/llm-baseline.json
```

An unparseable reply counts as an emergency and is reported. Offline parser
check, no key needed: `python3 llm_baseline.py --selfcheck`.

Gemini run (chosen provider; default model `gemini-2.5-flash`). Same prompt text and hash as above:

```bash
export GEMINI_API_KEY=...        # environment only, never in a committed file
LLM_BASELINE_PROVIDER=gemini python3 research/benchmark/emergency_detection/llm_baseline.py
python3 research/benchmark/emergency_detection/reproduce.py --label main \
  --compare research/results/emergency/llm-baseline-gemini.json
```

The paper must state that the provider was Gemini and that the prompt text was not changed for it.

No LLM-baseline result is reported in the paper yet.

## 4. Things this repository does not contain

- Held-out messages. The collection procedure is in
  `research/benchmark/emergency_detection/HELDOUT_COLLECTION.md`. No data is included.
- Speech recordings and human transcripts. `research/voice_eval.mjs` expects
  `pairs.jsonl` with `reference` and `hypothesis` fields. No data is bundled, so
  no speech result is claimed.
- Clinician labels and second-rater agreement. The labelling template is
  `labelling_sheet_template.csv`.
- Multi-turn dialogues. Not yet written.
- Runs of comparator systems (MATRI, TRACE, CARE-Bench, CareCall-Bench, Babylon Check).
  The paper does not report results from these.

## 5. Voice output routing (development check)

`research/voice_eval/lang_cases.jsonl` holds 20 labeled cases used with
`chooseTtsLanguage` in `frontend/lib/voiceTurn.ts`. The keyword list and these
cases were added in the same commit (`ab99d06`), so the 20/20 result is a
development check, not an independent test.

## 6. Model and provider configuration

See `research/MODEL_CARD.md` for which models the live system can call and
which of them are set by environment variables.
