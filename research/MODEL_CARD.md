# Model card: MediCare AI components

This card describes the models and deterministic safety layers configured in the repository. Values not hardcoded are read from environment variables at deployment (see `workers/api/src/env.ts`), so the live deployment's configuration must be checked separately.

## Deterministic vs. learned components

| Component | Type | Source |
|---|---|---|
| Emergency detector (`detectEmergency` + `evaluatePatientQuery`) | Deterministic rules (regexes, context suppression, combinations). No learned parameters. | `workers/api/src/safetyEngine.ts`, `workers/api/src/safety.ts` |
| Scope & injection boundary (`checkScope`, `guardReply`) | Deterministic regex rules (English, Hindi Devanagari, Kannada script). No model. | `workers/api/src/scope.ts` |
| Reply validator (`validateAiResponse`) | Deterministic regex rewrites for prescriptions and absolute diagnoses. | `workers/api/src/safety.ts` |
| Questionnaire scoring (PHQ-9, GAD-7, ASRS-6, Mini-IPIP) | Deterministic scoring logic. No model. | `workers/api/src/psychScoring.ts` |
| Reply generation | LLM provider chain below. | `workers/api/src/ws.ts`, `workers/api/src/env.ts` |
| Speech output | TTS chain (`gemini`, `indic_tts`, `google_translate`, `melotts`), configured via `TTS_PROVIDER`. | `workers/api/src/tts.ts` |

The emergency rule layer is not a trained classifier and has no learned weights. The paper evaluates the single-message emergency detector and the deterministic scope/validator suites; full end-to-end LLM conversation accuracy and speech recognition are not yet evaluated.

## Provider chain (reply generation)

Configured in `workers/api/src/env.ts` and `workers/api/src/ws.ts`. Defaults in code shown below; deployment values may differ.

| Variable | Role | Default in code |
|---|---|---|
| `AI_GEMINI_MODEL` | Gemini primary provider (`GEMINI_API_KEY`) | `gemini-2.0-flash-lite` |
| `AI_EMERGENCY_MODEL` | Emergency-related replies via Google's OpenAI-compatible endpoint | `gemini-2.5-flash` |
| `AI_MODEL` / `AI_MODEL_LARGE` / `AI_MODEL_EXTRA` | Workers AI models (`ws.ts` defaults) | `@cf/meta/llama-4-scout-17b-16e-instruct`, `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, `@cf/google/gemma-4-26b-a4b-it` |
| `AI_BASE_URL`, `AI_API_KEY` | Optional OpenAI-compatible provider | not set |
| `AI_FALLBACK_*` | Backup OpenAI-compatible provider (defaults to OpenRouter) | not set |
| `WATSONX_MODEL` | IBM WatsonX foundation model | `ibm/granite-3-8b-instruct` |
| `MEDGEMMA_MODEL`, `MEDGEMMA_DOCTORS` | MedGemma server, used for doctor IDs listed in `MEDGEMMA_DOCTORS` (default `dr_arjun`) when `MEDGEMMA_BASE_URL` is set | `google/medgemma-2-E4B-it` |

Timing limits: `AI_STALL_MS` (default `12000` ms of silence before a model is treated as stuck), `AI_TURN_MS` (default `40000` ms cap per reply).

## Intended use

Health education and pre-screening in English, Hindi, and Kannada. Not a medical device, not clinically validated, and not a substitute for emergency services or a clinician.

## Known limits

- The emergency detector was revised after `dataset_v1.jsonc` was first measured; there is no held-out evaluation yet (`HELDOUT_COLLECTION.md`).
- 99 of 145 items in `dataset_v1.jsonc` carry `review_status: "pending_native_review"`; a non-clinician blind second-rater check is recorded (`Cohen's kappa = 0.763`, `15` passive/indirect self-harm disagreements). Separately, the authors report that two external physicians and research-organization reviewers examined and approved the deterministic safety rules on `2026-12-22` (external qualitative review; per-item clinical annotations on `dataset_v1.jsonc` and signed native-speaker review sheets remain unarchived in the repository).
- Multi-turn conversation safety (`MULTITURN_COLLECTION.md`) and speech recognition WER/CER (`research/benchmark/speech/`) have not been measured on real dialogues or consented audio.
- A zero-shot LLM-only baseline (`gemini-3.5-flash-lite`) was measured on the 145-message development set (`research/results/emergency/llm-baseline-gemini.json`), while the full production consultation LLM chain and Anthropic baseline (`ANTHROPIC_API_KEY`) have not yet been evaluated.
