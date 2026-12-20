// Hybrid retrieval over clinician-approved documents: BM25 keyword ranking + vector ranking, fused with
// Reciprocal Rank Fusion (RRF), with a hard isolation filter so results never cross collection or language.
// Embeddings are injected by the caller (e.g. BGE-M3 served elsewhere), so this module has no network dependency.
// An optional reranker can reorder the fused shortlist; the default is identity.

export interface ApprovedDoc {
  id: string;
  collection: string; // medical domain, e.g. "cardiac", "mental_health"
  language: string;   // "en" | "hi" | "kn" | "rom"
  text: string;
  embedding?: number[];
}

export interface RetrieveOptions {
  collection: string;
  language: string;
  k?: number;
  /** Optional query embedding; when omitted, only keyword ranking is used. */
  queryEmbedding?: number[];
  /** Optional reranker over the fused shortlist (doc ids in, reordered ids out). */
  rerank?: (query: string, ids: string[]) => string[];
  /** Keyword query, defaults to the raw query text. */
  query: string;
}

export const RRF_K = 60;

export function tokens(text: string): string[] {
  return text.toLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1);
}

/** Okapi BM25 over the candidate documents only (the filter runs before scoring, so counts stay isolated). */
export function bm25(query: string, docs: ApprovedDoc[], k1 = 1.5, b = 0.75): Map<string, number> {
  const qt = [...new Set(tokens(query))];
  const N = docs.length || 1;
  const df = new Map<string, number>();
  const tf = new Map<string, Map<string, number>>();
  let total = 0;
  for (const d of docs) {
    const toks = tokens(d.text);
    total += toks.length;
    const f = new Map<string, number>();
    for (const t of toks) f.set(t, (f.get(t) ?? 0) + 1);
    tf.set(d.id, f);
    for (const t of f.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const avgdl = total / N || 1;
  const out = new Map<string, number>();
  for (const d of docs) {
    const f = tf.get(d.id)!, dl = tokens(d.text).length;
    let s = 0;
    for (const t of qt) {
      const n = f.get(t);
      if (!n) continue;
      const idf = Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      s += idf * ((n * (k1 + 1)) / (n + k1 * (1 - b + (b * dl) / avgdl)));
    }
    if (s > 0) out.set(d.id, s);
  }
  return out;
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

function rankOf(scores: Map<string, number>): string[] {
  return [...scores.entries()].sort((x, y) => y[1] - x[1]).map(([id]) => id);
}

/** Reciprocal Rank Fusion: score = sum over lists of 1 / (RRF_K + rank). */
export function rrf(lists: string[][]): Map<string, number> {
  const s = new Map<string, number>();
  for (const list of lists) list.forEach((id, i) => s.set(id, (s.get(id) ?? 0) + 1 / (RRF_K + i + 1)));
  return s;
}

export function retrieve(corpus: ApprovedDoc[], opts: RetrieveOptions): string[] {
  // Isolation first: only approved docs in the requested domain AND language can ever be scored.
  const pool = corpus.filter((d) => d.collection === opts.collection && d.language === opts.language);
  if (!pool.length) return [];
  const lists: string[][] = [rankOf(bm25(opts.query, pool))];
  if (opts.queryEmbedding) {
    const vs = new Map<string, number>();
    for (const d of pool) if (d.embedding) vs.set(d.id, cosine(opts.queryEmbedding, d.embedding));
    lists.push(rankOf(vs));
  }
  const fused = [...rrf(lists).entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const ordered = opts.rerank ? opts.rerank(opts.query, fused) : fused;
  return ordered.slice(0, opts.k ?? 3);
}
