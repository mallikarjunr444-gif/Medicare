# Vision Module — Clinical Restriction

## Status

The MediCare vision module (`frontend/lib/vision/useVisionTracking.ts`) is **not a clinical tool**.
It is permitted to be used only for the purposes described below.

---

## Permitted uses

| Use | Permitted |
|-----|-----------|
| Detecting face presence (is the user still at the screen?) | ✓ |
| Measuring gross postural signals (upright vs. leaning) for WellnessSession UI | ✓ |
| Displaying engagement prompts ("Still there?") | ✓ |
| Session summary statistics (average attention, posture breaks) for the user themselves | ✓ |

---

## Prohibited uses — clinical restriction

The following uses are **permanently prohibited** regardless of any future technical capability:

| Prohibited use | Reason |
|---------------|--------|
| Inferring depression, anxiety, or any psychiatric diagnosis from blendshapes | No validated clinical evidence; constitutes an unsupported medical claim |
| Using facial expression scores to trigger triage=4 or any safety escalation | Backend safety engine (`workers/api/src/safety.ts`) is the sole crisis authority |
| Sharing blendshape/expression data with a human psychologist as clinical observations | Not clinically validated; could mislead clinical judgment |
| Claiming that facial video analysis detects suicidal ideation | No peer-reviewed evidence supports passive webcam-based suicide detection at this accuracy level |
| Using vision data to personalize AI responses in a mental health context | Reinforces unvalidated inference pathway |

---

## Rationale

Passive facial video analysis — including action units, blendshapes, and head pose —
does not meet the evidentiary standard required for clinical psychiatric assessment.

Published literature on automated affect recognition reports high false-positive rates
in real-world conditions and lacks validation on Indian-language populations.
Using such signals in a crisis pathway could suppress or delay a genuine emergency
response, or trigger unnecessary escalations.

The IEEE research paper for MediCare must not claim that the vision module
contributes to crisis detection or mental health diagnosis.

---

## References for future research

If a future research direction involves validated affect-aware mental health tools,
the following external resources should be consulted first:

- *Between Help and Harm* (2026) — evaluation of LLMs in mental health crisis handling.
- *MentalChat16K* (2025) — conversational mental health benchmark.
- NICE guidelines on digital mental health tools (UK).
- NIMHANS guidelines on digital mental health (India).

---

## Enforcement

This restriction is codified in:
- `frontend/lib/vision/useVisionTracking.ts` — JSDoc header
- `research/benchmark/vision/CLINICAL_RESTRICTION.md` — this file
- `workers/api/src/safety.ts` — sole crisis detection authority

Any pull request that adds a data flow from vision signals to `is_emergency`, `triage`,
or any safety-related variable must be blocked and this document cited in the review.
