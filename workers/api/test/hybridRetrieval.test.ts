import { describe, it, expect } from "vitest";
import { retrieve, rrf, bm25, type ApprovedDoc } from "../src/hybridRetrieval";

const corpus: ApprovedDoc[] = [
  { id: "c1", collection: "cardiac", language: "en", text: "Chest pain with sweating may signal a heart attack. Call emergency services." },
  { id: "c2", collection: "cardiac", language: "en", text: "Managing blood pressure with diet and regular exercise." },
  { id: "c3", collection: "cardiac", language: "hi", text: "सीने में दर्द और पसीना दिल का दौरा हो सकता है।" },
  { id: "m1", collection: "mental_health", language: "en", text: "Chest pain is sometimes linked to anxiety. Breathing exercises can help." },
  { id: "s1", collection: "cardiac", language: "en", text: "Sweating and fatigue are common in heat.", embedding: [0, 1, 0] },
  { id: "c4", collection: "cardiac", language: "en", text: "Heart attack warning signs include chest discomfort.", embedding: [1, 0, 0] },
];

describe("hybrid retrieval", () => {
  it("never returns documents from another collection or language (isolation)", () => {
    const ids = retrieve(corpus, { query: "chest pain", collection: "cardiac", language: "en", k: 10 });
    expect(ids).not.toContain("m1");
    expect(ids).not.toContain("c3");
    expect(ids.every((id) => ["c1", "c2", "c4", "s1"].includes(id))).toBe(true);
  });

  it("ranks the keyword-matching document first", () => {
    const ids = retrieve(corpus, { query: "chest pain sweating", collection: "cardiac", language: "en", k: 3 });
    expect(ids[0]).toBe("c1");
  });

  it("vector similarity recovers a semantically related document that keyword search cannot match", () => {
    // "cardiac arrest" shares no word with c4, so BM25 finds nothing for it; only the embedding can surface c4.
    const kwOnly = retrieve(corpus, { query: "cardiac arrest", collection: "cardiac", language: "en", k: 4 });
    const hybrid = retrieve(corpus, { query: "cardiac arrest", collection: "cardiac", language: "en", k: 4, queryEmbedding: [1, 0, 0] });
    expect(kwOnly).not.toContain("c4");
    expect(hybrid[0]).toBe("c4");
  });

  it("reciprocal rank fusion rewards documents ranked well in both lists", () => {
    const f = rrf([["a", "b", "c"], ["b", "a", "d"]]);
    expect(f.get("a")!).toBeGreaterThan(f.get("c")!);
    expect(f.get("b")!).toBeGreaterThan(f.get("d")!);
  });

  it("bm25 returns no score for documents without query terms", () => {
    const s = bm25("zebra", corpus.filter((d) => d.collection === "cardiac"));
    expect(s.size).toBe(0);
  });

  it("applies the optional reranker to the fused shortlist", () => {
    const ids = retrieve(corpus, { query: "chest pain", collection: "cardiac", language: "en", k: 2, rerank: (_q, xs) => [...xs].reverse() });
    expect(ids.length).toBe(2);
  });

  it("returns an empty list when the domain has no approved documents for that language", () => {
    expect(retrieve(corpus, { query: "chest", collection: "cardiac", language: "kn" })).toEqual([]);
  });
});
