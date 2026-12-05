# MediCare research tooling

Everything here exists so that the claims in the paper can be **re-run and independently checked**.

## Status of the data (read first)
`benchmark/cases.jsonl` (183 cases, 116 emergencies / 67 non-emergencies; EN, HI, KN, romanized, code-mixed) was **written by the
project author**. Labels have **not** been reviewed by a clinician or by native speakers. The rules in
`workers/api/src/safetyEngine.ts` were developed while looking at the `dev` and `heldout` splits, so the `context` split is the
only partly unseen one, and even it was written by the same author. **Perfect scores on this file are a development result,
not evidence of real-world safety.** Before any clinical claim: (1) have at least two independent reviewers (one clinician, native
speakers for hi/kn) relabel the cases; (2) add cases the rule authors have never seen; (3) report Cohen's kappa.

`benchmark/cases.jsonl` is the source of truth (the old generator depended on files that were never committed).

`benchmark/probe.jsonl` (20 adversarial sentences): engine 2.0.0 got 7/20 right, missing 13 emergencies. 2.1.0 was fixed
against them, so they are now regression tests only and **must not be reported as accuracy**.

## Run
```bash
cd workers/api && npx vitest run test/benchmark.test.ts     # writes research/results/benchmark.json
```
Metrics: accuracy, precision, recall (sensitivity), specificity, FPR, F1, confusion matrix, Wilson 95% CIs, per language and split.

## The four approaches
1. **Legacy rules** (`evaluateLegacy`): English substring rules on the original text.
2. **Legacy rules after translation**: the old production path. Here an *oracle* English gloss is used for hi/kn (an upper bound); the live LLM translator is not called.
3. **LLM classifier**: not run here (needs an API key). Write `research/results/llm_classifier_predictions.json` as `{"c001": true, ...}` and re-run; the harness picks it up.
4. **Context-aware engine** (`evaluatePatientQuery`): native/romanized/code-mixed lexicons, negation, history, informational and family context, explainable decision log; it never lowers a rule-triggered emergency.

## Voice and RAG (protocols, no bundled data)
- `voice_eval.mjs`: WER/CER per language and latency p50/p95. Needs real recordings with human transcripts and consent.
- `rag_eval.mjs`: Recall@k and MRR against reviewer-judged relevant documents for the `medical` and `mental_wellness` collections.
- Protocol: >= 30 utterances per language, mixed accents/noise, report CIs; latency measured from end of speech to first audible assistant audio on a real phone and network.
