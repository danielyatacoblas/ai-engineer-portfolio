// Adaptador de datos de la demo de ragmark.
// Hay dos formatos de entrada:
//   - "fixture": lo que genera build-fixtures.ts (fixtures/ragmark/, especificado en FORMATO.md).
//   - "export": lo que escribe `ragmark demo export` en el proyecto real (manifest con bloques corpus,
//     embedder, chunker, answers y files; bm25.json con postings sin texto; chunks.json aparte; queries
//     con `chunks`; bench con `meta`, `corpora` y `runs`).
// Funciones puras: detectan el formato y normalizan a los tipos de types.ts, que es lo único que ve la UI.
// No inventan números: lo que el export no trae queda en null con su motivo.

import type { Manifest, ManifestItem, Trace } from "../contract";
import { browserEmbedderDim, buildBm25, fakeEmbed } from "./engine";
import type {
  BenchFile,
  BenchMetric,
  BenchMetricKey,
  BenchRow,
  Bm25File,
  PrebuiltBm25,
  QueriesFile,
  RagChunk,
  RecordedHit,
  RecordedQuery,
  VectorsFile,
} from "./types";

export type RagmarkFormat = "fixture" | "export";

// ---------- Formas del export real (solo lo que se lee) ----------

export interface ExportManifest extends Manifest {
  corpus?: { name?: string; documents?: number; chunks?: number; license?: string; license_file?: string };
  embedder?: { spec: string; dim?: number; semantic?: boolean; browser_reproducible?: boolean };
  chunker?: { strategy?: string; size?: number; overlap?: number };
  answers?: { source?: string; by_source?: Record<string, number>; note?: string; claude_gemini?: string };
  files?: Partial<Record<"corpus" | "chunks" | "bm25" | "vectors" | "queries" | "bench" | "search_js", string>>;
}

export interface ExportBm25 extends PrebuiltBm25 {
  format?: string;
  k1: number;
  b: number;
  n_docs?: number;
  tokenizer?: string;
}

export interface ExportChunk {
  id: string;
  file: string;
  index?: number;
  headings?: string[];
  text: string;
}

interface ExportHit {
  rank: number;
  chunk_id: string;
  file?: string;
  score?: number;
  scores?: Partial<Record<"bm25" | "bm25_rank" | "vector" | "vector_rank" | "rrf", number | null>>;
}

interface ExportAnswer {
  text: string;
  source: string;
  generator?: string | null;
  citations?: { marker: number | string; chunk_id: string; supported?: boolean | null; support_score?: number | null }[];
}

export interface ExportQuery {
  id: string;
  question: string;
  lang?: string;
  relevant_files?: string[];
  gold_answers?: string[];
  hit_at_k?: boolean | null;
  chunks?: ExportHit[];
  answer?: ExportAnswer | null;
  /** Ruta de la traza dentro del export, p. ej. "traces/q01.json". */
  trace?: string | null;
}

export interface ExportQueries {
  k?: number;
  retrieval?: string;
  embedder: string;
  queries: ExportQuery[];
}

interface ExportAggregate {
  n?: number;
  mean?: number | null;
  ci_low?: number | null;
  ci_high?: number | null;
}

export interface ExportRun {
  config: string;
  label?: string;
  retriever?: string;
  reranker?: string | null;
  contextual?: boolean;
  embedder?: string;
  llm?: { generation?: string | null; judge?: string | null; contextual?: string | null };
  requires_spend?: boolean;
  status: string;
  reason?: string;
  index?: { chunks?: number; documents?: number };
  retrieval?: {
    n_items?: number;
    sources?: string[];
    aggregates?: Record<string, ExportAggregate | { p50?: number | null; p95?: number | null } | number | null>;
  };
  cost?: { retrieval_usd_per_1k_queries?: number | null };
  sources?: string[];
}

