"use client";

import { formatUsd } from "@/lib/contract";
import { ACE_VERDICT_LABEL, aceVerdict, fmtInterval, fmtPct, fmtPp, type AceVerdict } from "@/lib/agent-arena/logic";
import type { AceComparison, AceReport, PlaybookRule, RuleStatus } from "@/lib/agent-arena/types";
import { Pill, SectionHeader, type Tone } from "./ui";

const VERDICT_TONE: Record<AceVerdict, Tone> = { mejora: "ok", empeora: "bad", no_concluyente: "warn" };
const STATUS_TONE: Record<RuleStatus, Tone> = { aprobada: "ok", propuesta: "warn", retirada: "bad" };

interface Props {
  ace: AceReport;
  suiteLabel: (id: string) => string;
  traceToRun: Record<string, string>;
  onOpenTrace: (traceId: string) => void;
}

export function AcePanel({ ace, suiteLabel, traceToRun, onOpenTrace }: Props) {
  const global = ace.comparisons.find((c) => c.scope === "global") ?? ace.comparisons[0];
  const gv = global ? aceVerdict(global) : null;
  const order: RuleStatus[] = ["aprobada", "propuesta", "retirada"];
  const rules = [...ace.playbook].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const ec = ace.extra_cost;

  return (
    <section id="arena-ace" aria-labelledby="arena-ace-t" className="flex scroll-mt-20 flex-col gap-5">
      <SectionHeader id="arena-ace-t" eyebrow="03 · Aprendizaje ACE" title="¿El playbook aprendido mejora al agente?">
        Reglas cortas aprendidas de fallos en <strong className="text-fg">{ace.split.learn}</strong>, aprobadas por un humano y
        medidas en <strong className="text-fg">{ace.split.eval}</strong> ({ace.split.n_test} tareas que el Reflector nunca vio).
        Si el intervalo del cambio toca 0, se muestra como no concluyente.
      </SectionHeader>

      {global && gv ? (
        <div className="card flex flex-wrap items-center gap-x-6 gap-y-3 p-4 sm:p-5">
          <div>
            <p className="eyebrow">Resultado global · {ace.candidate.model}</p>
            <p className="mt-1 font-mono text-2xl tabular-nums sm:text-3xl">
              {fmtPct(global.before.value)} <span className="text-faint">→</span>{" "}
              <span className="text-arena">{fmtPct(global.after.value)}</span>
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-mono text-sm tabular-nums">
              Δ {fmtPp(global.delta.value)} <span className="text-faint">IC95 {fmtInterval(global.delta.ci95, (n) => fmtPp(n))}</span>
            </p>
            <div>
              <Pill tone={VERDICT_TONE[gv]}>{ACE_VERDICT_LABEL[gv]}</Pill>
            </div>
          </div>
          <p className="basis-full text-xs text-faint">
            Bootstrap {ace.bootstrap.paired ? "pareado" : ""} de {ace.bootstrap.resamples.toLocaleString("en-US").replace(/,/g, " ")}{" "}
            remuestreos (semilla {ace.bootstrap.seed}, {ace.bootstrap.method}). Con pocas tareas por suite los intervalos son anchos.
          </p>
        </div>
      ) : null}

      <AceChart comparisons={ace.comparisons} suiteLabel={suiteLabel} />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-4 text-sm">
          <p className="eyebrow mb-2">Tareas test que cambiaron</p>
          <TaskList title="Arregladas" tone="ok" ids={ace.tasks_fixed} />
          <TaskList title="Rotas" tone="bad" ids={ace.tasks_broken} />
        </div>
        <div className="card p-4 text-sm">
          <p className="eyebrow mb-2">Costo extra del playbook</p>
          <dl className="grid grid-cols-2 gap-2 font-mono text-xs">
            <Kv k="reglas en el prompt" v={String(ec.playbook_rules_in_prompt)} />
            <Kv k="tokens extra / tarea" v={`+${ec.tokens_in_extra_per_task}`} />
            <Kv k="costo real / tarea" v={formatUsd(ec.cost_usd_per_task)} />
            <Kv k="equiv. Haiku / tarea" v={formatUsd(ec.cost_usd_equivalent_haiku_per_task)} />
            <Kv k={`equiv. Haiku · ${ace.split.n_test} tareas`} v={formatUsd(ec.cost_usd_equivalent_haiku_test_split)} wide />
          </dl>
          {ec.price_source ? <p className="mt-2 break-words text-xs text-faint">Estimación con tarifa de lista: {ec.price_source}</p> : null}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-lg font-semibold tracking-tight">Playbook</h4>
          <p className="text-xs text-faint">
            Reflector: {ace.method.reflector.model} · {ace.method.curator} {ace.method.approval}
          </p>
        </div>
        <ul className="grid gap-3 md:grid-cols-2">
          {rules.map((r) => (
            <RuleCard key={r.id} rule={r} suiteLabel={suiteLabel} traceToRun={traceToRun} onOpenTrace={onOpenTrace} />
          ))}
        </ul>
      </div>
    </section>
  );
}

