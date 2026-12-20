// Runs the labelled retrieval set through the hybrid retriever (keyword ranking; no embeddings bundled) and writes
// research/results/rag_retrieved.jsonl in the format research/rag_eval.mjs expects.
import { it, expect } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { retrieve, type ApprovedDoc } from "../src/hybridRetrieval";

const root = resolve(__dirname, "../../../research");
const rows = (f: string) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const corpus: ApprovedDoc[] = rows(`${root}/rag_eval/corpus.jsonl`);
const queries = rows(`${root}/rag_eval/queries.jsonl`);

it("writes retrieved lists for the labelled retrieval set", () => {
  const out = queries.map((q) => ({
    id: q.id,
    docs: retrieve(corpus, { query: q.query, collection: q.collection, language: q.language, k: 10 }),
  }));
  writeFileSync(`${root}/results/rag_retrieved.jsonl`, out.map((r) => JSON.stringify(r)).join("\n") + "\n");
  expect(out.length).toBe(queries.length);
});
