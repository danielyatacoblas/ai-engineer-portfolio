"use client";

import { useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { demoUrl } from "@/lib/contract";
import { browserEmbedderDrift, EMBED_TOLERANCE, normalizeVectors } from "@/lib/ragmark/adapt";
import {
  browserEmbedderDim,
  createEngine,
  fakeEmbed,
  search,
  SPANISH_STOPWORDS,
  type Method,
  type MethodScore,
} from "@/lib/ragmark/engine";
import type { Bm25File, VectorsFile } from "@/lib/ragmark/types";
import { fmtScore, Highlighted } from "./Highlighted";

export interface ExampleQuery {
  id: string;
  question: string;
  query_vector?: number[] | null;
}

interface Props {
  bm25: Bm25File;
  examples: ExampleQuery[];
  /** Embedder con que se calcularon los `query_vector` de los ejemplos. */
  examplesEmbedder: string | null;
  /** Ruta de vectors.json dentro de la demo (el export real la declara en `manifest.files`). */
  vectorsPath?: string;
  /** Lo que declara el export (`embedder.browser_reproducible`); null si no lo dice. */
  browserReproducible?: boolean | null;
  label?: string;
  placeholder?: string;
}

type VectorState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; file: VectorsFile };

const METHODS: { id: Method; label: string; hint: string }[] = [
  { id: "hybrid", label: "Híbrido (RRF)", hint: "BM25 + vector fusionados con RRF k = 60" },
  { id: "bm25", label: "BM25", hint: "Coincidencia de términos" },
  { id: "vector", label: "Vector", hint: "Coseno sobre embeddings" },
];

const RRF_K = 60;
const TOP_N = 20;
const LIMIT = 6;
/** Chips de ejemplo visibles; el export real trae 30 consultas. */
const MAX_EXAMPLES = 8;
const STOP = new Set(SPANISH_STOPWORDS);

