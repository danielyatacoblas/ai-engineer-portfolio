"use client";

import { useMemo, useState } from "react";
import { PendingRealRun } from "@/components/SourceBadge";
import { formatMs, formatUsd } from "@/lib/contract";
import {
  defaultDir,
  fmtInterval,
  fmtNum,
  fmtPct,
  isRowPending,
  KAPPA_LABEL,
  kappaVerdict,
  sortRows,
  type SortDir,
  type SortKey,
} from "@/lib/agent-arena/logic";
import type { JudgeAgreement, Leaderboard } from "@/lib/agent-arena/types";
import { ModelName, Pill, SectionHeader, SourceText } from "./ui";

const COLS: { key: SortKey; label: string; hint?: string; numeric: boolean }[] = [
  { key: "model", label: "Modelo", numeric: false },
  { key: "pass_rate", label: "Pass rate", numeric: true },
  { key: "score", label: "Puntaje", hint: "checks + juez, 0 a 1", numeric: true },
  { key: "cost_usd_equivalent_haiku", label: "Costo / tarea", hint: "equiv. Haiku 5.5", numeric: true },
  { key: "latency_p50_ms", label: "Latencia p50", numeric: true },
  { key: "n", label: "n", hint: "tareas", numeric: true },
];

const GLOBAL = "global";

interface Props {
  lb: Leaderboard;
  judge: JudgeAgreement | null;
  /** Columna inicial de orden (descendente). */
  initialSort?: SortKey;
}

const f3 = (n: number) => fmtNum(n, 3);