export interface ExportBench {
  meta?: {
    name?: string;
    lang?: string;
    date?: string;
    git_commit?: string;
    python?: string;
    packages?: Record<string, string>;
    embedder?: string;
    k?: number;
    repetitions?: number;
    spend_allowed?: boolean;
  };
  corpora?: { id: string; doc_key?: string; items?: number; items_total?: number; documents?: number }[];
  runs: ExportRun[];
}

// ---------- Detección ----------

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** El manifiesto del export real trae `files`/`embedder`; el de los fixtures solo `items`. */
export function detectFormat(manifest: unknown): RagmarkFormat {
  return isObj(manifest) && (isObj(manifest.files) || isObj(manifest.embedder)) ? "export" : "fixture";
}

export function isExportBm25(x: unknown): x is ExportBm25 {
  return isObj(x) && isObj(x.postings) && Array.isArray(x.ids) && !Array.isArray(x.chunks);
}

export function isExportQueries(x: unknown): x is ExportQueries {
  if (!isObj(x) || !Array.isArray(x.queries)) return false;
  const first = x.queries[0] as Record<string, unknown> | undefined;
  return !("format" in x) || (!!first && ("chunks" in first || "relevant_files" in first));
}

export function isExportBench(x: unknown): x is ExportBench {
  return isObj(x) && Array.isArray(x.runs);
}

// ---------- Rutas ----------

export interface RagmarkPaths {
  bm25: string;
  /** Texto de los chunks; null en los fixtures (va dentro de bm25.json). */
  chunks: string | null;
  vectors: string;
  queries: string;
  bench: string;
}

/** Qué archivos leer según el manifiesto. Sin manifiesto, las rutas de los fixtures. */
export function ragmarkPaths(manifest: unknown): RagmarkPaths {
  const files = detectFormat(manifest) === "export" ? ((manifest as ExportManifest).files ?? {}) : {};
  return {
    bm25: files.bm25 ?? "index/bm25.json",
    chunks: files.chunks ?? (detectFormat(manifest) === "export" ? "index/chunks.json" : null),
    vectors: files.vectors ?? "index/vectors.json",
    queries: files.queries ?? "queries.json",
    bench: files.bench ?? "bench.json",
  };
}

// ---------- BM25 y chunks ----------

/** Chunk del export → chunk de la UI. El primer encabezado es el título del documento. */
export function chunkFromExport(c: ExportChunk): RagChunk {
  const headings = c.headings ?? [];
  return {
    id: c.id,
    doc_id: c.file,
    title: headings[0] ?? c.file,
    section: headings.length > 1 ? headings.slice(1).join(" › ") : null,
    text: c.text,
  };
}

/** ¿El índice reconstruido desde el texto coincide exactamente con los postings exportados? */
export function samePostings(text: Bm25File, pre: PrebuiltBm25): boolean {
  const built = buildBm25(text.chunks, { k1: text.k1, b: text.b, stopwords: text.stopwords });
  if (built.ids.length !== pre.ids.length || built.ids.some((id, i) => id !== pre.ids[i])) return false;
  if (built.docLen.some((n, i) => n !== pre.doc_len[i])) return false;
  if (Math.abs(built.avgdl - pre.avgdl) > 1e-9) return false;
  const terms = Object.keys(pre.postings);
  if (terms.length !== built.postings.size) return false;
  return terms.every((t) => {
    const a = built.postings.get(t);
    const b = pre.postings[t];
    return !!a && a.length === b.length && a.every(([i, tf], j) => i === b[j][0] && tf === b[j][1]);
  });
}

/**
 * Normaliza index/bm25.json. En el export real el texto viene aparte (chunks.json) y el tokenizador
 * de Python no quita stopwords, así que se usa `stopwords: []`. El índice se reconstruye desde el texto,
 * en el orden de `ids` (el desempate depende de ese orden); si no da los mismos postings, o falta el texto,
 * se adjuntan los postings exportados y el motor usa esos.
 */
