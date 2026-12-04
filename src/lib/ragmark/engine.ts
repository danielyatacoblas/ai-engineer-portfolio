// Motor de búsqueda de la demo de ragmark: BM25, embedder de hashing, coseno y RRF.
// Lógica pura, sin React ni Node: corre igual en el navegador, en vitest y en el script de fixtures.
// Fórmulas iguales a proyectos/portafolio-ragmark (retrieve/bm25.py, retrieve/rrf.py, embed/fake.py).

import type { PrebuiltBm25, RagChunk } from "./types";

// ---------- Tokenización ----------

const WORD = /[\p{L}\p{N}_]+/gu;

/** Minúsculas, NFKD y sin marcas diacríticas: "Política" → "politica". Igual que `_fold` en Python. */
export function fold(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
}

/** Palabras plegadas (`\w+`), sin quitar stopwords. Es la regla del embedder `fake`. */
export function words(text: string): string[] {
  return fold(text).match(WORD) ?? [];
}

/**
 * Stopwords españolas básicas, ya plegadas (sin tildes).
 * Se dejan fuera "no" y "sin" a propósito: cambian el sentido de la consulta.
 */
export const SPANISH_STOPWORDS: readonly string[] = [
  "a", "al", "algo", "ante", "antes", "aqui", "asi", "cada", "como", "con", "contra", "cual", "cuales",
  "cuando", "cuanto", "cuantos", "cuanta", "cuantas", "de", "del", "desde", "donde", "durante", "e", "el",
  "ella", "ellas", "ellos", "en", "entre", "era", "es", "esa", "esas", "ese", "eso", "esos", "esta", "estan",
  "estas", "este", "esto", "estos", "fue", "ha", "han", "hay", "la", "las", "le", "les", "lo", "los", "mas",
  "me", "mi", "mis", "mucho", "muy", "ni", "nos", "o", "os", "otra", "otro", "para", "pero", "poco", "por",
  "porque", "puede", "puedo", "que", "quien", "se", "ser", "si", "sobre", "son", "su", "sus", "tambien",
  "te", "tengo", "tiene", "tu", "tus", "u", "un", "una", "unas", "uno", "unos", "y", "ya", "yo",
];

const DEFAULT_STOP = new Set(SPANISH_STOPWORDS);

/** Tokens para BM25: palabras plegadas sin stopwords. */
export function tokenize(text: string, stopwords: ReadonlySet<string> = DEFAULT_STOP): string[] {
  return words(text).filter((w) => !stopwords.has(w));
}

// ---------- Embedder `fake` (hashing) ----------

const encoder = new TextEncoder();

