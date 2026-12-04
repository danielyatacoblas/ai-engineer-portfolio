// Adapta el export real de agent-arena (public/demos/agent-arena/, escrito por src/arena/ del
// proyecto) a los tipos de la UI (./types.ts), sin romper los fixtures (fixtures/agent-arena/).
//
// Diferencias del export real frente a los fixtures:
// - runs/<id>.json: `task_id` y `models[]` (fixtures: `id` y `candidates[]`). Cada modelo trae
//   `model_id` "ollama/<modelo>", `config_label`, `checks[]` con `name/passed/detail`, `judge`
//   con `raw_score` 1..5, `judge_skipped_reason` y `status` (`ok` o `truncated`). Los de pago
//   van aparte en `pending[]`. No trae prompt de sistema ni tools.
// - leaderboard.json: una fila global por candidato (`mean_score`, `score_ci`, `by_suite`,
//   `family`, `judge_model`, `judge_family`, `status` measured/pending_real_run) y el manifiesto
//   de la evaluación (`judges`, `weights`, `pass_threshold`). Sin filas por suite: se derivan de runs.
// - ace.json: un antes/después en puntaje medio con `delta_ci` y `conclusive`, y `rules_evaluated`.
// - judge_agreement.json: `status: "pending_labels"`, `kappa` null y `n_labels` 0.
// - Trazas: `cost_usd_equivalent_reference` + `cost_reference_label` en lugar de
//   `cost_usd_equivalent_haiku` + `price_source`; `model_id` en lugar de `provider/model`.

import type { Manifest, Trace } from "../contract";
import type {
  AceReport,
  AceScoreSnapshot,
  AceSummary,
  ArenaCheck,
  ArenaData,
  ArenaFormat,
  ArenaRun,
  CheckResult,
  Interval,
  JudgeAgreement,
  JudgeSummary,
  Leaderboard,
  LeaderboardJudge,
  LeaderboardRow,
  ModelRef,
  PlaybookRule,
  RuleStatus,
  RunCandidate,
  SuiteInfo,
} from "./types";

// ---------------------------------------------------------------------------
// Forma cruda del export real (solo lo que se usa)
// ---------------------------------------------------------------------------

export interface ExportCheck {
  name: string;
  passed: boolean;
  detail?: string | null;
}

export interface ExportJudge {
  model: string;
  raw_score: number;
  reason?: string | null;
  source?: string | null;
}

export interface ExportRunModel {
  candidate_id: string;
  model_id: string;
  config_label?: string | null;
  score: number | null;
  check_score?: number | null;
  checks: ExportCheck[];
  judge: ExportJudge | null;
  judge_skipped_reason?: string | null;
  metrics?: { latency_ms?: number | null; cost_usd_estimated?: number | null } | null;
  passed?: boolean | null;
  source: string | null;
  status: string;
  trace_path: string | null;
}

export interface ExportPending {
  candidate_id: string;
  model_id: string;
  note?: string | null;
  status?: string;
}

export interface ExportRun {
  task_id: string;
  title?: string;
  suite: string;
  split?: string;
  prompt: string;
  models: ExportRunModel[];
  pending?: ExportPending[];
}

export interface ExportRow {
  candidate_id: string;
  model_id: string;
  provider?: string | null;
  config_label?: string | null;
  status: string;
  mean_score: number | null;
  score_ci: Interval | null;
  pass_rate: number | null;
  by_suite: Record<string, number> | null;
  family?: string | null;
  judge_model?: string | null;
  judge_family?: string | null;
  latency_ms_p50?: number | null;
  latency_ms_p90?: number | null;
  cost_usd_total?: number | null;
  cost_usd_equivalent_reference?: number | null;
  n_tasks?: number | null;
  note?: string | null;
  source?: string | null;
}

export interface ExportPriceSource {
  url?: string;
  checked?: string;
  verified?: boolean;
}

