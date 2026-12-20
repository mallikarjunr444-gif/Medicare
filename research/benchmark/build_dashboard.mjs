// Builds a self-contained HTML dashboard from research/results/benchmark.json (+ latency.json if present).
// Usage: node research/benchmark/build_dashboard.mjs [--check]
// --check exits non-zero when the context engine falls below the release gates (CI uses this).
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const results = resolve(here, "../results");
// How much each result file overlaps with rule tuning. Shown next to every number; a clean run needs an unseen set.
export const TUNING = {
  "benchmark.json": "dev split used to write rules; heldout split used in v2.2.0 fixes",
  "stress": "found the v2.2.0 rule fixes (per code comments); treat as tuned, not independent",
};
export const tuningFor = (file) => (file.startsWith("stress") ? TUNING.stress : TUNING["benchmark.json"]);

export const GATES = { recall: 0.95, specificity: 0.95, f1: 0.95, p95_ms: 50 }; // release gates, change only with review

const pct = (x) => (x == null ? "—" : (100 * x).toFixed(1) + "%");
const ci = (c) => (c ? `${pct(c[0])}–${pct(c[1])}` : "—");

export function gateFailures(bench, latency) {
  const o = bench.approaches["4_context_engine"]?.overall;
  const fails = [];
  if (!o) return ["context engine result missing"];
  if (o.recall < GATES.recall) fails.push(`recall ${pct(o.recall)} < ${pct(GATES.recall)}`);
  if (o.specificity < GATES.specificity) fails.push(`specificity ${pct(o.specificity)} < ${pct(GATES.specificity)}`);
  if (o.f1 < GATES.f1) fails.push(`F1 ${pct(o.f1)} < ${pct(GATES.f1)}`);
  if (latency && latency.p95_ms > GATES.p95_ms) fails.push(`p95 latency ${latency.p95_ms.toFixed(2)} ms > ${GATES.p95_ms} ms`);
  return fails;
}

function table(headers, rows) {
  return `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function renderRun(file, bench) {
  const approaches = Object.entries(bench.approaches).filter(([, v]) => v.overall);
  const rows = approaches.map(([k, v]) => [k, v.overall.n, pct(v.overall.recall), ci(v.overall.recall_ci95), pct(v.overall.precision), pct(v.overall.specificity), pct(v.overall.f1)]);
  return `<h3>${file}</h3><p class="note">n=${bench.dataset.n}; ${bench.dataset.review_status}. <strong>Tuning exposure:</strong> ${tuningFor(file)}.</p>` +
    table(["Approach", "n", "Recall", "Recall 95% CI", "Precision", "Specificity", "F1"], rows);
}

function render(bench, latency, runs = []) {
  const fails = gateFailures(bench, latency);
  const approaches = Object.entries(bench.approaches).filter(([, v]) => v.overall);
  const overall = table(
    ["Approach", "n", "Recall", "Recall 95% CI", "Precision", "Specificity", "F1"],
    approaches.map(([k, v]) => [k, v.overall.n, pct(v.overall.recall), ci(v.overall.recall_ci95), pct(v.overall.precision), pct(v.overall.specificity), pct(v.overall.f1)]),
  );
  const langs = ["en", "hi", "kn", "rom", "mixed"];
  const byLang = table(["Approach", ...langs.map((l) => `${l} recall`)],
    approaches.map(([k, v]) => [k, ...langs.map((l) => pct(v.by_lang?.[l]?.recall))]));
  const bySrc = table(["Approach", "dev recall", "heldout recall", "context recall"],
    approaches.map(([k, v]) => [k, pct(v.by_source?.dev?.recall), pct(v.by_source?.heldout?.recall), pct(v.by_source?.context?.recall)]));
  const lat = latency
    ? table(["Metric", "Value"], [["P50", `${latency.p50_ms.toFixed(3)} ms`], ["P95", `${latency.p95_ms.toFixed(3)} ms`], ["P99", `${latency.p99_ms.toFixed(3)} ms`], ["Cases", latency.n]])
    : "<p>No latency.json found. Run the latency test to populate this.</p>";
  const gateBox = fails.length
    ? `<div class="bad"><strong>Gate failures</strong><ul>${fails.map((f) => `<li>${f}</li>`).join("")}</ul></div>`
    : `<div class="ok"><strong>All release gates pass.</strong></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>MediCare emergency-detection benchmark</title>
<style>body{font-family:system-ui,sans-serif;max-width:1000px;margin:2rem auto;padding:0 1rem;color:#1a1a1a}
table{border-collapse:collapse;width:100%;margin:.5rem 0 1.5rem}th,td{border-bottom:1px solid #ddd;padding:.4rem .6rem;text-align:left;font-size:14px}
th{background:#f5f5f5}.ok{background:#e8f6ec;padding:.8rem;border-radius:6px}.bad{background:#fdecea;padding:.8rem;border-radius:6px}
.note{color:#8a5a00;background:#fff6e0;padding:.8rem;border-radius:6px}</style></head><body>
<h1>Emergency-detection benchmark</h1>
<p class="note"><strong>Dataset:</strong> n=${bench.dataset.n}, status: ${bench.dataset.review_status}. Scores on this set are regression numbers, not independent evidence.</p>
${gateBox}
<h2>Overall</h2>${overall}
<h2>Recall by language</h2>${byLang}
<h2>Recall by source split</h2>${bySrc}
<h2>Latency (context engine, live path)</h2>${lat}
<h2>All result files</h2>${runs.map((r) => renderRun(r.file, r.bench)).join("")}
<p>Gates: recall ≥ ${pct(GATES.recall)}, specificity ≥ ${pct(GATES.specificity)}, F1 ≥ ${pct(GATES.f1)}, p95 ≤ ${GATES.p95_ms} ms.</p>
</body></html>`;
}

// CLI
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bench = JSON.parse(readFileSync(resolve(results, "benchmark.json"), "utf8"));
  const latPath = resolve(results, "latency.json");
  const latency = existsSync(latPath) ? JSON.parse(readFileSync(latPath, "utf8")) : null;
  const runs = readdirSync(results).filter((f) => /^(benchmark|stress\d*)\.json$/.test(f))
    .map((file) => ({ file, bench: JSON.parse(readFileSync(resolve(results, file), "utf8")) }));
  writeFileSync(resolve(results, "dashboard.html"), render(bench, latency, runs));
  const fails = gateFailures(bench, latency);
  console.log(`dashboard written: ${resolve(results, "dashboard.html")}`);
  if (process.argv.includes("--check") && fails.length) { console.error("GATE FAILED:\n- " + fails.join("\n- ")); process.exit(1); }
}
