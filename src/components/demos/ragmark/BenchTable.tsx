import { formatMs, formatUsd } from "@/lib/contract";
import type { BenchFile, BenchMetric, BenchMetricKey, BenchRow } from "@/lib/ragmark/types";
import { RagSource } from "./RagSource";

function fmt(key: BenchMetricKey, n: number): string {
  if (key === "latency_p50_ms") return n < 1 ? `${n.toFixed(3)} ms` : formatMs(n);
  if (key === "usd_per_1k") return formatUsd(n);
  return n.toFixed(3);
}

/** Ids de filas con el mejor valor por métrica. Sin marca si todas empatan o hay menos de 2 medidas. */
function bestRows(rows: BenchRow[], metric: BenchMetric): Set<string> {
  const vals = rows.flatMap((r) => (r.status === "ok" && r[metric.key] != null ? [[r.id, r[metric.key]!] as const] : []));
  if (vals.length < 2) return new Set();
  const nums = vals.map(([, v]) => v);
  const best = metric.better === "higher" ? Math.max(...nums) : Math.min(...nums);
  if (nums.every((v) => v === best)) return new Set();
  return new Set(vals.filter(([, v]) => v === best).map(([id]) => id));
}

/** Tabla del benchmark: mejor celda por métrica marcada y filas pendientes rotuladas. */
export function BenchTable({ bench }: { bench: BenchFile }) {
  const best = new Map(bench.metrics.map((m) => [m.key, bestRows(bench.rows, m)]));

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <RagSource source={bench.source} />
        <span>
          Dataset <code className="font-mono text-fg">{bench.dataset.name}</code> · {bench.dataset.n_docs} docs ·{" "}
          {bench.dataset.n_chunks} chunks · {bench.dataset.n_questions} preguntas · {bench.dataset.license}
        </span>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <caption className="sr-only">
            Benchmark de ragmark por configuración. La mejor celda de cada métrica va marcada; las filas pendientes no
            tienen números.
          </caption>
          <thead className="text-xs text-faint">
            <tr className="border-b border-border">
              <th scope="col" className="px-4 py-3 font-normal">Configuración</th>
              {bench.metrics.map((m) => (
                <th key={m.key} scope="col" className="px-3 py-3 font-normal whitespace-nowrap" title={m.note ?? undefined}>
                  {m.label}
                  <span className="ml-1 text-faint" aria-hidden>
                    {m.better === "higher" ? "↑" : "↓"}
                  </span>
                  <span className="sr-only">{m.better === "higher" ? " (más alto es mejor)" : " (más bajo es mejor)"}</span>
                </th>
              ))}
              <th scope="col" className="px-3 py-3 font-normal">n</th>
            </tr>
          </thead>
          <tbody>
            {bench.rows.map((r) => (
              <tr key={r.id} className="border-b border-border/60 align-top last:border-0">
                <th scope="row" className="px-4 py-3 text-left font-normal">
                  <span className="mr-2 font-mono text-xs text-faint">{r.id}</span>
                  <span className="font-medium text-fg">{r.config}</span>
                  {r.description ? <span className="mt-0.5 block max-w-[22rem] text-xs text-muted">{r.description}</span> : null}
                  {r.status === "ok" && r.source && r.source !== bench.source ? (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {r.source.split(", ").map((s) => (
                        <RagSource key={s} source={s} compact />
                      ))}
                    </span>
                  ) : null}
                </th>
                {r.status === "pending" ? (
                  <td colSpan={bench.metrics.length + 1} className="px-3 py-3">
                    <span className="inline-flex items-start gap-1.5 rounded-md border border-dashed border-border-strong px-2 py-1 font-mono text-[11px] leading-5 text-muted">
                      <span aria-hidden>◌</span>
                      {r.pending_reason ?? "Pendiente: requiere gasto."}
                    </span>
                  </td>
                ) : (
                  <>
                    {bench.metrics.map((m) => {
                      const v = r[m.key];
                      if (v == null) {
                        const why = r.null_reasons?.[m.key] ?? "Sin dato";
                        return (
                          <td key={m.key} className="px-3 py-3 font-mono text-faint" title={why}>
                            <span aria-hidden>—</span>
                            <span className="sr-only">{why}</span>
                          </td>
                        );
                      }
                      const isBest = best.get(m.key)?.has(r.id);
                      const ci = r.ci?.[m.key];
                      return (
                        <td
                          key={m.key}
                          className={`px-3 py-3 font-mono whitespace-nowrap ${isBest ? "bg-rag/10 font-semibold text-rag" : "text-fg"}`}
                        >
                          {fmt(m.key, v)}
                          {isBest ? (
                            <>
                              <span aria-hidden className="ml-1">★</span>
                              <span className="sr-only"> (mejor)</span>
                            </>
                          ) : null}
                          {ci ? (
                            <span className="block text-[11px] font-normal text-faint" title="Intervalo de confianza del 95 %">
                              [{ci[0].toFixed(2)}–{ci[1].toFixed(2)}]
                              <span className="sr-only"> intervalo de confianza del 95 %</span>
                            </span>
                          ) : null}
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 font-mono text-muted">{r.n_questions ?? "—"}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-1 text-xs text-muted">
        <li>
          <span className="text-rag" aria-hidden>★</span> mejor valor medido por métrica (sin marca si todas empatan).
          Celdas «—»: métrica no aplicable a esa corrida (pasa el cursor para ver el motivo).
        </li>
        {bench.notes.map((n) => (
          <li key={n}>· {n}</li>
        ))}
      </ul>
    </div>
  );
}
