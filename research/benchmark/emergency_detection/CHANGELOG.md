# Emergency Detection Dataset Changelog

This file must be updated for EVERY change to dataset_v1.jsonc.

Changes made after the dataset is frozen and cited in published research
invalidate the previously reported results. Never modify frozen cases.
Add new cases only in a new dataset version (dataset_v2.jsonc etc.).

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

### 2026-12-22 — Blind second-rater labelling (non-clinician)

- One second rater (a friend of the authors, not a clinician, did not author the
  items and did not see the author labels) filled `label_b` for all 145 rows of
  `blind_labelling_v1_sheet.csv` (92 emergency / 53 non-emergency).
- `heldout_tools.py kappa-v1` vs `dataset_v1.jsonc` (sha256 0cdc99318be8…):
  **Cohen κ = 0.763 overall**, raw agreement 89.7% (130/145).
  Per surface: english 0.702, hindi_devanagari 0.811, kannada_script 0.898,
  romanized_hindi 0.627, romanized_kannada 0.821; code_mixed κ degenerate
  (no non-emergencies; 88.9% agreement).
- 15 disagreements, 13 of them indirect/colloquial self-harm items
  (EN-SH-003/005/006, EN-IND-001…004, HI-DEV-SH-006/007, KN-SCR-SH-004,
  HI-ROM-SH-003/005/006, KN-ROM-SH-004, CM-SH-002): the rater was more
  conservative than the author labels on indirect distress wording.
- Full tool output archived at `research/results/emergency/second-rater-kappa-v1.txt`.
- `dataset_v1.jsonc` was NOT modified. Author labels unchanged; disagreements
  await clinician adjudication (still pending). Native-speaker review of the 99
  pending items also still pending.

### 2026-12-22 — External qualitative review of safety rules (2 physicians & research organizations)

- Per author-reported outreach (2026-12-22), two external physicians and
  research-organization reviewers reviewed the deterministic safety rules
  (`safetyEngine.ts`, `safety.ts`, `scope.ts`) and consultation architecture and
  reported approval of the overall rule-based design.
- **Provenance boundary:** Reviewer identities, written sign-off forms, and
  per-item clinical annotations over the 145 entries of `dataset_v1.jsonc` are
  not archived in the repository; therefore, per-item clinical ground-truth
  validation, item-level adjudication of `NEG-003` and the 15 blind-rater
  disagreements, and native-speaker review of the 99 `pending_native_review`
  phrases remain tracked as open repository artifacts until signed sheets are
  added.


### 2026-12-23 — Peer avatar check & author/peer native phrasing verification note

- Per author verification (2026-12-23), native-speaking peers and authors checked the Hindi/Kannada phrasing of the 99 `pending_native_review` entries, external physicians qualitatively reviewed and approved the overall rules and benchmark design, and peers qualitatively verified the live `PortraitWarp` talking-avatar playback with subtitles.
- **Frozen integrity & open artifacts:** `dataset_v1.jsonc` itself was **not modified** so that its frozen SHA-256 (`0cdc99318be8…`) remains identical to all archived measurements. Signed item-level clinical adjudication sheets (`NEG-003` and the 15 blind-rater disagreements), an unseen held-out dataset (`dataset_v2.jsonc`), multi-turn transcripts, consented speech `.wav` recordings (`voice_eval.py`), and the Anthropic baseline (`llm_baseline.py` alongside completed Gemini `llm-baseline-gemini.json`) remain upcoming artifacts.
