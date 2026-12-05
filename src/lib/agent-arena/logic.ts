// Lógica pura de la demo de agent-arena. Sin React ni acceso a disco: se prueba con vitest.

import { isPaidProvider, sourceKind, type Trace } from "@/lib/contract";
import type { AceComparison, Estimate, Interval, JudgeSummary, LeaderboardRow, PlaybookRule, RunCandidate } from "./types";

// ---------------------------------------------------------------------------
// Pendiente vs. corrida real
// ---------------------------------------------------------------------------

export type CandidateState =
  | { kind: "ready"; trace: Trace }
  | { kind: "pending"; reason: string }
  | { kind: "missing"; reason: string };

/**
 * Decide si una columna del comparador puede mostrar datos.
 * Regla: un proveedor de pago (Claude, Gemini…) solo se muestra con traza `live:*`.
 * Se mira el proveedor del candidato y el de la traza, por si uno de los dos viene mal rotulado.
 */
export function candidateState(candidate: RunCandidate, trace: Trace | null | undefined): CandidateState {
  const paid = isPaidProvider(candidate.provider) || isPaidProvider(trace?.provider);
  if (!trace) {
    return paid
      ? { kind: "pending", reason: candidate.pending_reason ?? "Requiere API de pago; sin corrida real todavía." }
      : { kind: "missing", reason: "No hay traza exportada para este modelo." };
  }
  if (paid && sourceKind(trace.source) !== "live") {
    return { kind: "pending", reason: "La traza no es una corrida real (source distinto de live:*)." };
  }
  return { kind: "ready", trace };
}

/**
 * Una fila del leaderboard solo muestra números si no es un proveedor de pago sin corrida live.
 * También queda pendiente si el export la marca así o si no trae ni pass rate ni puntaje.
 */
export function isRowPending(
  row: Pick<LeaderboardRow, "provider" | "source" | "pass_rate"> & Partial<Pick<LeaderboardRow, "score" | "status">>,
): boolean {
  if (isPaidProvider(row.provider) && sourceKind(row.source) !== "live") return true;
  if (row.status === "pendiente") return true;
  return row.pass_rate == null && row.score == null;
}

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

export type SortKey = "model" | "pass_rate" | "score" | "cost_usd_equivalent_haiku" | "latency_p50_ms" | "n";
export type SortDir = "asc" | "desc";

/** Dirección inicial al hacer clic en una columna: lo "mejor" primero. */
export function defaultDir(key: SortKey): SortDir {
  return key === "pass_rate" || key === "score" || key === "n" ? "desc" : "asc";
}

/** Ordena filas; las pendientes siempre al final, en orden alfabético. No muta la entrada. */
export function sortRows<T extends LeaderboardRow>(rows: readonly T[], key: SortKey, dir: SortDir): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const pa = isRowPending(a);
    const pb = isRowPending(b);
    if (pa !== pb) return pa ? 1 : -1;
    if (pa && pb) return a.model.localeCompare(b.model);
    if (key === "model") return sign * a.model.localeCompare(b.model);
    const va = a[key];
    const vb = b[key];
    if (va == null && vb == null) return a.model.localeCompare(b.model);
    if (va == null) return 1;
    if (vb == null) return -1;
    if (va === vb) return a.model.localeCompare(b.model);
    return sign * (va - vb);
  });
}

// ---------------------------------------------------------------------------
// Veredictos estadísticos
// ---------------------------------------------------------------------------

export type AceVerdict = "mejora" | "empeora" | "no_concluyente";

/** Si el IC del delta toca o cruza 0, no hay conclusión. */
export function ciCrossesZero([lo, hi]: Interval): boolean {
  return lo <= 0 && hi >= 0;
}

export function aceVerdict(c: Pick<AceComparison, "delta" | "higher_is_better">): AceVerdict {
  if (ciCrossesZero(c.delta.ci95)) return "no_concluyente";
  const up = c.delta.ci95[0] > 0;
  return up === c.higher_is_better ? "mejora" : "empeora";
}

/**
 * Veredicto del resumen ACE del export real (puntaje medio, más alto es mejor).
 * Si el export dice que no es concluyente, se respeta; si el IC cruza 0, tampoco lo es.
 */
export function aceSummaryVerdict(s: { delta: Estimate; conclusive?: boolean | null }): AceVerdict {
  if (s.conclusive === false) return "no_concluyente";
  return aceVerdict({ delta: s.delta, higher_is_better: true });
}

