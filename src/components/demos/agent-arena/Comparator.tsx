"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { PendingRealRun, SourceBadge } from "@/components/SourceBadge";
import { TraceViewer } from "@/components/TraceViewer";
import { formatMs, formatUsd, type Trace } from "@/lib/contract";
import {
  candidateState,
  extremes,
  fmtNum,
  maxSteps,
  traceStats,
  type CandidateState,
  type CompareKey,
} from "@/lib/agent-arena/logic";
import type { ArenaRun, RunCandidate } from "@/lib/agent-arena/types";
import { ModelName, Pill, SectionHeader, SourceText } from "./ui";

interface Props {
  runs: ArenaRun[];
  traces: Record<string, Trace>;
  runId: string;
  onRunChange: (id: string) => void;
  suiteLabel: (id: string) => string;
}

/** Comparador lado a lado: misma tarea, varios modelos, replay sincronizado. */
export function Comparator({ runs, traces, runId, onRunChange, suiteLabel }: Props) {
  const run = runs.find((r) => r.id === runId) ?? runs[0];
  return (
    <section id="arena-comparador" aria-labelledby="arena-comparador-t" className="flex scroll-mt-20 flex-col gap-5">
      <SectionHeader id="arena-comparador-t" eyebrow="01 · Comparador" title="Misma tarea, varios modelos, un solo replay">
        Elige una tarea. Cada columna es la traza de un modelo; el control común avanza todas a la vez para ver dónde
        divergen. Los modelos de pago (Claude, Gemini, DeepSeek en Vertex) aparecen como pendientes: no hay corrida real
        sin OK de gasto.
      </SectionHeader>

      <div role="group" aria-label="Tarea a comparar" className="flex flex-wrap gap-2">
        {runs.map((r) => {
          const on = r.id === run.id;
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={on}
              onClick={() => onRunChange(r.id)}
              className={`flex min-w-0 flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                on ? "border-arena/60 bg-arena/10" : "border-border hover:border-border-strong"
              }`}
            >
              <span className="text-sm font-medium">{r.title}</span>
              <span className="font-mono text-[11px] text-faint">
                {r.id} · {suiteLabel(r.suite)}
              </span>
            </button>
          );
        })}
      </div>

      <RunComparison key={run.id} run={run} traces={traces} suiteLabel={suiteLabel} />
    </section>
  );
}

interface Column {
  c: RunCandidate;
  st: CandidateState;
}

