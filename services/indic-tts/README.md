# MediCare Indic TTS (backup voice)

An open-source, self-hosted voice for **Kannada and Hindi**, used by the Worker when Gemini voice fails. It runs **Indic Parler-TTS** (`ai4bharat/indic-parler-tts`) behind a small FastAPI service. No paid voice API is involved, but **you must run it yourself**.

## Voice order in MediCare
`Gemini` → **`Indic TTS` (this service, only if `INDIC_TTS_URL` is set)** → `Google Translate TTS` → `MeloTTS (English)` → device voice.
One engine speaks a whole reply, and the engine that spoke last is reused so the tone stays the same.

## Honest requirements
- **A GPU is needed for real-time speed.** The model has about 0.9B parameters. On CPU expect many seconds per sentence. Measure time-to-first-audio on your own hardware (`x-tts-ms` response header) before relying on it.
- **The model is gated** on Hugging Face: accept its terms with your account and set `HF_TOKEN`.
- **Cloudflare Workers cannot host it.** Run it on a GPU machine or container host and give the Worker its URL.
- Speaker genders are **inferred from names** (the model card does not state them). Listen to Anu, Suresh, Divya and Rohit and edit `voices.py` if any is wrong.
- Only Kannada and Hindi have verified speakers here. Other languages are refused, never guessed.

## Run
```bash
cd services/indic-tts
docker build -t medicare-indic-tts .
docker run --gpus all -p 8080:8080 -e HF_TOKEN=... -e INDIC_TTS_API_KEY=choose-a-long-secret -v models:/models medicare-indic-tts
curl localhost:8080/health
```

## Connect it to the Worker
Set two Cloudflare secrets/variables on `medicare-api-prod`:
```
INDIC_TTS_URL      = https://your-tts-host.example
INDIC_TTS_API_KEY  = the same secret as above
```
Leave `INDIC_TTS_URL` unset to keep the current behaviour.

## API
| Endpoint | Purpose |
|---|---|
| `POST /v1/tts` `{text, language: kn\|hi, gender: female\|male}` | WAV audio. Headers: `x-tts-speaker`, `x-tts-ms`, `x-tts-model`. Needs `x-api-key` |
| `GET /voices` | Language to speaker map |
| `GET /health` | Model loaded, device |

The model loads once at start-up, repeated text is cached, and text over 900 characters is rejected.

## Licences
- Model: Indic Parler-TTS, shown as **Apache 2.0** on its Hugging Face page (some catalogues list MIT; confirm before launch). Keep attribution to AI4Bharat.
- Upstream: `parler-tts` (Hugging Face), transformers, PyTorch.
- Not integrated: **Indic-Speak** (its licence needs written approval to host an API for others) and **Maya 2 Native** (not verified here). Both can be added as further engines later.

## Tests
`pip install fastapi httpx pytest && pytest tests` (no GPU or model needed; the model is mocked).