export function normalizeBm25(raw: unknown, chunksRaw?: unknown): Bm25File | null {
  if (!isObj(raw)) return null;
  if (!isExportBm25(raw)) return Array.isArray(raw.chunks) ? (raw as unknown as Bm25File) : null;

  const pre: PrebuiltBm25 = { ids: raw.ids, doc_len: raw.doc_len, avgdl: raw.avgdl, postings: raw.postings };
  const byId = new Map(
    (Array.isArray(chunksRaw) ? (chunksRaw as ExportChunk[]) : []).map((c) => [c.id, chunkFromExport(c)]),
  );
  const chunks = raw.ids.map(
    (id) => byId.get(id) ?? { id, doc_id: id, title: id, section: null, text: "" },
  );
  const hasText = raw.ids.every((id) => byId.has(id));
  const file: Bm25File = {
    format: raw.format ?? "ragmark-bm25/1",
    k1: raw.k1,
    b: raw.b,
    stopwords: [],
    tokenizer: raw.tokenizer,
    chunks,
  };
  return hasText && samePostings(file, pre) ? file : { ...file, prebuilt: pre };
}

// ---------- Vectores ----------

/** Valida index/vectors.json (mismo formato en fixtures y export). */
export function normalizeVectors(raw: unknown): VectorsFile | null {
  if (!isObj(raw) || typeof raw.embedder !== "string" || !Array.isArray(raw.ids) || !Array.isArray(raw.vectors)) {
    return null;
  }
  if (raw.ids.length !== raw.vectors.length) return null;
  const v = raw as unknown as VectorsFile;
  return { ...v, dim: v.dim ?? v.vectors[0]?.length ?? 0, normalized: v.normalized ?? true };
}

/**
 * Comprueba que el embedder del navegador reproduce los vectores exportados: embebe los primeros
 * chunks con `fakeEmbed` y devuelve la mayor diferencia absoluta. null si no se puede comprobar
 * (embedder no calculable en el navegador o chunks sin texto).
 */
export function browserEmbedderDrift(vectors: VectorsFile, chunks: readonly RagChunk[], sample = 3): number | null {
  const dim = browserEmbedderDim(vectors.embedder);
  if (dim == null || dim !== vectors.dim) return null;
  const textById = new Map(chunks.map((c) => [c.id, c.text]));
  let max = 0;
  let checked = 0;
  for (let i = 0; i < vectors.ids.length && checked < sample; i++) {
    const text = textById.get(vectors.ids[i]);
    if (!text) continue;
    const mine = fakeEmbed(text, dim);
    vectors.vectors[i].forEach((x, j) => (max = Math.max(max, Math.abs(x - mine[j]))));
    checked++;
  }
  return checked ? max : null;
}

/** Tolerancia de la comprobación: los vectores vienen redondeados a 6 decimales. */
export const EMBED_TOLERANCE = 1e-5;

// ---------- Consultas ----------

const traceIdByPath = (manifest: unknown): Map<string, string> =>
  new Map(
    (isObj(manifest) && Array.isArray(manifest.items) ? (manifest.items as ManifestItem[]) : [])
      .filter((i) => i.kind === "trace")
      .map((i) => [i.path, i.id]),
  );

function hitFromExport(h: ExportHit): RecordedHit {
  const s = h.scores ?? {};
  return {
    chunk_id: h.chunk_id,
    bm25: s.bm25 ?? null,
    bm25_rank: s.bm25_rank ?? null,
    vector: s.vector ?? null,
    vector_rank: s.vector_rank ?? null,
    rrf: s.rrf ?? h.score ?? 0,
    rrf_rank: h.rank,
  };
}

function queryFromExport(q: ExportQuery, traces: Map<string, string>): RecordedQuery {
  const a = q.answer;
  return {
    id: q.id,
    question: q.question,
    relevant_doc_ids: q.relevant_files ?? [],
    query_vector: null,
    retrieved: (q.chunks ?? []).map(hitFromExport),
    answer: a
      ? {
          text: a.text,
          source: a.source,
          // En `synthetic` el export pone una descripción del método, no un modelo.
          model: a.source === "synthetic" ? null : (a.generator ?? null),
          citations: (a.citations ?? []).map((c) => ({
            marker: typeof c.marker === "number" ? `[${c.marker}]` : c.marker,
            chunk_id: c.chunk_id,
            supported: c.supported ?? null,
            support_score: c.support_score ?? null,
          })),
          trace_id: q.trace ? (traces.get(q.trace) ?? null) : null,
        }
      : null,
    gold_answers: q.gold_answers ?? [],
    hit_at_k: q.hit_at_k ?? null,
  };
}