function RunComparison({ run, traces, suiteLabel }: { run: ArenaRun; traces: Record<string, Trace>; suiteLabel: (id: string) => string }) {
  const cols: Column[] = run.candidates.map((c) => ({ c, st: candidateState(c, c.trace_path ? traces[c.trace_path] : null) }));
  const readyTraces = cols.flatMap((x) => (x.st.kind === "ready" ? [x.st.trace] : []));
  const max = maxSteps(readyTraces);

  const [step, setStep] = useState(max);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!playing || step >= max) return;
    const t = setTimeout(() => {
      const n = step + 1;
      setStep(n);
      if (n >= max) setPlaying(false);
    }, 650);
    return () => clearTimeout(t);
  }, [playing, step, max]);

  const done = step >= max;
  const togglePlay = () => {
    if (playing) return setPlaying(false);
    if (done) setStep(0);
    setPlaying(true);
  };
  const goTo = (n: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(max, n)));
  };

  const tabId = (i: number) => `arena-tab-${run.id}-${i}`;
  const panelId = (i: number) => `arena-panel-${run.id}-${i}`;
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    if (e.key === "Home" || e.key === "End" || e.key in keys) {
      e.preventDefault();
      const next =
        e.key === "Home" ? 0 : e.key === "End" ? cols.length - 1 : (active + keys[e.key] + cols.length) % cols.length;
      setActive(next);
      document.getElementById(tabId(next))?.focus();
    }
  };

  const readyCols = cols.map((x, i) => ({ ...x, i })).filter((x) => x.st.kind === "ready");
  const otherCols = cols.map((x, i) => ({ ...x, i })).filter((x) => x.st.kind !== "ready");
  // Con 4 columnas se arma 2 × 2: las trazas reales son largas y 4 en fila quedan ilegibles.
  const gridCols =
    readyCols.length === 4 ? "lg:grid-cols-2" : readyCols.length >= 3 ? "lg:grid-cols-3" : readyCols.length === 2 ? "lg:grid-cols-2" : "";

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <TaskCard run={run} suiteLabel={suiteLabel} />

      <MetricsTable run={run} cols={cols} />

      {max > 0 ? (
        <div
          role="group"
          aria-label="Replay sincronizado"
          className="card sticky top-16 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 bg-surface/95 p-3 backdrop-blur"
        >
          <button
            type="button"
            onClick={togglePlay}
            className="min-w-28 rounded-md border border-arena/50 bg-arena/10 px-3 py-1.5 text-sm font-medium text-arena hover:bg-arena/15"
          >
            {playing ? "Pausa" : done ? "Reproducir de nuevo" : "Reproducir"}
          </button>
          <button
            type="button"
            onClick={() => goTo(step - 1)}
            disabled={step <= 0}
            aria-label="Paso anterior"
            className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:border-border-strong disabled:opacity-40"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => goTo(step + 1)}
            disabled={done}
            aria-label="Paso siguiente"
            className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:border-border-strong disabled:opacity-40"
          >
            →
          </button>
          <label className="flex min-w-40 flex-1 items-center gap-2">
            <span className="sr-only">Paso del replay</span>
            <input
              type="range"
              min={0}
              max={max}
              step={1}
              value={step}
              onChange={(e) => goTo(Number(e.target.value))}
              className="w-full accent-[var(--accent-arena)]"
            />
          </label>
          <span className="font-mono text-xs text-muted" aria-live="polite">
            paso {step}/{max}
          </span>
        </div>
      ) : null}

      {/* Pestañas: solo en móvil/tablet. En escritorio se ven todas las columnas. */}
      <div role="tablist" aria-label="Modelos" onKeyDown={onTabKey} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:hidden">
        {cols.map(({ c, st }, i) => (
          <button
            key={i}
            id={tabId(i)}
            type="button"
            role="tab"
            aria-selected={active === i}
            aria-controls={panelId(i)}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            className={`shrink-0 rounded-md border px-2.5 py-1.5 font-mono text-xs ${
              active === i ? "border-arena/60 bg-arena/10 text-fg" : "border-border text-muted"
            }`}
          >
            {c.model}
            {c.config_label ? <span className="ml-1 text-arena">+ {c.config_label}</span> : null}
            {c.truncated ? <span className="ml-1 text-warn">(truncada)</span> : null}
            {st.kind !== "ready" ? <span className="ml-1 text-faint">◌</span> : null}
          </button>
        ))}
      </div>

      {readyCols.length > 0 ? (
        <div className={`grid min-w-0 gap-4 ${gridCols}`}>
          {readyCols.map(({ c, st, i }) =>
            st.kind === "ready" ? (
              <div
                key={i}
                id={panelId(i)}
                role="tabpanel"
                aria-labelledby={tabId(i)}
                className={`card min-w-0 flex-col gap-3 p-3 sm:p-4 ${active === i ? "flex" : "hidden lg:flex"}`}
              >
                <ColumnHead c={c} trace={st.trace} step={step} checksTotal={run.checks.length} />
                <TraceViewer key={st.trace.id} trace={st.trace} step={step} hideControls compact />
              </div>
            ) : null,
          )}
        </div>
      ) : null}

      {otherCols.length > 0 ? (
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          {otherCols.map(({ c, st, i }) => (
            <div
              key={i}
              id={panelId(i)}
              role="tabpanel"
              aria-labelledby={tabId(i)}
              className={`min-w-0 flex-col gap-2.5 rounded-[14px] border border-dashed border-border-strong p-4 ${
                active === i ? "flex" : "hidden lg:flex"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ModelName provider={c.provider} model={c.model} config={c.config_label} />
                {st.kind === "pending" ? <PendingRealRun provider={c.provider} /> : <Pill>sin traza</Pill>}
              </div>
              <p className="text-sm text-muted">{st.kind === "ready" ? "" : st.reason}</p>
              {st.kind === "pending" ? (
                <p className="text-xs text-faint">
                  La columna se llena sola cuando exista una traza con source{" "}
                  <code className="break-all font-mono text-muted">
                    live:{c.provider}:{c.model}
                  </code>
                  . Hasta entonces no se muestra puntaje, costo ni latencia.
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function TaskCard({ run, suiteLabel }: { run: ArenaRun; suiteLabel: (id: string) => string }) {
  const { checks_weight: cw, judge_weight: jw } = run.scoring;
  return (
    <div className="card grid min-w-0 gap-5 p-4 sm:p-5 md:grid-cols-[1.3fr_1fr]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="arena">{suiteLabel(run.suite)}</Pill>
          <Pill>split {run.split}</Pill>
          {run.env ? <Pill>entorno: {run.env}</Pill> : null}
        </div>
        <div className="code p-3">
          <p className="eyebrow mb-1">prompt</p>
          <p className="whitespace-pre-wrap break-words text-sm">{run.prompt}</p>
        </div>
        {run.system ? (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted hover:text-fg">Prompt de sistema</summary>
            <p className="code mt-2 whitespace-pre-wrap break-words p-3">{run.system}</p>
          </details>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4 text-sm">
        <div>
          <p className="eyebrow mb-2">Tools simuladas</p>
          {run.tools == null ? (
            <p className="text-muted">El export no detalla las tools de esta tarea; se ven en la traza de cada modelo.</p>
          ) : run.tools.length === 0 ? (
            <p className="text-muted">Sin tools: respuesta directa.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {run.tools.map((t) => (
                <li key={t.name} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <code className="font-mono text-xs text-fg">{t.name}</code>
                  {t.fault_calls.length ? <Pill tone="warn">falla en llamada {t.fault_calls.join(", ")}</Pill> : null}
                  <span className="w-full text-xs text-faint">{t.description}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="eyebrow mb-2">Checks</p>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-muted marker:font-mono marker:text-faint">
            {run.checks.map((ch) => (
              <li key={ch.id}>
                {ch.description === ch.id ? <code className="font-mono text-xs">{ch.id}</code> : ch.description}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-faint">
            Puntaje = {Math.round(cw * 100)} % checks{jw > 0 ? ` + ${Math.round(jw * 100)} % juez` : ""}. {run.judge_rule}
          </p>
        </div>
      </div>
    </div>
  );
}

function stepLabel(trace: Trace, step: number): string {
  const n = trace.steps.length;
  if (step <= 0) return "sin empezar";
  if (step >= n) return step > n ? `terminó en ${n} pasos` : `fin · ${n} pasos`;
  const s = trace.steps[step - 1];
  const tool = typeof s.data?.tool_name === "string" ? ` ${s.data.tool_name}` : "";
  const err = s.data?.is_error === true ? " (error)" : "";
  return `paso ${step}: ${s.type}${tool}${err}`;
}

function ColumnHead({ c, trace, step, checksTotal }: { c: RunCandidate; trace: Trace; step: number; checksTotal: number }) {
  const finishedEarly = step > trace.steps.length;
  const allChecks = c.checks_passed != null && c.checks_passed === checksTotal;
  const truncated = c.truncated || (trace as Trace & { status?: string }).status === "truncated";
  return (
    <div className="flex flex-col gap-2 border-b border-border pb-3">
      <div className="flex items-start justify-between gap-2">
        <ModelName provider={c.provider} model={c.model} config={c.config_label} />
        {c.score != null ? <Pill tone="arena">puntaje {fmtNum(c.score, 2)}</Pill> : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceBadge source={trace.source} compact />
        {truncated ? (
          <Pill tone="warn" title="La corrida se cortó por límite de tokens o pasos">
            truncada
          </Pill>
        ) : null}
        {c.passed != null ? <Pill tone={c.passed ? "ok" : "bad"}>{c.passed ? "aprobó" : "no aprobó"}</Pill> : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {c.checks_passed != null ? (
          <Pill tone={allChecks ? "ok" : c.checks_passed === 0 ? "bad" : "warn"}>
            {c.checks_passed}/{checksTotal} checks
          </Pill>
        ) : null}
        {c.judge ? (
          <Pill title={`Juez ${c.judge.provider}:${c.judge.model}`}>
            juez {c.judge.score}/{c.judge.max}
          </Pill>
        ) : null}
        <span className={`font-mono text-[11px] ${finishedEarly ? "text-arena" : "text-faint"}`}>{stepLabel(trace, step)}</span>
      </div>
      {c.checks ? (
        <ul className="flex gap-1" aria-label="Resultado por check">
          {c.checks.map((ok, k) => (
            <li
              key={k}
              title={`Check ${k + 1}: ${ok ? "pasa" : "falla"}`}
              className={`h-1.5 flex-1 rounded-full ${ok ? "bg-ok/70" : "bg-bad/70"}`}
            >
              <span className="sr-only">
                Check {k + 1}: {ok ? "pasa" : "falla"}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {c.check_results?.some((r) => !r.passed) ? (
        <ul className="flex flex-col gap-0.5 text-[11px]" aria-label="Checks que fallan">
          {c.check_results
            .filter((r) => !r.passed)
            .map((r) => (
              <li key={r.id} className="break-words text-muted">
                <span className="font-mono text-bad">✗ {r.id}</span>
                {r.detail ? <span className="text-faint"> · {r.detail}</span> : null}
              </li>
            ))}
        </ul>
      ) : null}
      <JudgeLine c={c} />
      {c.judge?.reason ? <p className="text-xs text-muted">“{c.judge.reason}”</p> : null}
    </div>
  );
}

/** Quién juzgó (o quién debía juzgar) a este candidato, sin inventar veredictos. */
function JudgeLine({ c }: { c: RunCandidate }) {
  const who = c.judge ?? c.judge_model;
  if (!who) return null;
  const fam = c.judge_family ? ` (${c.judge_family})` : "";
  return (
    <p className="flex flex-col gap-0.5 text-[11px] text-faint">
      <span>
        {c.judge ? "juzgó" : "juez asignado"}: <span className="font-mono text-muted">{who.model}</span>
        {fam}
        {!c.judge && !c.judge_skipped_reason ? " · sin veredicto en esta tarea" : ""}
      </span>
      {c.judge_skipped_reason ? <span className="text-warn">{c.judge_skipped_reason}</span> : null}
      {c.judge?.source ? <SourceText source={c.judge.source} /> : null}
    </p>
  );
}

type Better = "low" | "high" | "neutral";

interface MetricRow {
  label: string;
  better: Better;
  value: (c: RunCandidate, t: Trace, checksTotal: number) => number | null;
  fmt: (n: number, checksTotal: number) => string;
  ratio?: boolean;
}

const stat = (k: CompareKey) => (_c: RunCandidate, t: Trace) => traceStats(t)[k];

const ROWS: MetricRow[] = [
  { label: "Checks", better: "high", value: (c) => c.checks_passed, fmt: (n, tot) => `${n}/${tot}` },
  { label: "Puntaje", better: "high", value: (c) => c.score, fmt: (n) => fmtNum(n, 2) },
  { label: "Pasos", better: "neutral", value: stat("steps"), fmt: String },
  { label: "Tool calls", better: "neutral", value: stat("tool_calls"), fmt: String },
  { label: "Errores de tool", better: "neutral", value: stat("tool_errors"), fmt: String },
  { label: "Tokens", better: "low", value: stat("tokens"), fmt: String, ratio: true },
  { label: "Costo equiv. Haiku", better: "low", value: stat("cost"), fmt: (n) => formatUsd(n), ratio: true },
  { label: "Latencia", better: "low", value: stat("latency"), fmt: (n) => formatMs(n), ratio: true },
  { label: "Primer token (TTFT)", better: "low", value: stat("ttft"), fmt: (n) => formatMs(n), ratio: true },
];

/** Tabla de diferencias: mejor y peor por métrica, y cuántas veces más que el mejor. */
function MetricsTable({ run, cols }: { run: ArenaRun; cols: Column[] }) {
  const total = run.checks.length;
  return (
    <div className="card min-w-0 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <caption className="sr-only">Diferencias entre modelos para la tarea {run.id}</caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="w-40 px-3 py-2.5 text-left font-normal text-faint">
                <span className="eyebrow">métrica</span>
              </th>
              {cols.map(({ c, st }, i) => (
                <th key={i} scope="col" className="px-3 py-2.5 text-left align-top font-normal">
                  <ModelName provider={c.provider} model={c.model} config={c.config_label} />
                  {c.truncated ? <span className="font-mono text-[10px] text-warn">truncada</span> : null}
                  {st.kind === "pending" ? <span className="sr-only"> (pendiente de corrida real)</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row, r) => {
              const vals = cols.map(({ c, st }) => (st.kind === "ready" ? row.value(c, st.trace, total) : null));
              const ext = extremes(vals);
              const best = row.better === "high" ? ext.worst : ext.best;
              const worst = row.better === "high" ? ext.best : ext.worst;
              return (
                <tr key={row.label} className="border-b border-border/60 last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-normal text-muted">
                    {row.label}
                  </th>
                  {cols.map(({ st }, i) => {
                    if (st.kind !== "ready") {
                      if (r > 0) return null;
                      return (
                        <td key={i} rowSpan={ROWS.length} className="border-l border-dashed border-border px-3 py-2 text-center align-middle">
                          {st.kind === "pending" ? <PendingRealRun /> : <span className="text-xs text-faint">sin traza</span>}
                          <p className="mt-2 text-xs text-faint">sin números</p>
                        </td>
                      );
                    }
                    const v = vals[i];
                    if (v == null) {
                      return (
                        <td key={i} className="px-3 py-2 font-mono text-faint">
                          —
                        </td>
                      );
                    }
                    const isBest = row.better !== "neutral" && v === best;
                    const isWorst = row.better !== "neutral" && v === worst;
                    const isMin = row.better === "neutral" && v === ext.best;
                    const isMax = row.better === "neutral" && v === ext.worst;
                    const ratio = row.ratio && ext.best && v !== ext.best ? v / ext.best : null;
                    return (
                      <td
                        key={i}
                        className={`px-3 py-2 font-mono tabular-nums ${isBest ? "text-ok" : isWorst ? "text-bad" : "text-fg"}`}
                      >
                        {row.fmt(v, total)}
                        {ratio ? <span className="ml-1.5 text-[11px] text-faint">×{fmtNum(ratio, 1)}</span> : null}
                        {isBest ? <span className="ml-1.5 text-[10px] uppercase tracking-wider">mejor</span> : null}
                        {isWorst ? <span className="ml-1.5 text-[10px] uppercase tracking-wider">peor</span> : null}
                        {isMin ? <span className="ml-1.5 text-[10px] uppercase tracking-wider text-faint">mín</span> : null}
                        {isMax ? <span className="ml-1.5 text-[10px] uppercase tracking-wider text-faint">máx</span> : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-3 py-2 text-xs text-faint">
        Modelos locales vía Ollama: costo real $0. El costo mostrado es el equivalente si fuera Claude Haiku 5.5 (estimación,
        tarifa de lista). Verde = mejor, rojo = peor; ×n = veces el mejor valor.
      </p>
    </div>
  );
}
