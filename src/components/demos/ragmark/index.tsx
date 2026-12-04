import type { ReactNode } from "react";
import { readDemoJson, readManifest, readTraces } from "@/lib/demo-data";
import { normalizeRagmark, ragmarkPaths } from "@/lib/ragmark/adapt";
import { browserEmbedderDim } from "@/lib/ragmark/engine";
import type { RagChunk } from "@/lib/ragmark/types";
import { BenchTable } from "./BenchTable";
import { LiveSearch } from "./LiveSearch";
import { RagSource } from "./RagSource";
import { RecordedAnswers } from "./RecordedAnswers";

// Demo de ragmark: búsqueda híbrida en el navegador, respuestas grabadas con citas y benchmark.
// Lee en el servidor lo liviano (chunks, consultas, benchmark, trazas); los vectores los pide el cliente.
// Acepta los fixtures de la plataforma y el export real del proyecto: adapt.ts los deja en la misma forma.

function Section({ id, step, title, lead, children }: { id: string; step: string; title: string; lead: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="eyebrow">
          <span className="text-rag">{step}</span> · ragmark
        </p>
        <h3 id={id} className="text-xl font-semibold text-fg">
          {title}
        </h3>
        <p className="max-w-3xl text-sm text-muted">{lead}</p>
      </div>
      {children}
    </section>
  );
}

function Missing({ what }: { what: string }) {
  return (
    <p className="card p-4 text-sm text-muted">
      Falta <code className="font-mono text-fg">{what}</code> en <code className="font-mono">public/demos/ragmark/</code>.
      Corre <code className="font-mono">node scripts/sync-demos.ts --slug ragmark</code>.
    </p>
  );
}

export default async function RagmarkDemo() {
  const manifest = await readManifest("ragmark");
  const paths = ragmarkPaths(manifest);
  const [bm25Raw, chunksRaw, queriesRaw, benchRaw, tracesRaw] = await Promise.all([
    readDemoJson<unknown>("ragmark", paths.bm25),
    paths.chunks ? readDemoJson<unknown>("ragmark", paths.chunks) : Promise.resolve(null),
    readDemoJson<unknown>("ragmark", paths.queries),
    readDemoJson<unknown>("ragmark", paths.bench),
    readTraces("ragmark"),
  ]);
  const data = normalizeRagmark({
    manifest,
    bm25: bm25Raw,
    chunks: chunksRaw,
    queries: queriesRaw,
    bench: benchRaw,
    traces: tracesRaw,
  });
  const { bm25, queries, bench, corpus, sources } = data;

  const chunks: Record<string, RagChunk> = Object.fromEntries((bm25?.chunks ?? []).map((c) => [c.id, c]));
  // Con un embedder `fake` el navegador calcula el vector; los grabados solo viajan si hacen falta.
  const needRecordedVectors = !queries || data.browserReproducible === false || browserEmbedderDim(queries.embedder) == null;
  const examples = (queries?.queries ?? []).map((q) => ({
    id: q.id,
    question: q.question,
    query_vector: needRecordedVectors ? (q.query_vector ?? null) : null,
  }));
  const docs = new Set(bm25?.chunks.map((c) => c.doc_id)).size;
  const k = queries?.k ?? queries?.queries[0]?.retrieved.length;

  return (
    <div className="flex min-w-0 flex-col gap-12">
      <Section
        id="ragmark-live"
        step="01"
        title="Búsqueda híbrida en tu navegador"
        lead={`BM25 (k1 = ${bm25?.k1 ?? 1.2}, b = ${bm25?.b ?? 0.75}) y coseno sobre embeddings precomputados, fusionados con RRF (k = ${queries?.rrf_k ?? 60}) sobre el top-${queries?.top_n ?? 20} de cada método. Corre aquí mismo, sin servidor ni modelos pagos, sobre ${bm25?.chunks.length ?? 0} chunks de ${docs} documentos ${corpus.description}.`}
      >
        {bm25 ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>Índice:</span>
              <RagSource source={sources.index} />
              <span>Embeddings:</span>
              <RagSource source={sources.vectors} />
            </div>
            <div className="card min-w-0 p-4 sm:p-6">
              <LiveSearch
                bm25={bm25}
                examples={examples}
                examplesEmbedder={queries?.embedder ?? null}
                vectorsPath={data.paths.vectors}
                browserReproducible={data.browserReproducible}
                label={corpus.searchLabel}
                placeholder={corpus.placeholder}
              />
            </div>
          </>
        ) : (
          <Missing what={paths.bm25} />
        )}
      </Section>

      <Section
        id="ragmark-answers"
        step="02"
        title="Respuestas grabadas con citas"
        lead={`Cada respuesta cita los chunks que entraron al contexto${k ? ` (top-${k})` : ""}. Toca una cita para ver el fragmento exacto que la respalda y de dónde salió. La etiqueta de cada respuesta dice quién la escribió.`}
      >
        {queries && bm25 ? (
          <RecordedAnswers
            queries={queries.queries}
            chunks={chunks}
            corpusSource={sources.corpus}
            traces={data.traces}
            syntheticNote={queries.synthetic_note ?? null}
            pendingRealRun={queries.pending_real_run ?? null}
          />
        ) : (
          <Missing what={queries ? paths.bm25 : paths.queries} />
        )}
      </Section>

      <Section
        id="ragmark-bench"
        step="03"
        title="Benchmark por configuración"
        lead="Misma batería de preguntas para cada configuración. Las filas que no se corrieron (por gasto, descargas o tiempo de CPU) quedan pendientes, sin números."
      >
        {bench ? <BenchTable bench={bench} /> : <Missing what={paths.bench} />}
      </Section>

      {manifest ? (
        <p className="text-xs text-faint">
          Export {manifest.version} · generado {manifest.generated_at.slice(0, 10)} · corpus {corpus.name} ({corpus.license}) en{" "}
          <code className="font-mono">public/demos/ragmark/corpus/</code>
        </p>
      ) : null}
    </div>
  );
}
