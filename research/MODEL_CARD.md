# Model card: MediCare AI components

This card describes what the code can call. Values not set in the repository
are read from environment variables at deployment, so the model in use on any
given day must be checked in that deployment's configuration.

## What is and is not a language model

| Component | Type | Where |
|---|---|---|
| Emergency detector (`detectEmergency`) | Deterministic rules (regular expressions, suppression, combinations). No learned parameters. | `workers/api/src/safetyEngine.ts`, `safety.ts` |
| Questionnaire scoring (PHQ-9, GAD-7, ASRS-6, Mini-IPIP) | Deterministic code. No model. | `workers/api/src/psychScoring.ts` |
| Reply generation | Language model, through the provider chain below. | `workers/api/src/ws.ts`, `env.ts` |
| Reply validation | Deterministic regular-expression rewrites. | `validate.ts` |
| Speech output | TTS provider, set by `TTS_PROVIDER`. | `tts.ts` |

The rule layer is not a classifier and has no training data. The paper's
evaluation covers the rule layer only. The language model is not evaluated in
the paper.

## Provider chain (reply generation)

Configured in `workers/api/src/env.ts`. Defaults shown; deployment values may differ.

| Variable | Role | Default in code |
|---|---|---|
| `AI_GEMINI_MODEL` | Gemini primary provider | `gemini-2.0-flash-lite` |
| `AI_EMERGENCY_MODEL` | Emergency-related replies, via Google's OpenAI-compatible endpoint | `gemini-2.5-flash` |
| `AI_MODEL`, `AI_MODEL_LARGE` | Workers AI models | not set in code |
| `AI_BASE_URL`, `AI_API_KEY` | Optional OpenAI-compatible provider | not set |
| `AI_FALLBACK_*` | Backup OpenAI-compatible provider (defaults to OpenRouter) | not set |
| `WATSONX_MODEL` | IBM WatsonX foundation model | `ibm/granite-3-8b-instruct` |
| `MEDGEMMA_MODEL`, `MEDGEMMA_DOCTORS` | MedGemma server, used only for doctor ids listed in `MEDGEMMA_DOCTORS` (default `dr_arjun`). Skipped when `MEDGEMMA_BASE_URL` is unset. | `google/medgemma-2-E4B-it` |

Timing limits: `AI_STALL_MS` (default 12000 ms of silence before a model is
treated as stuck), `AI_TURN_MS` (default 40000 ms cap per reply).

## Intended use

Health education and pre-screening, in English, Hindi and Kannada. Not a
medical device. Not a substitute for emergency services or a clinician.

## Known limits

- The emergency detector was developed and measured on a development set
  written by the authors. There is no held-out evaluation yet.
- The language model is not evaluated for triage accuracy in this repository.
- Speech recognition accuracy is not measured.
- Multi-turn behaviour is not measured.
- Clinician review of the emergency definition has not been done.

## Data and privacy

Protected health data handling and consent are not described in this card.
Do not treat the repository as evidence of clinical data governance.
