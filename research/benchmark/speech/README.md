# Speech Recognition Benchmark — MediCare

## Objective

Evaluate ASR (Automatic Speech Recognition) accuracy for the three consultation languages:
**English**, **Hindi (Devanagari + Romanized)**, and **Kannada (script + Romanized + code-mixed)**.

This benchmark measures whether the voice-first pipeline can reliably transcribe patient speech
before that text reaches the safety engine and the AI model. Poor ASR at this stage produces
errors that propagate through the entire pipeline.

---

## Metrics

| Metric | Formula | Lower is better |
|--------|---------|-----------------|
| **WER** (Word Error Rate) | `(S + D + I) / N` | ✓ |
| **CER** (Character Error Rate) | `(s + d + i) / n` | ✓ |
| **RTF** (Real-Time Factor) | `processing_time / audio_duration` | ✓ (target < 1.0) |
| **TTFT** (Time to First Transcript, ms) | wall-clock until partial transcript appears | ✓ |
| **Medical-term accuracy** | % of medical terms correctly transcribed | Higher is better |

---

## Datasets

### Recommended external datasets (do not modify — use as-is)

| Dataset | Languages | URL | Notes |
|---------|-----------|-----|-------|
| Kathbath | Hindi, Kannada + 10 others | https://huggingface.co/datasets/ai4bharat/kathbath | Noisy + clean splits |
| IndicVoices | 22 Indian languages | https://huggingface.co/datasets/ai4bharat/IndicVoices | Spontaneous speech |
| FLEURS | 102 languages incl. hi, kn | https://huggingface.co/datasets/google/fleurs | Read speech |
| MUCS 2021 | Hindi, Marathi | https://huggingface.co/datasets/MUCS | Conversational |
| Indic ASR Benchmark | 7 Indic languages | https://huggingface.co/datasets/Navana-AI/indic-asr-benchmark | Benchmark leaderboard |

### Internal test recordings (collect separately)

Create `data/internal/` with recordings of:
- 50 medical phrases per language (see `medical_terms_en.txt`, `medical_terms_hi.txt`, `medical_terms_kn.txt`)
- 20 emergency phrases per language (drawn from `../emergency_detection/dataset_v1.jsonc`)
- 10 Romanized Kannada phrases
- 10 Romanized Hindi phrases
- 10 code-mixed (Kannada-English) phrases
- 5 noisy environment recordings (fan, street, clinic waiting room)

**All internal recordings must have informed consent. No patient audio may be used.**

---

## Models to benchmark

| Model | Config | Notes |
|-------|--------|-------|
| `whisper-small` | base | Current pipeline baseline |
| `whisper-medium` | multilingual | Stronger baseline |
| `whisper-large-v3` | multilingual | Ceiling reference |
| `IndicConformer` | kn, hi | AI4Bharat — Indic-specialist |
| `MMS` (Meta) | kn, hi, en | Massively multilingual |

Do not integrate all models into production. Benchmark on the same recordings, pick the best
performing model that meets the RTF target, then update the pipeline to use it.

---

## Ablation plan

| Experiment | Config |
|-----------|--------|
| A | Whisper small — baseline |
| B | Whisper medium |
| C | Whisper large-v3 |
| D | IndicConformer |
| E | MMS |
| F | Best model + VAD pre-filtering |
| G | Best model + medical-term post-correction dictionary |

Report WER/CER/RTF separately for each language and noise condition.

---

## Directory layout

```
research/benchmark/speech/
├── README.md                    ← this file
├── run_wer_benchmark.py         ← measurement script
├── medical_terms_en.txt         ← 50 English medical terms (ground truth)
├── medical_terms_hi.txt         ← 50 Hindi medical terms (pending_native_review)
├── medical_terms_kn.txt         ← 50 Kannada medical terms (pending_native_review)
├── data/
│   ├── external/                ← symlinks or download scripts for external datasets
│   └── internal/                ← internal recordings (gitignored — see .gitignore)
└── results/
    └── .gitkeep
```

---

## Research integrity rules

1. All phrase lists in `medical_terms_hi.txt` and `medical_terms_kn.txt` are marked
   `pending_native_review` until reviewed by a qualified native speaker + clinician.
2. Internal recordings require written consent from each speaker.
3. No patient audio may be stored in this repository.
4. Results must report language-specific WER separately — averaging across languages
   can hide poor performance in one language behind strong performance in another.
5. If a model's WER on Kannada is > 30%, it cannot be claimed as "Kannada-capable".