/** Rótulo de una regla: una propuesta sin aprobador explícito se dice tal cual. */
export function ruleStatusLabel(rule: Pick<PlaybookRule, "status" | "approved_by">): string {
  if (rule.status === "propuesta" && rule.approved_by === null) return "propuesta, sin aprobar";
  return rule.status;
}

export const ACE_VERDICT_LABEL: Record<AceVerdict, string> = {
  mejora: "mejora",
  empeora: "empeora",
  no_concluyente: "no concluyente",
};

export type KappaLevel = "confiable" | "con_reserva" | "no_confiable";

/**
 * kappa < umbral (0,6) → juez no confiable.
 * kappa ≥ umbral pero con IC que baja del umbral → confiable con reserva.
 */
export function kappaVerdict(kappa: number, ci95?: Interval | null, threshold = 0.6): KappaLevel {
  if (kappa < threshold) return "no_confiable";
  if (ci95 && ci95[0] < threshold) return "con_reserva";
  return "confiable";
}

export const KAPPA_LABEL: Record<KappaLevel, string> = {
  confiable: "juez confiable",
  con_reserva: "confiable con reserva",
  no_confiable: "juez no confiable",
};

export const JUDGE_PENDING_LABEL = "pendiente de etiquetas humanas";

/** Estado del juez en el resumen del export: sin kappa no hay veredicto. */
export function judgeSummaryLabel(j: Pick<JudgeSummary, "kappa" | "ci95" | "status">, threshold = 0.6): string {
  if (j.status === "pendiente_etiquetas" || j.kappa == null) return JUDGE_PENDING_LABEL;
  return KAPPA_LABEL[kappaVerdict(j.kappa, j.ci95, threshold)];
}

// ---------------------------------------------------------------------------
// Comparador
// ---------------------------------------------------------------------------

export type CompareKey = "steps" | "tool_calls" | "tool_errors" | "tokens" | "cost" | "latency" | "ttft";

export function traceStats(t: Trace): Record<CompareKey, number | null> {
  return {
    steps: t.steps.length,
    tool_calls: t.steps.filter((s) => s.type === "tool_call").length,
    tool_errors: t.steps.filter((s) => s.type === "tool_result" && s.data?.is_error === true).length,
    tokens: t.metrics.tokens_total ?? null,
    // Ollama cuesta 0: se compara el equivalente Haiku si existe, si no el costo estimado.
    cost: t.metrics.cost_usd_equivalent_haiku ?? t.metrics.cost_usd_estimated ?? null,
    latency: t.metrics.latency_ms,
    ttft: t.metrics.ttft_ms ?? null,
  };
}

export interface Extremes {
  best: number | null;
  worst: number | null;
}

/** Mejor y peor valor por métrica (en todas, menos es mejor). Si todos son iguales, no hay destacado. */
export function extremes(values: (number | null)[]): Extremes {
  const nums = values.filter((v): v is number => v != null);
  if (nums.length < 2) return { best: null, worst: null };
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  if (min === max) return { best: null, worst: null };
  return { best: min, worst: max };
}

/** Pasos máximos entre las trazas listas: el deslizador común va de 0 a este valor. */
export function maxSteps(traces: Trace[]): number {
  return traces.reduce((m, t) => Math.max(m, t.steps.length), 0);
}

// ---------------------------------------------------------------------------
// Formato (es-PE, coma decimal; sin Intl para evitar diferencias servidor/cliente)
// ---------------------------------------------------------------------------

export function fmtNum(n: number, digits = 2): string {
  return n.toFixed(digits).replace(".", ",");
}

/** Decimal con signo menos tipográfico (−); con `plus`, los positivos llevan "+". */
export function fmtDec(n: number, digits = 3, plus = false): string {
  const s = fmtNum(Math.abs(n), digits);
  if (n < 0 && s !== fmtNum(0, digits)) return `−${s}`;
  return plus && n > 0 ? `+${s}` : s;
}

export function fmtPct(n: number | null | undefined, digits = 1): string {
  if (n == null) return "—";
  return `${fmtNum(n * 100, digits)} %`;
}

/** Delta en puntos porcentuales con signo: +10,4 pp. */
export function fmtPp(n: number, digits = 1): string {
  const v = n * 100;
  const s = fmtNum(Math.abs(v), digits);
  return `${v > 0 ? "+" : v < 0 ? "−" : "±"}${s} pp`;
}

export function fmtInterval([lo, hi]: Interval, f: (n: number) => string): string {
  return `[${f(lo)}; ${f(hi)}]`;
}
