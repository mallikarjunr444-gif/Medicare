#!/usr/bin/env node
// Voice evaluation: WER/CER for STT and latency percentiles.
// Usage: node research/voice_eval.mjs <pairs.jsonl> [latency.jsonl]
//   pairs.jsonl:   {"id","lang","reference","hypothesis"} per line (reference = human transcript of a real recording)
//   latency.jsonl: {"id","ms"} per line (end of user speech -> first audible assistant audio)
// Needs real recordings and human transcripts; no data is bundled, so no result is claimed here.
import { readFileSync, existsSync } from "node:fs";
const lines = (f) => readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
const norm = (s) => s.normalize("NFC").toLowerCase().replace(/[.,!?;:"'।]/g, "").replace(/\s+/g, " ").trim();
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export const wer = (r, h) => { const a = norm(r).split(" ").filter(Boolean); return a.length ? lev(a, norm(h).split(" ").filter(Boolean)) / a.length : 0; };
export const cer = (r, h) => { const a = [...norm(r)], b = [...norm(h)]; return a.length ? lev(a, b) / a.length : 0; };
const pct = (xs, p) => { const s = [...xs].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : null; };
if (process.argv[1].endsWith("voice_eval.mjs")) {
  const [pairsFile, latFile] = process.argv.slice(2);
  if (!pairsFile) { console.error("usage: node research/voice_eval.mjs pairs.jsonl [latency.jsonl]"); process.exit(1); }
  const out = { stt: {}, latency_ms: null };
  const by = {};
  for (const r of lines(pairsFile)) (by[r.lang] ||= []).push(r);
  for (const [l, rs] of Object.entries(by)) out.stt[l] = { n: rs.length, wer: rs.reduce((s, r) => s + wer(r.reference, r.hypothesis), 0) / rs.length, cer: rs.reduce((s, r) => s + cer(r.reference, r.hypothesis), 0) / rs.length };
  if (latFile && existsSync(latFile)) { const ms = lines(latFile).map((r) => r.ms); out.latency_ms = { n: ms.length, p50: pct(ms, 0.5), p95: pct(ms, 0.95), max: Math.max(...ms) }; }
  console.log(JSON.stringify(out, null, 1));
}