const PAID = [
  { name: "Claude", match: /anthropic|claude/i },
  { name: "Gemini", match: /gemini|google|vertex/i },
];

/** "Claude y Gemini: pendiente de corrida real" para los proveedores sin respuestas `live:*`. */
export function pendingRealRunLabel(queries: readonly RecordedQuery[], detail?: string | null): string | null {
  const live = queries.map((q) => q.answer?.source ?? "").filter((s) => s.startsWith("live:"));
  const missing = PAID.filter((p) => !live.some((s) => p.match.test(s))).map((p) => p.name);
  if (!missing.length) return null;
  const base = `${missing.join(" y ")}: pendiente de corrida real`;
  // El export trae p. ej. "pendiente de corrida real (requiere gasto)": se conserva el paréntesis.
  const extra = detail?.match(/\(([^)]+)\)/)?.[1];
  return extra ? `${base} (${extra})` : base;
}

function parseRetrieval(desc: string | undefined): { method: string; topN: number; rrfK: number } {
  return {
    method: desc?.split(":")[0]?.trim() || "hybrid",
    topN: Number(desc?.match(/top-(\d+)/)?.[1] ?? 20),
    rrfK: Number(desc?.match(/RRF k\s*=\s*(\d+)/i)?.[1] ?? 60),
  };
}

/** Normaliza queries.json. Con el export, el manifiesto aporta el source global y los ids de traza. */
export function normalizeQueries(raw: unknown, manifest?: unknown): QueriesFile | null {
  if (!isObj(raw) || !Array.isArray(raw.queries)) return null;
  if (!isExportQueries(raw)) {
    const fx = raw as unknown as QueriesFile;
    return { ...fx, pending_real_run: fx.pending_real_run ?? pendingRealRunLabel(fx.queries) };
  }
  const m = detectFormat(manifest) === "export" ? (manifest as ExportManifest) : null;
  const traces = traceIdByPath(manifest);
  const r = parseRetrieval(raw.retrieval);
  const queries = raw.queries.map((q) => queryFromExport(q, traces));
  return {
    format: "ragmark-queries/export",
    embedder: raw.embedder,
    method: r.method,
    rrf_k: r.rrfK,
    top_n: r.topN,
    k: raw.k,
    source: m?.answers?.source ?? "mixed",
    queries,
    synthetic_note:
      "Línea base extractiva: oraciones del contexto elegidas por coincidencia de palabras, sin LLM. No es salida de un modelo.",
    pending_real_run: pendingRealRunLabel(queries, m?.answers?.claude_gemini),
  };
}

// ---------- Trazas ----------

/** Completa una traza del export con los nombres del contrato de la plataforma. */
export function normalizeTrace(t: Trace): Trace {
  const metrics = t.metrics as Trace["metrics"] & { equivalent_cost_usd_if_claude_haiku_5_5?: number | null };
  const llm = t.steps.find((s) => s.type === "llm");
  return {
    ...t,
    provider: t.provider ?? llm?.provider ?? undefined,
    model: t.model ?? llm?.model ?? undefined,
    metrics: {
      ...metrics,
      cost_usd_equivalent_haiku: metrics.cost_usd_equivalent_haiku ?? metrics.equivalent_cost_usd_if_claude_haiku_5_5 ?? null,
    },
  };
}

// ---------- Benchmark ----------

