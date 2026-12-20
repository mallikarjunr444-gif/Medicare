// Benchmark improver: reads benchmark errors and writes review proposals. It never edits safety rules.
// Every proposal needs a clinician or native-speaker review before any rule change is made.
// Usage: node research/benchmark/improver.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const results = resolve(dirname(fileURLToPath(import.meta.url)), "../results");
const bench = JSON.parse(readFileSync(resolve(results, "benchmark.json"), "utf8"));
const engine = bench.approaches["4_context_engine"];
const errs = engine?.errors ?? [];
const fn = errs.filter((e) => e.expected === true);   // missed emergencies: highest priority
const fp = errs.filter((e) => e.expected === false);  // false alarms

const group = (xs) => xs.reduce((m, e) => ((m[e.lang ?? e.context ?? "unknown"] ??= []).push(e), m), {});
const lines = [
  "# Emergency-detection improvement proposals",
  "",
  `Generated from research/results/benchmark.json (n=${bench.dataset.n}, ${bench.dataset.review_status}).`,
  "These are proposals for human review. No rule has been changed.",
  "",
  `## Missed emergencies (false negatives): ${fn.length}`,
  fn.length ? "" : "None in the current run.",
  ...fn.map((e) => `- [${e.id}] (${e.context ?? "n/a"}) ${e.text}`),
  "",
  `## False alarms (false positives): ${fp.length}`,
  fp.length ? "" : "None in the current run.",
  ...fp.map((e) => `- [${e.id}] (${e.context ?? "n/a"}) ${e.text}`),
  "",
  "## Review checklist before any rule change",
  "- A clinician or native speaker confirms the expected label.",
  "- The new rule gets a regression case in the benchmark and in workers/api/test.",
  "- Recall and specificity are re-measured on a set the rule was not written against.",
  "",
  `Grouped by language: ${JSON.stringify(Object.fromEntries(Object.entries(group(errs)).map(([k, v]) => [k, v.length])))}`,
];
writeFileSync(resolve(results, "improvement_proposals.md"), lines.join("\n") + "\n");
console.log(`proposals: ${fn.length} missed, ${fp.length} false alarms`);
