// Runs the emergency-detection benchmark (research/benchmark/cases.jsonl) and writes research/results/benchmark.json.
// Approach 1: deployed legacy rules on original text. Approach 2: legacy rules after LLM translation (oracle translation
// where a gloss exists = upper bound; the live LLM translator is not called here). Approach 3: LLM classifier, read from
// research/results/llm_classifier_predictions.json if present (see research/README.md). Approach 4: context-aware engine.
import { it, expect } from "vitest";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { evaluateLegacy, evaluatePatientQuery } from "../src/safety";
// @ts-expect-error plain JS helper shared with research scripts
import { metrics } from "../../../research/metrics.mjs";

const root = resolve(__dirname, "../../../research");
const cases = readFileSync(`${root}/benchmark/cases.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const llmFile = `${root}/results/llm_classifier_predictions.json`;
const llm: Record<string, boolean> | null = existsSync(llmFile) ? JSON.parse(readFileSync(llmFile, "utf8")) : null;

const approaches: Record<string, (c: any) => boolean | undefined> = {
  "1_legacy_rules": (c) => evaluateLegacy(c.text).is_emergency,
  "2_legacy_after_oracle_translation": (c) => [c.text, c.gloss_en].filter(Boolean).some((t: string) => evaluateLegacy(t).is_emergency),
  "3_llm_classifier": (c) => (llm ? llm[c.id] : undefined),
  "4_context_engine": (c) => evaluatePatientQuery(c.text).is_emergency,
};

it("benchmark", () => {
  const out: any = { dataset: { n: cases.length, review_status: "unreviewed, author-written" }, approaches: {} };
  for (const [name, f] of Object.entries(approaches)) {
    const preds = cases.map((c) => ({ c, p: f(c) }));
    if (preds.some((x) => x.p === undefined)) { out.approaches[name] = { skipped: "no predictions available" }; continue; }
    const slice = (pick: (c: any) => boolean) => metrics(preds.filter((x) => pick(x.c)).map((x) => ({ y: x.c.expected_emergency, p: x.p as boolean })));
    out.approaches[name] = {
      overall: slice(() => true),
      by_lang: Object.fromEntries(["en", "hi", "kn", "rom", "mixed"].map((l) => [l, slice((c) => c.lang === l)])),
      by_source: Object.fromEntries(["dev", "heldout", "context"].map((s) => [s, slice((c) => c.source === s)])),
      errors: preds.filter((x) => x.p !== x.c.expected_emergency).map((x) => ({ id: x.c.id, text: x.c.text, expected: x.c.expected_emergency, context: x.c.context })),
    };
  }
  writeFileSync(`${root}/results/benchmark.json`, JSON.stringify(out, null, 1));
  const a1 = out.approaches["1_legacy_rules"].overall, a4 = out.approaches["4_context_engine"].overall;
  // Regression guard: the engine must never be worse than the rules it extends on emergency recall.
  expect(a4.recall).toBeGreaterThanOrEqual(a1.recall);
});