export interface ExportLeaderboard {
  eval_id?: string;
  generated_at?: string;
  manifest?: {
    judges?: Record<string, string>;
    sources?: Record<string, string>;
    weights?: { checks?: number; judge?: number };
    pass_threshold?: number;
    suites?: Record<string, string>;
    task_ids?: string[];
    seed?: number;
    mode?: string;
  };
  notes?: string[];
  price_sources?: Record<string, ExportPriceSource>;
  reference_model?: string;
  reference_label?: string;
  rows: ExportRow[];
}

export interface ExportRule {
  id: string;
  text: string;
  status: string;
  approved_by?: string | null;
  proposed_by?: string | null;
  proposed_source?: string | null;
  evidence?: string[];
  helped?: number;
  harmed?: number;
  created_at?: string;
}

export interface ExportAce {
  before: Partial<AceScoreSnapshot> & { cost_usd?: number | null };
  after: Partial<AceScoreSnapshot> & { cost_usd?: number | null };
  delta_mean: number;
  delta_ci: Interval;
  conclusive?: boolean | null;
  split?: string;
  fixed_tasks?: string[];
  broken_tasks?: string[];
  extra_prompt_tokens?: number | null;
  extra_cost_usd?: number | null;
  model_id: string;
  model_source?: string | null;
  reflector_model?: string | null;
  reflector_source?: string | null;
  rules_evaluated?: ExportRule[];
  rules_status_note?: string | null;
  eval_id_before?: string | null;
  eval_id_after?: string | null;
}

export interface ExportJudgeAgreement {
  status?: string;
  kappa: number | null;
  kappa_ci: Interval | null;
  agreement_rate?: number | null;
  n_labels?: number | null;
  judge_models?: string[];
  length_correlation?: number | null;
  positional_inconsistency_rate?: number | null;
  notes?: string[];
}

// ---------------------------------------------------------------------------
// Detección de formato
// ---------------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export function isExportRun(raw: unknown): raw is ExportRun {
  return isObj(raw) && Array.isArray(raw.models) && !Array.isArray(raw.candidates);
}

export function isExportLeaderboard(raw: unknown): raw is ExportLeaderboard {
  return isObj(raw) && Array.isArray(raw.rows) && !Array.isArray(raw.overall);
}

export function isExportAce(raw: unknown): raw is ExportAce {
  return isObj(raw) && "delta_mean" in raw && !Array.isArray(raw.comparisons);
}

export function isExportJudge(raw: unknown): raw is ExportJudgeAgreement {
  return isObj(raw) && ("n_labels" in raw || "judge_models" in raw) && !Array.isArray(raw.by_suite);
}

export function isExportTrace(raw: unknown): boolean {
  if (!isObj(raw)) return false;
  const m = raw.metrics;
  return "model_id" in raw || (isObj(m) && "cost_usd_equivalent_reference" in m);
}

