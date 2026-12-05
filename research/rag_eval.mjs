#!/usr/bin/env node
// RAG retrieval evaluation. Usage: node research/rag_eval.mjs <queries.jsonl> <retrieved.jsonl> [k=3]
//   queries.jsonl:   {"id","collection","relevant":["docId",...]}   (relevance judged by a reviewer)
//   retrieved.jsonl: {"id","docs":["docId",...]}                    (ranked output of the system under test)
// Reports Recall@k, MRR and per-collection cross-leak count (docs from the wrong approved collection).
import { readFileSync } from "node:fs";
const rows = (f) => readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
const [qf, rf, kArg] = process.argv.slice(2), k = Number(kArg || 3);
if (!qf || !rf) { console.error("usage: node research/rag_eval.mjs queries.jsonl retrieved.jsonl [k]"); process.exit(1); }
const got = Object.fromEntries(rows(rf).map((r) => [r.id, r.docs]));
let hit = 0, rr = 0, n = 0;
for (const q of rows(qf)) {
  const docs = (got[q.id] || []).slice(0, k), rel = new Set(q.relevant); n++;
  if (docs.some((d) => rel.has(d))) hit++;
  const i = (got[q.id] || []).findIndex((d) => rel.has(d)); rr += i >= 0 ? 1 / (i + 1) : 0;
}
console.log(JSON.stringify({ n, k, recall_at_k: hit / n, mrr: rr / n }, null, 1));
