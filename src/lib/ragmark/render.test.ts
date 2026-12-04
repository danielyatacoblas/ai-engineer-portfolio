// Smoke test SSR: las piezas cliente de la demo renderizan con fixtures y con el export real,
// y respetan los rótulos de honestidad (synthetic, salida local, pendientes).
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BenchTable } from "@/components/demos/ragmark/BenchTable";
import { LiveSearch } from "@/components/demos/ragmark/LiveSearch";
import { RecordedAnswers } from "@/components/demos/ragmark/RecordedAnswers";
import type { Trace } from "@/lib/contract";
import { normalizeRagmark, ragmarkPaths, type RagmarkData } from "./adapt";

const ROOT = process.cwd();
const read = (dir: string, rel: string): unknown => JSON.parse(readFileSync(path.join(dir, rel), "utf8"));

function load(dir: string): RagmarkData {
  const manifest = read(dir, "manifest.json");
  const p = ragmarkPaths(manifest);
  const items = (manifest as { items: { kind: string; path: string }[] }).items;
  return normalizeRagmark({
    manifest,
    bm25: read(dir, p.bm25),
    chunks: p.chunks ? read(dir, p.chunks) : undefined,
    queries: read(dir, p.queries),
    bench: read(dir, p.bench),
    traces: items.filter((i) => i.kind === "trace").map((i) => read(dir, i.path) as Trace),
  });
}

function renderAll(d: RagmarkData) {
  const chunks = Object.fromEntries(d.bm25!.chunks.map((c) => [c.id, c]));
  const examples = d.queries!.queries.map((q) => ({ id: q.id, question: q.question, query_vector: null }));
  // React separa textos contiguos con <!-- -->; se quitan para buscar frases.
  const html = (el: Parameters<typeof renderToString>[0]) => renderToString(el).replaceAll("<!-- -->", "");
  return {
    live: html(
      createElement(LiveSearch, {
        bm25: d.bm25!,
        examples,
        examplesEmbedder: d.queries!.embedder,
        vectorsPath: d.paths.vectors,
        browserReproducible: d.browserReproducible,
        label: d.corpus.searchLabel,
        placeholder: d.corpus.placeholder,
      }),
    ),
    answers: html(
      createElement(RecordedAnswers, {
        queries: d.queries!.queries,
        chunks,
        corpusSource: d.sources.corpus,
        traces: d.traces,
        syntheticNote: d.queries!.synthetic_note ?? null,
        pendingRealRun: d.queries!.pending_real_run ?? null,
      }),
    ),
    bench: html(createElement(BenchTable, { bench: d.bench! })),
  };
}

describe("ragmark SSR con fixtures", () => {
  const html = renderAll(load(path.join(ROOT, "fixtures", "ragmark")));

  it("mantiene los textos de la tienda ficticia y el rótulo de redacción a mano", () => {
    expect(html.live).toContain("Pregunta sobre las políticas de la tienda");
    expect(html.answers).toContain("Redactada a mano para la demo");
    expect(html.answers).toContain("Claude y Gemini: pendiente de corrida real");
    expect(html.bench).toContain("Pendiente: requiere gasto (Vertex AI).");
  });
});

describe("ragmark SSR con el export real", () => {
  const html = renderAll(load(path.join(ROOT, "public", "demos", "ragmark")));

  it("búsqueda en vivo: corpus de RAG, resultados con BM25, vector (aún cargando) y RRF", () => {
    expect(html.live).toContain("Pregunta sobre el corpus de técnicas de RAG");
    expect(html.live).toContain("Cargando embeddings precomputados");
    expect(html.live).toContain("Cómo puntúa");
    expect(html.live).not.toContain("Texto del chunk no incluido");
  });

  it("respuestas: la primera es salida real local de deepseek-r1:8b, no 'redactada a mano'", () => {
    expect(html.answers).toContain("Salida real local · deepseek-r1:8b");
    expect(html.answers).toContain("Generada por deepseek-r1:8b en una máquina local");
    expect(html.answers).not.toContain("Redactada a mano");
    expect(html.answers).toContain("Claude y Gemini: pendiente de corrida real (requiere gasto)");
    expect(html.answers).toContain("LLM local");
    expect(html.answers).toContain("incluye un documento relevante");
  });

  it("bench: métricas medidas con su source e IC, pendientes sin números", () => {
    expect(html.bench).toContain("Medido en local · ragmark");
    expect(html.bench).toContain("local:fake:256");
    expect(html.bench).toContain("[0.95–1.00]");
    expect(html.bench).toContain("pendiente: requiere gasto");
    expect(html.bench).toContain("CC BY 4.0");
    expect(html.bench).not.toMatch(/NaN|undefined/);
  });
});