const EXPORT_METRICS: BenchMetric[] = [
  { key: "recall_at_5", label: "Recall@5", better: "higher", note: "A nivel documento (archivo). Media con IC 95 %." },
  { key: "mrr", label: "MRR@10", better: "higher", note: "Media con IC 95 %." },
  { key: "faithfulness", label: "Faithfulness", better: "higher", note: "Juez LLM sobre la respuesta generada." },
  { key: "latency_p50_ms", label: "Latencia p50", better: "lower", unit: "ms", note: "Recuperación: embedding de la consulta + búsqueda." },
  { key: "usd_per_1k", label: "USD / 1.000 consultas", better: "lower", unit: "USD", note: "Solo recuperación." },
];

/** Nombres en español de las configuraciones conocidas; si el proyecto agrega otras, queda su `label`. */
const CONFIG_ES: Record<string, string> = {
  "Vector only (baseline)": "Solo vector (línea base)",
  "Vector only, fake hashing embedder (browser demo index)": "Solo vector, embedder fake (índice de la demo)",
  "BM25 only": "Solo BM25",
  "Hybrid BM25 + vector + RRF": "Híbrido BM25 + vector + RRF",
  "Hybrid with the fake hashing embedder (same as the browser demo)": "Híbrido con embedder fake (igual que en tu navegador)",
  "Hybrid + contextual retrieval (local Ollama)": "Híbrido + contextual retrieval (Ollama local)",
  "Hybrid + local reranker": "Híbrido + reranker local",
  "Full context (whole corpus in the prompt)": "Contexto completo (todo el corpus en el prompt)",
  "Closed-book (no retrieval), contamination control": "Libro cerrado (sin recuperación), control de contaminación",
  "Vertex AI RAG Engine, default parameters": "Vertex AI RAG Engine, parámetros por defecto",
  "C1 with the V1 embedding (engine vs embedding control)": "C1 con el embedding de V1 (control motor frente a embedding)",
};

const RETRIEVER_ES: Record<string, string> = {
  vector: "vector",
  bm25: "BM25",
  hybrid: "híbrido",
  full: "sin recuperación, todo el corpus en el prompt",
  none: "sin recuperación",
  vertex: "Vertex AI RAG Engine",
};

function runDescription(r: ExportRun): string {
  const parts = [`Recuperación: ${RETRIEVER_ES[r.retriever ?? ""] ?? r.retriever ?? "—"}`];
  if (r.embedder && (r.retriever === "vector" || r.retriever === "hybrid")) parts.push(`embedder ${r.embedder}`);
  if (r.reranker) parts.push(`reranker ${r.reranker}`);
  if (r.llm?.contextual) parts.push(`contexto con ${r.llm.contextual}`);
  if (r.llm?.generation) parts.push(`generación con ${r.llm.generation}`);
  if (r.llm?.judge) parts.push(`juez ${r.llm.judge}`);
  return parts.join(" · ") + ".";
}

const agg = (r: ExportRun, key: string): ExportAggregate | null => {
  const a = r.retrieval?.aggregates?.[key];
  return isObj(a) && "mean" in a ? (a as ExportAggregate) : null;
};

const SPEND = "pendiente: requiere gasto";

