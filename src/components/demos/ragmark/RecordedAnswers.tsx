"use client";

import { useId, useState } from "react";
import { SourceBadge } from "@/components/SourceBadge";
import { TraceViewer } from "@/components/TraceViewer";
import { sourceKind, type Trace } from "@/lib/contract";
import { tokenize } from "@/lib/ragmark/engine";
import type { RagChunk, RecordedQuery } from "@/lib/ragmark/types";
import { fmtScore, Highlighted } from "./Highlighted";
import { RagSource } from "./RagSource";

interface Props {
  queries: RecordedQuery[];
  chunks: Record<string, RagChunk>;
  /** Source del índice/corpus (manifest). */
  corpusSource: string;
  traces: Trace[];
  /** Qué significa `synthetic` en estos datos; sin él, respuestas redactadas a mano (fixtures). */
  syntheticNote?: string | null;
  /** P. ej. "Claude y Gemini: pendiente de corrida real (requiere gasto)". */
  pendingRealRun?: string | null;
}

const HANDWRITTEN = "Redactada a mano para la demo a partir de los chunks recuperados. No es salida de un modelo.";

/** Respuestas grabadas con citas clicables que abren el chunk citado. */
export function RecordedAnswers({ queries, chunks, corpusSource, traces, syntheticNote, pendingRealRun }: Props) {
  const [selectedId, setSelectedId] = useState(queries[0]?.id ?? "");
  const [marker, setMarker] = useState<string | null>(null);
  const panelId = useId();
  const listId = useId();

  const q = queries.find((x) => x.id === selectedId) ?? queries[0];
  if (!q) return <p className="text-sm text-muted">No hay consultas grabadas.</p>;

  const answer = q.answer;
  const citation = marker ? answer?.citations.find((c) => c.marker === marker) : null;
  const cited = citation ? chunks[citation.chunk_id] : null;
  const citedIds = new Set(answer?.citations.map((c) => c.chunk_id) ?? []);
  const trace = answer?.trace_id ? traces.find((t) => t.id === answer.trace_id) : undefined;
  const terms = tokenize(q.question);

  const select = (id: string) => {
    setSelectedId(id);
    setMarker(null);
  };

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p id={listId} className="eyebrow mb-2">
          Consultas grabadas
        </p>
        <ul
          aria-labelledby={listId}
          className="flex max-h-72 min-w-0 flex-col gap-1 overflow-y-auto pr-1 lg:max-h-none lg:overflow-visible"
        >
          {queries.map((x) => (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => select(x.id)}
                aria-pressed={x.id === q.id}
                className="w-full rounded-lg border border-transparent px-3 py-2 text-left text-sm text-muted hover:border-border hover:text-fg aria-pressed:border-rag/40 aria-pressed:bg-rag/10 aria-pressed:text-fg"
              >
                <span className="mr-2 font-mono text-xs text-faint">{x.id}</span>
                {x.question}
                {x.answer && sourceKind(x.answer.source) !== "synthetic" ? (
                  <span className="ml-2 rounded border border-ok/40 px-1 font-mono text-[10px] text-ok" title={x.answer.source}>
                    {sourceKind(x.answer.source) === "ollama" ? "LLM local" : "LLM"}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="card min-w-0 p-5">
          <p className="eyebrow">Pregunta</p>
          <p className="mt-1 text-base text-fg">{q.question}</p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <p className="eyebrow">Respuesta grabada</p>
            {answer ? <SourceBadge source={answer.source} /> : null}
            {pendingRealRun ? (
              <span
                title={pendingRealRun}
                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border-strong px-2 py-0.5 font-mono text-[11px] leading-5 text-muted"
              >
                <span aria-hidden>◌</span>
                {pendingRealRun}
              </span>
            ) : null}
          </div>
          {!answer ? (
            <p className="mt-2 text-sm text-muted">Esta consulta no tiene respuesta grabada.</p>
          ) : (
            <>
              {sourceKind(answer.source) === "synthetic" ? (
                <p className="mt-2 text-xs text-warn">{syntheticNote ?? HANDWRITTEN}</p>
              ) : sourceKind(answer.source) === "ollama" ? (
                <p className="mt-2 text-xs text-ok">
                  Generada por {answer.model ?? answer.source.slice("ollama:".length)} en una máquina local (Ollama), con los
                  chunks de abajo como contexto. Se muestra tal cual salió.
                </p>
              ) : null}
              <p className="mt-3 text-[15px] leading-relaxed text-fg">
                {answer.text.split(/(\[\d+\])/).map((part, i) => {
                  const c = answer.citations.find((x) => x.marker === part);
                  if (!c) return <span key={i}>{part}</span>;
                  const open = marker === part;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setMarker(open ? null : part)}
                      aria-expanded={open}
                      aria-controls={panelId}
                      aria-label={`Cita ${part}: ver el chunk ${c.chunk_id}`}
                      className={`mx-0.5 rounded px-1 font-mono text-xs align-super ${
                        open ? "bg-rag text-bg" : "bg-rag/15 text-rag hover:bg-rag/25"
                      }`}
                    >
                      {part}
                    </button>
                  );
                })}
              </p>
            </>
          )}

          <div id={panelId} aria-live="polite">
            {citation ? (
              <figure className="mt-4 min-w-0 rounded-lg border border-rag/40 bg-surface-2 p-4">
                <figcaption className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="font-mono text-rag">{citation.marker}</span>
                  <span className="font-medium text-fg">
                    {cited ? `${cited.title}${cited.section ? ` · ${cited.section}` : ""}` : "Chunk no encontrado en el índice"}
                  </span>
                  <code className="font-mono break-all text-faint">{citation.chunk_id}</code>
                  <RagSource source={corpusSource} compact />
                  {citation.supported != null ? (
                    <span
                      className={citation.supported ? "text-ok" : "text-warn"}
                      title="Verificación automática de ragmark: ¿el chunk citado contiene lo que afirma la frase?"
                    >
                      {citation.supported ? "respalda la frase" : "no respalda la frase"}
                      {citation.support_score != null ? ` (${citation.support_score.toFixed(2)})` : ""}
                    </span>
                  ) : null}
                </figcaption>
                {cited ? (
                  <blockquote className="mt-2 border-l-2 border-rag/50 pl-3 text-sm leading-relaxed text-muted">
                    <Highlighted text={cited.text} terms={terms} />
                  </blockquote>
                ) : null}
              </figure>
            ) : answer?.citations.length ? (
              <p className="mt-3 text-xs text-faint">Toca una cita para ver el chunk que la respalda.</p>
            ) : null}
          </div>
        </div>

        <div className="card min-w-0 p-5">
          <p className="eyebrow mb-3">
            Contexto recuperado (top-{q.retrieved.length}, híbrido)
            {q.hit_at_k != null ? (
              <span className={`ml-2 normal-case ${q.hit_at_k ? "text-ok" : "text-warn"}`}>
                · {q.hit_at_k ? "incluye" : "no incluye"} un documento relevante ({q.relevant_doc_ids.join(", ")})
              </span>
            ) : null}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <caption className="sr-only">Chunks recuperados para la consulta {q.id}, con puntaje y rank por método</caption>
              <thead className="text-xs text-faint">
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 pr-3 font-normal">#</th>
                  <th scope="col" className="py-2 pr-3 font-normal">Chunk</th>
                  <th scope="col" className="py-2 pr-3 font-normal">BM25</th>
                  <th scope="col" className="py-2 pr-3 font-normal">Vector</th>
                  <th scope="col" className="py-2 font-normal">RRF</th>
                </tr>
              </thead>
              <tbody className="font-mono text-xs">
                {q.retrieved.map((h) => {
                  const c = chunks[h.chunk_id];
                  const isCited = citedIds.has(h.chunk_id);
                  return (
                    <tr key={h.chunk_id} className="border-b border-border/60 align-top last:border-0">
                      <td className="py-2 pr-3 text-rag">{h.rrf_rank}</td>
                      <td className="py-2 pr-3 font-sans">
                        <span className="text-fg">{c ? `${c.title} · ${c.section ?? ""}` : h.chunk_id}</span>
                        {isCited ? (
                          <span className="ml-2 rounded border border-rag/40 px-1 text-[10px] text-rag">citado</span>
                        ) : null}
                      </td>
                      <td className="py-2 pr-3 text-muted">{rankCell("bm25", h.bm25, h.bm25_rank)}</td>
                      <td className="py-2 pr-3 text-muted">{rankCell("vector", h.vector, h.vector_rank)}</td>
                      <td className="py-2 text-muted">{rankCell("rrf", h.rrf, h.rrf_rank)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {trace ? (
          <details className="card min-w-0 p-5">
            <summary className="cursor-pointer text-sm font-medium text-fg">Traza de esta consulta</summary>
            <div className="mt-4">
              <TraceViewer trace={trace} compact />
            </div>
          </details>
        ) : null}
      </div>
    </div>
  );
}

function rankCell(kind: "bm25" | "vector" | "rrf", score: number | null, rank: number | null) {
  if (score == null) return <span className="text-faint">—</span>;
  return (
    <>
      {fmtScore(kind, score)} <span className="text-faint">({rank})</span>
    </>
  );
}