export function LiveSearch({
  bm25,
  examples,
  examplesEmbedder,
  vectorsPath = "index/vectors.json",
  browserReproducible = null,
  label = "Pregunta sobre las políticas de la tienda",
  placeholder = "Ej.: ¿cuánto cuesta el envío a Arequipa?",
}: Props) {
  const [query, setQuery] = useState(examples[0]?.question ?? "");
  const [method, setMethod] = useState<Method>("hybrid");
  const [vec, setVec] = useState<VectorState>({ status: "loading" });
  const deferred = useDeferredValue(query);
  const inputId = useId();
  const resultsId = useId();

  // Los vectores pesan más que el resto: se piden aparte, desde el navegador.
  useEffect(() => {
    let alive = true;
    fetch(demoUrl("ragmark", vectorsPath))
      .then((r) => (r.ok ? (r.json() as Promise<unknown>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((raw) => {
        const file = normalizeVectors(raw);
        if (!file) throw new Error("formato de vectores no reconocido");
        if (alive) setVec({ status: "ready", file });
      })
      .catch((e: unknown) => alive && setVec({ status: "error", message: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
  }, [vectorsPath]);

  const vectorsFile = vec.status === "ready" ? vec.file : null;
  const engine = useMemo(
    () =>
      createEngine(
        bm25.chunks,
        { k1: bm25.k1, b: bm25.b, stopwords: bm25.stopwords, prebuilt: bm25.prebuilt },
        vectorsFile ? { ids: vectorsFile.ids, vectors: vectorsFile.vectors } : null,
      ),
    [bm25, vectorsFile],
  );

  const embedder = vectorsFile?.embedder ?? null;
  const specDim = embedder && browserReproducible !== false ? browserEmbedderDim(embedder) : null;
  // Antes de embeber consultas, se comprueba que el embedder del navegador da los vectores exportados.
  const drift = useMemo(
    () => (vectorsFile && specDim != null ? browserEmbedderDrift(vectorsFile, bm25.chunks) : null),
    [vectorsFile, specDim, bm25.chunks],
  );
  const driftFail = drift != null && drift > EMBED_TOLERANCE;
  const browserDim = driftFail ? null : specDim;
  const trimmed = deferred.trim();

  // Vector de la consulta: calculado aquí si el embedder es `fake`; si no, solo el grabado de un ejemplo.
  const { queryVector, vectorOrigin } = useMemo(() => {
    if (!vectorsFile || !trimmed) return { queryVector: null, vectorOrigin: "none" as const };
    if (browserDim != null) return { queryVector: fakeEmbed(trimmed, browserDim), vectorOrigin: "browser" as const };
    const ex = examples.find((e) => e.question.trim() === trimmed);
    if (ex?.query_vector && examplesEmbedder === vectorsFile.embedder) {
      return { queryVector: ex.query_vector, vectorOrigin: "recorded" as const };
    }
    return { queryVector: null, vectorOrigin: "none" as const };
  }, [vectorsFile, browserDim, trimmed, examples, examplesEmbedder]);

  const result = useMemo(
    () => (trimmed ? search(engine, trimmed, { method, queryVector, topN: TOP_N, rrfK: RRF_K, limit: LIMIT }) : null),
    [engine, trimmed, method, queryVector],
  );

  let notice: string | null = null;
  if (vec.status === "loading") notice = "Cargando embeddings precomputados… mientras tanto, solo BM25.";
  else if (vec.status === "error") notice = `No se pudieron cargar los embeddings (${vec.message}); solo BM25.`;
  else if (trimmed && vectorOrigin === "none" && embedder) {
    const why = driftFail
      ? `el embedder del navegador no reproduce los vectores de ${embedder} (diferencia ${drift!.toExponential(1)})`
      : `vector no disponible en el navegador con ${embedder}`;
    const recorded = examples.some((e) => e.query_vector?.length)
      ? " Las consultas de ejemplo sí traen su vector grabado."
      : " Las respuestas grabadas de abajo muestran el puntaje vectorial de cada consulta.";
    notice = `${why[0].toUpperCase()}${why.slice(1)}; solo BM25.${recorded}`;
  }
  // Se resaltan las palabras con contenido; el puntaje BM25 puede usar también las vacías.
  const shownTerms = result?.terms.filter((t) => !STOP.has(t)) ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-fg">
          {label}
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          aria-controls={resultsId}
          className="w-full min-w-0 rounded-lg border border-border-strong bg-surface-2 px-3 py-2.5 text-base text-fg placeholder:text-faint focus:border-rag"
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Consultas de ejemplo">
          {examples.slice(0, MAX_EXAMPLES).map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => setQuery(ex.question)}
              aria-pressed={query === ex.question}
              className="max-w-full truncate rounded-full border border-border px-3 py-1 text-xs text-muted hover:border-border-strong hover:text-fg aria-pressed:border-rag/60 aria-pressed:text-rag"
            >
              {ex.question}
            </button>
          ))}
        </div>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-fg">Método</legend>
        <div className="inline-flex max-w-full flex-wrap gap-1 self-start rounded-lg border border-border bg-surface-2 p-1">
          {METHODS.map((m) => (
            <label key={m.id} className="relative cursor-pointer" title={m.hint}>
              <input
                type="radio"
                name="ragmark-method"
                value={m.id}
                checked={method === m.id}
                onChange={() => setMethod(m.id)}
                className="peer sr-only"
              />
              <span className="block rounded-md px-3 py-1.5 text-sm text-muted peer-checked:bg-surface peer-checked:text-rag peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-rag">
                {m.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {notice ? (
        <p role="status" className="rounded-lg border border-dashed border-warn/50 bg-warn/5 px-3 py-2 text-sm text-warn">
          {notice}
        </p>
      ) : null}

      <div id={resultsId} aria-live="polite" className="flex min-w-0 flex-col gap-3">
        {!result ? (
          <p className="text-sm text-muted">Escribe una pregunta o elige un ejemplo.</p>
        ) : result.hits.length === 0 ? (
          <p className="text-sm text-muted">Sin resultados para esos términos.</p>
        ) : (
          <>
            <p className="text-xs text-faint">
              {result.hits.length} chunks · método {METHODS.find((m) => m.id === result.method)?.label}
              {result.method !== method ? " (sin vector de consulta)" : ""} · calculado en tu navegador en{" "}
              {/* El tiempo medido en el prerender difiere del medido al hidratar. */}
              <span suppressHydrationWarning>{result.elapsedMs.toFixed(2)}</span> ms
              {vectorOrigin === "recorded" ? " · vector de consulta grabado" : ""}
              {vectorOrigin === "browser" ? ` · vector ${embedder} calculado aquí` : ""}
              {result.terms.length ? ` · términos: ${result.terms.join(", ")}` : ""}
            </p>
            <ol className="flex min-w-0 flex-col gap-3">
              {result.hits.map((h) => (
                <li key={h.chunk.id} className="card min-w-0 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="min-w-0 text-sm font-medium text-fg">
                      <span className="mr-2 font-mono text-rag">#{h.rank}</span>
                      {h.chunk.title}
                      {h.chunk.section ? <span className="text-muted"> · {h.chunk.section}</span> : null}
                    </p>
                    <code className="font-mono text-[11px] break-all text-faint">{h.chunk.id}</code>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {h.chunk.text ? (
                      <Highlighted text={h.chunk.text} terms={shownTerms} />
                    ) : (
                      <span className="text-faint">Texto del chunk no incluido en el export.</span>
                    )}
                  </p>
                  <dl className="mt-3 flex flex-wrap gap-2 text-xs">
                    <ScorePill label="BM25" kind="bm25" s={h.bm25} active={result.method === "bm25"} />
                    <ScorePill label="Vector" kind="vector" s={h.vector} active={result.method === "vector"} />
                    <ScorePill label="RRF" kind="rrf" s={h.rrf} active={result.method === "hybrid"} />
                  </dl>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}

function ScorePill({
  label,
  kind,
  s,
  active,
}: {
  label: string;
  kind: "bm25" | "vector" | "rrf";
  s: MethodScore | null;
  active: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono ${
        active ? "border-rag/50 bg-rag/10 text-rag" : "border-border text-muted"
      }`}
    >
      <dt className="font-sans">{label}</dt>
      <dd>
        {s ? (
          <>
            {fmtScore(kind, s.score)} <span className="text-faint">rank {s.rank}</span>
          </>
        ) : (
          <span className="text-faint" title={`Fuera del top-${TOP_N} de ${label}`}>
            fuera del top-{TOP_N}
          </span>
        )}
      </dd>
    </div>
  );
}