function rowFromRun(r: ExportRun, dataset: string): BenchRow {
  const base = {
    id: r.config,
    config: CONFIG_ES[r.label ?? ""] ?? r.label ?? r.config,
    description: runDescription(r),
    source: (r.sources ?? r.retrieval?.sources ?? []).join(", "),
    dataset,
    requires_spend: !!r.requires_spend,
  };
  if (r.status !== "done") {
    let reason = r.reason ?? (r.requires_spend ? SPEND : `pendiente: estado ${r.status}`);
    if (r.requires_spend && !/requiere gasto/i.test(reason)) reason = `${SPEND} (${reason})`;
    return {
      ...base,
      status: "pending",
      pending_reason: reason,
      n_questions: null,
      recall_at_5: null,
      mrr: null,
      faithfulness: null,
      latency_p50_ms: null,
      usd_per_1k: null,
    };
  }
  const recall = agg(r, "recall@5");
  const mrr = agg(r, "mrr@10");
  const lat = r.retrieval?.aggregates?.latency_ms;
  const p50 = isObj(lat) && typeof lat.p50 === "number" ? lat.p50 : null;
  const usd = r.cost?.retrieval_usd_per_1k_queries ?? null;
  const ci: Partial<Record<BenchMetricKey, [number, number]>> = {};
  if (recall?.ci_low != null && recall.ci_high != null) ci.recall_at_5 = [recall.ci_low, recall.ci_high];
  if (mrr?.ci_low != null && mrr.ci_high != null) ci.mrr = [mrr.ci_low, mrr.ci_high];
  const null_reasons: Partial<Record<BenchMetricKey, string>> = {
    faithfulness: r.llm?.judge
      ? "El export no trae faithfulness para esta corrida."
      : "Requiere un juez LLM; esta corrida solo mide recuperación.",
  };
  if (recall?.mean == null) null_reasons.recall_at_5 = "El export no trae recall@5.";
  if (mrr?.mean == null) null_reasons.mrr = "El export no trae MRR@10.";
  if (p50 == null) null_reasons.latency_p50_ms = "El export no trae latencia.";
  if (usd == null) null_reasons.usd_per_1k = "El export no trae costo.";
  return {
    ...base,
    status: "ok",
    n_questions: r.retrieval?.n_items ?? null,
    recall_at_5: recall?.mean ?? null,
    mrr: mrr?.mean ?? null,
    faithfulness: null,
    latency_p50_ms: p50,
    usd_per_1k: usd,
    null_reasons,
    ci,
  };
}

/** Normaliza bench.json. Con el export, el manifiesto aporta licencia del corpus y embedder del navegador. */
export function normalizeBench(raw: unknown, manifest?: unknown): BenchFile | null {
  if (!isObj(raw)) return null;
  if (!isExportBench(raw)) return Array.isArray(raw.rows) ? (raw as unknown as BenchFile) : null;

  const m = detectFormat(manifest) === "export" ? (manifest as ExportManifest) : null;
  const meta = raw.meta ?? {};
  const corpus = raw.corpora?.[0];
  const name = meta.name ?? corpus?.id ?? m?.corpus?.name ?? "—";
  const nQuestions = corpus?.items ?? corpus?.items_total ?? 0;
  const nDocs = corpus?.documents ?? m?.corpus?.documents ?? 0;
  const nChunks = raw.runs.find((r) => r.index?.chunks != null)?.index?.chunks ?? m?.corpus?.chunks ?? 0;
  const datasetLabel = `${name} (${nDocs} docs, ${nQuestions} preguntas)`;
  const rows = raw.runs.map((r) => rowFromRun(r, datasetLabel));

  const notes: string[] = [];
  const pkg = meta.packages?.ragmark ? `ragmark ${meta.packages.ragmark}` : "ragmark";
  notes.push(
    `Corrida local del ${meta.date?.slice(0, 10) ?? "—"} con ${pkg}` +
      (meta.git_commit && meta.git_commit !== "uncommitted" ? ` (commit ${meta.git_commit})` : " (código sin commit)") +
      (meta.python ? `, Python ${meta.python}` : "") +
      (meta.spend_allowed === false ? ", sin gasto autorizado." : "."),
  );
  if (corpus) {
    const key = corpus.doc_key === "file name" ? "archivo" : (corpus.doc_key ?? "documento");
    notes.push(`Corpus ${name}: ${nDocs} documentos y ${nQuestions} preguntas etiquetadas a mano; relevancia a nivel de ${key}.`);
  }
  notes.push("Entre corchetes, intervalo de confianza del 95 % (bootstrap de ragmark sobre las preguntas).");
  notes.push("Latencia p50: recuperación en CPU local (embedding de la consulta + búsqueda), sin generación ni red.");
  const browserSpec = m?.embedder?.spec;
  if (browserSpec && rows.some((r) => r.source.includes(browserSpec))) {
    const ids = raw.runs.filter((r) => r.embedder === browserSpec && r.status === "done").map((r) => r.config);
    notes.push(
      `${ids.join(" y ")} usan ${browserSpec}, el mismo embedder de la búsqueda en vivo; ` +
        `las demás filas con vector usan ${meta.embedder ?? "otro embedder"}, que el navegador no puede calcular.`,
    );
  }
  if (m?.answers?.claude_gemini) notes.push(`Claude y Gemini: ${m.answers.claude_gemini}.`);

  return {
    format: "ragmark-bench/export",
    generated_at: meta.date ?? "",
    source: "local:ragmark",
    dataset: {
      name,
      lang: meta.lang ?? "es",
      n_docs: nDocs,
      n_chunks: nChunks,
      n_questions: nQuestions,
      license: m?.corpus?.license ?? "—",
    },
    notes,
    metrics: EXPORT_METRICS,
    rows,
  };
}

