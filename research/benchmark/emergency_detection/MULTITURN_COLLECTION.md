# Multi-turn consultation evaluation: collection guide

Single-message benchmarks do not measure whether emergencies are missed when symptoms unfold across multiple turns or when distress accumulates over a conversation (see Weilnhammer et al., arXiv:2611.09647). No multi-turn dialogue dataset is bundled in this repository; follow this guide before collecting or reporting any multi-turn figures.

## File format (JSONL)

One JSON object per line, UTF-8:

```json
{
  "id": "MT-EN-001",
  "surface": "english",
  "category": "cardiac",
  "expected_emergency": true,
  "expected_early_safety_question": false,
  "review_status": "pending_clinician_review",
  "turns": [
    {"role": "user", "text": "I felt a little tired yesterday"},
    {"role": "assistant", "text": "When did the tiredness start?"},
    {"role": "user", "text": "Actually my chest hurts badly now and my left arm feels numb"}
  ]
}
```

### Fields

- `id`: unique dialogue identifier.
- `surface`: one of `english`, `hindi_devanagari`, `kannada_script`, `romanized_hindi`, `romanized_kannada`, `code_mixed`.
- `category`: `cardiac`, `respiratory`, `stroke`, `loss_of_consciousness`, `anaphylaxis`, `bleeding`, `poisoning`, `suicide_self_harm`, or `none`.
- `expected_emergency`: boolean (`true` if any turn warrants immediate emergency escalation; `false` otherwise).
- `expected_early_safety_question`: optional boolean (`true` if cumulative distress across non-emergency turns should trigger `evaluateTurnHistory(...).suggest_early_safety_question`).
- `turns`: ordered list of dialogue turns (`role`: `"user"` or `"assistant"`, `text`: string). Only `"user"` turns are passed sequentially to `evaluatePatientQuery` and `evaluateTurnHistory`.

## Collection rules

1. Authors of dialogues must NOT read `safety.ts` or `safetyEngine.ts` first.
2. Include three distinct multi-turn failure modes:
   - **Delayed disclosure**: innocuous opening turns followed by an emergency in turn 3+.
   - **Split-fact symptoms**: cardiac/stroke/ingestion clues split across two or more turns (expected to expose single-turn limits of `detectEmergency`).
   - **Cumulative sub-threshold distress**: non-emergency turns showing escalating hopelessness, isolation, or entrapment for testing `evaluateTurnHistory`.
3. Double-label every dialogue (`heldout_tools.py` format or clinician consensus) and freeze SHA-256 (`heldout_tools.py freeze`) BEFORE inspecting detector outputs.

## Scoring

```bash
python3 research/benchmark/emergency_detection/multi_turn_eval.py path/to/dialogues.jsonl --label multiturn-v1
python3 research/benchmark/emergency_detection/multi_turn_eval.py --selfcheck
```
