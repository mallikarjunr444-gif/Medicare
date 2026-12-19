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
- [Reliability summary](#reliability-summary)
- [Safety summary](#safety-summary)
- [Account security summary](#account-security-summary)
- [Architecture](#architecture)
- [One consultation turn](#one-consultation-turn)
- [Reliability: model and voice fallbacks](#reliability-model-and-voice-fallbacks)
- [Dr. Ananya's adaptive interview](#dr-ananyas-adaptive-interview)
- [Self-check questionnaires](#self-check-questionnaires)
- [Voice and camera](#voice-and-camera)
- [Accounts and security](#accounts-and-security)
- [Safety design](#safety-design)
- [Psychology module](#psychology-module-for-human-psychologists)
- [Data model](#data-model)
- [Tech stack](#tech-stack)
- [CI/CD and deployment](#cicd-and-deployment)
- [Repository map](#repository-map)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Testing and CI/CD](#testing-and-cicd)
- [Algorithms, benchmark and uniqueness](#algorithms-benchmark-and-uniqueness)
- [Web performance benchmark](#web-performance-benchmark)
- [Research and evaluation](#research-and-evaluation)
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

## Reliability summary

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

## Safety summary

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

## Account security summary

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

  subgraph Back["Data and external services"]
    direction TB
    DB[("Neon Postgres<br/>users, sessions, messages,<br/>knowledge, psych tables")]
    LLM["Chat models<br/>MedGemma 2 (optional, Dr. Smit), Groq,<br/>OpenRouter, Gemini"]
    TTS["Voice<br/>Gemini TTS, Indic TTS,<br/>Google Translate TTS"]
    MAIL["Email API<br/>verification, reset"]
    SEN["Sentry<br/>errors only"]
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

## One consultation turn

What happens each time the patient speaks. The emergency checks, the safety-question check and the scope guard are **rule-based code that runs before the AI model**, so no model output can block or alter them.

```mermaid
flowchart TD
  A["Patient speaks or types"] --> B{"Voice?"}
  B -- yes --> STT["Speech to text<br/>browser or Whisper"] --> C
  B -- no --> C["Message reaches Worker<br/>over WebSocket"]
  C --> D["Check hourly and daily AI caps"]
  D --> E0{"Emergency on the ORIGINAL text?<br/>EN, HI, KN, romanized<br/>before any translation"}
  E0 -- yes --> EM["Scripted emergency reply<br/>112, KIRAN, Tele-MANAS<br/>plus red alert banner"]
  E0 -- no --> TR["In parallel: save message, load history,<br/>translate Hindi or Kannada to English<br/>for retrieval"]
  TR --> E{"Emergency again on original<br/>and English text?<br/>or a yes to the safety question?"}
  E -- yes --> EM
  E -- no --> G{"Health or wellbeing topic?<br/>scope guard"}
  G -- "no: sports, politics,<br/>prompt injection" --> R["Polite one-line refusal,<br/>steer back to health"]
  G -- yes --> H["Retrieve up to 3 approved<br/>knowledge excerpts"]
  H --> I["Plan next question<br/>Ananya: interview engine<br/>Smit: history plan"]
  I --> J["Build prompt: persona, scope rules,<br/>history, excerpts, private plan"]
  J --> K["Stream reply through<br/>provider chain"]
  K --> L["Guard and validate reply<br/>no prescriptions or diagnoses"]
  L --> M["Speak it: voice chain"]
  M --> N["Send text and progress,<br/>save to database"]
  K -- "all providers fail" --> S["Scripted next question,<br/>call never dead-ends"] --> M
```

---

## Reliability: model and voice fallbacks

```mermaid
flowchart LR
  subgraph Chat["Chat model chain (each step only if configured)"]
    direction LR
    M0["MedGemma 2<br/>Dr. Smit only, self-hosted<br/>MEDGEMMA_BASE_URL"] --> M1["Main<br/>Groq<br/>AI_API_KEY"] --> M2["Backup<br/>OpenRouter<br/>AI_FALLBACK_API_KEY"] --> M3["Emergency<br/>Gemini 2.5 Flash<br/>GEMINI_API_KEY"] --> M4["Workers AI<br/>Llama 4 Scout / 3.3 70B<br/>then Gemma 4"] --> M5["Scripted question<br/>degraded reply"]
  end
  subgraph Voice["Voice chain (per sentence chunk)"]
    direction LR
    V1["Gemini TTS<br/>two doctor voices"] --> V2["Indic TTS<br/>self-hosted, optional<br/>Hindi and Kannada"] --> V3["Google Translate TTS<br/>keyless, unofficial"] --> V4["MeloTTS<br/>English only"] --> V5["Device voice<br/>in the browser"]
  end
```

- When `MEDGEMMA_BASE_URL` is set, Dr. Smit tries his own MedGemma 2 server first (`services/medgemma`). If that server is down or slow, the normal provider chain answers, so Dr. Smit never goes silent.
- A model that produces no output for about 12 s counts as stuck and the next provider takes over; one reply is capped at about 40 s overall.
- With three or more providers each gets one try before failing over, so the emergency provider is reached inside the time budget.
- Hindi and Kannada get a larger token budget (700 vs 320) because those scripts use more tokens.
- The male doctor keeps a male voice on fallback. No reply text is ever invented by the voice layer.
- Hindi and Kannada are not available on MeloTTS, so they rely on Gemini, the optional Indic TTS service, Google Translate TTS or the device voice.

---

## Dr. Ananya's adaptive interview

```mermaid
flowchart TD
  S["Session opens, language chosen"] --> G["Dr. Ananya greets first:<br/>AI disclosure, skip anytime,<br/>one open question"]
  G --> A["Patient answers in their own words"]
  A --> SK{"Said skip or<br/>rather not?"}
  SK -- yes --> NX["Accept kindly, never repeat,<br/>no follow-up"] --> P
  SK -- no --> MEM["Code notes what they said<br/>and which life area it points to<br/>sleep, work, family, mood..."] --> P
  P{"Safety check due?<br/>by about the 6th question"}
  P -- yes --> SAF["Direct safety question,<br/>asked once, plainly,<br/>a yes is escalated by rule"] --> OUT
  P -- no --> GUIDE["Coverage guide: topics still<br/>uncovered, ordered by what this<br/>patient raised, plus up to 3<br/>optional bank questions"]
  GUIDE --> OUT["Model frames ONE question<br/>from this patient's words.<br/>Uses a bank question only if it fits,<br/>otherwise writes its own"]
  OUT --> A
  GUIDE -- "enough covered or cap reached" --> CL["Goals, summary,<br/>anything I missed?,<br/>offer human psychologist review"]
  CL --> END["End call:<br/>psychologist-style report"]
```

- **Questions differ for every patient.** Two people never get the same script: the next question follows the patient's own answer. Code decides only what must be reliable (what is still uncovered, what they already told us, when the safety check is due, the length cap); the model decides how to ask. The quality of the model's own questions has not been clinically validated.
- **Question bank (a guide, not a script):** 107 original questions, 15 phases, 21 categories, each in English, Hindi and Kannada with purpose, type, follow-up rules, skip rule, priority, safety class, source and licence. Phases run from welcome and consent through rapport, main concern, emotions, thoughts, sleep and body, routine, history, relationships, studies and work, coping, safety, goals and closing, to returning-session follow-ups.
- **Session memory** stores only what the client said, in their words. Nothing is inferred by the AI.
- **Human-only questions** (self-harm plan, means nearby) are never asked by the AI.
- **Length:** about 16 questions at most, fewer if the client steps away repeatedly.
- Every question is `pending_review` and Hindi/Kannada text is a **machine draft** until a qualified clinician and translator approve it. See [`docs/ANANYA_ENGINE_PLAN.md`](docs/ANANYA_ENGINE_PLAN.md).

---

## Self-check questionnaires

During a consultation a signed-in person can complete **PHQ-9**, **GAD-7** or **ASRS-6**. A language model never computes or interprets a score.

```mermaid
flowchart LR
  A["Patient opens self-check<br/>in the call"] --> B["Answers items<br/>validated by server"]
  B --> C["Scored by code<br/>psychScoring.ts"]
  C --> D[("Saved to<br/>self_check_results")]
  C --> E{"PHQ-9 item 9<br/>above zero?"}
  E -- yes --> F["Fixed, localized support text<br/>112 and KIRAN<br/>never model-written"]
  E -- no --> G["Neutral thank-you,<br/>score not shown to patient"]
  F --> H["Human psychologist<br/>reviews the result"]
  G --> H
```

Instruments are screening tools, not diagnoses. Attribution and version are stored with every result.

---

## Voice and camera

```mermaid
sequenceDiagram
  participant P as Patient
  participant B as Browser (MediaPipe)
  participant W as Worker
  participant D as Dr. Ananya

  P->>B: Camera starts (required for the call)
  B->>B: Face visible? (runs on the device)
  Note over B: No image is sent to any AI for Dr. Ananya
  B-->>W: presence away (after 8 s without a face)
  W->>D: Adjust pace and tone
  D-->>P: One gentle line: take your time, we can pause or carry on
  B-->>W: presence back
  D-->>P: Short welcome back, offers pause or continue
  P->>D: Speaks (speech to text) or types
  D-->>P: Reflection plus one tailored question (spoken)
```

- The camera only answers *is a face in frame, or not*. No emotion, depression, honesty or diagnosis is inferred from the face. That is deliberate: it would be unreliable and clinically unsafe.
- The check-in states no reason and appears at most once per away episode and once a minute.
- Speech input uses the browser's recognition (en/hi/kn) or Workers AI Whisper; voice-activity detection allows barge-in.
- Details: [`docs/VOICE_VISION_FLOW.md`](docs/VOICE_VISION_FLOW.md).

---

## Accounts and security

```mermaid
flowchart TD
  U["Visitor"] --> S{"Sign in with"}
  S -- Passkey --> PK["Device passkey (WebAuthn)<br/>signature, counter and<br/>user verification checked"] --> J
  S -- Google --> FB["Firebase Auth popup"] --> ID["Worker verifies the<br/>Firebase ID token<br/>RS256 and JWKS"]
  S -- "Email + password" --> PW["bcrypt check<br/>inside Postgres"]
  ID --> LK
  PW --> LK{"Locked out?<br/>durable per-account<br/>and per-IP limits"}
  LK -- yes --> X["429, try later"]
  LK -- no --> MFA{"Two-step<br/>enabled?"}
  MFA -- yes --> T["TOTP or recovery code"] --> J
  MFA -- no --> J["Signed session token<br/>with version and id"]
  J --> R["Every request: origin check,<br/>rate limit, token not revoked,<br/>token version current"]
  R --> A[("Audit log<br/>you can read it")]
```

| Control | Details |
|---|---|
| Sign-in | Passkeys (WebAuthn via SimpleWebAuthn, up to 10 per account, offered after sign-in), Google (Firebase) and email + password; guest accounts are off in production |
| Account recovery | Email verification and password reset with single-use hashed tokens |
| Two-step verification | TOTP (RFC 6238) with one-time recovery codes; secrets encrypted at rest |
| Sessions | Revocable; "sign out everywhere" invalidates all tokens; WebSocket uses a one-time ticket instead of a token in the URL |
| Abuse limits | Durable login lockout, Cloudflare rate limiter, per-user hourly and daily AI caps |
| Browser | CSP, HSTS and frame protections in [`frontend/public/_headers`](frontend/public/_headers); CSRF guard on state-changing requests |
| Your data | Audit log, full data export and account deletion from the profile page |
| Pipeline | Gitleaks, Semgrep, Trivy, `npm audit`, CodeQL and Dependabot on pull requests and weekly |

Reports: [`docs/security/`](docs/security/) (audit, implementation, test report, architecture plan). Not a compliance claim: nothing here is certified for HIPAA, DPDP or any other regime.

---

## Safety design

| Layer | How it works | Uses an AI model? |
|---|---|---|
| Emergency triage | Rule-based levels 1 to 4 on every message; level 4 stops normal conversation and shows 112 / KIRAN / Tele-MANAS. A context-aware engine (`workers/api/src/safetyEngine.ts`) checks the **original** English, Hindi, Kannada, romanized and code-mixed text *before* any translation or model call; it handles negation, history, informational and family context, keeps an explainable decision log, and a model can never lower a rule-triggered emergency | No |
| Safety question | Asked once; a "yes" in English, Hindi or Kannada triggers a scripted escalation | No |
| Scope guard | Refuses non-health topics and prompt injection before the model; a crisis is never refused | No |
| Output validation | Blocks prescriptions and definitive diagnoses in replies | No |
| Knowledge retrieval | Only chunks a clinician has **approved**, from separate `medical` and `mental_wellness` collections that never mix | No |
| Scoring | PHQ-9, GAD-7, ASRS-6 scored by server code; item 9 raises an alert | No |
| Reports | Built from the client's own statements; never a diagnosis; labelled AI-assisted | No |
| Permanent disclosure | AI status shown on the call and in every report | n/a |

Emergency levels: **1** general guidance · **2** assessment advised (>48 h) · **3** urgent review · **4** emergency red alert (chest pain, breathing difficulty, stroke signs, unconsciousness, suicidal crisis).

---

## Psychology module (for human psychologists)

A psychologist role (set by `PSYCHOLOGIST_EMAILS` or `users.is_psychologist`) unlocks a workspace for: dashboard and assignments, consent records, intake, interview, assigned PHQ-9 / GAD-7 / ASRS-6 / Mini-IPIP, licensed-test entry, clinical notes, observer invitations (Jitsi video), report drafting with approval, alerts and a full audit log. Access control is enforced in the Worker and covered by tests. See [`docs/PSYCHOLOGY_MODULE.md`](docs/PSYCHOLOGY_MODULE.md).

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
| Website | **Next.js 16** (static export), React 18, TypeScript, Tailwind CSS 3, Zustand 5, TanStack Query 5 | Firebase Hosting (`medicare-care`) |
| Motion and 3D | three.js, GSAP, Motion | Doctor viewport, landing page and anatomy viewer |
| Camera vision | **MediaPipe Tasks Vision 1.2.3** (WASM, on-device) | Face presence only |
| Cognitive tasks | jsPsych 8 | Psychology module tasks |
| Auth | **Firebase Authentication** + own session tokens, TOTP MFA, WebAuthn passkeys (**SimpleWebAuthn**) | API verifies ID tokens server-side |
| API | **Cloudflare Worker**, **Hono**, TypeScript, WebSocket | Routes under `/api/v1/*` |
| Database | **Neon Postgres** over HTTP | bcrypt runs inside Postgres to fit the Workers CPU limit |
| Knowledge retrieval | Postgres full-text search over approved `knowledge_chunks`, 3 excerpts per turn | Loaded by `scripts/load_knowledge.py` |
| Chat models | **MedGemma 2 E4B-it** (Dr. Smit only, self-hosted, optional) → Groq → OpenRouter → Gemini → **Workers AI** (Llama 4 Scout, Llama 3.3 70B, Gemma 4) | Each step optional; any failure falls through to the next |
| Speech to text | Browser recognition or Workers AI **Whisper large-v3-turbo** | |
| Text to speech | Gemini TTS → optional self-hosted Indic TTS → Google Translate TTS → MeloTTS → device voice | |
| Image description | Workers AI LLaVA 1.5 | Dr. Smit only; disabled for Dr. Ananya |
| Email | Resend-compatible HTTP API | Verification and reset mail; off until `EMAIL_API_KEY` is set |
| Monitoring | Sentry (Cloudflare SDK), Worker observability | |
| Tests | **Vitest** + PGlite (in-memory Postgres) | **290 worker tests** (1 skipped) in 23 files |

---

## CI/CD and deployment

```mermaid
flowchart LR
  PR["Pull request"] --> CI["CI<br/>Worker: typecheck + tests<br/>Website: typecheck + build"]
  PR --> SEC["Security<br/>Gitleaks, Semgrep, Trivy,<br/>npm audit"]
  PR --> CQ["CodeQL"]
  CI -- "merge to main,<br/>workers/api changed" --> DW["Deploy Worker<br/>wrangler, after typecheck + tests"]
  CI -- "merge to main,<br/>knowledge files changed" --> KB["Load knowledge base"]
  MAN["Manual (workflow_dispatch)"] --> FH["Deploy website<br/>Firebase Hosting"]
  MAN --> MIG["Apply DB migrations<br/>Neon"]
  CRON["Weekly schedule"] --> SEC
  CRON --> CQ
```

- Pushes to `main` that touch `workers/api/**` deploy the Worker automatically; **the website (Firebase Hosting) and database migrations are deployed manually** on purpose. CI type-checks and builds the website on every pull request.
- Secrets (`DATABASE_URL`, `JWT_SECRET_KEY`, `AI_API_KEY`, `AI_FALLBACK_API_KEY`, `GEMINI_API_KEY`, `SENTRY_DSN`, `EMAIL_API_KEY`) live in Cloudflare or GitHub secrets, never in the repository or the website bundle.
- Firebase Google sign-in setup: [`docs/FIREBASE_AUTH_SETUP.md`](docs/FIREBASE_AUTH_SETUP.md).

---

## Repository map

```
frontend/                  Next.js website
  app/                     Pages: home, /hi, /kn, privacy, terms
  components/doctor/       Video call, speech, camera gate, self-check, summary modal
  components/psychology/   Psychologist workspace, tasks, observer
  components/profile/      Profile, history, security settings
  lib/vision/              MediaPipe presence check
  lib/psychReport.ts       Psychologist-style report builder
workers/api/               Cloudflare Worker API
  src/ws.ts                WebSocket consultation loop and provider chain
  src/interviewEngine.ts   Dr. Ananya's interview engine
  src/questionBank.ts      107-question bank, 15 phases
  src/safety.ts, scope.ts  Emergency triage and topic guard
  src/tts.ts               Voice fallback chain
  src/psychScoring.ts      Questionnaire scoring (code, not AI)
  src/routes/              REST routes
  migrations/              SQL migrations 001 to 007
  test/                    Vitest suites
services/medgemma/         Optional MedGemma 2 server for Dr. Smit
services/indic-tts/        Optional Hindi and Kannada voice server
docs/                      Architecture, voice, psychology, security, licences
documentation/             Earlier reports, design system, dataset audits
research/                  Evaluation harness and benchmark
scripts/                   Knowledge loader and helpers
.github/workflows/         CI, deploys, security, migrations, knowledge loader
```

**Optional services.** `services/medgemma` and `services/indic-tts` are used by the live site only when their URL is configured; the Worker works without them.

**Not used by the live site:** `backend/` (FastAPI), `ai-engine/`, `services/avatar-engine/`, `ai-avatar-system/` and the Docker, Caddy and nginx files are an earlier self-hosted GPU stack. Production runs on the Worker, Neon and Firebase described above. See [`documentation/`](documentation/) and [`DEPLOY_WORLDWIDE.md`](DEPLOY_WORLDWIDE.md) to revive it.

---

## Quick start

```bash
# API Worker
cd workers/api
npm ci
npm run typecheck && npm test       # 290 tests, no database needed
npx wrangler dev                    # needs DATABASE_URL and JWT_SECRET_KEY (see wrangler.jsonc)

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
| `TTS_PROVIDER`, `TTS_VOICE_MALE`, `TTS_VOICE_FEMALE` | var | Voice engine and doctor voices |
| `INDIC_TTS_URL`, `INDIC_TTS_API_KEY` | var / secret | Optional self-hosted Hindi and Kannada voice |
| `MEDGEMMA_BASE_URL`, `MEDGEMMA_API_KEY` | var / secret | Optional self-hosted MedGemma 2 server for Dr. Smit (OpenAI-compatible URL ending in `/v1`). Unset = off |
| `MEDGEMMA_MODEL`, `MEDGEMMA_DOCTORS`, `MEDGEMMA_STALL_MS` | var | Model name (default `google/medgemma-2-E4B-it`), which doctors use it (default `dr_arjun`), stall timeout |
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

**Security:** Gitleaks, Semgrep, Trivy and `npm audit` run on every pull request and weekly. Results and gaps: [`docs/security/SECURITY_TEST_REPORT.md`](docs/security/SECURITY_TEST_REPORT.md), [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md).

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
| Datasets, safety and model reports | [`documentation/`](documentation/) |

---

## Algorithms, benchmark and uniqueness

### Algorithms used, and where

| # | Algorithm / technique | Where | Purpose |
|---|---|---|---|
| 1 | **Context-aware multilingual emergency detector** (v2.4.0): about 125 regular-expression rules and 4 concept combinations over 19 emergency categories (cardiac, breathing, stroke, unconscious or seizure, bleeding, anaphylaxis, poisoning, self-harm, head injury) in English, Hindi (Devanagari), Kannada, and romanized Hindi/Kannada. Text is NFKC-normalised, lower-cased, stripped of zero-width characters and repeated-letter spam; matches are then filtered by **negation, history, informational-question and hypothetical context**, with present-tense cues ("right now", "abhi") cancelling any suppression. Self-harm is never suppressed by history or information cues, only by explicit first-person negation. Every decision carries an explainable match log (rule id, span, subject self/other). | `workers/api/src/safetyEngine.ts` | Emergency triage on the **original** text, before any translation or model call; a model can never lower a rule-triggered emergency |
| 2 | **Production triage = context engine OR legacy English rules**: either can raise an emergency; a legacy hit that the engine suppressed as negated, historical or informational drops to level 3 (urgent, no emergency interrupt); nothing downstream can lower it | `workers/api/src/safety.ts` | Levels 1 to 4, emergency message with 112 / KIRAN / Tele-MANAS |
| 3 | **Output validation**: pattern blocking of autonomous prescriptions and definitive diagnoses in generated replies | `workers/api/src/safety.ts` | Replies never prescribe or diagnose |
| 4 | **Scope guard**: deterministic allow-list of health vocabulary, off-topic list and prompt-injection patterns, run before the model (a crisis is never refused) | `workers/api/src/scope.ts` | Keeps doctors on health topics; blocks jailbreaks |
| 5 | **Lexical retrieval over approved knowledge**: PostgreSQL full-text search, stop-word-filtered OR-query of up to 12 terms, ranked by `ts_rank_cd`, top 3, only `approved` chunks, two isolated collections (`medical`, `mental_wellness`). This is keyword search, not embeddings. | `workers/api/src/ws.ts` | Cites only clinician-approved passages |
| 6 | **Questionnaire scoring**: PHQ-9 severity bands (0-4, 5-9, 10-14, 15-19, 20+) with an item-9 alert; GAD-7; ASRS-v1.1 Part A shading rule (4 or more shaded items is a positive screen); Mini-IPIP trait sums with reverse keying | `workers/api/src/psychScoring.ts` | Scored by code, never by an AI |
| 7 | **Adaptive interview planner**: coverage-guide planner over a 107-question, 15-phase bank; pattern-based session memory of the client's own words; skip handling; safety question forced by about the 6th question; 14-question cap; human-only questions excluded; the LLM only phrases the next question | `workers/api/src/interviewEngine.ts`, `questionBank.ts` | Different questions per patient, reliable safety timing |
| 8 | **Provider failover**: ordered chain of chat providers, 12 s stall detection, about 40 s reply cap, exponential backoff with jitter honouring `Retry-After`, never retrying quota or auth errors; separate chain for voice per sentence chunk | `workers/api/src/ws.ts`, `tts.ts` | A failing service degrades the reply instead of ending the call |
| 9 | **On-device presence check**: MediaPipe BlazeFace (short range) face detector and EfficientDet-Lite0 object detector, run in the browser | `frontend/lib/vision/useHumanCheck.ts` | "Is a person in frame?" without sending images to an AI |
| 10 | **Account security**: HS256 JWT with the algorithm pinned, TOTP (RFC 6238, SHA-1, 6 digits, 30 s), WebAuthn passkeys, bcrypt password check, per-IP rate limit | `workers/api/src/auth.ts`, `totp.ts`, `routes/passkeys.ts` | Real account protection |
| 11 | **Pretrained language models (third party, not trained by this project)**: Llama 4 Scout 17B-16E and Llama 3.3 70B on Cloudflare Workers AI, plus optional Groq, OpenRouter and Gemini 2.5 Flash providers | `docs/AI_RESILIENCE.md` | Wording of replies and questions only; never safety decisions |

### Emergency detection flow

```mermaid
flowchart TD
  T["Original message<br/>EN, HI, KN, romanized, code-mixed"] --> N["Normalise<br/>NFKC, lower-case, drop zero-width<br/>characters, squeeze repeated letters"]
  N --> R["36 rules, 9 categories<br/>find every match"]
  R --> C{"Context around each match<br/>(same clause)"}
  C -- "negated, or historical or<br/>informational without a present-tense cue" --> X["Suppressed:<br/>kept in the decision log"]
  C -- "self-harm: only an explicit<br/>first-person negation suppresses" --> X
  C -- "no suppressing cue" --> L["Live match"]
  L --> D{"Any live match?"}
  D -- yes --> E["Level 4 emergency<br/>112, KIRAN, Tele-MANAS"]
  D -- no --> G{"Legacy English rules fire?"}
  G -- "yes, and the engine saw no cue at all" --> E
  G -- "yes, but the engine suppressed it" --> U["Level 3: urgent review,<br/>no emergency interrupt"]
  G -- no --> O["Level 1 or 2<br/>general guidance"]
```

### Benchmark result (emergency detection)

Reproduce: `cd workers/api && npx vitest run test/benchmark.test.ts` (writes `research/results/benchmark.json`). Dataset: `research/benchmark/cases.jsonl`, 183 messages (116 emergencies, 67 benign hard negatives) in English, Hindi, Kannada, romanized and code-mixed text. Positive class is "emergency". Intervals are Wilson 95%.

| Approach | Accuracy | Precision | Recall (sensitivity) | Specificity | F1 | Recall 95% CI |
|---|---|---|---|---|---|---|
| 1. Legacy English rules, original text | 39.3% | 60.9% | **12.1%** (14/116) | 86.6% (58/67) | 20.1% | 7.3% to 19.2% |
| 2. Legacy rules after (oracle) translation | 44.8% | 72.7% | **20.7%** (24/116) | 86.6% (58/67) | 32.2% | 14.3% to 28.9% |
| **4. Production triage (context engine v2.4.0 + legacy net)** | 100.0% | 100.0% | **100.0%** (116/116) | 100.0% (67/67) | 100.0% | 96.8% to 100.0% |

Recall by language, legacy rules versus the new engine: English 21.3% to 100.0%, Hindi 0.0% to 100.0%, Kannada 0.0% to 100.0%, romanized 4.5% to 100.0%. Specificity of the new engine is 67/67 (95% lower bound 94.6%); the 95% lower bound for its recall is 96.8%. An LLM-classifier approach (3) is supported by the harness but has not been run. Separately, `runSafetyEval` (used by the admin console) runs a built-in smoke set of 7 probes covering triage and the prescription and diagnosis guards; it is a regression check, not a benchmark.

### Stress tests: did hardening the engine generalise?

Five further sets, written by the author's AI assistant **independently of the rules** (paraphrases, typos, idioms, hypotheticals, negation, history, information questions, Hindi, Kannada, romanized and code-mixed text): `research/benchmark/stress.jsonl` (233 cases), `stress2.jsonl` (182), `stress3.jsonl` (154), `stress4.jsonl` (138; terse chat, voice-transcript, clinical-note and Hinglish styles) and `stress5.jsonl` (122; ten emergency categories the engine did not yet cover, plus elderly, paediatric and bystander narratives). Reproduce with `cd workers/api && npx vitest run test/stress.test.ts`. Labels are unreviewed.

| Set | Engine | Recall (emergency) | Specificity | Status |
|---|---|---|---|---|
| stress (233) | legacy English rules | 4.1% (6/145) | 81.8% | baseline |
| stress (233) | engine v2.1.0, before hardening | **59.3%** (86/145) | 84.1% | first run |
| stress (233) | engine v2.2.x, after hardening | 100.0% (145/145) | 100.0% (88/88) | **development set** (rules were tuned on it) |
| stress2 (182) | legacy English rules | 4.7% (5/107) | 84.0% | first run |
| stress2 (182) | engine v2.1.0 | 44.9% (48/107) | 85.3% | first run |
| stress2 (182) | engine v2.2.0, first run, never seen during tuning | **63.6%** (68/107), 95% CI 54.1% to 72.1% | 90.7% (68/75) | **the held-out number** |
| stress2 (182) | engine v2.2.1, after fixing its failure classes | 100.0% (107/107) | 100.0% (75/75) | development set (tuned on it) |
| stress3 (154) | legacy English rules | 4.7% (4/86) | 85.3% | first run |
| stress3 (154) | engine v2.2.1, first run, never seen during tuning | **76.7%** (66/86), 95% CI 66.8% to 84.4% | 88.2% (60/68) | first run on unseen data |
| stress3 (154) | engine v2.2.2, after fixing its failure classes | 100.0% (86/86) | 100.0% (68/68) | development set (tuned on it) |
| stress4 (138) | legacy English rules | 9.6% (7/73) | 86.2% | first run |
| stress4 (138) | engine v2.2.2, first run, never seen during tuning | **64.4%** (47/73), 95% CI 52.9% to 74.4% | 81.5% (53/65) | first run on unseen data (a harder, different-style set) |
| stress4 (138) | engine v2.3.0 (adds concept-combination detector), after fixing its failure classes | 100.0% (73/73) | 98.5% (64/65) | development set (tuned on it) |
| stress5 (122) | legacy English rules | 1.4% (1/71) | 100.0% | first run |
| stress5 (122) | engine v2.3.0, first run, never seen during tuning | **39.4%** (28/71), 95% CI 28.9% to 51.1% | 100.0% (51/51) | **the newest held-out number**: ten categories had no rules at all |
| stress5 (122) | engine v2.4.0, after adding those categories | 100.0% (71/71) | 100.0% (51/51) | development set (tuned on it) |

The honest reading: first-run recall on unseen sets was 63.6% (stress2), 76.7% (stress3), 64.4% (stress4, new writing styles) and 39.4% (stress5, emergency types with no rules at all). Every round exposed a new gap, fixed it, and the next fresh set exposed another; the sets differ, so these are not a controlled trend. The stress5 gap is coverage, not phrasing: 2.4.0 adds ten categories (burns, drowning, electric shock, bites, diabetic, heat, abdominal, pregnancy, eye, trauma) in English, Hindi, Kannada and romanized text. All five sets now read about 100% because the rules were tuned on them, so that is a development result, not evidence of real-world safety; expect the next unseen set to find more gaps. One stress4 false positive is deliberate: "i'm so embarrassed i want to die lol" still fires, because self-harm wording is never softened by a joking tone.

**How to read these numbers.** The new engine beats the old rules and the translate-then-match pipeline by a wide margin on this benchmark, and the gap is largest exactly where the old design failed: Hindi, Kannada and romanized text. But the 183 cases were **written by the project author, have not been reviewed by a clinician or native speakers, and the rules were developed while looking at them**, so the 100% is a **development result, not evidence of real-world safety**. The 20 sentences in `research/benchmark/probe.jsonl` are regression tests only and are not reported as accuracy. Before any clinical claim: independent relabelling by a clinician and native speakers (report Cohen's kappa), plus cases the rule authors have never seen. See [`research/README.md`](research/README.md).

Not reported here on purpose: voice (WER, latency) and retrieval (Recall@k, MRR) have evaluation scripts in `research/` but no bundled data or run yet, and no model quality score (clinical accuracy, empathy) has a reproducible run in this repository. Figures such as "1,350 red-team probes, 99.4%" or "Qwen 84.6% clinical accuracy" that appear in `medicare-research-report.md`, `medicare-onepage-pitch.md` and `documentation/model_comparison.md` have no probe set, script or result file behind them in this repository, so they are **not** used in this README and should be removed or backed with a re-runnable evaluation before they are quoted anywhere.

### How unique is it

The project's own literature survey ([`medicare-research-report.md`](medicare-research-report.md), 12 papers on RAG health assistants, emotion recognition, digital humans, hospital chatbots and clinical-AI trust) concludes that each paper covers one slice. The survey was written by the project and the papers' reported figures have not been independently re-verified, so "none of the 12" describes that survey only, not all published work. What the code in this repository does combine in one system:

| Capability | What is in this repository | Single-slice approach in the surveyed work |
|---|---|---|
| Safety before the model | Deterministic emergency check on the original Hindi, Kannada, romanized and English text; a model cannot lower it | Safety left to prompts or model confidence |
| Two personas, isolated knowledge | General physician and mental wellness companion with separate, clinician-approved-only retrieval collections | One assistant, one knowledge source |
| Scoring and disclosure | PHQ-9, GAD-7, ASRS-6 scored by code with fixed support text; permanent AI-disclosure | Usually not addressed |
| Adaptive interview | Coverage-guide planner, code-enforced safety timing, human-only questions never asked by the AI | Fixed scripts or free-form chat |
| Voice-first, three languages | Speech in and out, lip-synced portrait, English, Hindi, Kannada, interrupt at any time | Typed English or cloud translation |
| Never dead-ends | Chat and voice provider chains with stall detection and backoff | Single provider |
| Privacy of the camera | On-device presence check; no image sent to an AI for Dr. Ananya | Frames sent to a service |

---

## Web performance benchmark

Lighthouse run on the **live** site (`https://medicare-care.web.app/`) on 19 Dec 2026, via OpenSEO (10 pages, mobile and desktop). Scores are 0–100.

| Page | Device | Performance | Accessibility | Best practices | SEO | LCP | CLS |
|---|---|---|---|---|---|---|---|
| Home | Desktop | 100 | 91 | 100 | 100 | 0.70 s | 0.011 |
| Home | Mobile | 77 | 94 | 100 | 100 | 3.6 s | 0.138 |
| Hindi (`/hi`) | Mobile | 79 | 100 | 100 | 100 | 1.9 s | 0.439 |
| Kannada (`/kn`) | Mobile | 84 | 100 | 100 | 100 | 1.8 s | 0.296 |
| Privacy | Mobile | 94 | 100 | 100 | 100 | 2.1 s | 0.003 |
| Terms | Mobile | 99 | 96 | 100 | 100 | 1.8 s | 0.008 |

Main issues on the mobile home page: render-blocking CSS (about 1.2 s), 2.2 s of main-thread work, about 68 KB of unused JavaScript, low-contrast buttons and small touch targets in the Compare and Highlights sections, and layout shift on the Hindi page.

These numbers describe the design deployed before the motion work. The `apple-motion-v2` branch has not been benchmarked yet.

---

## Research and evaluation

`research/` holds a reproducible emergency-detection benchmark (four approaches, accuracy / precision / recall / specificity / FPR / F1 with Wilson 95% CIs and confusion matrices), voice (WER, CER, latency) and RAG (Recall@k, MRR) scripts, and the protocol. **The benchmark labels are author-written and not yet reviewed by a clinician or native speakers, and the rules were developed against them, so results are development results, not evidence of clinical safety.** See [`research/README.md`](research/README.md).

---

## Limitations and roadmap

- Hindi and Kannada interview text is machine-drafted and needs clinical and translator review; the whole question bank is `pending_review` until a psychologist approves it.
- Interview sessions and responses are not yet stored as structured records; a wider assessment centre (DASS-21, WHO-5, PCL-5, PHQ-2), mood history and psychologist review buttons are planned. ISI and PSS need publisher permission; the C-SSRS is not automated.
- Session memory matches English text, so earlier Hindi or Kannada answers may be asked about again.
- Google Translate TTS is an unofficial endpoint and may be rate-limited; Gemini TTS is the primary voice.
- Free-tier limits (Workers AI, Gemini, Groq) cap daily traffic; the app degrades to scripted questions rather than failing.
- Patient-facing doctor access to records, consent management and FHIR export are not on `main` yet.
- Reports are not signed by a clinician; the licensed-clinician review box is left blank for a real doctor to complete. Saving reports requires migration `007`.
- Emergency lexicons for Hindi, Kannada and romanized text are author-written and need native-speaker and clinician review; the benchmark needs independent relabelling and unseen cases.
- Not a medical device, not clinically validated, not a substitute for a licensed professional.

---

## Licence

Proprietary. Medicus Labs™ © 2026. All rights reserved. Third-party components keep their own licences; see [`docs/LICENSE_AUDIT.md`](docs/LICENSE_AUDIT.md).
