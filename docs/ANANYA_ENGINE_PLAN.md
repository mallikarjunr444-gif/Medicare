# Dr. Ananya: Advanced Interview and Assessment Engine, audit and plan

Status as of 2026-11-29. Dr. Ananya is an AI mental wellness assistant, not a licensed psychologist. Nothing here diagnoses, prescribes or replaces a clinician.

## 1. Repository audit (what already exists)

| Area | Where | State |
|---|---|---|
| Live chat and voice | `workers/api/src/ws.ts`, `tts.ts` | Cloudflare Worker, WebSocket. Providers: main (`AI_API_KEY`), backup (`AI_FALLBACK_API_KEY`), emergency Gemini (`GEMINI_API_KEY`), Workers AI, then a scripted question. Voice: Gemini, keyless Google, MeloTTS (English), then device voice |
| Interview | `therapist.ts` | Doctor opens the session, reflects then asks one question, tracks covered topics, skip allowed, planned wrap-up. 8 topics, en/hi/kn |
| Safety | `safety.ts`, `therapist.ts`, `ws.ts` | Rule-based emergency triage before any model call. A "yes" to the direct safety question escalates (112, KIRAN 1800-599-0019). No model decides risk |
| Scope boundary | `scope.ts` | Off-topic and prompt-injection refused before the model |
| Questionnaires | `psychScoring.ts`, `routes/psychology.ts` | GAD-7, PHQ-9, ASRS-6. Scored on the server, immutable, audited. PHQ-9 item 9 raises an alert. Psychologist assigns them |
| Psychologist workspace | `routes/psychClinical.ts`, `psychSchema.ts` | Dashboard, notes, interview, observers, tasks, licensed-test entry, report with approval |
| Session report | `frontend/lib/psychReport.ts` | Psychologist-style report built from the client's own words, no model |
| Database | Neon Postgres over HTTP (`db.ts`), migrations `001`-`004` | **Not Supabase.** Row-level security is not used; access control is enforced in Worker routes |
| Auth | Firebase plus JWT cookie, MFA | Psychologist role by `PSYCHOLOGIST_EMAILS` or `users.is_psychologist` |

## 2. Source verification (what I could and could not confirm)

| Source in the spec | Finding | Decision |
|---|---|---|
| "Psychiatric Intake Benchmark, 655 questions", `github.com/PALS-research/psychiatric-intake-benchmark` | **That repository does not exist at that URL.** A matching paper exists (arXiv 2604.22067: 655 clinician-authored intake questions, 10 target fields, 300 simulated sessions). I found no code, data link or licence | Cannot import. Ask the authors for the data and its licence. Used as a design reference only (sequential question selection) |
| `mental-health-datasets/mental-health-datasets` | **Does not exist at that URL.** The real project is `kharrigian/mental-health-datasets`, a catalogue of mostly social-media datasets, many with restricted access | Reference only. No patient data imported |
| MAD-SZAD, CBAT (spec gave only `github.com/`) | No usable URL, not verified | Not used until you send exact links |
| CDC Q-Bank, OpenNeuro | Public sites, not yet reviewed | Reference only. Surveys and research recordings are not a clinical question source |
| psytools (`urtuba/psytools`) | Cloned and checked. MIT code. 32 instruments including PHQ-9, PHQ-8, PHQ-4, GAD-7, DASS-21, WHO-5, ASRS, PCL-5. Languages: English, Turkish, German, Chinese, Spanish. **No Kannada or Hindi.** **No ISI, PSS, PHQ-2 or C-SSRS** | Keep as the scoring cross-check. Per-instrument text licences are separate |

## 3. Instruments and licensing (to verify before any patient use)

These notes come from general knowledge and the module's own earlier review; I have not re-verified each official page.

| Instrument | In psytools | Licensing note | Plan |
|---|---|---|---|
| PHQ-9, PHQ-2, GAD-7 | PHQ-9, GAD-7 | Free to reproduce per phqscreeners.com | Already live (PHQ-9, GAD-7). PHQ-2 is the first two PHQ-9 items: add |
| DASS-21 | Yes | Published by UNSW; check terms and translations | Phase 4 |
| WHO-5 | Yes | Free; check translation terms | Phase 4 |
| PCL-5 | Yes | US VA National Center for PTSD | Phase 4 |
| ASRS | Yes (6-item live) | Free with mandatory attribution and no modification | Live |
| ISI | No | Copyrighted by its author; permission needed | Blocked until permission |
| PSS | No | Copyrighted; commercial use needs permission | Blocked until permission |
| C-SSRS | No | Official clinician-administered tool with training | **Not automated.** Safety stays rule-based escalation to humans; no improvised risk score |

**Translations are a clinical risk.** Official validated Hindi and Kannada versions must be sourced per instrument. A machine translation is not a validated questionnaire.

## 4. Requirements that conflict with the current stack

- **Supabase and row-level security:** the app uses Neon over HTTP with one database role. RLS would need a per-request role design. Plan: keep authorization in the Worker (as the psychology module already does) and add tests for patient and psychologist access. Say if you want to move to Supabase; that is a separate project.
- **"Encryption for sensitive information":** needs a key-management decision (there is an HKDF helper for MFA secrets in `crypto.ts`).
- **"Remember conversation across sessions":** needs explicit consent text and a retention policy before storing anything.

## 5. Phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Question bank, schema, validation | **Done**: `questionBank.ts`, migration `004`, 21 categories, 100+ original questions over 15 phases with en/hi/kn, all `pending_review` |
| 2 | Adaptive interview driven by the bank | **Done** for Dr. Ananya: `interviewEngine.ts` (bank as coverage guide with per-patient framing, answer-driven follow-up topics, memory, skip, safety timing, next-question preparation, phase progress, presence check-in). See `ARCHITECTURE.md` |
| 3 | PHQ-9, GAD-7 | Live in the psychologist workflow. Next: PHQ-2 and patient-facing flow after consent |
| 4 | DASS-21, WHO-5, PCL-5 (ISI, PSS blocked) | Not started |
| 5 | Safety escalation | Rule-based escalation live. Next: persist a `safety_escalation_events` record and alert the assigned psychologist |
| 6 | Patient history and wellness dashboard | Not started (mood and sleep history, charts) |
| 7 | Psychologist review dashboard | Workspace exists; needs AI-session review (mark reviewed, follow-up request) |
| 8 | Testing, security, deployment | 191 worker tests; add access-control tests per new table |

## 6. Decisions needed

1. Who is the clinical reviewer who will approve question wording (and Hindi/Kannada versions)?
2. Send exact links for MAD-SZAD and CBAT, or drop them.
3. Contact the 655-question paper's authors, or write the bank only from original questions reviewed by your psychologists?
4. Stay on Neon with Worker-enforced access (recommended), or move to Supabase?
5. Consent and retention text for storing interview summaries and mood history (needs legal review).

## 7. Dependencies and sources

| Item | Licence | Used for |
|---|---|---|
| psytools | MIT (code); per-instrument text licences | Scoring cross-check |
| jsPsych | MIT | Cognitive tasks (existing) |
| Question bank wording | MediCare original | Conversational questions, pending clinician review |
| arXiv 2604.22067 | Paper only | Design reference |
| kharrigian/mental-health-datasets | See repository | Reference only |