/** FNV-1a de 32 bits sobre los bytes UTF-8. */
export function fnv1a32(text: string): number {
  let h = 0x811c9dc5;
  for (const byte of encoder.encode(text)) {
    h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Dimensión si el embedder se puede calcular en el navegador ("fake" o "fake:<dim>"); si no, null. */
export function browserEmbedderDim(spec: string): number | null {
  const [name, arg] = spec.split(":", 2);
  if (name !== "fake") return null;
  if (!arg) return 256;
  const dim = Number(arg);
  return Number.isInteger(dim) && dim >= 8 ? dim : null;
}

/**
 * Réplica del `FakeEmbedder` de Python: unigramas de palabra (peso 1.0) y trigramas de
 * caracteres de "#palabra#" (peso 0.3); cada rasgo suma ±peso en fnv1a32(rasgo) % dim,
 * signo + si el bit 16 del hash está prendido; al final, normalización L2.
 */
export function fakeEmbed(text: string, dim = 256): number[] {
  const vec = new Array<number>(dim).fill(0);
  const ws = words(text);
  const feats: [string, number][] = ws.map((w) => [`w:${w}`, 1.0]);
  for (const w of ws) {
    const padded = Array.from(`#${w}#`);
    for (let i = 0; i + 3 <= padded.length; i++) feats.push([`c:${padded.slice(i, i + 3).join("")}`, 0.3]);
  }
  for (const [feat, weight] of feats) {
    const h = fnv1a32(feat);
    const sign = (h >>> 16) & 1 ? 1.0 : -1.0;
    vec[h % dim] += sign * weight;
  }
  let sq = 0;
  for (const v of vec) sq += v * v;
  const norm = Math.sqrt(sq);
  return norm ? vec.map((v) => v / norm) : vec;
}

export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

// ---------- BM25 ----------

export interface Bm25Index {
  k1: number;
  b: number;
  ids: string[];
  docLen: number[];
  avgdl: number;
  postings: Map<string, [number, number][]>;
  stopwords: ReadonlySet<string>;
}

export function buildBm25(
  docs: readonly { id: string; text: string }[],
  opts: { k1?: number; b?: number; stopwords?: readonly string[] } = {},
): Bm25Index {
  const stopwords = opts.stopwords ? new Set(opts.stopwords) : DEFAULT_STOP;
  const ids: string[] = [];
  const docLen: number[] = [];
  const postings = new Map<string, [number, number][]>();
  docs.forEach((d, i) => {
    const toks = tokenize(d.text, stopwords);
    ids.push(d.id);
    docLen.push(toks.length);
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const [t, n] of tf) {
      const list = postings.get(t);
      if (list) list.push([i, n]);
      else postings.set(t, [[i, n]]);
    }
  });
  const avgdl = docLen.length ? docLen.reduce((s, n) => s + n, 0) / docLen.length : 0;
  return { k1: opts.k1 ?? 1.2, b: opts.b ?? 0.75, ids, docLen, avgdl, postings, stopwords };
}

/** Índice desde postings ya calculados (export real de ragmark), sin reindexar el texto. */
export function bm25FromPrebuilt(
  pre: PrebuiltBm25,
  opts: { k1?: number; b?: number; stopwords?: readonly string[] } = {},
): Bm25Index {
  const stopwords = opts.stopwords ? new Set(opts.stopwords) : DEFAULT_STOP;
  const postings = new Map<string, [number, number][]>(Object.entries(pre.postings));
  return { k1: opts.k1 ?? 1.2, b: opts.b ?? 0.75, ids: [...pre.ids], docLen: [...pre.doc_len], avgdl: pre.avgdl, postings, stopwords };
}

/** idf de Lucene, nunca negativo: ln(1 + (N - df + 0.5) / (df + 0.5)). */
export function bm25Idf(index: Bm25Index, term: string): number {
  const df = index.postings.get(term)?.length ?? 0;
  const n = index.ids.length;
  return Math.log(1 + (n - df + 0.5) / (df + 0.5));
}

export interface Scored {
  id: string;
  score: number;
}

/** Okapi BM25. Solo devuelve documentos con algún término de la consulta. Empates: por orden de índice. */
export function bm25Search(index: Bm25Index, query: string, k = 20): Scored[] {
  const avgdl = index.avgdl || 1;
  const scores = new Map<number, number>();
  for (const term of new Set(tokenize(query, index.stopwords))) {
    const idf = bm25Idf(index, term);
    for (const [i, tf] of index.postings.get(term) ?? []) {
      const norm = tf + index.k1 * (1 - index.b + (index.b * index.docLen[i]) / avgdl);
      scores.set(i, (scores.get(i) ?? 0) + (idf * tf * (index.k1 + 1)) / norm);
    }
  }
  return [...scores.entries()]
    .sort((x, y) => y[1] - x[1] || x[0] - y[0])
    .slice(0, k)
    .map(([i, score]) => ({ id: index.ids[i], score }));
}

/** Top-k por coseno sobre vectores precomputados. Empates: por orden de índice. */
export function vectorSearch(ids: readonly string[], vectors: readonly number[][], query: readonly number[], k = 20): Scored[] {
  return ids
    .map((id, i) => ({ id, i, score: cosine(vectors[i], query) }))
    .sort((x, y) => y.score - x.score || x.i - y.i)
    .slice(0, k)
    .map(({ id, score }) => ({ id, score }));
}

// ---------- RRF ----------

export interface MethodScore {
  score: number;
  rank: number;
}

export interface FusedHit {
  id: string;
  rrf: number;
  byMethod: Record<string, MethodScore>;
}

/**
 * Reciprocal Rank Fusion: rrf(d) = Σ 1 / (k + rank), rank desde 1.
 * Empates: mejor rank individual y luego id, para que el orden sea determinista.
 */
export function rrfFuse(lists: Record<string, readonly Scored[]>, k = 60): FusedHit[] {
  const fused = new Map<string, FusedHit>();
  for (const [method, hits] of Object.entries(lists)) {
    hits.forEach((hit, idx) => {
      const rank = idx + 1;
      const cur = fused.get(hit.id) ?? { id: hit.id, rrf: 0, byMethod: {} };
      cur.rrf += 1 / (k + rank);
      cur.byMethod[method] = { score: hit.score, rank };
      fused.set(hit.id, cur);
    });
  }
  const minRank = (h: FusedHit) => Math.min(...Object.values(h.byMethod).map((m) => m.rank));
  return [...fused.values()].sort(
    (a, b) => b.rrf - a.rrf || minRank(a) - minRank(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

// ---------- Búsqueda completa ----------

export type Method = "hybrid" | "bm25" | "vector";

export interface SearchEngine {
  chunks: Map<string, RagChunk>;
  bm25: Bm25Index;
  /** null si los vectores no cargaron. */
  vectors: { ids: string[]; vectors: number[][] } | null;
}

export interface SearchHit {
  chunk: RagChunk;
  rank: number;
  bm25: MethodScore | null;
  vector: MethodScore | null;
  rrf: MethodScore | null;
}

export interface SearchResult {
  hits: SearchHit[];
  /** Método realmente usado (puede caer a "bm25" si no hay vector de consulta). */
  method: Method;
  terms: string[];
  elapsedMs: number;
}

export function createEngine(
  chunks: readonly RagChunk[],
  opts: { k1?: number; b?: number; stopwords?: readonly string[]; prebuilt?: PrebuiltBm25 | null },
  vectors: { ids: string[]; vectors: number[][] } | null,
): SearchEngine {
  return {
    chunks: new Map(chunks.map((c) => [c.id, c])),
    bm25: opts.prebuilt ? bm25FromPrebuilt(opts.prebuilt, opts) : buildBm25(chunks, opts),
    vectors,
  };
}

/**
 * BM25 y vector sobre su top-N, fusión RRF y orden según el método pedido.
 * Siempre calcula los métodos disponibles, para mostrar el puntaje y rank de cada uno.
 */
export function search(
  engine: SearchEngine,
  query: string,
  opts: { method: Method; queryVector: number[] | null; topN?: number; rrfK?: number; limit?: number },
): SearchResult {
  const t0 = globalThis.performance?.now() ?? 0;
  const topN = opts.topN ?? 20;
  const lists: Record<string, Scored[]> = { bm25: bm25Search(engine.bm25, query, topN) };
  const canVector = engine.vectors != null && opts.queryVector != null;
  if (canVector) lists.vector = vectorSearch(engine.vectors!.ids, engine.vectors!.vectors, opts.queryVector!, topN);
  const fused = rrfFuse(lists, opts.rrfK ?? 60);
  const rrfRank = new Map(fused.map((h, i) => [h.id, { score: h.rrf, rank: i + 1 }]));
  const byId = new Map(fused.map((h) => [h.id, h]));

  const method: Method = !canVector && opts.method !== "bm25" ? "bm25" : opts.method;
  const order = method === "hybrid" ? fused.map((h) => h.id) : lists[method].map((h) => h.id);

  const hits: SearchHit[] = [];
  for (const id of order.slice(0, opts.limit ?? 8)) {
    const chunk = engine.chunks.get(id);
    const f = byId.get(id);
    if (!chunk || !f) continue;
    hits.push({
      chunk,
      rank: hits.length + 1,
      bm25: f.byMethod.bm25 ?? null,
      vector: f.byMethod.vector ?? null,
      rrf: rrfRank.get(id) ?? null,
    });
  }
  const t1 = globalThis.performance?.now() ?? 0;
  return { hits, method, terms: [...new Set(tokenize(query, engine.bm25.stopwords))], elapsedMs: t1 - t0 };
}

// ---------- Resaltado ----------

export interface Segment {
  text: string;
  hit: boolean;
}

/** Parte el texto original en segmentos y marca las palabras cuyo plegado está en `terms`. */
export function highlight(text: string, terms: readonly string[]): Segment[] {
  const set = new Set(terms);
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(WORD)) {
    const start = m.index ?? 0;
    if (!set.has(fold(m[0]))) continue;
    if (start > last) out.push({ text: text.slice(last, start), hit: false });
    out.push({ text: m[0], hit: true });
    last = start + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out;
}

// ---------- Métricas de recuperación ----------

/** recall@k a nivel documento: fracción de documentos relevantes presentes en el top-k. */
export function recallAtK(retrievedDocIds: readonly string[], relevant: readonly string[], k: number): number {
  if (!relevant.length) return 0;
  const top = new Set(retrievedDocIds.slice(0, k));
  return relevant.filter((d) => top.has(d)).length / relevant.length;
}

/** Reciprocal rank del primer documento relevante (0 si no aparece en el top-k). */
export function reciprocalRank(retrievedDocIds: readonly string[], relevant: readonly string[], k = 10): number {
  const rel = new Set(relevant);
  const idx = retrievedDocIds.slice(0, k).findIndex((d) => rel.has(d));
  return idx < 0 ? 0 : 1 / (idx + 1);
}
