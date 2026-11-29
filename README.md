<div align="center">

<img src="frontend/public/medicare-logo.png" alt="MediCare logo" width="110">

# MediCare

### Your AI healthcare companion: talk to an AI doctor by voice and camera, in English, Hindi or Kannada

[![Live site](https://img.shields.io/badge/live-medicare--care.web.app-0f766e?style=for-the-badge)](https://medicare-care.web.app)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)
![Postgres](https://img.shields.io/badge/Neon-Postgres-00E599?style=flat-square&logo=postgresql&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Hosting-FFCA28?style=flat-square&logo=firebase&logoColor=black)
![Tests](https://img.shields.io/badge/worker%20tests-210%20passing-2ea44f?style=flat-square)
![Languages](https://img.shields.io/badge/languages-EN%20%C2%B7%20HI%20%C2%B7%20KN-6366f1?style=flat-square)

**Parent brand:** Medicus Labs™ · **Founder:** Mallikarjun R

</div>

---

## Meet the doctors

<table align="center">
  <tr>
    <td align="center" width="50%">
      <img src="frontend/public/doctor/dr_arjun.jpg" alt="Dr. Smit, MediCare AI general physician" width="360"><br>
      <h3>Dr. Smit</h3>
      <b>AI General Physician</b><br>
      Symptom history, general guidance, red-flag warnings and a consultation summary.
    </td>
    <td align="center" width="50%">
      <img src="frontend/public/doctor/dr_ananya.jpg" alt="Dr. Ananya, MediCare AI mental wellness companion" width="360"><br>
      <h3>Dr. Ananya</h3>
      <b>AI Mental Wellness Companion</b><br>
      Starts the conversation, runs an adaptive therapist-style interview and prepares a psychologist-style report.
    </td>
  </tr>
</table>

<p align="center"><sub>Reference portraits used in the consultation experience. Both doctors are AI assistants, not people.</sub></p>

---

## Built with

<p align="center">
  <img src="https://skillicons.dev/icons?i=nextjs,react,ts,tailwind,threejs,cloudflare,postgres,firebase,githubactions,py,sentry&perline=11" alt="Next.js, React, TypeScript, Tailwind, three.js, Cloudflare, PostgreSQL, Firebase, GitHub Actions, Python, Sentry">
</p>

<p align="center">
  <img alt="Groq" src="https://img.shields.io/badge/Groq-LLM-F55036?style=for-the-badge">
  <img alt="OpenRouter" src="https://img.shields.io/badge/OpenRouter-backup%20LLM-6467F2?style=for-the-badge">
  <img alt="Gemini" src="https://img.shields.io/badge/Google%20Gemini-emergency%20LLM%20%2B%20TTS-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white">
  <img alt="Workers AI" src="https://img.shields.io/badge/Cloudflare%20Workers%20AI-Llama%20%C2%B7%20Whisper-F38020?style=for-the-badge&logo=cloudflare&logoColor=white">
  <img alt="MediaPipe" src="https://img.shields.io/badge/MediaPipe-on--device%20vision-0097A7?style=for-the-badge&logo=google&logoColor=white">
  <img alt="Hono" src="https://img.shields.io/badge/Hono-API-E36002?style=for-the-badge&logo=hono&logoColor=white">
  <img alt="Vitest" src="https://img.shields.io/badge/Vitest-tests-6E9F18?style=for-the-badge&logo=vitest&logoColor=white">
  <img alt="Neon" src="https://img.shields.io/badge/Neon-serverless%20Postgres-00E599?style=for-the-badge">
</p>

<p align="center"><sub>Brand and product names belong to their owners. Used only to show which services MediCare integrates.</sub></p>

---

## Contents

1. [Overview](#overview) · 2. [What is running](#1-what-is-actually-running-production) · 3. [Architecture](#2-system-architecture) · 4. [Consultation turn](#3-one-consultation-turn-what-happens-when-the-patient-speaks) · 5. [Fallbacks](#4-reliability-model-and-voice-fallbacks) · 6. [Dr. Ananya interview](#5-dr-ananya-adaptive-interview) · 7. [Voice and camera](#6-voice-and-camera-on-device-vision) · 8. [Deployment](#7-deployment-pipeline) · 9. [Safety](#8-safety-design) · 10. [Psychology module](#9-psychology-module-for-human-psychologists) · 11. [Data model](#10-data-model-main-tables) · 12. [Repository map](#11-repository-map) · 13. [Quick start](#13-quick-start-local) · 14. [Limitations](#14-known-limitations-and-next-steps)

---

## Overview

MediCare is a multilingual (English, Hindi, Kannada) AI health-consultation web app with two AI doctors (Dr. Smit and Dr. Ananya, above) you can **talk to by voice and camera**.

> **Honest scope.** Both are AI assistants. They are **not licensed clinicians**. They never diagnose, prescribe, or decide that a person is safe. Emergencies go to human help (India: **112**, KIRAN **1800-599-0019**, Tele-MANAS **14416**). Everything here is a pre-screening and education tool, not a regulated medical service.

---

## 1. What is actually running (production)

| Layer | Technology | Notes |
|---|---|---|
| Website | **Next.js 16** (static export), React 18, TypeScript, Tailwind CSS 3, Zustand, TanStack Query | Hosted on **Firebase Hosting** (`medicare-care`); a Cloudflare static-assets build (`medicare-web`) also exists |
| 3D / motion | three.js, GSAP, motion | Doctor viewport and landing page |
| Camera vision | **MediaPipe Tasks Vision 1.2.3** (face + object detectors, WASM, on-device) | Presence check only; no frames leave the device for Dr. Ananya |
| Cognitive tasks | jsPsych 8 | Psychology module tasks |
| Auth | **Firebase Authentication** (Google sign-in) → API verifies the ID token → JWT cookie; optional **TOTP MFA** with recovery codes | Account protection, login-attempt limits, token revocation |
| API | **Cloudflare Worker**, **Hono**, TypeScript, WebSocket | Routes under `/api/v1/*` |
| Database | **Neon Postgres** over HTTP (not Supabase; no row-level security, access control is enforced in Worker routes) | Migrations `001`–`004` |
| Knowledge retrieval | Postgres full-text search over `knowledge_chunks` (approved chunks only), 3 excerpts per turn | Separate `medical` and `mental_wellness` collections |
| Chat models | Groq (main) → OpenRouter (backup) → Gemini (emergency) → **Cloudflare Workers AI** (Llama 4 Scout / Llama 3.3 70B) | See flow 3 |
| Speech to text | Browser speech recognition, or Workers AI **Whisper large-v3-turbo** | |
| Text to speech | Gemini TTS → **Indic Parler-TTS (optional self-hosted, Kannada and Hindi)** → Google Translate TTS (keyless) → MeloTTS (English) → device voice | See flow 4 |
| Image description (Dr. Smit only) | Workers AI LLaVA 1.5 | Disabled for Dr. Ananya |
| Rate limiting | Cloudflare rate limiter (60 req/min) plus per-user hourly and daily AI caps | |
| Monitoring | Sentry (Cloudflare SDK), Worker observability | |
| Email | Resend-compatible API for verification and reset mails | Off until `EMAIL_API_KEY` is set |
| CI/CD | GitHub Actions: CI, Worker deploy, Firebase Hosting deploy, DB migrate, knowledge loader, security scans | See flow 7 |
| Security scans | Gitleaks, Semgrep CE, Trivy | Weekly and on push |
| Tests | **Vitest** with PGlite (in-memory Postgres): **210 worker tests** | Frontend is type-checked (`tsc`) and built in CI |

---

## 2. System architecture

```mermaid
flowchart LR
  subgraph Device["Patient device (browser)"]
    UI["Next.js app<br/>React + Tailwind"]
    MIC["Mic / speech recognition"]
    CAM["Camera + MediaPipe<br/>(on-device face presence)"]
    SPK["Audio playback /<br/>device voice fallback"]
  end

  subgraph Edge["Cloudflare"]
    W["API Worker (Hono)<br/>REST + WebSocket"]
    RL["Rate limiter"]
    WAI["Workers AI<br/>Llama, Whisper, MeloTTS, LLaVA"]
  end

  FB["Firebase Auth<br/>+ Hosting"]
  DB[("Neon Postgres<br/>users, sessions, messages,<br/>knowledge, psych tables")]
  LLM["External LLMs<br/>Groq → OpenRouter → Gemini"]
  TTS["TTS<br/>Gemini / Google Translate"]
  SEN["Sentry"]

  UI -- "static site" --> FB
  UI -- "Google sign-in" --> FB
  UI -- "ID token, REST" --> W
  MIC -- "text / audio" --> UI
  CAM -- "presence: away / back only" --> UI
  UI <-- "WebSocket: text, audio,<br/>tokens, voice, progress" --> W
  W --> RL
  W <--> DB
  W --> LLM
  W --> WAI
  W --> TTS
  W --> SEN
  W -- "voice chunks" --> SPK
```

---

## 3. One consultation turn (what happens when the patient speaks)

```mermaid
flowchart TD
  A["Patient speaks or types"] --> B{"Voice?"}
  B -- yes --> STT["Speech to text<br/>(browser or Whisper)"] --> C
  B -- no --> C["Message reaches Worker over WebSocket"]
  C --> D["Check hourly / daily AI limits"]
  D --> E{"Emergency keywords?<br/>(rule-based triage)"}
  E -- "yes" --> EM["Scripted emergency reply<br/>112 · KIRAN · Tele-MANAS<br/>+ red alert banner"]
  E -- no --> F{"Answering the safety question<br/>with yes?"}
  F -- yes --> EM2["Scripted safety escalation<br/>(localized, no model)"]
  F -- no --> G{"Medical / wellness topic?<br/>(scope guard)"}
  G -- "no (e.g. sports, politics,<br/>prompt injection)" --> R["Polite refusal, steer back to health"]
  G -- yes --> H["Retrieve up to 3 approved<br/>knowledge excerpts"]
  H --> I["Plan next question<br/>(Dr. Ananya: interview engine,<br/>Dr. Smit: history plan)"]
  I --> J["Build prompt: persona + scope rules +<br/>history + excerpts + private plan"]
  J --> K["Stream reply through provider chain"]
  K --> L["Validate reply<br/>(no prescriptions / diagnoses)"]
  L --> M["Speak it: TTS chain"]
  M --> N["Send text + phase progress,<br/>save to database"]
  K -- "all providers fail" --> S["Scripted next question<br/>(call never dead-ends)"] --> M
```

The emergency and safety branches run **before** any model, so they cannot be blocked or altered by an AI response.

---

## 4. Reliability: model and voice fallbacks

```mermaid
flowchart LR
  subgraph Chat["Chat model chain"]
    direction LR
    M1["Main<br/>Groq (AI_API_KEY)"] --> M2["Backup<br/>OpenRouter (AI_FALLBACK_API_KEY)"] --> M3["Emergency<br/>Gemini (GEMINI_API_KEY)"] --> M4["Workers AI<br/>Llama 4 Scout / 3.3 70B / Gemma 4"] --> M5["Scripted question<br/>(degraded reply)"]
  end
  subgraph Voice["Voice chain (per sentence chunk)"]
    direction LR
    V1["Gemini TTS"] --> VI["Indic Parler-TTS<br/>(self-hosted, optional)"] --> V2["Google Translate TTS<br/>(keyless, unofficial)"] --> V3["MeloTTS<br/>(English only)"] --> V4["Device voice<br/>in the browser"]
  end
```

- A stalled model (no output for ~12 s) counts as failed and the next one takes over; one reply is capped at ~40 s overall.
- **Connection renewal:** Cloudflare limits how many outbound calls (database, AI, voice) one connection can make. The Worker renews the WebSocket every 2 replies (close code 4000) and the browser reconnects instantly with the same session, voice and interview position. If the limit is hit mid-reply (code 4001) the browser resends the message. This avoids the "Something went wrong while preparing the reply" error after a few turns.
- **One steady voice:** a reply is spoken by a single engine (Gemini gets the whole reply in one request). The engine that spoke last is reused for later replies and after reconnects, so the voice does not change from reply to reply. If it fails, the whole reply is redone by the next engine.
- Kannada and Hindi get a larger token budget (700 vs 320) because those scripts use more tokens.
- Hindi and Kannada voices are not available on MeloTTS, so they rely on Gemini, Google Translate TTS, or the device voice.

---

## 5. Dr. Ananya: adaptive interview

```mermaid
flowchart TD
  S["Session opens, language chosen"] --> G["Dr. Ananya greets first:<br/>AI disclosure, skip anytime, open question"]
  G --> A["Client answers"]
  A --> SK{"Said 'skip' / 'rather not'?"}
  SK -- yes --> NX["Do not repeat, no follow-up"] --> P
  SK -- no --> FU{"Answer matches a<br/>follow-up rule?"}
  FU -- yes --> Q1["Follow-up question<br/>e.g. lonely → when → what goes through your mind"] --> OUT
  FU -- no --> P{"Safety check due?<br/>(about the 6th question)"}
  P -- yes --> SAF["Direct safety question<br/>(asked once, plainly)"] --> OUT
  P -- no --> CORE["Next core question by phase and priority,<br/>skipping what the client already said"]
  CORE --> OUT["Model writes the question fresh<br/>using the client's own words"]
  OUT --> PREP["Engine also prepares the next 3 questions"]
  PREP --> A
  CORE -- "core questions done" --> CL["Goals → summary → 'anything I missed?' →<br/>offer human psychologist review"]
  CL --> END["Press End call →<br/>psychologist-style report"]
```

- **Question bank:** 106 original questions, 15 phases, 21 categories, each in English, Hindi and Kannada, with purpose, type, follow-up rules, skip rule, priority, safety class, source and licence. Phases: welcome and consent · rapport · main concern · emotions · thoughts · sleep and body · routine · history · relationships · studies and work · coping · safety · goals · closing · follow-up.
- **Session memory** stores only what the client said, in their words. Nothing is inferred by the AI.
- **Human-only questions** (self-harm plan, means nearby) are never asked by the AI.
- **Length:** about 16 questions at most; fewer if the client steps away repeatedly.
- Hindi and Kannada question text is a **machine draft** until a qualified translator and psychologist review it. Every question is `pending_review` until a clinician approves it.

---

## 6. Voice and camera (on-device vision)

```mermaid
sequenceDiagram
  participant P as Patient
  participant B as Browser (MediaPipe)
  participant W as Worker
  participant D as Dr. Ananya

  P->>B: Camera starts (required for the call)
  B->>B: Face visible? (runs on the device)
  Note over B: No image is sent to any AI for Dr. Ananya
  B-->>W: presence: away (after 8 s without a face)
  W->>D: Adjust pace and tone
  D-->>P: One gentle line: "Take your time, we can pause or carry on"
  B-->>W: presence: back
  D-->>P: Short welcome back, offers pause or continue
  P->>D: Speaks (STT) or types
  D-->>P: Reflection + one tailored question (spoken via TTS)
```

- The camera only answers: *is a face in frame, or not*. No emotion, depression, honesty or diagnosis is inferred from the face. This is deliberate: it would be unreliable and clinically unsafe.
- The check-in states no reason and appears at most once per away episode and once a minute.
- A fast face-first check replaces the old slow "Checking your camera…" step.

---

## 7. Deployment pipeline

```mermaid
flowchart LR
  DEV["Push / pull request"] --> CI["GitHub Actions CI<br/>Worker: typecheck + 210 tests<br/>Website: typecheck + build"]
  CI --> SEC["Security: Gitleaks, Semgrep, Trivy"]
  CI -- "merge to main" --> DW["Deploy Worker<br/>(wrangler)"]
  CI -- "manual" --> DF["Deploy website<br/>(Firebase Hosting)"]
  CI --> MIG["DB migrate<br/>(Neon)"]
  CI --> KB["Load knowledge base<br/>(scripts/load_knowledge.py)"]
```

Secrets (`DATABASE_URL`, `JWT_SECRET_KEY`, `AI_API_KEY`, `AI_FALLBACK_API_KEY`, `GEMINI_API_KEY`, `SENTRY_DSN`, `EMAIL_API_KEY`) are Cloudflare or GitHub secrets, never in the repository or the frontend.

---

## 8. Safety design

| Layer | How it works | Uses an AI model? |
|---|---|---|
| Emergency triage | Rule-based levels 1–4 on every message; level 4 stops normal conversation and shows 112 / KIRAN / Tele-MANAS | No |
| Safety question | Asked once; a "yes" (English, Hindi, Kannada) triggers a scripted escalation | No |
| Scope guard | Refuses non-health topics and prompt injection before the model; a crisis is never refused | No |
| Output boundary | Every model's reply (Llama, Gemma, Groq, Gemini) is checked again: off-topic replies are replaced by the scripted refusal, streamed reasoning is removed, and prescriptions or definitive diagnoses are blocked | No |
| Permanent disclosure | AI status shown on the call and in reports | n/a |
| Scoring | PHQ-9, GAD-7, ASRS-6 scored by code on the server, immutable and audited; PHQ-9 item 9 raises an alert | No (an LLM never computes a score) |
| Reports | Built from the client's own statements; never a diagnosis; clearly AI-assisted | No |

---

## 8b. In-call self-check (PHQ-9, GAD-7, ASRS-6)

During a Dr. Ananya call the patient can tap **Self-check** and complete a short questionnaire one question at a time.

- Official English wording and response options are served from `psychScoring.ts`. Validated Hindi and Kannada versions are not available yet, so the screen is localized but the questions stay in English and say so.
- `POST /api/v1/self-check` validates the answers and **scores them in code on the server** (never by a model), then stores them in `self_check_results` (migration `005`).
- The patient is **not shown a score**. A PHQ-9 item 9 above zero returns a fixed support message (112, KIRAN 1800-599-0019) in English, Hindi or Kannada.
- Dr. Ananya offers the self-check at wrap-up but never reads, scores or interprets the answers. The consultation report lists which questionnaires were completed.
- `GET /api/v1/self-check/mine` returns the person's own history (names and dates only).
- Not yet built: a psychologist view of these results, DASS-21, WHO-5 and PCL-5 in the call, and a patient history chart.

---

## 9. Psychology module (for human psychologists)

Psychologist role (by `PSYCHOLOGIST_EMAILS` or `users.is_psychologist`): dashboard, assignments, consent records, intake, interview, assigned PHQ-9 / GAD-7 / ASRS-6, licensed-test entry, notes, observer invites (Jitsi video), report with approval, audit log. Tables: `psych_*` (see `workers/api/migrations`). Access control is enforced in the Worker and covered by tests.

---

## 10. Data model (main tables)

`users`, `auth_tokens`, `revoked_tokens`, `login_attempts`, `mfa_recovery_codes`, `audit_log`, `health_records`, `reports`, sessions and `messages`, `knowledge_chunks`, `psych_assignments`, `psych_consents`, `psych_intake`, `psych_interview`, `psych_forms`, `psych_responses`, `psych_response_corrections`, `psych_external_results`, `psych_notes`, `psych_reports`, `psych_alerts`, `psych_observer_invites`, `psych_consultations`, `psych_task_runs`, `psych_audit_log`, `clinical_question_bank`, `question_categories`, `question_followup_rules`, `self_check_results`.

---

## 11. Repository map

```
frontend/             Next.js website (app/, components/, lib/, store/)
  components/doctor   Video call, speech, camera gate, summary modal
  components/psychology  Psychologist workspace, tasks, observer
  lib/vision          MediaPipe presence check
  lib/psychReport.ts  Psychologist-style report builder
workers/api/          Cloudflare Worker API (src/, migrations/, test/)
  src/ws.ts           WebSocket consultation loop
  src/interviewEngine.ts, questionBank.ts, therapist.ts   Dr. Ananya's interview
  src/safety.ts, scope.ts   Emergency triage and topic boundary
  src/tts.ts          Voice fallback chain
  src/psych*.ts       Psychology scoring and schema
docs/                 ARCHITECTURE, VOICE_VISION_FLOW, LICENSE_AUDIT, TEST_REPORT, ANANYA_ENGINE_PLAN
documentation/        Earlier reports and dataset audits
services/indic-tts/   Optional open-source Kannada/Hindi backup voice (needs a GPU host)
backend/, ai-engine/, services/avatar-engine/   Self-hosted Python/GPU stack (see below)
.github/workflows/    CI, deploys, security, migrations, knowledge loader
```

---

## 12. Not used by the live site (experimental / self-hosted)

`backend/` (FastAPI), `ai-engine/`, `services/avatar-engine`, `ai-avatar-system` and the Docker/Caddy/nginx files are an earlier self-hosted GPU stack (faster-whisper, silero-vad, Qdrant, Indic-Speak TTS, MuseTalk/lip-sync, MedGemma experiments). The production site does **not** depend on it; it runs on the Cloudflare Worker, Neon and Firebase described above. See [`documentation/`](documentation/) and [`DEPLOY_WORLDWIDE.md`](DEPLOY_WORLDWIDE.md) if you want to revive it.

---

## 13. Quick start (local)

```bash
# API Worker
cd workers/api && npm ci && npm run typecheck && npm test
npx wrangler dev                       # needs DATABASE_URL, JWT_SECRET_KEY (see wrangler.jsonc)

# Website
cd frontend && npm ci
cp .env.local.example .env.local       # Firebase public config + API URLs
npm run dev                            # http://localhost:3000
```

Firebase Google sign-in setup: [`docs/FIREBASE_AUTH_SETUP.md`](docs/FIREBASE_AUTH_SETUP.md). Next.js 16 differs from older versions; read `frontend/AGENTS.md` before changing framework APIs.

---

## 14. Known limitations and next steps

- Hindi and Kannada interview text is machine-drafted; needs clinical and translator review.
- The question bank is `pending_review`; a psychologist must approve wording before a hardened deployment.
- Interview sessions and responses are not yet stored as structured records. PHQ-9, GAD-7 and ASRS-6 can be taken in the call; DASS-21, WHO-5, PCL-5 and PHQ-2, mood history and a psychologist view of self-check results are planned. ISI and PSS need publisher permission; the C-SSRS is not automated.
- Session memory matches English text; earlier Hindi or Kannada answers may be asked about again.
- Google Translate TTS is an unofficial endpoint and may be rate-limited; Gemini TTS is the primary voice.
- Free-tier limits (Workers AI, Gemini, Groq) cap daily traffic; the app degrades to scripted questions rather than failing.
- Not a medical device, not clinically validated, not a substitute for a licensed professional.

---

## 15. Company

<p align="center">
  <img src="frontend/public/logo.png" alt="Medicus Labs" width="140"><br>
  <b>Medicus Labs™</b><br>
  Founder and CEO: Mallikarjun R · Bengaluru, India<br>
  <a href="https://medicare-care.web.app">medicare-care.web.app</a>
</p>

## 16. Licence

Proprietary — Medicus Labs™ © 2026. All rights reserved. Third-party components keep their own licences (see [`docs/LICENSE_AUDIT.md`](docs/LICENSE_AUDIT.md)).
