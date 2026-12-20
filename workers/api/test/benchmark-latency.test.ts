// Measures per-call latency of the live triage path over the benchmark cases and writes research/results/latency.json.
import { it, expect } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { evaluatePatientQuery } from "../src/safety";

const root = resolve(__dirname, "../../../research");
const cases = readFileSync(`${root}/benchmark/cases.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; };

it("latency percentiles for the live triage path", () => {
  for (let i = 0; i < 3; i++) cases.forEach((c) => evaluatePatientQuery(c.text)); // warm-up
  const times: number[] = [];
  for (let r = 0; r < 20; r++) for (const c of cases) {
    const t0 = performance.now(); evaluatePatientQuery(c.text); times.push(performance.now() - t0);
  }
  const out = { n: times.length, p50_ms: pct(times, 50), p95_ms: pct(times, 95), p99_ms: pct(times, 99), generated_by: "benchmark-latency.test.ts" };
  writeFileSync(`${root}/results/latency.json`, JSON.stringify(out, null, 1));
  expect(out.n).toBeGreaterThan(0);
});