// ---------- Todo junto ----------

export interface CorpusInfo {
  name: string;
  license: string;
  /** Complemento de "N chunks de M documentos …". */
  description: string;
  searchLabel: string;
  placeholder: string;
}

export interface RagmarkData {
  format: RagmarkFormat;
  bm25: Bm25File | null;
  queries: QueriesFile | null;
  bench: BenchFile | null;
  traces: Trace[];
  corpus: CorpusInfo;
  /** `source` para rotular índice, embeddings y corpus. */
  sources: { index: string; vectors: string; corpus: string };
  /** null = el manifiesto no lo dice; la UI decide por el spec del embedder. */
  browserReproducible: boolean | null;
  paths: RagmarkPaths;
}

export interface RagmarkRaw {
  manifest: unknown;
  bm25: unknown;
  chunks?: unknown;
  queries: unknown;
  bench: unknown;
  traces?: Trace[];
}

const FIXTURE_CORPUS: CorpusInfo = {
  name: "ragmark-fixture-es",
  license: "CC0",
  description: "de una tienda ficticia",
  searchLabel: "Pregunta sobre las políticas de la tienda",
  placeholder: "Ej.: ¿cuánto cuesta el envío a Arequipa?",
};

/** Detecta el formato y normaliza todo lo que lee la demo. */
export function normalizeRagmark(raw: RagmarkRaw): RagmarkData {
  const format = detectFormat(raw.manifest);
  const manifest = raw.manifest as ExportManifest | null;
  const sourceOf = (path: string) => manifest?.items?.find((i) => i.path === path)?.source;
  const queries = normalizeQueries(raw.queries, raw.manifest);
  const bench = normalizeBench(raw.bench, raw.manifest);
  const common = {
    format,
    bm25: normalizeBm25(raw.bm25, raw.chunks),
    queries,
    bench,
    traces: (raw.traces ?? []).map(normalizeTrace),
    paths: ragmarkPaths(raw.manifest),
  };
  if (format === "fixture") {
    return {
      ...common,
      corpus: { ...FIXTURE_CORPUS, license: bench?.dataset.license ?? FIXTURE_CORPUS.license },
      sources: {
        index: sourceOf("index/bm25.json") ?? "unknown",
        vectors: sourceOf("index/vectors.json") ?? "unknown",
        corpus: sourceOf("corpus/LICENSE.md") ?? "unknown",
      },
      browserReproducible: null,
    };
  }
  const spec = manifest?.embedder?.spec ?? (isObj(raw.queries) ? String(raw.queries.embedder ?? "") : "");
  const name = manifest?.corpus?.name ?? "ragmark";
  return {
    ...common,
    corpus: {
      name,
      license: manifest?.corpus?.license ?? "—",
      description: "en español sobre técnicas de RAG (BM25, embeddings, RRF, chunking, reranking, evaluación…)",
      searchLabel: "Pregunta sobre el corpus de técnicas de RAG",
      placeholder: "Ej.: ¿cuándo conviene usar un reranker?",
    },
    sources: { index: "local:ragmark", vectors: spec ? `local:${spec}` : "unknown", corpus: `local:${name}` },
    browserReproducible: manifest?.embedder?.browser_reproducible ?? null,
  };
}
