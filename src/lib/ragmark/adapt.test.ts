import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Trace } from "../contract";
import {
  browserEmbedderDrift,
  detectFormat,
  EMBED_TOLERANCE,
  normalizeBench,
  normalizeBm25,
  normalizeQueries,
  normalizeRagmark,
  normalizeVectors,
  pendingRealRunLabel,
  ragmarkPaths,
  type ExportBm25,
  type RagmarkRaw,
} from "./adapt";
import { browserEmbedderDim, createEngine, fakeEmbed, search } from "./engine";

// Carga las dos fuentes reales de datos: los fixtures de la plataforma y el export del proyecto
// que sync-demos copió a public/demos/ragmark/.

const ROOT = process.cwd();
const FIXTURE_DIR = path.join(ROOT, "fixtures", "ragmark");
const EXPORT_DIR = path.join(ROOT, "public", "demos", "ragmark");

const readJson = (dir: string, rel: string): unknown => JSON.parse(readFileSync(path.join(dir, rel), "utf8"));

function loadRaw(dir: string): RagmarkRaw {
  const manifest = readJson(dir, "manifest.json");
  const p = ragmarkPaths(manifest);
  const traces = ((manifest as { items: { kind: string; path: string }[] }).items ?? [])
    .filter((i) => i.kind === "trace")
    .map((i) => readJson(dir, i.path) as Trace);
  return {
    manifest,
    bm25: readJson(dir, p.bm25),
    chunks: p.chunks ? readJson(dir, p.chunks) : undefined,
    queries: readJson(dir, p.queries),
    bench: readJson(dir, p.bench),
    traces,
  };
}

const fixtureRaw = loadRaw(FIXTURE_DIR);
const exportRaw = loadRaw(EXPORT_DIR);
const fixture = normalizeRagmark(fixtureRaw);
const real = normalizeRagmark(exportRaw);

describe("detección de formato", () => {
  it("distingue fixtures de export real", () => {
    expect(detectFormat(fixtureRaw.manifest)).toBe("fixture");
    expect(detectFormat(exportRaw.manifest)).toBe("export");
    expect(detectFormat(null)).toBe("fixture");
  });

  it("toma las rutas del bloque files del manifiesto", () => {
    expect(ragmarkPaths(fixtureRaw.manifest).chunks).toBeNull();
    expect(ragmarkPaths(exportRaw.manifest)).toMatchObject({
      bm25: "index/bm25.json",
      chunks: "index/chunks.json",
      vectors: "index/vectors.json",
    });
  });
});

describe("fixtures: pasan sin cambios", () => {
  it("bm25, consultas y bench conservan su forma", () => {
    expect(fixture.format).toBe("fixture");
    expect(fixture.bm25).toBe(fixtureRaw.bm25);
    expect(fixture.bm25!.prebuilt).toBeUndefined();
    expect(fixture.queries!.queries).toBe((fixtureRaw.queries as { queries: unknown }).queries);
    expect(fixture.queries!.synthetic_note).toBeUndefined();
    expect(fixture.bench).toBe(fixtureRaw.bench);
    expect(fixture.corpus.license).toBe("CC0-1.0");
    expect(fixture.sources.index).toBe("synthetic");
  });

  it("rotula Claude y Gemini como pendientes (no hay respuestas live:*)", () => {
    expect(fixture.queries!.pending_real_run).toBe("Claude y Gemini: pendiente de corrida real");
  });
});

describe("export real: BM25 desde postings y texto aparte", () => {
  const bm25 = real.bm25!;
  const rawBm25 = exportRaw.bm25 as ExportBm25;

  it("arma 58 chunks con texto, título y sección, en el orden de ids", () => {
    expect(bm25.chunks).toHaveLength(58);
    expect(bm25.chunks.map((c) => c.id)).toEqual(rawBm25.ids);
    expect(bm25.chunks.every((c) => c.text.length > 0)).toBe(true);
    const c = bm25.chunks.find((x) => x.id === "56611a99fdaee75c")!;
    expect(c).toMatchObject({ doc_id: "bm25.md", title: "BM25", section: "Cómo puntúa" });
    expect(new Set(bm25.chunks.map((x) => x.doc_id)).size).toBe(14);
  });

  it("reconstruir desde el texto sin stopwords da exactamente los postings exportados", () => {
    expect(bm25.stopwords).toEqual([]);
    expect(bm25.prebuilt).toBeUndefined();
  });

  it("sin chunks.json usa los postings tal cual y reproduce los mismos puntajes", () => {
    const fromPostings = normalizeBm25(rawBm25)!;
    expect(fromPostings.prebuilt?.ids).toEqual(rawBm25.ids);
    const q = "¿Qué valor suele tener el parámetro k1 en BM25?";
    const opts = { method: "bm25" as const, queryVector: null, limit: 5 };
    const a = search(createEngine(fromPostings.chunks, { ...fromPostings }, null), q, opts);
    const b = search(createEngine(bm25.chunks, { ...bm25 }, null), q, opts);
    expect(a.hits.map((h) => [h.chunk.id, h.bm25?.score])).toEqual(b.hits.map((h) => [h.chunk.id, h.bm25?.score]));
  });
});