/** "export" si cualquiera de los archivos viene con la forma del export real. */
export function detectFormat(raw: Pick<ArenaRaw, "runs" | "leaderboard" | "ace" | "judge">): ArenaFormat {
  const any = isExportLeaderboard(raw.leaderboard) || isExportAce(raw.ace) || isExportJudge(raw.judge) || raw.runs.some(isExportRun);
  return any ? "export" : "fixture";
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const HAIKU = "claude-haiku-5-5";

/** Etiquetas legibles de las suites del export (ids cortos). */
export const SUITE_LABELS: Record<string, string> = {
  agente: "Agente con tools",
  extraccion: "Extracción",
  instrucciones: "Instrucciones",
  rag: "RAG",
};

/** "ollama/qwen3:4b?think=false" → { provider: "ollama", model: "qwen3:4b?think=false" }. */
export function splitModelId(id: string, fallbackProvider = "desconocido"): { provider: string; model: string } {
  const i = id.indexOf("/");
  if (i <= 0) return { provider: fallbackProvider, model: id };
  return { provider: id.slice(0, i), model: id.slice(i + 1) };
}

/** Proveedor probable de un modelo sin prefijo (solo para filas pendientes sin fila en el leaderboard). */
export function guessProvider(modelId: string): string {
  const m = modelId.toLowerCase();
  if (m.startsWith("claude")) return "claude";
  if (m.startsWith("gemini")) return "gemini";
  if (m.includes("maas")) return "vertex";
  return splitModelId(modelId).provider;
}

/** `{url, checked, verified}` → "url (consultado fecha)". */
export function priceSourceText(ps: ExportPriceSource | string | null | undefined): string | null {
  if (ps == null) return null;
  if (typeof ps === "string") return ps;
  if (!ps.url) return null;
  const when = ps.checked ? ` (consultado ${ps.checked})` : "";
  const unverified = ps.verified === false ? " · sin verificar" : "";
  return `${ps.url}${when}${unverified}`;
}

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

const mean = (nums: number[]): number | null => (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null);

/** Contexto que sale del leaderboard y hace falta para normalizar runs y trazas. */
export interface ExportContext {
  judges: Record<string, string>;
  sources: Record<string, string>;
  weights: { checks: number; judge: number };
  passThreshold: number | null;
  /** Familia por model_id (de las filas del leaderboard). */
  family: Record<string, string>;
  /** Proveedor por model_id/candidate_id (de las filas del leaderboard). */
  provider: Record<string, string>;
  referenceIsHaiku: boolean;
  priceSource: string | null;
}

export function exportContext(lb: ExportLeaderboard | null): ExportContext {
  const family: Record<string, string> = {};
  const provider: Record<string, string> = {};
  for (const r of lb?.rows ?? []) {
    if (r.family) family[r.model_id] = r.family;
    if (r.judge_model && r.judge_family) family[r.judge_model] ??= r.judge_family;
    if (r.provider) {
      provider[r.model_id] = r.provider;
      provider[r.candidate_id] = r.provider;
    }
  }
  const ref = lb?.reference_model ?? HAIKU;
  return {
    judges: lb?.manifest?.judges ?? {},
    sources: lb?.manifest?.sources ?? {},
    weights: { checks: lb?.manifest?.weights?.checks ?? 0.7, judge: lb?.manifest?.weights?.judge ?? 0.3 },
    passThreshold: lb?.manifest?.pass_threshold ?? null,
    family,
    provider,
    referenceIsHaiku: ref === HAIKU,
    priceSource: priceSourceText(lb?.price_sources?.[ref]),
  };
}

function modelRef(id: string, ctx: ExportContext, source?: string | null): ModelRef {
  const { provider, model } = splitModelId(id, ctx.provider[id] ?? guessProvider(id));
  return { provider, model, source: source ?? ctx.sources[id] ?? null };
}

// ---------------------------------------------------------------------------
// Trazas
// ---------------------------------------------------------------------------

type ExportTraceExtra = Trace & {
  model_id?: string;
  metrics: Trace["metrics"] & { cost_usd_equivalent_reference?: number | null; cost_reference_label?: string | null };
};

/**
 * Normaliza una traza al contrato: el costo de referencia pasa a `cost_usd_equivalent_haiku`
 * solo si la referencia es Haiku 5.5 (si no, se deja sin equivalente para no rotularlo mal).
 * Las trazas de fixtures salen iguales.
 */
export function normalizeTrace(raw: Trace, ctx?: Pick<ExportContext, "referenceIsHaiku" | "priceSource">): Trace {
  const x = raw as ExportTraceExtra;
  const t: ExportTraceExtra = { ...x, metrics: { ...x.metrics } };
  const m = t.metrics;
  const label = m.cost_reference_label ?? null;
  const refIsHaiku = label ? label.includes(HAIKU) : (ctx?.referenceIsHaiku ?? false);
  if (m.cost_usd_equivalent_haiku == null && m.cost_usd_equivalent_reference != null && refIsHaiku) {
    m.cost_usd_equivalent_haiku = m.cost_usd_equivalent_reference;
    m.price_source ??= ctx?.priceSource ?? label;
  }
  if (x.model_id && (!t.provider || !t.model)) {
    const s = splitModelId(x.model_id);
    t.provider ??= s.provider;
    t.model ??= s.model;
  }
  return t;
}

// ---------------------------------------------------------------------------
// Runs
// ---------------------------------------------------------------------------

/** Rutas de traza que referencia un run, en cualquiera de los dos formatos. */
export function runTracePaths(raw: unknown): string[] {
  if (!isObj(raw)) return [];
  const list = (Array.isArray(raw.models) ? raw.models : Array.isArray(raw.candidates) ? raw.candidates : []) as {
    trace_path?: string | null;
  }[];
  return list.map((c) => c?.trace_path).filter((p): p is string => typeof p === "string" && p.length > 0);
}

/** Escala del juez en el export: 1..5 (puntaje = w_checks·checks + w_judge·(raw−1)/4). */
const JUDGE_MAX = 5;

export function normalizeRun(raw: ExportRun, ctx: ExportContext): ArenaRun {
  const names: string[] = [];
  for (const m of raw.models) for (const c of m.checks ?? []) if (!names.includes(c.name)) names.push(c.name);
  const checks: ArenaCheck[] = names.map((n) => ({ id: n, description: n, kind: "determinista" }));

  const measured: RunCandidate[] = raw.models.map((m) => {
    const ref = modelRef(m.model_id, ctx, m.source);
    const byName = new Map((m.checks ?? []).map((c) => [c.name, c]));
    const results: CheckResult[] = names.map((n) => {
      const c = byName.get(n);
      return { id: n, passed: c?.passed === true, detail: c?.detail ? c.detail : null };
    });
    const judgeId = m.judge?.model ?? ctx.judges[m.model_id] ?? null;
    return {
      ...ref,
      config_label: m.config_label ?? null,
      trace_path: m.trace_path,
      status: "ok",
      truncated: m.status === "truncated",
      passed: m.passed ?? null,
      score: m.score,
      checks_passed: results.filter((r) => r.passed).length,
      checks: results.map((r) => r.passed),
      check_results: results,
      judge: m.judge
        ? {
            ...modelRef(m.judge.model, ctx, m.judge.source),
            score: m.judge.raw_score,
            max: JUDGE_MAX,
            reason: m.judge.reason ?? null,
          }
        : null,
      judge_model: judgeId ? modelRef(judgeId, ctx) : null,
      judge_family: judgeId ? (ctx.family[judgeId] ?? null) : null,
      judge_skipped_reason: m.judge_skipped_reason ?? null,
    };
  });

  const pending: RunCandidate[] = (raw.pending ?? []).map((p) => ({
    provider: ctx.provider[p.model_id] ?? ctx.provider[p.candidate_id] ?? guessProvider(p.model_id),
    model: p.model_id.includes("/") ? splitModelId(p.model_id).model : p.model_id,
    source: null,
    trace_path: null,
    status: "pendiente",
    pending_reason: p.note ?? "Pendiente de corrida real (requiere gasto).",
    score: null,
    checks_passed: null,
    checks: null,
    judge: null,
  }));

  const judged = raw.models.some((m) => m.judge || m.judge_skipped_reason);
  const threshold = ctx.passThreshold != null ? ` La tarea aprueba con puntaje ≥ ${String(ctx.passThreshold).replace(".", ",")}.` : "";
  const judge_rule = judged
    ? `Cada candidato lo juzga un modelo de otra familia (escala 1 a ${JUDGE_MAX}).${threshold}`
    : `En esta tarea no hubo veredicto del juez: el puntaje sale de los checks.${threshold}`;

  return {
    id: raw.task_id,
    title: raw.title ?? raw.task_id,
    suite: raw.suite,
    split: raw.split === "dev" ? "dev" : "test",
    env: null,
    system: null,
    prompt: raw.prompt,
    tools: null,
    checks,
    scoring: { checks_weight: ctx.weights.checks, judge_weight: ctx.weights.judge, judge_rubric: null },
    judge_rule,
    candidates: [...measured, ...pending],
  };
}

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

function rowBase(r: ExportRow, ctx: ExportContext, suite: string): LeaderboardRow {
  const ref = modelRef(r.model_id, ctx, r.source ?? null);
  const pending = r.status !== "measured";
  const n = r.n_tasks ?? null;
  const eqTotal = r.cost_usd_equivalent_reference ?? null;
  return {
    provider: r.provider ?? ref.provider,
    model: ref.model,
    source: r.source ?? null,
    suite,
    status: pending ? "pendiente" : "ok",
    n,
    passed: !pending && n != null && r.pass_rate != null ? Math.round(r.pass_rate * n) : null,
    pass_rate: r.pass_rate,
    score: r.mean_score,
    cost_usd: r.cost_usd_total ?? null,
    // Por tarea, para comparar con los fixtures; el total va aparte.
    cost_usd_equivalent_haiku: ctx.referenceIsHaiku && eqTotal != null && n ? eqTotal / n : null,
    cost_usd_equivalent_total: ctx.referenceIsHaiku ? eqTotal : null,
    latency_p50_ms: r.latency_ms_p50 ?? null,
    latency_p90_ms: r.latency_ms_p90 ?? null,
    config_label: r.config_label ?? null,
    family: r.family ?? null,
    judge: r.judge_model ? modelRef(r.judge_model, ctx) : null,
    judge_family: r.judge_family ?? null,
    score_ci: r.score_ci ?? null,
    note: r.note ?? null,
  };
}

/** Fila de una suite: puntaje de `by_suite` y lo demás recalculado desde runs/ y trazas. */
function suiteRow(r: ExportRow, suite: string, runs: ExportRun[], traces: Record<string, Trace>, ctx: ExportContext): LeaderboardRow {
  const base = rowBase(r, ctx, suite);
  if (base.status === "pendiente") return base;
  const ms = runs.filter((x) => x.suite === suite).flatMap((x) => x.models.filter((m) => m.candidate_id === r.candidate_id));
  const n = ms.length;
  const passed = ms.filter((m) => m.passed === true).length;
  const eq = ms
    .map((m) => (m.trace_path ? (traces[m.trace_path] as ExportTraceExtra | undefined)?.metrics.cost_usd_equivalent_reference : null))
    .filter((v): v is number => typeof v === "number");
  const scores = ms.map((m) => m.score).filter((v): v is number => typeof v === "number");
  return {
    ...base,
    n: n || null,
    passed: n ? passed : null,
    pass_rate: n ? passed / n : null,
    score: r.by_suite?.[suite] ?? mean(scores),
    cost_usd: n ? ms.reduce((s, m) => s + (m.metrics?.cost_usd_estimated ?? 0), 0) : null,
    cost_usd_equivalent_haiku: ctx.referenceIsHaiku && eq.length === n && n ? mean(eq) : null,
    cost_usd_equivalent_total: ctx.referenceIsHaiku && eq.length === n && n ? eq.reduce((a, b) => a + b, 0) : null,
    latency_p50_ms: median(ms.map((m) => m.metrics?.latency_ms).filter((v): v is number => typeof v === "number")),
    latency_p90_ms: null,
    score_ci: null,
  };
}

export function normalizeLeaderboard(
  raw: ExportLeaderboard,
  runs: ExportRun[],
  traces: Record<string, Trace>,
  ctx: ExportContext = exportContext(raw),
  source?: string | null,
): Leaderboard {
  const man = raw.manifest ?? {};
  const suiteIds = [
    ...new Set([
      ...Object.keys(man.suites ?? {}),
      ...runs.map((r) => r.suite),
      ...raw.rows.flatMap((r) => Object.keys(r.by_suite ?? {})),
    ]),
  ];
  const taskSuite = new Map(runs.map((r) => [r.task_id, r.suite]));
  const suites: SuiteInfo[] = suiteIds.map((id) => ({
    id,
    label: SUITE_LABELS[id] ?? id,
    n_tasks: (man.task_ids ?? []).filter((t) => (taskSuite.get(t) ?? t.replace(/-\d+$/, "")) === id).length,
    verification: "",
  }));

  // Jueces: uno por modelo juez, con los candidatos que juzga.
  const byJudge = new Map<string, string[]>();
  for (const [cand, judge] of Object.entries(man.judges ?? {})) byJudge.set(judge, [...(byJudge.get(judge) ?? []), cand]);
  const judges: LeaderboardJudge[] = [...byJudge.entries()].map(([judge, cands]) => {
    const fam = ctx.family[judge];
    return {
      ...modelRef(judge, ctx),
      role: `Juez de ${cands.map((c) => modelRef(c, ctx).model).join(", ")}${fam ? ` · familia ${fam}` : ""}`,
      status: "usado",
    };
  });

  const rowSources = [...new Set(raw.rows.map((r) => r.source).filter((s): s is string => !!s))];
  const dataset = [
    raw.eval_id ? `evaluación ${raw.eval_id}` : null,
    man.task_ids ? `${man.task_ids.length} tareas` : null,
    man.mode ? `modo ${man.mode}` : null,
    man.seed != null ? `semilla ${man.seed}` : null,
  ].filter(Boolean);
  const threshold = man.pass_threshold != null ? `Una tarea aprueba con puntaje ≥ ${String(man.pass_threshold).replace(".", ",")}.` : "";
  const price = ctx.priceSource ?? "sin fuente de precios en el export";

  return {
    generated_at: raw.generated_at ?? "",
    source: source ?? (rowSources.join(", ") || "desconocido"),
    dataset_version: dataset.join(" · ") || "sin versión",
    suites,
    scoring: { checks_weight: ctx.weights.checks, judge_weight: ctx.weights.judge, note: threshold },
    judges,
    price_source: raw.reference_label ? `${price} · ${raw.reference_label}` : price,
    overall: raw.rows.map((r) => rowBase(r, ctx, "global")),
    rows: suiteIds.flatMap((s) => raw.rows.map((r) => suiteRow(r, s, runs, traces, ctx))),
    notes: raw.notes ?? [],
    reference_label: raw.reference_label ?? null,
  };
}

// ---------------------------------------------------------------------------
// ACE
// ---------------------------------------------------------------------------

const RULE_STATUS: Record<string, RuleStatus> = {
  proposed: "propuesta",
  approved: "aprobada",
  retired: "retirada",
  propuesta: "propuesta",
  aprobada: "aprobada",
  retirada: "retirada",
};

function snapshot(s: ExportAce["before"]): AceScoreSnapshot {
  return { mean_score: s.mean_score ?? 0, pass_rate: s.pass_rate ?? 0, n_tasks: s.n_tasks ?? 0, cost_usd: s.cost_usd ?? null };
}

export function normalizeAce(raw: ExportAce, ctx: ExportContext): AceSummary {
  const rules: PlaybookRule[] = (raw.rules_evaluated ?? []).map((r) => ({
    id: r.id,
    text: r.text,
    suite: "",
    // Un estado desconocido se trata como propuesta: nunca se presenta como aprobada.
    status: RULE_STATUS[r.status] ?? "propuesta",
    evidence: r.evidence ?? [],
    helped: r.helped ?? 0,
    harmed: r.harmed ?? 0,
    added_at: r.created_at ?? "",
    approved_by: r.approved_by ?? null,
    proposed_by: r.proposed_by ? modelRef(r.proposed_by, ctx, r.proposed_source ?? null) : null,
  }));
  return {
    kind: "resumen",
    source: raw.model_source ?? null,
    candidate: modelRef(raw.model_id, ctx, raw.model_source ?? null),
    reflector: raw.reflector_model ? modelRef(raw.reflector_model, ctx, raw.reflector_source ?? null) : null,
    split: raw.split ?? "test",
    before: snapshot(raw.before),
    after: snapshot(raw.after),
    delta: { value: raw.delta_mean, ci95: raw.delta_ci },
    conclusive: raw.conclusive ?? null,
    tasks_fixed: raw.fixed_tasks ?? [],
    tasks_broken: raw.broken_tasks ?? [],
    extra_prompt_tokens: raw.extra_prompt_tokens ?? null,
    extra_cost_usd: raw.extra_cost_usd ?? null,
    rules,
    rules_status_note: raw.rules_status_note ?? null,
    eval_ids: { before: raw.eval_id_before ?? null, after: raw.eval_id_after ?? null },
  };
}

// ---------------------------------------------------------------------------
// Juez
// ---------------------------------------------------------------------------

export function normalizeJudge(raw: ExportJudgeAgreement, ctx: ExportContext, source?: string | null): JudgeSummary {
  const n = raw.n_labels ?? 0;
  const hasKappa = typeof raw.kappa === "number" && n > 0;
  return {
    kind: "resumen",
    status: raw.status === "pending_labels" || !hasKappa ? "pendiente_etiquetas" : "medido",
    source: source ?? raw.status ?? null,
    judges: (raw.judge_models ?? []).map((j) => modelRef(j, ctx)),
    n,
    kappa: hasKappa ? raw.kappa : null,
    ci95: hasKappa ? raw.kappa_ci : null,
    agreement: hasKappa ? (raw.agreement_rate ?? null) : null,
    length_correlation: raw.length_correlation ?? null,
    positional_inconsistency_rate: raw.positional_inconsistency_rate ?? null,
    notes: raw.notes ?? [],
  };
}

// ---------------------------------------------------------------------------
// Todo junto
// ---------------------------------------------------------------------------

/** Archivos crudos tal como se leen de disco (fixtures o export). */
export interface ArenaRaw {
  repoUrl: string;
  manifest: Manifest | null;
  runs: unknown[];
  /** Trazas por trace_path. */
  traces: Record<string, unknown>;
  leaderboard: unknown;
  ace: unknown;
  judge: unknown;
}

/** Detecta el formato y devuelve lo que lee la UI. Los fixtures pasan sin cambios. */
export function normalizeArena(raw: ArenaRaw): ArenaData {
  const format = detectFormat(raw);
  const exportLb = isExportLeaderboard(raw.leaderboard) ? raw.leaderboard : null;
  const ctx = exportContext(exportLb);
  const itemSource = (kind: string) => raw.manifest?.items.find((i) => i.kind === kind)?.source ?? null;

  const traces: Record<string, Trace> = {};
  for (const [p, t] of Object.entries(raw.traces)) {
    if (isObj(t)) traces[p] = isExportTrace(t) ? normalizeTrace(t as unknown as Trace, ctx) : (t as unknown as Trace);
  }

  const exportRuns = raw.runs.filter(isExportRun);
  const runs: ArenaRun[] = raw.runs
    .filter(isObj)
    .map((r) => (isExportRun(r) ? normalizeRun(r, ctx) : (r as unknown as ArenaRun)));

  // Las filas por suite usan las métricas crudas de las trazas (costo de referencia).
  const rawTraces = raw.traces as Record<string, Trace>;
  const leaderboard: Leaderboard | null = exportLb
    ? normalizeLeaderboard(exportLb, exportRuns, rawTraces, ctx, itemSource("leaderboard"))
    : isObj(raw.leaderboard)
      ? (raw.leaderboard as unknown as Leaderboard)
      : null;

  const ace: AceReport | AceSummary | null = isExportAce(raw.ace)
    ? normalizeAce(raw.ace, ctx)
    : isObj(raw.ace)
      ? (raw.ace as unknown as AceReport)
      : null;

  const judge: JudgeAgreement | JudgeSummary | null = isExportJudge(raw.judge)
    ? normalizeJudge(raw.judge, ctx, itemSource("judge_agreement"))
    : isObj(raw.judge)
      ? (raw.judge as unknown as JudgeAgreement)
      : null;

  return { repoUrl: raw.repoUrl, format, runs, traces, leaderboard, ace, judge };
}
