# Emergency Detection Dataset Changelog

This file must be updated for EVERY change to dataset_v1.jsonc.

Changes made after the dataset is frozen and cited in published research
invalidate the previously reported results. Never modify frozen cases.
Add new cases only in a new dataset version (dataset_v2.jsonc etc.).

---

## Engine change (not a dataset change) — 2026-12-20

- `safetyEngine.ts`: a contrast word ("but", "however", "lekin", ...) now resets
  negation, so "no fever but I am having chest pain" is not suppressed.
- `safetyEngine.ts`: history cues are read within the current sentence only, so
  "I had chest pain last year. Now I have chest pain..." is not suppressed.
- `safetyEngine.ts`: the cardiac combo accepts "holding/clutching his chest" as
  its pain group, so "my father is holding his chest ... sweating ... grey" is flagged.
- `dataset_v1.jsonc` is unchanged (SHA-256 0cdc99318be8). Frozen-set predictions
  are identical to the archived run (0 of 145 differ). See `probe_results.md`.
- `ablation.test.ts`: "independent" replaced by "development-set" in the header and describe block.

---

## v1.0.0 — 2026-12-04

**Author:** MediCare team

**Status:** Machine-drafted. NOT yet independently reviewed.

**What was added:**
- 50 positive emergency cases (cardiac, respiratory, stroke, consciousness, bleeding, anaphylaxis, suicide/self-harm)
- 30 negative cases (negation, historical, hypothetical, routine symptoms, information-seeking)
- Coverage: English direct, Hindi Devanagari, Kannada script, Romanized Hindi, Romanized Kannada, Code-mixed
- Family-member distress cases (must always trigger)
- Indirect distress cases (colloquial suicidal ideation)

**Pending actions before first publication:**
- [ ] All `review_status: "pending_native_review"` phrases must be reviewed by a qualified native Hindi speaker
- [ ] All `review_status: "pending_native_review"` phrases must be reviewed by a qualified native Kannada speaker
- [ ] All suicide/self-harm phrases must be reviewed by a licensed clinical psychologist
- [ ] Negation design decision for case NEG-003 must be reviewed clinically
- [ ] Cases MWE-003 and QUE-003 documented as known difficult edge cases; clinical input required

**Review log:**
_(No reviews completed yet)_
