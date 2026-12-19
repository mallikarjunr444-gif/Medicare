// Stress benchmarks written independently of the engine rules. stress.jsonl was used while developing engine v2.2.0 (dev set);
// stress2.jsonl was written afterwards, run once before any further change, and is the held-out measurement.
// Writes research/results/stress.json and stress2.json. Run: npx vitest run test/stress.test.ts
import { it, expect } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { evaluateLegacy, evaluatePatientQuery } from "../src/safety";
// @ts-expect-error plain JS helper shared with research scripts
import { metrics } from "../../../research/metrics.mjs";

const root = resolve(__dirname, "../../../research");
const sets = ["stress", "stress2", "stress3", "stress4", "stress5"];
const approaches: Record<string, (t: string) => boolean> = {
  legacy_rules: (t) => evaluateLegacy(t).is_emergency,
  production_triage: (t) => evaluatePatientQuery(t).is_emergency,
};

for (const set of sets) it(`${set} benchmark`, () => {
  const cases = readFileSync(`${root}/benchmark/${set}.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const out: any = { dataset: { n: cases.length, source: `${set}.jsonl`, review_status: "unreviewed, written by Claude independently of the rules" }, approaches: {} };
  for (const [name, f] of Object.entries(approaches)) {
    const preds = cases.map((c) => ({ c, p: f(c.text) }));
    const slice = (pick: (c: any) => boolean) => metrics(preds.filter((x) => pick(x.c)).map((x) => ({ y: x.c.expected_emergency, p: x.p })));
    out.approaches[name] = {
      overall: slice(() => true),
      by_lang: Object.fromEntries(["en", "hi", "kn", "rom"].map((l) => [l, slice((c) => c.lang === l)])),
      errors: preds.filter((x) => x.p !== x.c.expected_emergency).map((x) => ({ id: x.c.id, text: x.c.text, expected: x.c.expected_emergency, category: x.c.category, context: x.c.context })),
    };
  }
  writeFileSync(`${root}/results/${set}.json`, JSON.stringify(out, null, 1));
  expect(out.approaches.production_triage.overall.recall).toBeGreaterThanOrEqual(out.approaches.legacy_rules.overall.recall);
});