// --- Gráfico de puntos con IC (SVG propio) ------------------------------------

const W = 400;
const H = 36;
const PAD = 10;
const x = (v: number) => PAD + Math.max(0, Math.min(1, v)) * (W - 2 * PAD);
const leftPct = (v: number) => `${(x(v) / W) * 100}%`;
const TICKS = [0, 0.25, 0.5, 0.75, 1];

function AceChart({ comparisons, suiteLabel }: { comparisons: AceComparison[]; suiteLabel: (id: string) => string }) {
  return (
    <figure className="card flex flex-col gap-3 p-4 sm:p-5">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="eyebrow">Pass rate en test · antes vs después, con IC 95 %</span>
        <span className="flex items-center gap-4 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden>
              <circle cx="6" cy="6" r="4.5" className="fill-bg stroke-muted" strokeWidth="1.5" />
            </svg>
            antes
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden>
              <circle cx="6" cy="6" r="4.5" className="fill-arena stroke-arena" />
            </svg>
            después
          </span>
        </span>
      </figcaption>

      <ul className="flex flex-col gap-3">
        {comparisons.map((c) => {
          const v = aceVerdict(c);
          const label = c.scope === "global" ? c.label : suiteLabel(c.scope);
          const aria = `${label}: antes ${fmtPct(c.before.value)} (IC ${fmtInterval(c.before.ci95, (n) => fmtPct(n))}), después ${fmtPct(
            c.after.value,
          )} (IC ${fmtInterval(c.after.ci95, (n) => fmtPct(n))}). Cambio ${fmtPp(c.delta.value)}, ${ACE_VERDICT_LABEL[v]}.`;
          return (
            <li
              key={c.scope}
              className={`grid items-center gap-x-4 gap-y-1 sm:grid-cols-[10rem_minmax(0,1fr)_12rem] ${
                c.scope === "global" ? "border-b border-border pb-3" : ""
              }`}
            >
              <span className="text-sm">
                {label} <span className="font-mono text-[11px] text-faint">n={c.n}</span>
              </span>
              <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={aria}>
                {TICKS.map((t) => (
                  <line key={t} x1={x(t)} x2={x(t)} y1={2} y2={H - 2} className="stroke-border" strokeWidth={1} />
                ))}
                <line x1={x(c.before.ci95[0])} x2={x(c.before.ci95[1])} y1={12} y2={12} className="stroke-muted" strokeWidth={2} strokeLinecap="round" />
                <circle cx={x(c.before.value)} cy={12} r={5} className="fill-bg stroke-muted" strokeWidth={2} />
                <line x1={x(c.after.ci95[0])} x2={x(c.after.ci95[1])} y1={25} y2={25} className="stroke-arena" strokeWidth={2} strokeLinecap="round" />
                <circle cx={x(c.after.value)} cy={25} r={5} className="fill-arena stroke-arena" />
              </svg>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:justify-end">
                <span className="font-mono text-xs tabular-nums" title={`IC95 del cambio ${fmtInterval(c.delta.ci95, (n) => fmtPp(n))}`}>
                  {fmtPp(c.delta.value)}
                </span>
                <Pill tone={VERDICT_TONE[v]}>{ACE_VERDICT_LABEL[v]}</Pill>
              </span>
            </li>
          );
        })}
      </ul>

      {/* Eje: posiciones en % del ancho, alineadas con el viewBox del SVG. */}
      <div className="grid gap-x-4 sm:grid-cols-[10rem_minmax(0,1fr)_12rem]" aria-hidden>
        <span className="hidden sm:block" />
        <div className="relative h-4 font-mono text-[10px] text-faint">
          {TICKS.map((t) => (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: leftPct(t) }}>
              {Math.round(t * 100)}%
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

// --- Piezas -------------------------------------------------------------------

function TaskList({ title, tone, ids }: { title: string; tone: Tone; ids: string[] }) {
  return (
    <div className="mb-3 last:mb-0">
      <p className="mb-1.5 text-muted">
        {title} <span className="font-mono text-faint">({ids.length})</span>
      </p>
      {ids.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {ids.map((id) => (
            <li key={id}>
              <Pill tone={tone}>{id}</Pill>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-faint">ninguna</p>
      )}
    </div>
  );
}

function Kv({ k, v, wide }: { k: string; v: string; wide?: boolean }) {
  return (
    <div className={`rounded-lg border border-border px-2.5 py-1.5 ${wide ? "col-span-2" : ""}`}>
      <dt className="text-faint">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function RuleCard({
  rule,
  suiteLabel,
  traceToRun,
  onOpenTrace,
}: {
  rule: PlaybookRule;
  suiteLabel: (id: string) => string;
  traceToRun: Record<string, string>;
  onOpenTrace: (traceId: string) => void;
}) {
  const total = rule.helped + rule.harmed;
  const retired = rule.status === "retirada";
  return (
    <li className={`card flex min-w-0 flex-col gap-3 p-4 ${retired ? "border-dashed" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-faint">{rule.id}</span>
        <Pill tone={STATUS_TONE[rule.status]}>{rule.status}</Pill>
        <span className="text-xs text-faint">{suiteLabel(rule.suite)}</span>
        <span className="ml-auto font-mono text-[11px] text-faint" title="Caracteres (máximo 200)">
          {rule.text.length}/200
        </span>
      </div>
      <p className={`text-sm ${retired ? "text-muted line-through decoration-bad/60" : ""}`}>{rule.text}</p>
      {rule.retired_reason ? <p className="text-xs text-bad">{rule.retired_reason}</p> : null}

      <div className="flex items-center gap-3 font-mono text-xs">
        <span className="text-ok">ayudó {rule.helped}</span>
        <span className="text-bad">dañó {rule.harmed}</span>
        {total > 0 ? (
          <span aria-hidden className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-border/60">
            <span className="h-full bg-ok/70" style={{ width: `${(rule.helped / total) * 100}%` }} />
            <span className="h-full bg-bad/70" style={{ width: `${(rule.harmed / total) * 100}%` }} />
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-faint">evidencia:</span>
        {rule.evidence.map((id) =>
          traceToRun[id] ? (
            <button
              key={id}
              type="button"
              onClick={() => onOpenTrace(id)}
              className="rounded border border-arena/40 px-1.5 py-0.5 font-mono text-[11px] text-arena hover:bg-arena/10"
              title="Abrir esta traza en el comparador"
            >
              {id} ↗
            </button>
          ) : (
            <code
              key={id}
              className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px] text-muted"
              title="Traza de dev no incluida en esta demo"
            >
              {id}
            </code>
          ),
        )}
      </div>
    </li>
  );
}
