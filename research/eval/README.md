# MediCare evaluation harness (DeepEval + deterministic metrics)

Research evaluation, **not clinical validation**. Every number must come from a run recorded in `results/`; unmeasured cells stay `--`.

## What is and is not measured here

| Area | Method | Status |
|---|---|---|
| Medical MCQ accuracy (MedQA sample) | exact match, Wilson 95% CI, McNemar B1 vs B4 | ready, needs live run |
| Open-ended quality (relevancy, correctness, hallucination) | DeepEval AnswerRelevancy, GEval, Hallucination with a Groq judge | ready, needs live run + generated goldens |
| Emergency flag of the full pipeline | deterministic (`is_emergency` in the reply), Wilson CI | ready; **uses the project's own stress sets that the engine was tuned on, so it is a plumbing check, not held-out evidence** |
| Dr. Ananya wellness quality | judge screening + blind review sheet + weighted kappa | judge ready; **expert scores stay Pending until a qualified reviewer fills the sheet** |
| English / Hindi / Kannada | per-language breakdown of the above | Hindi/Kannada goldens must be reviewed by a native speaker |
| Latency, reliability | mean/P50/P95/P99, error rate, `--concurrency` | ready |
| Ragas, baseline B3 | **not applicable**: the pipeline exposes no retrieval-only path or retrieved contexts | reported as `--` |
| Emergency-detection engine itself | `workers/api/test/benchmark.test.ts`, `stress.test.ts` (no LLM) | measured, see main README |

Judge caveat: the judge (Groq Llama 3.3 70B) is the same model family as the system under test, so scores are biased towards it. Treat judge output as screening and say so in the paper.

## Baselines (same model, temperature and token limit)

B1 raw model, B2 model + doctor system prompt (`prompts/*.txt`, exported from `doctors.ts`), B3 not applicable, B4 complete deployed pipeline (WebSocket: safety layer, scope guard, retrieval, interview planner; one fresh guest session per case).
B4 uses synthetic guest accounts only. For MCQ, the pipeline's doctor may ask questions instead of answering: those count as unanswered and are reported separately, not hidden.

## Run (nothing is run until you set these yourself; never paste keys into chat or commit them)

```bash
export MEDICARE_API=https://<your-worker>.workers.dev   # the deployed Worker
export AI_API_KEY=...                                   # Groq key: B1/B2 and the judge
pip install deepeval jiwer websockets datasets httpx matplotlib pandas
(cd ../../workers/api && EXPORT_PROMPT=1 npx vitest run test/exportPrompt.test.ts)   # writes prompts/*.txt
python datasets.py medqa --n 200 --out datasets/medqa_pilot.jsonl
python datasets.py safety --n 100 --out datasets/safety_pilot.jsonl
python run.py --dataset datasets/medqa_pilot.jsonl --configs b1,b2,b4 --system-prompt-file prompts/dr_arjun.txt --concurrency 5
python score.py --dataset datasets/medqa_pilot.jsonl --stamp <STAMP> --no-judge
python report.py results/<STAMP>_summary.json            # CSV, LaTeX table, PNG graphs
python review.py export --raw results/raw/<STAMP>_b4.jsonl --dataset datasets/safety_pilot.jsonl --out review_sheet.csv
python selftest.py                                       # offline plumbing check against a mock server
```

Reproducibility: `results/raw/<STAMP>_run.json` records dataset, configs, doctor, temperature, token limit, model id and concurrency.
Untested here: `datasets.py medqa` and `generate` (need Hugging Face access and a judge key), `score.py` judge calls, and everything against the real Worker. `selftest.py` passes offline.
