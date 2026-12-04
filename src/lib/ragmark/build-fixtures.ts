// Genera fixtures/ragmark/ (índices, consultas grabadas, benchmark y trazas) desde fixtures/ragmark/corpus/.
// Usa el mismo motor que el navegador (engine.ts), así los puntajes grabados coinciden con la búsqueda en vivo.
//
//   node src/lib/ragmark/build-fixtures.ts
//
// Todo lo que escribe es source "synthetic": corpus propio, respuestas redactadas a mano y métricas
// medidas sobre ese corpus. No llama a ningún modelo. El export real del proyecto reemplaza estos archivos.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createEngine,
  fakeEmbed,
  fold,
  reciprocalRank,
  recallAtK,
  search,
  SPANISH_STOPWORDS,
  type Method,
} from "./engine.ts";
import type { BenchFile, Bm25File, QueriesFile, RagChunk, RecordedQuery, VectorsFile } from "./types.ts";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures/ragmark");
const CORPUS = path.join(OUT, "corpus");
const EMBEDDER = "fake:256";
const DIM = 256;
const GENERATED_AT = "2026-12-03T00:00:00Z";
const TOP_N = 20;
const RRF_K = 60;
const RECORDED = 5;

const round = (n: number, d = 6) => Math.round(n * 10 ** d) / 10 ** d;
const slug = (s: string) => fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// ---------- Chunking por encabezado "## " ----------