export function LeaderboardTable({ lb, judge, initialSort = "pass_rate" }: Props) {
  const [suite, setSuite] = useState(GLOBAL);
  const [key, setKey] = useState<SortKey>(initialSort);
  const [dir, setDir] = useState<SortDir>(defaultDir(initialSort));

  const rows = useMemo(() => {
    const src = suite === GLOBAL ? lb.overall : lb.rows.filter((r) => r.suite === suite);
    let k = 0;
    return sortRows(src, key, dir).map((r) => {
      const pending = isRowPending(r);
      return { r, pending, rank: pending ? null : ++k };
    });
  }, [lb, suite, key, dir]);

  const kappaBySuite = new Map((judge?.by_suite ?? []).map((s) => [s.suite, s]));
  const suiteKappa = suite === GLOBAL ? null : kappaBySuite.get(suite);
  const suiteLevel = suiteKappa ? kappaVerdict(suiteKappa.kappa, suiteKappa.ci95, judge?.threshold) : null;
  const suiteInfo = lb.suites.find((s) => s.id === suite);

  const sortBy = (k: SortKey) => {
    if (k === key) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setKey(k);
      setDir(defaultDir(k));
    }
  };

  return (
    <section id="arena-leaderboard" aria-labelledby="arena-leaderboard-t" className="flex scroll-mt-20 flex-col gap-5">
      <SectionHeader id="arena-leaderboard-t" eyebrow="02 · Leaderboard" title="Ranking por suite, con costo y latencia">
        Ordena por cualquier columna. Las filas de proveedores de pago (Claude, Gemini, Vertex) quedan al final y sin
        números hasta tener trazas <code className="font-mono">live:*</code>.
      </SectionHeader>

      <div role="group" aria-label="Filtrar por suite" className="flex flex-wrap gap-2">
        {[{ id: GLOBAL, label: "Global" }, ...lb.suites].map((s) => {
          const k = kappaBySuite.get(s.id);
          const lvl = k ? kappaVerdict(k.kappa, k.ci95, judge?.threshold) : null;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={suite === s.id}
              onClick={() => setSuite(s.id)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm ${
                suite === s.id ? "border-arena/60 bg-arena/10 text-fg" : "border-border text-muted hover:border-border-strong"
              }`}
            >
              {s.label}
              {lvl === "no_confiable" ? (
                <span className="text-bad" title="Juez no confiable en esta suite (kappa < 0,6)" aria-label="juez no confiable">
                  ⚠
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {suiteInfo || suiteLevel ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
          {suiteInfo?.verification ? <span>Verificación: {suiteInfo.verification}.</span> : null}
          {suiteInfo && !suiteInfo.verification ? (
            <span>
              {suiteInfo.n_tasks} tareas en esta suite; pass rate, costo y latencia recalculados desde las corridas.
            </span>
          ) : null}
          {suiteLevel && suiteKappa ? (
            <Pill tone={suiteLevel === "no_confiable" ? "bad" : suiteLevel === "con_reserva" ? "warn" : "ok"}>
              {KAPPA_LABEL[suiteLevel]} · κ {fmtNum(suiteKappa.kappa, 2)}
            </Pill>
          ) : null}
        </p>
      ) : null}

      <div className="card min-w-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <caption className="sr-only">
              Leaderboard {suite === GLOBAL ? "global" : suiteInfo?.label}, ordenado por {COLS.find((c) => c.key === key)?.label}{" "}
              {dir === "asc" ? "ascendente" : "descendente"}
            </caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="w-10 px-3 py-2.5 text-left font-normal text-faint">
                  #
                </th>
                {COLS.map((c) => {
                  const on = key === c.key;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : "none"}
                      className={`px-3 py-2.5 font-normal ${c.numeric ? "text-right" : "text-left"}`}
                    >
                      <button
                        type="button"
                        onClick={() => sortBy(c.key)}
                        className={`inline-flex items-center gap-1 rounded hover:text-fg ${on ? "text-fg" : "text-muted"}`}
                      >
                        <span className="flex flex-col items-start leading-tight">
                          <span>{c.label}</span>
                          {c.hint ? <span className="font-mono text-[10px] text-faint">{c.hint}</span> : null}
                        </span>
                        <span aria-hidden className="font-mono text-xs">
                          {on ? (dir === "asc" ? "↑" : "↓") : "↕"}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, pending, rank }) => {
                return (
                  <tr key={`${r.provider}:${r.model}:${r.config_label ?? ""}`} className="border-b border-border/60 last:border-0">
                    <td className="px-3 py-2.5 align-top font-mono text-faint">{rank ?? "—"}</td>
                    <th scope="row" className="px-3 py-2.5 text-left align-top font-normal">
                      <div className="flex min-w-0 flex-col gap-1">
                        <ModelName provider={r.provider} model={r.model} config={r.config_label} />
                        {r.family || r.judge ? (
                          <span className="flex flex-wrap gap-1">
                            {r.family ? (
                              <Pill title="Familia del modelo según el export">familia {r.family}</Pill>
                            ) : null}
                            {r.judge ? (
                              <Pill title={`Juez: ${r.judge.provider}/${r.judge.model}`}>
                                juez {r.judge.model}
                                {r.judge_family ? ` (${r.judge_family})` : ""}
                              </Pill>
                            ) : null}
                          </span>
                        ) : null}
                        <SourceText source={r.source} />
                      </div>
                    </th>
                    {pending ? (
                      <td colSpan={COLS.length - 1} className="px-3 py-2.5 align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <PendingRealRun />
                          <span className="text-xs text-faint">sin números hasta tener trazas live:{r.provider}:*</span>
                        </div>
                        {r.note ? <p className="mt-1 text-xs text-faint">{r.note}</p> : null}
                      </td>
                    ) : (
                      <>
                        <td className="px-3 py-2.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <span aria-hidden className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-border/60 sm:block">
                              <span className="block h-full rounded-full bg-arena" style={{ width: `${(r.pass_rate ?? 0) * 100}%` }} />
                            </span>
                            <span className="font-mono tabular-nums">{fmtPct(r.pass_rate)}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {r.score == null ? "—" : f3(r.score)}
                          {r.score_ci ? (
                            <span className="block text-[10px] text-faint">IC95 {fmtInterval(r.score_ci, f3)}</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatUsd(r.cost_usd_equivalent_haiku)}
                          {r.cost_usd_equivalent_total != null ? (
                            <span className="block text-[10px] text-faint">
                              total {r.n ?? "?"} tareas: {formatUsd(r.cost_usd_equivalent_total)}
                            </span>
                          ) : null}
                          {r.cost_usd === 0 ? <span className="block text-[10px] text-faint">real: $0 (local)</span> : null}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatMs(r.latency_p50_ms)}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted">{r.n ?? "—"}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 text-sm md:grid-cols-2">
        <div className="card p-4">
          <p className="eyebrow mb-2">Jueces</p>
          <ul className="flex flex-col gap-2">
            {lb.judges.map((j) => (
              <li key={`${j.provider}:${j.model}`} className="flex flex-wrap items-center gap-2">
                <code className="font-mono text-xs">{j.model}</code>
                {j.status === "usado" ? <Pill tone="ok">usado</Pill> : <PendingRealRun />}
                <span className="w-full text-xs text-faint">{j.role}</span>
                <SourceText source={j.source} />
              </li>
            ))}
          </ul>
        </div>
        <div className="card flex flex-col gap-1.5 p-4 text-xs text-muted">
          <p className="eyebrow mb-1">Cómo se calcula</p>
          <p>
            Puntaje = {Math.round(lb.scoring.checks_weight * 100)} % checks deterministas + {Math.round(lb.scoring.judge_weight * 100)} % juez.{" "}
            {lb.scoring.note}
          </p>
          <p>Dataset: {lb.dataset_version}.</p>
          <p className="break-words">Precio de referencia (costo equivalente estimado): {lb.price_source}.</p>
          <p className="break-words">
            <SourceText source={lb.source} />
          </p>
          {lb.notes?.length ? (
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-4">
              {lb.notes.map((n) => (
                <li key={n} className="break-words">
                  {n}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}