describe("export real: embedder del navegador", () => {
  const vectors = normalizeVectors(readJson(EXPORT_DIR, "index/vectors.json"))!;

  it("el manifiesto declara fake:256 reproducible y el spec coincide con vectors.json", () => {
    expect(real.browserReproducible).toBe(true);
    expect(vectors.embedder).toBe("fake:256");
    expect(browserEmbedderDim(vectors.embedder)).toBe(vectors.dim);
    expect(vectors.semantic).toBe(false);
    // Mismos pasos que replica engine.ts: FNV-1a, w: peso 1.0, c: trigramas peso 0.3, bit 16, L2.
    expect(vectors.algorithm).toMatch(/FNV-1a 32-bit/);
    expect(vectors.algorithm).toMatch(/weight 1\.0/);
    expect(vectors.algorithm).toMatch(/weight 0\.3/);
    expect(vectors.algorithm).toMatch(/bit 16/);
  });

  it("fakeEmbed reproduce los 58 vectores exportados (redondeo a 6 decimales)", () => {
    expect(browserEmbedderDrift(vectors, real.bm25!.chunks, 58)).toBeLessThan(EMBED_TOLERANCE);
    const i = vectors.ids.indexOf("56611a99fdaee75c");
    const mine = fakeEmbed(real.bm25!.chunks.find((c) => c.id === vectors.ids[i])!.text, vectors.dim);
    expect(Math.max(...mine.map((x, j) => Math.abs(x - vectors.vectors[i][j])))).toBeLessThan(EMBED_TOLERANCE);
  });
});

describe("export real: consultas", () => {
  const q = real.queries!;

  it("normaliza hits, citas, trazas y fuentes", () => {
    expect(q.queries).toHaveLength(30);
    expect(q).toMatchObject({ embedder: "fake:256", method: "hybrid", rrf_k: 60, top_n: 20, k: 5, source: "mixed" });
    const q01 = q.queries[0];
    expect(q01.relevant_doc_ids).toEqual(["bm25.md"]);
    expect(q01.retrieved[0]).toEqual({
      chunk_id: "56611a99fdaee75c",
      bm25: 9.717513,
      bm25_rank: 1,
      vector: 0.250134,
      vector_rank: 3,
      rrf: 0.032266,
      rrf_rank: 1,
    });
    expect(q01.answer).toMatchObject({
      source: "ollama:deepseek-r1:8b",
      model: "deepseek-r1:8b",
      trace_id: "q01",
      citations: [{ marker: "[1]", chunk_id: "56611a99fdaee75c", supported: true }],
    });
    // Cada marcador aparece literal en el texto, como espera la UI.
    for (const x of q.queries) for (const c of x.answer?.citations ?? []) expect(x.answer!.text).toContain(c.marker);
  });

  it("separa salida real local de la línea base extractiva", () => {
    const bySource = new Map<string, number>();
    for (const x of q.queries) bySource.set(x.answer!.source, (bySource.get(x.answer!.source) ?? 0) + 1);
    expect(Object.fromEntries(bySource)).toEqual({ "ollama:deepseek-r1:8b": 3, synthetic: 27 });
    expect(q.queries.find((x) => x.answer?.source === "synthetic")!.answer!.model).toBeNull();
    expect(q.synthetic_note).toMatch(/sin LLM/);
    expect(q.pending_real_run).toBe("Claude y Gemini: pendiente de corrida real (requiere gasto)");
  });

  it("completa las trazas con el nombre de métrica del contrato", () => {
    const t = real.traces.find((x) => x.id === "q01")!;
    expect(t.provider).toBe("ollama");
    expect(t.metrics.cost_usd_equivalent_haiku).toBeGreaterThan(0);
  });

  it("solo Claude o solo Gemini con respuesta live:* deja pendiente al otro", () => {
    const one = [{ ...q.queries[0], answer: { ...q.queries[0].answer!, source: "live:anthropic:claude-haiku-5-5" } }];
    expect(pendingRealRunLabel(one)).toBe("Gemini: pendiente de corrida real");
  });
});

