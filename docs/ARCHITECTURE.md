# Dr. Ananya interview architecture

Dr. Ananya is an AI mental wellness assistant, not a licensed psychologist. She does not diagnose, prescribe, score or decide that anyone is safe.

## Flow of one turn (`workers/api/src/ws.ts`)
1. Client text or speech arrives over WebSocket (speech goes through STT first).
2. **Emergency triage** (`safety.ts`, rules) and **safety-answer check** (`therapist.ts`, rules): a crisis gets a scripted, localized reply with 112 and KIRAN 1800-599-0019. No model is involved.
3. **Scope guard** (`scope.ts`): non-health topics and prompt injection are refused.
4. **Interview engine** (`interviewEngine.ts`): treats the bank as a coverage guide. It tracks what the patient already said and which topics remain, orders them by what this patient raised, and offers up to three optional bank questions. The safety check, human-only exclusion, skip handling and length cap stay in code.
5. The model frames ONE question from the patient's own words (reflect in one sentence, ask one question), using a bank question only if it genuinely fits. Provider chain: main, backup, Gemini emergency, Workers AI, then the scripted question itself.
6. Reply is spoken (TTS chain) and sent with an `interview` progress message (phase x of 15).

## Question bank (`questionBank.ts`, migration `004`)
- 100+ original questions, 15 phases, 21 categories. Fields: id, phase, topic, text, hi/kn translations, purpose, type, follow-up rules, optional/required, skip rule, priority, safety class, source, licence, review status.
- Every question starts `pending_review`; Hindi and Kannada are `machine_draft`. A clinician must approve wording before a hardened deployment serves it (`servableQuestions`).
- Questions with `ai_may_ask = false` (self-harm plan, means nearby) are reserved for a human psychologist.

## Selection rules
1. Answer-driven follow-up (e.g. lonely, then when, then what goes through your mind).
2. Safety question P12-01 asked once, by about question 6 at the latest.
3. Core questions by phase and priority. Anything the client already said (session memory) is not asked again.
4. Goals and closing: summary, "anything I missed?", offer of human review.
- "Skip" or "I'd rather not" is honoured: not repeated, no follow-up.
- Maximum about 16 questions.

## Session memory
`extractMemory` stores the client's own sentences by topic. Nothing is inferred by the AI. Limitation: memory matches English text; Hindi and Kannada replies are matched only after the worker translates the latest message, so earlier non-English answers may be asked about again (the safe direction).

## Not built yet
Persisted interview sessions and responses, assessment center, mood history, safety event table and psychologist review buttons. See `ANANYA_ENGINE_PLAN.md`.
