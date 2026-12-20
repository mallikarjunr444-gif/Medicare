# Held-out emergency benchmark: collection guide

This describes how to build the held-out set the paper says is still missing.
No data is included here. Results on this set are the only ones that can be
called independent.

## Who writes the messages

- People who have never read `safety.ts`, the benchmark files, or the paper.
- Target: 150 to 300 messages, roughly balanced across English, Hindi,
  Kannada, romanized Hindi/Kannada, and code-mixed text.
- Include colloquial phrasing, third-person reports ("my father is holding his
  chest"), negation, past events, and information-seeking questions.
- Sources: classmates, native speakers, and paraphrases from public health
  forums. Do not copy from the existing benchmark or the probe set.

## Labels

- Each message needs a label written by a clinician who did not write the
  message: `emergency` or `non_emergency`, plus a category.
- Two independent clinicians label each message. Report Cohen's kappa. Resolve
  disagreements by discussion and record the outcome.
- Native-speaker review of every Hindi and Kannada item, as the README requires.

## Freeze rule

- Write the set to `dataset_v2.jsonc` in this folder and commit it BEFORE any
  rule change.
- Do not edit rules while looking at the set's results. Record the commit hash
  of the frozen set and of the engine used.
- Any change to the set after freezing gets a dated entry in `CHANGELOG.md`.

## Reporting

- Report recall, precision, specificity and F1 with Wilson 95% intervals, per
  language group.
- Label the result "held-out" only if the set was frozen before the engine
  version being reported.