describe("export real: búsqueda en vivo igual a la grabada", () => {
  const bm25 = real.bm25!;
  const vectors = normalizeVectors(readJson(EXPORT_DIR, "index/vectors.json"))!;
  const engine = createEngine(bm25.chunks, { ...bm25 }, { ids: vectors.ids, vectors: vectors.vectors });

  it("reproduce top-5, puntajes y ranks por método de las 30 consultas grabadas", () => {
    for (const rq of real.queries!.queries) {
      const res = search(engine, rq.question, {
        method: "hybrid",
        queryVector: fakeEmbed(rq.question, vectors.dim),
        topN: 20,
        rrfK: 60,
        limit: 5,
      });
      expect(res.method).toBe("hybrid");
      expect(res.hits.map((h) => h.chunk.id), rq.id).toEqual(rq.retrieved.map((h) => h.chunk_id));
      res.hits.forEach((h, i) => {
        const want = rq.retrieved[i];
        expect(h.rrf!.score).toBeCloseTo(want.rrf, 5);
        if (want.bm25 == null) expect(h.bm25).toBeNull();
        else expect([h.bm25!.score, h.bm25!.rank]).toEqual([expect.closeTo(want.bm25, 5), want.bm25_rank]);
        if (want.vector == null) expect(h.vector).toBeNull();
        else expect([h.vector!.score, h.vector!.rank]).toEqual([expect.closeTo(want.vector, 5), want.vector_rank]);
      });
    }
  });

  it("una pregunta nueva encuentra el documento esperado", () => {
    const query = "¿qué constante se suma al rank al fusionar listas?";
    const res = search(engine, query, { method: "hybrid", queryVector: fakeEmbed(query, 256), limit: 5 });
    expect(res.hits[0].chunk.doc_id).toBe("rrf.md");
    expect(res.hits[0].bm25).not.toBeNull();
    expect(res.hits[0].vector).not.toBeNull();
    expect(res.hits[0].rrf!.rank).toBe(1);
  });
});

describe("export real: benchmark", () => {
  const bench = real.bench!;
  const row = (id: string) => bench.rows.find((r) => r.id === id)!;

  it("lleva meta y corpora a dataset y notas", () => {
    expect(bench.dataset).toEqual({
      name: "demo-es",
      lang: "es",
      n_docs: 14,
      n_chunks: 58,
      n_questions: 30,
      license: "CC BY 4.0",
    });
    expect(bench.rows).toHaveLength(11);
    expect(bench.notes.join("\n")).toMatch(/Claude y Gemini: pendiente de corrida real/);
    expect(bench.notes.join("\n")).toMatch(/C1f y C3f usan fake:256/);
  });

  it("toma recall@5, MRR@10, latencia p50, costo e IC de los agregados", () => {
    expect(row("C3f")).toMatchObject({
      status: "ok",
      config: "Híbrido con embedder fake (igual que en tu navegador)",
      source: "local:fake:256",
      n_questions: 30,
      recall_at_5: 0.95,
      faithfulness: null,
      usd_per_1k: 0,
    });
    expect(row("C3f").mrr).toBeCloseTo(0.8742, 4);
    expect(row("C3f").latency_p50_ms).toBeCloseTo(9.69, 2);
    expect(row("C1").ci?.recall_at_5).toEqual([0.95, 1]);
    expect(row("C1").null_reasons?.faithfulness).toMatch(/juez LLM/);
  });

  it("deja sin números las filas pendientes y rotula las que requieren gasto", () => {
    const pending = bench.rows.filter((r) => r.status === "pending");
    expect(pending.map((r) => r.id)).toEqual(["C4", "C5", "C6", "C0", "V1", "V2"]);
    for (const r of pending) {
      expect([r.recall_at_5, r.mrr, r.faithfulness, r.latency_p50_ms, r.usd_per_1k, r.n_questions]).toEqual([
        null, null, null, null, null, null,
      ]);
    }
    expect(row("V1").pending_reason).toBe("pendiente: requiere gasto");
    expect(row("V2").pending_reason).toBe("pendiente: requiere gasto");
    expect(row("C5").pending_reason).toMatch(/reranker/);
  });

  it("agrega 'requiere gasto' si una fila paga trae otro motivo", () => {
    const b = normalizeBench({
      runs: [{ config: "X", label: "x", status: "pending", requires_spend: true, reason: "falta clave" }],
    })!;
    expect(b.rows[0].pending_reason).toBe("pendiente: requiere gasto (falta clave)");
  });
});

describe("entradas inválidas", () => {
  it("devuelve null en vez de romper", () => {
    expect(normalizeBm25(null)).toBeNull();
    expect(normalizeQueries({})).toBeNull();
    expect(normalizeBench([])).toBeNull();
    expect(normalizeVectors({ embedder: "fake", ids: ["a"], vectors: [] })).toBeNull();
  });
});
