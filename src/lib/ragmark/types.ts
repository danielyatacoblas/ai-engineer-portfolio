// Formas normalizadas que usa la UI de la demo de ragmark.
// Los fixtures (fixtures/ragmark/, especificados en FORMATO.md) ya vienen así; el export real del proyecto
// trae otro formato y `adapt.ts` lo convierte a estas mismas formas. Los campos marcados como opcionales
// solo los llena el export real.

/** Un fragmento (chunk) indexado. `text` es exactamente lo que se indexa con BM25 y se embebe. */
export interface RagChunk {
  id: string;
  doc_id: string;
  /** Título del documento. */
  title: string;
  /** Ruta de encabezados dentro del documento, p. ej. "Plazo y condiciones". */
  section?: string | null;
  text: string;
}

/** index/bm25.json */
export interface Bm25File {
  format: string;
  k1: number;
  b: number;
  /** Si existe, el navegador usa esta lista; `[]` desactiva stopwords. Si falta, usa la lista española por defecto. */
  stopwords?: string[];
  tokenizer?: string;
  chunks: RagChunk[];
  /**
   * Índice invertido tal como lo exportó el proyecto. Solo viaja si reconstruirlo desde `chunks[].text`
   * no da lo mismo (o si el export no trae el texto); el motor lo usa en vez de reindexar.
   */
  prebuilt?: PrebuiltBm25 | null;
}

/** Postings del export real: `postings[término] = [[índice del chunk, tf], …]`. */
export interface PrebuiltBm25 {
  ids: string[];
  doc_len: number[];
  avgdl: number;
  postings: Record<string, [number, number][]>;
}

/** index/vectors.json */
export interface VectorsFile {
  format: string;
  /** Spec del embedder, igual que en el proyecto: "fake:256", "bge-m3", "st:<modelo>". */
  embedder: string;
  dim: number;
  normalized: boolean;
  ids: string[];
  vectors: number[][];
  /** Solo export real: si el embedder captura significado (el `fake` no). */
  semantic?: boolean;
  /** Solo export real: descripción del algoritmo del embedder. */
  algorithm?: string;
}

export interface RecordedHit {
  chunk_id: string;
  bm25: number | null;
  bm25_rank: number | null;
  vector: number | null;
  vector_rank: number | null;
  rrf: number;
  rrf_rank: number;
}

export interface RecordedCitation {
  /** Marcador tal como aparece en el texto de la respuesta, p. ej. "[1]". */
  marker: string;
  chunk_id: string;
  /** Solo export real: si el chunk citado respalda la frase (verificación automática de ragmark). */
  supported?: boolean | null;
  support_score?: number | null;
}

export interface RecordedAnswer {
  text: string;
  /** Mismo vocabulario que las trazas: "synthetic", "ollama:<modelo>", "live:<proveedor>:<modelo>". */
  source: string;
  model?: string | null;
  citations: RecordedCitation[];
  trace_id?: string | null;
}

export interface RecordedQuery {
  id: string;
  question: string;
  /** Documentos relevantes etiquetados a mano (para recall/MRR). */
  relevant_doc_ids: string[];
  /** Vector de la consulta con el embedder del índice. Permite el método vector aunque el navegador no pueda embeber. */
  query_vector?: number[] | null;
  retrieved: RecordedHit[];
  answer: RecordedAnswer | null;
  /** Solo export real: respuestas de referencia y si algún documento relevante quedó en el top-k. */
  gold_answers?: string[];
  hit_at_k?: boolean | null;
}

/** queries.json */
export interface QueriesFile {
  format: string;
  embedder: string;
  method: string;
  rrf_k: number;
  top_n: number;
  source: string;
  queries: RecordedQuery[];
  /** Cuántos chunks entran al contexto (top-k). */
  k?: number;
  /** Qué significa `synthetic` en este archivo; sin él, la UI asume respuestas redactadas a mano. */
  synthetic_note?: string | null;
  /** Rótulo para Claude y Gemini mientras no haya respuestas `live:*`. */
  pending_real_run?: string | null;
}

export type BenchMetricKey = "recall_at_5" | "mrr" | "faithfulness" | "latency_p50_ms" | "usd_per_1k";

export interface BenchMetric {
  key: BenchMetricKey;
  label: string;
  better: "higher" | "lower";
  unit?: string | null;
  note?: string | null;
}

export interface BenchRow {
  id: string;
  config: string;
  description?: string | null;
  /** "ok": medido. "pending": no corrido (los números van en null). */
  status: "ok" | "pending";
  pending_reason?: string | null;
  source: string;
  dataset: string;
  n_questions: number | null;
  recall_at_5: number | null;
  mrr: number | null;
  faithfulness: number | null;
  latency_p50_ms: number | null;
  usd_per_1k: number | null;
  /** Motivo de una celda vacía en una fila medida, por métrica. */
  null_reasons?: Partial<Record<BenchMetricKey, string>> | null;
  /** Solo export real: intervalo de confianza [bajo, alto] por métrica. */
  ci?: Partial<Record<BenchMetricKey, [number, number]>> | null;
  /** Solo export real: si la corrida necesita gastar en una API paga. */
  requires_spend?: boolean;
}

/** bench.json */
export interface BenchFile {
  format: string;
  generated_at: string;
  source: string;
  dataset: { name: string; lang: string; n_docs: number; n_chunks: number; n_questions: number; license: string };
  notes: string[];
  metrics: BenchMetric[];
  rows: BenchRow[];
}
