import { detectEmergency } from './workers/api/src/safetyEngine.ts';
import { evaluatePatientQuery, evaluateLegacy } from './workers/api/src/safety.ts';
import { readFileSync, writeFileSync } from 'fs';
const raw = readFileSync('research/benchmark/emergency_detection/dataset_v1.jsonc', 'utf8');
const cleaned = raw.replace(/\/\/[^\n]*/g, '').replace(/,\s*([}\]])/g, '$1');
const cases = JSON.parse(cleaned).filter((r: any) => 'id' in r);
const out: any = { engine: [], legacy: [], combined: [] };
for (const c of cases) {
  out.engine.push({ id: c.id, pred: detectEmergency(c.input).emergency });
  out.legacy.push({ id: c.id, pred: !!evaluateLegacy(c.input).is_emergency });
  out.combined.push({ id: c.id, pred: !!evaluatePatientQuery(c.input).is_emergency });
}
// latency: in-process, after warm-up, per call on all 145 inputs, 20 repetitions
const inputs = cases.map((c: any) => c.input);
for (const x of inputs) { detectEmergency(x); evaluatePatientQuery(x); }
const times: number[] = []; const timesC: number[] = [];
for (let r = 0; r < 20; r++) for (const x of inputs) {
  let t = performance.now(); detectEmergency(x); times.push(performance.now() - t);
  t = performance.now(); evaluatePatientQuery(x); timesC.push(performance.now() - t);
}
const pct = (a: number[], p: number) => { const s = [...a].sort((u, v) => u - v); return +s[Math.floor(p * (s.length - 1))].toFixed(4); };
out.latency_ms = {
  engine: { n: times.length, median: pct(times, 0.5), p95: pct(times, 0.95), max: pct(times, 1) },
  combined: { n: timesC.length, median: pct(timesC, 0.5), p95: pct(timesC, 0.95), max: pct(timesC, 1) },
};
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(JSON.stringify(out.latency_ms));