const chunks: RagChunk[] = [];
const docFiles = readdirSync(CORPUS).filter((f) => f.endsWith(".md") && f !== "LICENSE.md").sort();
for (const file of docFiles) {
  const md = readFileSync(path.join(CORPUS, file), "utf8").replace(/\r\n/g, "\n");
  const title = /^# (.+)$/m.exec(md)?.[1].trim() ?? file;
  for (const part of md.split(/^## /m).slice(1)) {
    const [heading, ...body] = part.split("\n");
    const text = body.join("\n").trim();
    if (!text) continue;
    chunks.push({ id: `${file}#${slug(heading)}`, doc_id: file, title, section: heading.trim(), text });
  }
}

const vectors = chunks.map((c) => fakeEmbed(c.text, DIM).map((v) => round(v)));
const engine = createEngine(chunks, { k1: 1.2, b: 0.75, stopwords: SPANISH_STOPWORDS }, { ids: chunks.map((c) => c.id), vectors });

// ---------- Consultas con respuesta redactada a mano (synthetic) ----------

interface QuerySpec {
  id: string;
  question: string;
  relevant: string[];
  answer: string;
  cites: string[];
}

const SPECS: QuerySpec[] = [
  {
    id: "q01",
    question: "¿Cuántos días tengo para devolver un producto?",
    relevant: ["devoluciones.md"],
    answer:
      "Tienes 30 días calendario desde la entrega, con el producto sin uso, con etiquetas y en su empaque original [1]. Después de la revisión, el reembolso vuelve al mismo medio de pago en 5 a 10 días hábiles [2].",
    cites: ["devoluciones.md#plazo-y-condiciones", "devoluciones.md#reembolso"],
  },
  {
    id: "q02",
    question: "¿El envío es gratis a provincias?",
    relevant: ["envios.md"],
    answer:
      "No de forma permanente: en provincias el envío gratis solo aplica durante campañas anunciadas en la web; fuera de ellas siempre se cobra [1]. En Lima Metropolitana es gratis desde S/ 199 [1].",
    cites: ["envios.md#envio-gratis"],
  },
  {
    id: "q03",
    question: "Me llegó la licuadora rota, ¿qué hago?",
    relevant: ["producto-danado.md"],
    answer:
      "Repórtalo dentro de las 48 horas siguientes a la entrega, desde Mi cuenta o por chat, con fotos del producto, del empaque y de la etiqueta del envío [1].",
    cites: ["producto-danado.md#reportar-el-problema"],
  },
  {
    id: "q04",
    question: "¿Puedo pagar en cuotas sin intereses?",
    relevant: ["pagos.md"],
    answer:
      "Sí: en 3 o 6 cuotas sin intereses con tarjetas de crédito de bancos participantes, en compras desde S/ 300 [1]. El banco puede cobrar comisiones propias que no dependen de la tienda [1].",
    cites: ["pagos.md#cuotas-sin-intereses"],
  },
  {
    id: "q05",
    question: "Necesito factura con el RUC de mi empresa",
    relevant: ["comprobantes.md"],
    answer:
      "Elige Factura al pagar e ingresa el RUC y la razón social [1]. Hazlo antes de confirmar: una boleta ya emitida no se puede cambiar por factura [2].",
    cites: ["comprobantes.md#pedir-factura", "comprobantes.md#cambiar-boleta-por-factura"],
  },
  {
    id: "q06",
    question: "¿Cuándo vencen mis puntos?",
    relevant: ["puntos.md"],
    answer:
      "Vencen a los 12 meses de haberse ganado; los que están por vencer aparecen en Mi cuenta con 30 días de anticipación [1].",
    cites: ["puntos.md#vencimiento"],
  },
  {
    id: "q07",
    question: "¿Qué no cubre la garantía?",
    relevant: ["garantia.md"],
    answer:
      "No cubre golpes, caídas, contacto con líquidos, desgaste normal por uso ni reparaciones hechas por terceros; tampoco la pérdida de datos guardados en el equipo [1].",
    cites: ["garantia.md#que-no-cubre-la-garantia"],
  },
  {
    id: "q08",
    question: "¿Puedo cancelar un pedido que ya pagué?",
    relevant: ["pedidos.md"],
    answer:
      "Sí, desde Mi cuenta, mientras esté en estado recibido, pagado o en preparación [1]. Si ya fue despachado no se puede cancelar: recíbelo y pide la devolución dentro de los 30 días [2].",
    cites: ["pedidos.md#cancelar-un-pedido", "pedidos.md#pedido-ya-despachado"],
  },
  {
    id: "q09",
    question: "Si otra persona recoge mi pedido en tienda, ¿qué debe llevar?",
    relevant: ["recojo-en-tienda.md"],
    answer:
      "Debe llevar su documento de identidad, una copia del tuyo y una autorización simple firmada por el titular de la compra, además del número de pedido [1].",
    cites: ["recojo-en-tienda.md#que-necesitas-llevar"],
  },
  {
    id: "q10",
    question: "¿Cómo elimino mi cuenta y mis datos?",
    relevant: ["datos-personales.md"],
    answer:
      "Entra a Mi cuenta, Privacidad, y elige Eliminar cuenta, o escribe al correo de privacidad [1]. Estas solicitudes se responden en un máximo de 20 días hábiles [2].",
    cites: ["datos-personales.md#eliminar-la-cuenta", "datos-personales.md#plazo-de-respuesta"],
  },
];

const ids = new Set(chunks.map((c) => c.id));
const queries: RecordedQuery[] = SPECS.map((s) => {
  for (const c of s.cites) if (!ids.has(c)) throw new Error(`${s.id}: la cita ${c} no existe en el índice`);
  const qv = fakeEmbed(s.question, DIM);
  const res = search(engine, s.question, { method: "hybrid", queryVector: qv, topN: TOP_N, rrfK: RRF_K, limit: RECORDED });
  const got = new Set(res.hits.map((h) => h.chunk.id));
  // Una respuesta solo puede citar lo que entró al contexto.
  for (const c of s.cites) if (!got.has(c)) throw new Error(`${s.id}: la cita ${c} no está en el top-${RECORDED} recuperado`);
  return {
    id: s.id,
    question: s.question,
    relevant_doc_ids: s.relevant,
    query_vector: qv.map((v) => round(v)),
    retrieved: res.hits.map((h) => ({
      chunk_id: h.chunk.id,
      bm25: h.bm25 ? round(h.bm25.score, 4) : null,
      bm25_rank: h.bm25?.rank ?? null,
      vector: h.vector ? round(h.vector.score, 4) : null,
      vector_rank: h.vector?.rank ?? null,
      rrf: round(h.rrf!.score, 5),
      rrf_rank: h.rrf!.rank,
    })),
    answer: {
      text: s.answer,
      source: "synthetic",
      model: null,
      citations: [...new Set(s.answer.match(/\[\d+\]/g) ?? [])].map((marker) => ({
        marker,
        chunk_id: s.cites[Number(marker.slice(1, -1)) - 1],
      })),
      trace_id: s.id === "q01" || s.id === "q03" ? `ragmark-${s.id}` : null,
    },
  };
});

// ---------- Benchmark de recuperación sobre el corpus de fixture ----------

function measure(method: Method) {
  const recalls: number[] = [];
  const rrs: number[] = [];
  const times: number[] = [];
  for (const s of SPECS) {
    const qv = fakeEmbed(s.question, DIM);
    const res = search(engine, s.question, { method, queryVector: qv, topN: TOP_N, rrfK: RRF_K, limit: 10 });
    const docs = res.hits.map((h) => h.chunk.doc_id);
    recalls.push(recallAtK(docs, s.relevant, 5));
    rrs.push(reciprocalRank(docs, s.relevant, 10));
    // Latencia de recuperación en proceso (embeber la consulta + buscar), mediana de 200 repeticiones.
    const reps: number[] = [];
    for (let i = 0; i < 200; i++) {
      const t0 = performance.now();
      search(engine, s.question, { method, queryVector: fakeEmbed(s.question, DIM), topN: TOP_N, rrfK: RRF_K, limit: 10 });
      reps.push(performance.now() - t0);
    }
    times.push(median(reps));
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return { recall: round(mean(recalls), 3), mrr: round(mean(rrs), 3), p50: round(median(times), 3) };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const DATASET = `ragmark-fixture-es (${docFiles.length} docs, ${SPECS.length} preguntas)`;
const noFaith = { faithfulness: "Requiere un juez LLM; esta corrida no genera respuestas." };
const measuredRow = (id: string, config: string, description: string, method: Method) => {
  const m = measure(method);
  return {
    id,
    config,
    description,
    status: "ok" as const,
    source: "synthetic",
    dataset: DATASET,
    n_questions: SPECS.length,
    recall_at_5: m.recall,
    mrr: m.mrr,
    faithfulness: null,
    latency_p50_ms: m.p50,
    usd_per_1k: 0,
    null_reasons: noFaith,
  };
};
const pendingRow = (id: string, config: string, description: string, reason: string) => ({
  id,
  config,
  description,
  status: "pending" as const,
  pending_reason: reason,
  source: "synthetic",
  dataset: DATASET,
  n_questions: null,
  recall_at_5: null,
  mrr: null,
  faithfulness: null,
  latency_p50_ms: null,
  usd_per_1k: null,
});

const bench: BenchFile = {
  format: "ragmark-bench/1",
  generated_at: GENERATED_AT,
  source: "synthetic",
  dataset: {
    name: "ragmark-fixture-es",
    lang: "es",
    n_docs: docFiles.length,
    n_chunks: chunks.length,
    n_questions: SPECS.length,
    license: "CC0-1.0",
  },
  notes: [
    "Corpus y preguntas de ejemplo (tienda ficticia), no MIRACL ni SQuAD: sirve para ver el formato, no para sacar conclusiones.",
    `Filas medidas con el mismo motor TypeScript del navegador y el embedder ${EMBEDDER} (hashing, sin semántica real).`,
    "Latencia: mediana de recuperación en proceso (Node, CPU local), sin red ni generación.",
    "USD por 1.000 consultas: solo recuperación local, sin generación; por eso es 0.",
  ],
  metrics: [
    { key: "recall_at_5", label: "Recall@5", better: "higher", note: "A nivel documento." },
    { key: "mrr", label: "MRR@10", better: "higher" },
    { key: "faithfulness", label: "Faithfulness", better: "higher", note: "Juez LLM por afirmaciones." },
    { key: "latency_p50_ms", label: "Latencia p50", better: "lower", unit: "ms" },
    { key: "usd_per_1k", label: "USD / 1.000 consultas", better: "lower", unit: "USD" },
  ],
  rows: [
    measuredRow("C1", "Solo vector", `Coseno sobre embeddings ${EMBEDDER}.`, "vector"),
    measuredRow("C2", "Solo BM25", "Okapi BM25, k1 = 1,2 y b = 0,75.", "bm25"),
    measuredRow("C3", "Híbrido RRF", `BM25 + vector, RRF k = ${RRF_K} sobre el top-${TOP_N} de cada uno.`, "hybrid"),
    pendingRow(
      "C5",
      "Híbrido + reranker",
      "C3 más un reranker cross-encoder sobre el top-20.",
      "Pendiente: requiere gasto (Voyage rerank) o aprobar la descarga de un reranker local.",
    ),
    pendingRow(
      "C6",
      "Modo completo",
      "Todo el corpus en el contexto del generador, sin recuperación.",
      "Pendiente: requiere gasto (generación con Claude Haiku 5.5).",
    ),
    pendingRow(
      "V1",
      "Vertex AI RAG Engine",
      "Servicio gestionado de Google Cloud con gemini-embedding-001.",
      "Pendiente: requiere gasto (Vertex AI).",
    ),
  ],
};

// ---------- Trazas (synthetic, forma del contrato) ----------

function traceFor(q: RecordedQuery) {
  const hits = q.retrieved;
  const context = hits.map((h, i) => `[${i + 1}] ${chunks.find((c) => c.id === h.chunk_id)!.text}`).join("\n");
  const prompt = `Responde solo con el contexto y cita con [n].\n\n${context}\n\nPregunta: ${q.question}`;
  const tokensIn = Math.ceil(prompt.length / 4);
  const tokensOut = Math.ceil(q.answer!.text.length / 4);
  return {
    id: `ragmark-${q.id}`,
    title: `RAG híbrido: ${q.question}`,
    source: "synthetic",
    input: q.question,
    provider: "ollama",
    model: "llama3.2:3b",
    steps: [
      {
        type: "retrieval",
        provider: null,
        model: null,
        started_ms: 0,
        duration_ms: 4,
        content: `BM25 + vector (${EMBEDDER}) con RRF k=${RRF_K}; ${hits.length} chunks al contexto.`,
        data: { method: "hybrid", rrf_k: RRF_K, top_n: TOP_N, hits },
      },
      {
        type: "llm",
        provider: "ollama",
        model: "llama3.2:3b",
        started_ms: 4,
        duration_ms: 2600,
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        cost_usd_estimated: 0,
        price_source: null,
        content: q.answer!.text,
        data: {
          nota: "Traza de ejemplo hecha a mano: la respuesta no salió de un modelo. Tokens estimados como caracteres / 4.",
          citations: q.answer!.citations,
        },
      },
    ],
    output: q.answer!.text,
    metrics: {
      latency_ms: 2604,
      ttft_ms: 900,
      tokens_total: tokensIn + tokensOut,
      cost_usd_estimated: 0,
      cost_usd_equivalent_haiku: null,
      price_source: null,
    },
  };
}

const traces = queries.filter((q) => q.answer?.trace_id).map(traceFor);

// ---------- Escritura ----------

const write = (rel: string, data: unknown, compact = false) => {
  const file = path.join(OUT, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, (compact ? JSON.stringify(data) : JSON.stringify(data, null, 2)) + "\n");
};

const bm25File: Bm25File = {
  format: "ragmark-bm25/1",
  k1: 1.2,
  b: 0.75,
  stopwords: [...SPANISH_STOPWORDS],
  tokenizer: "minúsculas, NFKD, sin marcas diacríticas, \\w+, sin stopwords",
  chunks,
};
const vectorsFile: VectorsFile = {
  format: "ragmark-vectors/1",
  embedder: EMBEDDER,
  dim: DIM,
  normalized: true,
  ids: chunks.map((c) => c.id),
  vectors,
};
const queriesFile: QueriesFile = {
  format: "ragmark-queries/1",
  embedder: EMBEDDER,
  method: "hybrid",
  rrf_k: RRF_K,
  top_n: TOP_N,
  source: "synthetic",
  queries,
};

write("index/bm25.json", bm25File);
write("index/vectors.json", vectorsFile, true);
write("queries.json", queriesFile);
write("bench.json", bench);
for (const t of traces) write(`traces/${t.id}.json`, t);
write("manifest.json", {
  project: "ragmark",
  version: "0.1.0",
  generated_at: GENERATED_AT,
  repo_url: "https://github.com/danielyatacoblas/ragmark",
  items: [
    { id: "corpus", title: `Corpus de ejemplo (${docFiles.length} documentos, CC0)`, kind: "corpus", path: "corpus/LICENSE.md", source: "synthetic" },
    { id: "bm25", title: `Índice BM25 (${chunks.length} chunks)`, kind: "index", path: "index/bm25.json", source: "synthetic" },
    { id: "vectors", title: `Embeddings ${EMBEDDER}`, kind: "index", path: "index/vectors.json", source: "synthetic" },
    { id: "queries", title: `${queries.length} consultas con respuesta y citas`, kind: "queries", path: "queries.json", source: "synthetic" },
    { id: "bench", title: "Benchmark por configuración", kind: "bench", path: "bench.json", source: "synthetic" },
    ...traces.map((t) => ({ id: t.id, title: t.title, kind: "trace", path: `traces/${t.id}.json`, source: t.source })),
  ],
});

console.log(`✓ ${docFiles.length} docs, ${chunks.length} chunks, ${queries.length} consultas, ${traces.length} trazas → ${path.relative(process.cwd(), OUT)}`);
for (const r of bench.rows.filter((r) => r.status === "ok")) {
  console.log(`  ${r.id} ${r.config}: recall@5=${r.recall_at_5} mrr=${r.mrr} p50=${r.latency_p50_ms} ms`);
}
