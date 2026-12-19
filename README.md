<div align="center">

<img src="frontend/public/medicare-logo.png" alt="MediCare logo" width="110">

# MediCare

### Talk to an AI doctor by voice and camera, in English, Hindi or Kannada

[![Live site](https://img.shields.io/badge/live-medicare--care.web.app-0071e3?style=for-the-badge)](https://medicare-care.web.app)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/API-Cloudflare%20Workers%20%2B%20Hono-F38020?style=flat-square&logo=cloudflare&logoColor=white)
![Postgres](https://img.shields.io/badge/Neon-Postgres-00E599?style=flat-square&logo=postgresql&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Hosting-FFCA28?style=flat-square&logo=firebase&logoColor=black)
![Tests](https://img.shields.io/badge/worker%20tests-290%20passing-2ea44f?style=flat-square)
![Languages](https://img.shields.io/badge/languages-EN%20%C2%B7%20HI%20%C2%B7%20KN-6366f1?style=flat-square)

**Medicus Labs™** · Founder: Mallikarjun R · Bengaluru, India

</div>

> **Honest scope.** The doctors are **AI assistants, not licensed clinicians.** They never diagnose, never prescribe, and never decide that a person is safe. In an emergency, people are sent straight to human help: **112** (India), **KIRAN 1800-599-0019**, **Tele-MANAS 14416**. MediCare is a pre-screening and health-education tool. It is not a medical device and has not been clinically validated.

---

## Contents

- [Meet the doctors](#meet-the-doctors)
- [What it does](#what-it-does)
- [How a consultation works](#how-a-consultation-works)
- [Consultation report flow](#consultation-report-flow)
- [Reliability](#reliability)
- [Safety design](#safety-design)
- [Accounts and security](#accounts-and-security)
- [Architecture](#architecture)
- [Data model](#data-model)
- [Tech stack](#tech-stack)
- [Repository map](#repository-map)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Testing and CI/CD](#testing-and-cicd)
- [Evaluation and research](#evaluation-and-research)
- [Limitations and roadmap](#limitations-and-roadmap)
- [Documentation index](#documentation-index)
- [Licence](#licence)

---

## Meet the doctors

<table align="center">
  <tr>
    <td align="center" width="50%">
      <img src="frontend/public/doctor/dr_arjun.jpg" alt="Dr. Smit, MediCare AI general physician" width="300"><br>
      <h3>Dr. Smit</h3>
      <b>AI General Physician</b><br>
      Takes a symptom history one question at a time, gives general guidance, flags red-flag warnings and writes a consultation summary.
    </td>
    <td align="center" width="50%">
      <img src="frontend/public/doctor/dr_ananya.jpg" alt="Dr. Ananya, MediCare AI mental wellness companion" width="300"><br>
      <h3>Dr. Ananya</h3>
      <b>AI Mental Wellness Companion</b><br>
      Opens the conversation herself, runs an adaptive, therapist-style interview and prepares a report for a human psychologist to review.
    </td>
  </tr>
</table>

<p align="center"><sub>Reference portraits used in the consultation experience. Both doctors are AI assistants, not people.</sub></p>

---

## What it does

| | Feature | Detail |
|---|---|---|
| 🎙️ | **Voice or text consultation** | Speak or type. The doctor answers in a voice, with a lip-synced portrait. The patient can interrupt at any time. |
| 🌐 | **Three languages** | English, Hindi and Kannada for speech in, speech out, safety scripts and the interview. Dedicated pages at `/hi` and `/kn`. |
| 🧠 | **Adaptive interview (Dr. Ananya)** | Each question is framed from what this patient just said. A 107-question, 15-phase bank guides coverage and wording; it is not read out as a script. |
| 📋 | **Self-check questionnaires** | PHQ-9, GAD-7 and ASRS-6, scored by server code (never by a model). The patient is not shown a score; a non-zero PHQ-9 item 9 returns fixed support text. |
| 🧾 | **Consultation reports** | A hospital-style report after every call, built from the session itself: Dr. Smit's clinical consultation report, or Dr. Ananya's psychological wellness report. Saved to the patient's profile, viewable, printable and savable as PDF. Never signed by an AI. |
| 🚨 | **Deterministic safety layer** | Emergency triage, a safety-question check and a topic guard run as plain code **before** any model sees a message. |
| 📷 | **Camera presence check** | The camera is needed for a consultation. MediaPipe runs on the device and only asks "is a face in frame?". No image is sent to an AI for Dr. Ananya. |
| 🔐 | **Account security** | Google, email and password, or passkeys. Email verification, password reset, two-step verification (TOTP), session revocation, login lockout, audit log, data export and deletion. |
| 🧑‍⚕️ | **Psychology workspace** | For human psychologists: assignments, consent records, assessments, notes, observer video, report approval and an audit trail. |
| 📚 | **Knowledge console** | Admins review, approve and reject the knowledge chunks the doctors may cite. |
| ♻️ | **Never dead-ends** | Chains of model and voice providers mean a failing service degrades the reply rather than ending the call. |

---

## How a consultation works

Everything that matters for safety happens in code, in this order, before and after the model:

```mermaid
flowchart TD
  A["Patient speaks or types"] --> B{"Voice?"}
  B -- yes --> STT["Speech to text<br/>browser or Whisper"] --> C
  B -- no --> C["Message reaches the Worker<br/>over WebSocket"]
  C --> D["Check hourly and daily AI caps"]
  D --> E0{"Emergency on the original text?<br/>EN, HI, KN and romanised"}
  E0 -- yes --> EM["Scripted emergency reply<br/>112, KIRAN, Tele-MANAS<br/>plus red alert"]
  E0 -- no --> TR["In parallel: save message, load history,<br/>translate HI or KN to English for retrieval"]
  TR --> E{"Emergency again, or a yes to<br/>the safety question?"}
  E -- yes --> EM
  E -- no --> G{"Health or wellbeing topic?<br/>scope guard"}
  G -- "no: sports, politics,<br/>prompt injection" --> R["Polite one-line refusal,<br/>steer back to health"]
  G -- yes --> H["Retrieve up to 3 approved<br/>knowledge excerpts"]
  H --> I["Plan the next step<br/>Dr. Ananya: interview engine<br/>Dr. Smit: history plan"]
  I --> J["Build prompt: persona, scope rules,<br/>history, excerpts, private plan"]
  J --> K["Stream reply through the<br/>provider chain"]
  K --> L["Check reply: no prescriptions,<br/>no definitive diagnoses"]
  L --> M["Speak it through the voice chain"]
  M --> N["Send text and progress,<br/>save to database"]
  K -- "all providers fail" --> S["Scripted next question<br/>the call never dead-ends"] --> M
```

The emergency and safety checks use no model, so no model output can block or change them.

### Dr. Ananya's interview

```mermaid
flowchart TD
  S["Session opens, language chosen"] --> G["Dr. Ananya greets first:<br/>AI disclosure, skip anytime, open question"]
  G --> A["Patient answers"]
  A --> SK{"Said 'skip' or 'rather not'?"}
  SK -- yes --> NX["Do not repeat, no follow-up"] --> P
  SK -- no --> FU{"Matches a follow-up rule?"}
  FU -- yes --> Q1["Follow-up in the patient's own words"] --> OUT
  FU -- no --> P{"Safety check due?"}
  P -- yes --> SAF["Direct safety question, asked once"] --> OUT
  P -- no --> CORE["Next core question by phase and priority,<br/>skipping what was already said"]
  CORE --> OUT["Model writes the question fresh"]
  OUT --> A
  CORE -- "core questions done" --> CL["Goals, summary, 'anything I missed?',<br/>offer human psychologist review"]
  CL --> END["End call: psychologist-style report"]
```

- **Session memory** stores only what the patient said, in their words. The AI infers nothing.
- **Human-only questions** (for example a self-harm plan or access to means) are never asked by the AI.
- **Length:** about 16 questions at most; fewer if the patient steps away repeatedly.
- **Translations:** Hindi and Kannada question text is a machine draft (`translation_status: machine_draft`) until a qualified translator and psychologist review it.

---

## Consultation report flow

A report is built when the call ends, from what the session captured. Anything not captured reads "Not recorded" or "Not mentioned"; nothing is filled in.

```mermaid
flowchart TD
  E["Call ends"] --> B["Build the report from the session:<br/>ID = session ID, date = start time,<br/>patient name from profile, symptoms,<br/>history, triage level, next steps"]
  B --> T{"Doctor"}
  T -- "Dr. Smit (General Physician)" --> C["Clinical consultation report"]
  T -- "Dr. Ananya (Mental Wellness)" --> P["Psychological wellness report"]
  C --> S["On screen"]
  P --> S
  S --> Q{"Signed in?"}
  Q -- no --> X["Shown and downloadable for this call only"]
  Q -- yes --> SV["PUT /api/v1/consultation-reports/:session_id<br/>owner-checked, best effort"]
  SV --> DB[("consultation_reports<br/>one row per session")]
  DB --> L["Profile lists consultations<br/>with 'Report saved'"]
  L --> V["View report"]
  V --> M["Print, save as PDF,<br/>copy, or download text"]
  M --> SO["Sign-off: 'Generated by MediCare AI assistant.<br/>Not signed or reviewed by a licensed clinician.'<br/>Blank box for a licensed clinician"]
```

- **Logo:** the MediCare mark identifies the service. It is not a certification or seal of approval.
- **Saving:** a failed save never blocks the on-screen report. The table comes from migration `007`, which must be applied before saving works.
- **Reports saved before the session-ID change** keep their earlier IDs.

## Reliability

No single provider is trusted to answer. Each step below runs only if it is configured.

```mermaid
flowchart LR
  subgraph Chat["Chat model chain"]
    direction LR
    M0["MedGemma 2<br/>Dr. Smit only<br/>self-hosted"] --> M1["Groq"] --> M2["OpenRouter"] --> M3["Gemini 2.5 Flash<br/>emergency"] --> M4["Workers AI<br/>Llama, Gemma"] --> M5["Scripted question"]
  end
  subgraph Voice["Voice chain (per sentence)"]
    direction LR
    V1["Gemini TTS"] --> V2["Indic TTS<br/>self-hosted, optional<br/>HI and KN"] --> V3["Google Translate TTS"] --> V4["MeloTTS<br/>English"] --> V5["Device voice<br/>in the browser"]
  end
```

- **Stalls count as failures.** A model that sends nothing for about 12 s is abandoned for the next one. One reply is capped at about 40 s.
- **One steady voice.** Each reply is spoken by a single engine, and the same engine is reused for later replies, so the voice does not change mid-call. The male doctor keeps a male voice on fallback.
- **Connection renewal.** Cloudflare limits how many outbound calls one connection can make. The Worker renews the WebSocket every two replies and the browser reconnects with the same session. If the limit is hit mid-reply, the browser resends the message.
- **Larger budget for HI and KN.** Those scripts use more tokens, so they get 700 tokens instead of 320.
- **Voice never invents text.** The voice layer only speaks text the model produced. If every engine fails, the browser voice speaks it.

---

## Safety design

| Layer | How it works | Uses a model? |
|---|---|---|
| Emergency triage | Rule-based levels 1–4 on every message. Level 4 stops normal conversation and shows 112, KIRAN and Tele-MANAS | No |
| Safety question | Asked once; a "yes" in English, Hindi or Kannada triggers scripted escalation | No |
| Scope guard | Refuses non-health topics and prompt injection before the model; a crisis is never refused | No |
| Output check | Every model reply is checked again. Off-topic replies are replaced by the scripted refusal, streamed reasoning is removed, and prescriptions or definitive diagnoses are blocked | No |
| Scoring | PHQ-9, GAD-7 and ASRS-6 are scored in code on the server, stored immutably and audited. PHQ-9 item 9 raises an alert | No |
| Reports | Built only from the session's own record. Never a diagnosis; labelled as AI-assisted; never signed by a clinician | No |
| Disclosure | AI status is shown during the call and on reports | n/a |

**Camera.** The camera only answers whether a face is in frame. It does not infer emotion, depression, honesty or a diagnosis. That is deliberate: those inferences are unreliable and clinically unsafe.

---

## Accounts and security

| Area | What is implemented |
|---|---|
| Sign-in | Google (Firebase), email and password, or **passkeys** (WebAuthn via SimpleWebAuthn; signature, counter and user verification are checked) |
| Email | Verification and password reset (Resend-compatible API; off until `EMAIL_API_KEY` is set) |
| Two-step verification | TOTP (RFC 6238, 6 digits, 30 s) with recovery codes; optional `MFA_ENC_KEY` for encrypting secrets |
| Sessions | Own HS256 tokens with the algorithm pinned; revocation list; sign-out everywhere |
| Abuse protection | Durable login lockout, per-IP rate limit (60 requests a minute), AI caps per user per hour and per day |
| Data rights | Export (`/users/me/export`) and account deletion (`DELETE /users/me`) |
| Audit | `audit_log` for account actions; `psych_audit_log` for psychologist actions |
| Pipeline | Gitleaks, Semgrep, Trivy, `npm audit`, CodeQL and Dependabot on pull requests, plus a weekly scan |

Access control is enforced in Worker routes, not in the database. Neon does not use row-level security in this setup (see [Limitations](#limitations-and-roadmap)).

Security write-ups: [`docs/security/`](docs/security/).

---

## Architecture

```mermaid
flowchart LR
  subgraph Device["Patient's browser"]
    direction TB
    UI["Next.js site<br/>React, Tailwind"]
    MIC["Mic and speech recognition"]
    CAM["Camera + MediaPipe<br/>on-device presence"]
    SPK["Audio or device voice"]
    MIC --> UI
    CAM -- "presence only" --> UI
    UI --> SPK
  end

  subgraph Front["Hosting and sign-in"]
    direction TB
    HOST["Firebase Hosting<br/>static export"]
    FA["Firebase Auth<br/>Google sign-in"]
  end

  subgraph Edge["Cloudflare"]
    direction TB
    RL["Rate limiter"]
    W["API Worker<br/>Hono: REST and WebSocket"]
    WAI["Workers AI<br/>Llama, Gemma, Whisper,<br/>MeloTTS, LLaVA"]
    RL --> W
    W --> WAI
  end

  subgraph Back["Data and services"]
    direction TB
    DB[("Neon Postgres")]
    LLM["Chat models<br/>MedGemma 2, Groq,<br/>OpenRouter, Gemini"]
    TTS["Voice<br/>Gemini, Indic TTS,<br/>Google Translate"]
    MAIL["Email API"]
    SEN["Sentry (errors)"]
  end

  Device -- "loads site" --> HOST
  Device -- "sign-in" --> FA
  Device <-- "REST with token<br/>WebSocket: text, audio, progress" --> RL
  W -- "verifies ID token" --> FA
  W <--> DB
  W --> LLM
  W --> TTS
  W --> MAIL
  W --> SEN
```

Deeper design notes: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/VOICE_VISION_FLOW.md`](docs/VOICE_VISION_FLOW.md), [`docs/AI_RESILIENCE.md`](docs/AI_RESILIENCE.md).

---

## Data model

Core tables (migrations `001` to `007` in `workers/api/migrations/`):

- **Accounts:** `users`, `auth_tokens`, `revoked_tokens`, `login_attempts`, `mfa_recovery_codes`, `passkeys`, `webauthn_challenges`, `audit_log`
- **Conversations:** `sessions`, `messages`, `health_records`, `reports`, `consultation_reports` (one saved report per session; migration `007`)
- **Knowledge:** `knowledge_chunks` (only approved chunks are retrieved)
- **Interview and screening:** `self_check_results`, `clinical_question_bank`, `question_categories`, `question_followup_rules`
- **Psychology module:** `psych_assignments`, `psych_consents`, `psych_intake`, `psych_interview`, `psych_forms`, `psych_responses`, `psych_response_corrections`, `psych_external_results`, `psych_notes`, `psych_reports`, `psych_alerts`, `psych_observer_invites`, `psych_consultations`, `psych_task_runs`, `psych_audit_log`

---

## Tech stack

| Layer | Technology | Notes |
|---|---|---|
| Website | **Next.js 16** (static export), React 18, TypeScript 5, Tailwind CSS 3, Zustand 5, TanStack Query 5 | Hosted on Firebase Hosting |
| Motion and 3D | three.js, GSAP, Motion | Doctor viewport and landing page |
| Camera vision | **MediaPipe Tasks Vision 1.2.3** (WASM, on-device) | Presence only |
| Cognitive tasks | jsPsych 8 | Psychology module |
| Sign-in | Firebase Authentication 12, SimpleWebAuthn 14 | API verifies Firebase ID tokens itself |
| API | **Cloudflare Worker**, **Hono 4**, TypeScript, WebSocket | Routes under `/api/v1/*` |
| Database | **Neon Postgres** over HTTP | bcrypt runs inside Postgres to fit the Worker CPU limit |
| Retrieval | Postgres full-text search over approved `knowledge_chunks` | Up to 3 excerpts per turn |
| Chat models | MedGemma 2 (optional, Dr. Smit) → Groq → OpenRouter → Gemini → Workers AI (Llama, Gemma) | Each step optional |
| Speech to text | Browser recognition or Workers AI Whisper large-v3-turbo | |
| Text to speech | Gemini → optional Indic TTS → Google Translate → MeloTTS → device voice | |
| Image description | Workers AI LLaVA 1.5 | Dr. Smit only |
| Monitoring | Sentry (Cloudflare SDK), Worker observability | |
| Tests | **Vitest** + PGlite (in-memory Postgres) | 290 passing, 1 skipped, 23 files |

---

## Repository map

```
frontend/                  Next.js website
  app/                     Pages: home, /hi, /kn, privacy, terms
  components/doctor/       Video call, speech, camera gate, self-check, summaries
  components/psychology/   Psychologist workspace, tasks, observer
  components/profile/      Profile, history, security settings
  lib/vision/              MediaPipe presence check
workers/api/               Cloudflare Worker API
  src/ws.ts                WebSocket consultation loop and provider chain
  src/interviewEngine.ts   Dr. Ananya's interview engine
  src/questionBank.ts      107-question bank, 15 phases
  src/safety.ts, scope.ts  Emergency triage and topic guard
  src/tts.ts               Voice fallback chain
  src/psychScoring.ts      Questionnaire scoring (code, not AI)
  src/routes/              REST routes
  migrations/              SQL migrations 001 to 006
  test/                    Vitest suites
services/medgemma/         Optional MedGemma 2 server for Dr. Smit
services/indic-tts/        Optional Hindi and Kannada voice server
docs/                      Architecture, voice, psychology, security, licences
documentation/             Earlier reports, design system, dataset audits
research/                  Evaluation harness and benchmark
scripts/                   Knowledge loader and helpers
.github/workflows/         CI, deploys, security, migrations, knowledge loader
```

**Not used by the live site:** `backend/` (FastAPI), `ai-engine/`, `services/avatar-engine/`, `ai-avatar-system/` and the Docker, Caddy and nginx files are an earlier self-hosted GPU stack. The live site runs on the Worker, Neon and Firebase. See [`DEPLOY_WORLDWIDE.md`](DEPLOY_WORLDWIDE.md) if you want to revive it.

---

## Quick start

```bash
# API Worker
cd workers/api
npm ci
npm run typecheck && npm test       # 290 tests, no database needed
npx wrangler dev                    # needs DATABASE_URL and JWT_SECRET_KEY

# Website
cd frontend
npm ci
cp .env.local.example .env.local    # Firebase public config and API URLs
npm run dev                         # http://localhost:3000
```

Requires Node 20 or later. Next.js 16 differs from older releases, so read [`frontend/AGENTS.md`](frontend/AGENTS.md) before changing framework APIs. Firebase sign-in setup is in [`docs/FIREBASE_AUTH_SETUP.md`](docs/FIREBASE_AUTH_SETUP.md).

---

## Configuration

| Name | Kind | Purpose |
|---|---|---|
| `DATABASE_URL`, `JWT_SECRET_KEY` | secret | Required. Neon connection string; token signing key (32+ characters) |
| `FIREBASE_PROJECT_ID` | var | Firebase project whose ID tokens the API accepts |
| `CORS_ORIGINS` | var | Exact allowed website origins. No wildcards |
| `AI_API_KEY`, `AI_FALLBACK_API_KEY`, `GEMINI_API_KEY` | secret | Main, backup and emergency chat providers. Gemini also powers voice |
| `MEDGEMMA_BASE_URL`, `MEDGEMMA_API_KEY` | var / secret | Optional self-hosted MedGemma 2 for Dr. Smit. URL ends in `/v1` |
| `MEDGEMMA_MODEL`, `MEDGEMMA_DOCTORS`, `MEDGEMMA_STALL_MS` | var | Model name (default `google/medgemma-2-E4B-it`), which doctors use it (default `dr_arjun`), stall timeout |
| `TTS_PROVIDER`, `TTS_VOICE_MALE`, `TTS_VOICE_FEMALE` | var | Voice engine and doctor voices |
| `INDIC_TTS_URL`, `INDIC_TTS_API_KEY` | var / secret | Optional self-hosted Hindi and Kannada voice |
| `EMAIL_API_KEY`, `EMAIL_FROM`, `APP_URL` | secret / var | Verification and reset email |
| `SENTRY_DSN` | secret | Error reporting |
| `PSYCHOLOGIST_EMAILS` | var | Emails granted the psychologist role |
| `AI_USER_HOURLY_CAP`, `AI_DAILY_CAP` | var | Per-user and global AI usage caps |
| `MFA_ENC_KEY` | secret | Optional dedicated key for two-step verification secrets |

Never put a secret in `wrangler.jsonc` or a `NEXT_PUBLIC_*` variable. Set Worker secrets with `npx wrangler secret put <NAME>`.

---

## Testing and CI/CD

**Worker tests:** `cd workers/api && npm test` runs 290 tests (1 skipped) with Vitest on an in-process Postgres. They cover API behaviour, authentication and lockout, account protection, MFA, the WebSocket loop, safety triage, the scope guard, the interview engine, the question bank, the voice chain, self-check scoring and psychology access control.

**Website:** type-checked (`npm run typecheck`) and built in CI. The camera presence check has its own unit tests.

**Pipelines (`.github/workflows/`):**

```mermaid
flowchart LR
  PR["Pull request"] --> CI["CI<br/>Worker typecheck and tests<br/>Website typecheck and build"]
  PR --> SEC["Security scans"]
  PR --> CQ["CodeQL"]
  CI -- "merge to main,<br/>workers/api changed" --> DW["Deploy Worker"]
  CI -- "merge to main,<br/>knowledge files changed" --> KB["Load knowledge base"]
  MAN["Manual"] --> FH["Deploy website<br/>Firebase Hosting"]
  MAN --> MIG["Apply DB migrations"]
```

- The Worker deploys automatically when `workers/api/**` changes on `main`.
- The website (Firebase Hosting) and database migrations are **manual on purpose**.
- Security scans run on pull requests and weekly.

---

## Evaluation and research

`research/` holds a reproducible emergency-detection benchmark with confusion matrices and Wilson 95% confidence intervals, voice (WER, CER, latency) and retrieval (Recall@k, MRR) scripts, and a DeepEval harness for doctor-quality evaluation.

**These are development results, not evidence of clinical safety.** The benchmark labels were written by the author and not yet reviewed by a clinician or native speakers, and the rules were developed against them. The DeepEval harness has not been run live. See [`research/README.md`](research/README.md).

---

## Limitations and roadmap

- Hindi and Kannada interview text is machine-drafted. The whole question bank is `pending_review` until a psychologist approves it.
- Interview sessions and responses are not yet stored as structured records. Planned: DASS-21, WHO-5, PCL-5, PHQ-2, mood history, and a psychologist view of self-check results. ISI and PSS need publisher permission. The C-SSRS is not automated.
- Session memory matches English text, so earlier Hindi or Kannada answers may be asked about again.
- Google Translate TTS is an unofficial endpoint and may be rate-limited. Gemini TTS is the primary voice.
- Free-tier limits (Workers AI, Gemini, Groq) cap daily traffic. The app falls back to scripted questions rather than failing.
- Reports are not signed by any clinician. The licensed-clinician review box is left blank for a real doctor to complete.
- Saving reports needs migration `007` applied to the database. Until then, reports are shown on screen but not saved.
- Row-level security with a non-owner database role, private report file storage and same-origin API routing are not implemented. See [`docs/security/SECURITY_IMPLEMENTATION.md`](docs/security/SECURITY_IMPLEMENTATION.md).
- Emergency lexicons for Hindi, Kannada and romanised text are author-written and need native-speaker and clinician review.
- Patient-facing access to records, consent management and FHIR export are not on `main`.
- Not a medical device, not clinically validated, and not a substitute for a licensed professional.

---

## Documentation index

| Topic | File |
|---|---|
| Architecture | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| Dr. Ananya's interview engine | [`docs/ANANYA_ENGINE_PLAN.md`](docs/ANANYA_ENGINE_PLAN.md) |
| Voice and camera flow | [`docs/VOICE_VISION_FLOW.md`](docs/VOICE_VISION_FLOW.md) |
| Model and voice resilience | [`docs/AI_RESILIENCE.md`](docs/AI_RESILIENCE.md) |
| Psychology module | [`docs/PSYCHOLOGY_MODULE.md`](docs/PSYCHOLOGY_MODULE.md) |
| Firebase sign-in setup | [`docs/FIREBASE_AUTH_SETUP.md`](docs/FIREBASE_AUTH_SETUP.md) |
| Security audit, implementation and tests | [`docs/security/`](docs/security/) |
| Test reports | [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md), [`docs/security/SECURITY_TEST_REPORT.md`](docs/security/SECURITY_TEST_REPORT.md) |
| Licences and third-party notices | [`docs/LICENSE_AUDIT.md`](docs/LICENSE_AUDIT.md), [`docs/THIRD_PARTY_NOTICES.md`](docs/THIRD_PARTY_NOTICES.md) |
| Design system and UI components | [`documentation/MEDICARE_DESIGN_SYSTEM.md`](documentation/MEDICARE_DESIGN_SYSTEM.md), [`docs/UI_COMPONENT_ECOSYSTEM.md`](docs/UI_COMPONENT_ECOSYSTEM.md) |
| Evaluation harness | [`research/README.md`](research/README.md) |
| Contributing | [`CONTRIBUTING.md`](CONTRIBUTING.md) |

---

## Licence

Proprietary. Medicus Labs™ © 2026. All rights reserved. Third-party components keep their own licences; see [`docs/LICENSE_AUDIT.md`](docs/LICENSE_AUDIT.md).
