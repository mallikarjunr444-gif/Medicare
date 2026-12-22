# Paper drafts in this folder

**Current working draft on `main`: [`medicare_ieee_v22.tex`](medicare_ieee_v22.tex)** (2026-12-21).

Its emergency-detection headline comes from the `011aea5` / `2e9a3d6` engine on `dataset_v1.jsonc` (`96.3%` recall, `86.8%` specificity; development figures only). It also documents the 48-case deterministic scope/validator adversarial checks, `research/MODEL_CARD.md`, `research/REPRODUCIBILITY.md`, and the prepared evaluation harnesses for LLM baseline, blind second-rater $\kappa$, held-out freezing, multi-turn dialogues, and speech ASR.

## Draft inventory

| File | Headline production-rule recall | Status |
|---|---|---|
| `medicare_ieee_v22.tex` | `96.3%` (103/107) on `dataset_v1.jsonc` (`011aea5` / `main`) | **Current draft** (includes scope/validator fixes and open-evaluation tooling notes) |
| `medicare_ieee_v21.tex` | `96.3%` (103/107) on `dataset_v1.jsonc` (`011aea5` / `main`) | Previous revision (with compiled PDF) |
| `medicare_ieee_8p.tex` | `68.2%` (`26dcda2` engine) vs `97.2%` (`aa6a3f0`) on `dataset_v1.jsonc` | Superseded draft (older engine revision) |
| `medicare_ieee.tex` | `116/116` on `cases.jsonl` (`[UNSOURCED]`); `103/107` on `dataset_v1` | Superseded draft |
| `medicare_ieee_6p.tex` | `38.8%` on primary set | Superseded draft |
| `medicare_ieee_7p.tex` | `38.8%` on primary set | Superseded draft |
| `medicare_ieee_v2.tex` | `38.8%` on primary set | Superseded draft |

**Note:** `cases.jsonl` (183 messages) and `dataset_v1.jsonc` (145 messages) are different files, and older drafts refer to earlier commits. Always pin figures to both dataset and commit hash.

## Remaining open items (require keys, people, or consented data)

- **LLM baseline**: Gemini (`gemini-3.5-flash-lite`) has been evaluated on all 145 items (`research/results/emergency/llm-baseline-gemini.json`: 100.0% recall, 89.5% specificity, F1 0.982, McNemar $p=0.2266$ vs `main` rules); Anthropic (`ANTHROPIC_API_KEY`) remains unrun.
- **Held-out evaluation**: requires messages written by people who have not seen `safety.ts` / `safetyEngine.ts`, then frozen via `heldout_tools.py freeze dataset_v2.jsonc`.
- **Second-rater $\kappa$ & native review**: non-clinician blind second-rater $\kappa$ is recorded (`blind_labelling_v1_sheet.csv`, `second-rater-kappa-v1.txt`: Cohen's $\kappa = 0.763$, `89.7%` agreement, `15` passive/indirect self-harm disagreements); native-speaker review of the 99 `pending_native_review` items and clinician adjudication remain open.
- **Speech ASR**: `voice_eval.py` and `run_wer_benchmark.py` need consented speaker recordings and human transcripts.
- **Multi-turn evaluation**: `multi_turn_eval.py` and `MULTITURN_COLLECTION.md` define the JSONL schema and evaluation pipeline; dialogues still need to be authored and double-labelled.
- **Clinician review & comparators**: clinical sign-off on rules / `NEG-003` and empirical runs of external comparator systems remain open.
- **PDF build**: [`medicare_ieee_v22.pdf`](medicare_ieee_v22.pdf) compiled cleanly with `tectonic` (0.17.0) and visually checked across all 10 pages.
