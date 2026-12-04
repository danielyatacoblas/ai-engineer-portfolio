"use client";

import { useEffect, useMemo, useState } from "react";
import { formatMs, formatUsd, isPendingRealRun, type Trace, type TraceStep } from "@/lib/contract";
import { PendingRealRun, SourceBadge } from "./SourceBadge";

const TYPE_COLOR: Record<TraceStep["type"], string> = {
  llm: "var(--accent-rag)",
  tool_call: "var(--accent-forge)",
  tool_result: "var(--accent-forge)",
  retrieval: "var(--accent-gateway)",
  message: "var(--muted)",
  judge: "var(--accent-arena)",
};

const TYPE_LABEL: Record<TraceStep["type"], string> = {
  llm: "LLM",
  tool_call: "tool call",
  tool_result: "tool result",
  retrieval: "retrieval",
  message: "mensaje",
  judge: "juez",
};

interface Props {
  trace: Trace;
  /** Paso visible controlado desde fuera (replay sincronizado en Arena). */
  step?: number;
  onStepChange?: (n: number) => void;
  compact?: boolean;
  /** Oculta controles propios cuando el padre maneja el replay. */
  hideControls?: boolean;
}

/** Visor de trazas paso a paso: línea de tiempo, detalle y métricas. */
export function TraceViewer({ trace, step, onStepChange, compact = false, hideControls = false }: Props) {
  const [inner, setInner] = useState(trace.steps.length);
  const [playing, setPlaying] = useState(false);
  const shown = Math.min(step ?? inner, trace.steps.length);
  const setShown = (n: number) => (onStepChange ? onStepChange(n) : setInner(n));
  const [open, setOpen] = useState<number | null>(null);

  const total = useMemo(
    () => Math.max(trace.metrics.latency_ms, ...trace.steps.map((s) => s.started_ms + s.duration_ms), 1),
    [trace],
  );

  const done = shown >= trace.steps.length;
  // Se detiene solo al llegar al último paso, sin setState dentro del efecto.
  const active = playing && !done;

  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setShown(shown + 1), 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, shown]);

  const pending = isPendingRealRun(trace);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SourceBadge source={trace.source} compact={compact} />
        {pending ? <PendingRealRun provider={trace.provider} /> : null}
      </div>

      {!hideControls && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Controles de replay">
          <button
            type="button"
            className="rounded-md border border-border px-2.5 py-1 text-sm hover:border-border-strong"
            onClick={() => {
              if (done) {
                setShown(0);
                setPlaying(true);
              } else setPlaying(!active);
            }}
          >
            {active ? "Pausa" : done ? "Reproducir desde cero" : "Reproducir"}
          </button>
          <button
            type="button"
            className="rounded-md border border-border px-2.5 py-1 text-sm hover:border-border-strong disabled:opacity-40"
            disabled={shown <= 0}
            onClick={() => setShown(shown - 1)}
            aria-label="Paso anterior"
          >
            ←
          </button>
          <button
            type="button"
            className="rounded-md border border-border px-2.5 py-1 text-sm hover:border-border-strong disabled:opacity-40"
            disabled={done}
            onClick={() => setShown(shown + 1)}
            aria-label="Paso siguiente"
          >
            →
          </button>
          <span className="font-mono text-xs text-muted" aria-live="polite">
            paso {shown}/{trace.steps.length}
          </span>
        </div>
      )}

      <div className="code p-3">
        <p className="eyebrow mb-1">entrada</p>
        <p className="whitespace-pre-wrap break-words text-sm">{trace.input}</p>
      </div>

      <ol className="flex flex-col gap-1.5" aria-label="Pasos de la traza">
        {trace.steps.map((s, i) => {
          const visible = i < shown;
          const left = (s.started_ms / total) * 100;
          const width = Math.max((s.duration_ms / total) * 100, 1.2);
          if (!visible) {
            // Paso aún no reproducido: solo un hueco, sin texto atenuado (contraste AA).
            return <li key={i} aria-hidden className="h-[3.25rem] rounded-lg border border-dashed border-border" />;
          }
          return (
            <li key={i}>
              <button
                type="button"
                disabled={!visible}
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
                className="w-full rounded-lg border border-border bg-surface-2/50 px-2.5 py-2 text-left transition-colors hover:border-border-strong disabled:cursor-default"
              >
                <div className="flex items-center gap-2 text-xs">
                  <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: TYPE_COLOR[s.type] }} aria-hidden />
                  <span className="font-mono">{TYPE_LABEL[s.type]}</span>
                  {s.model ? <span className="truncate font-mono text-faint">{s.model}</span> : null}
                  <span className="ml-auto shrink-0 font-mono text-faint">{formatMs(s.duration_ms)}</span>
                </div>
                <div className="relative mt-1.5 h-1.5 rounded-full bg-border/60" aria-hidden>
                  <div
                    className="absolute h-full rounded-full"
                    style={{ left: `${left}%`, width: `${width}%`, background: TYPE_COLOR[s.type] }}
                  />
                </div>
                {visible && s.content ? (
                  <p className={`mt-1.5 text-sm text-muted ${open === i ? "whitespace-pre-wrap" : "line-clamp-2"}`}>{s.content}</p>
                ) : null}
              </button>
              {visible && open === i ? (
                <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-border px-3 py-2 font-mono text-xs sm:grid-cols-4">
                  <Metric k="inicio" v={formatMs(s.started_ms)} />
                  <Metric k="tokens in/out" v={`${s.tokens_in ?? "—"} / ${s.tokens_out ?? "—"}`} />
                  <Metric k="costo est." v={formatUsd(s.cost_usd_estimated)} />
                  <Metric k="proveedor" v={s.provider ?? "—"} />
                  {s.price_source ? <Metric k="precio" v={s.price_source} wide /> : null}
                  {s.data && Object.keys(s.data).length > 0 ? (
                    <div className="col-span-full">
                      <dt className="text-faint">data</dt>
                      <dd>
                        <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words">{JSON.stringify(s.data, null, 2)}</pre>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="code p-3">
        <p className="eyebrow mb-1">salida</p>
        <p className={`whitespace-pre-wrap break-words text-sm ${done ? "" : "text-faint"}`}>{done ? trace.output : "…"}</p>
      </div>

      <dl className="grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-4">
        <Metric k="latencia" v={formatMs(trace.metrics.latency_ms)} boxed />
        <Metric k="primer token" v={formatMs(trace.metrics.ttft_ms)} boxed />
        <Metric k="tokens" v={String(trace.metrics.tokens_total ?? "—")} boxed />
        <Metric k="costo est." v={formatUsd(trace.metrics.cost_usd_estimated)} boxed />
      </dl>
      {trace.metrics.cost_usd_equivalent_haiku != null ? (
        <p className="font-mono text-xs text-faint">
          Equivalente si fuera Claude Haiku 5.5 (estimación): {formatUsd(trace.metrics.cost_usd_equivalent_haiku)}
          {trace.metrics.price_source ? ` · fuente: ${trace.metrics.price_source}` : ""}
        </p>
      ) : null}
    </div>
  );
}

function Metric({ k, v, wide, boxed }: { k: string; v: string; wide?: boolean; boxed?: boolean }) {
  return (
    <div className={`${wide ? "col-span-full" : ""} ${boxed ? "rounded-lg border border-border px-2.5 py-1.5" : ""} min-w-0`}>
      <dt className="text-faint">{k}</dt>
      <dd className="truncate">{v}</dd>
    </div>
  );
}
