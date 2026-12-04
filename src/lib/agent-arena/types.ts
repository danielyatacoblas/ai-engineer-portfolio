// Tipos que lee la UI de agent-arena (ver fixtures/agent-arena/FORMATO.md).
// Claves en snake_case. Los fixtures ya llegan con esta forma; el export real del proyecto
// (public/demos/agent-arena/) se normaliza a estos tipos en ./adapt.ts. Los campos opcionales
// solo los llena el export real, así los fixtures siguen sirviendo sin cambios.

import type { Trace } from "@/lib/contract";

export interface ModelRef {
  provider: string;
  model: string;
  /** null cuando todavía no hay corrida (Claude/Gemini sin OK de gasto). */
  source?: string | null;
}

export interface ArenaTool {
  name: string;
  description: string;
  /** Números de llamada (1, 2, …) que fallan a propósito. */
  fault_calls: number[];
}

export interface ArenaCheck {
  id: string;
  description: string;
  kind: "determinista" | "juez";
}

export interface JudgeVerdict extends ModelRef {
  score: number;
  max: number;
  reason: string | null;
}

/** Resultado de un check con su detalle (solo en el export real). */
export interface CheckResult {
  id: string;
  passed: boolean;
  detail: string | null;
}

export interface RunCandidate extends ModelRef {
  trace_path: string | null;
  status: "ok" | "pendiente";
  pending_reason?: string | null;
  /** 0..1. null si no hay corrida. */
  score: number | null;
  checks_passed: number | null;
  /** Resultado por check, en el orden de `run.checks`. */
  checks: boolean[] | null;
  judge: JudgeVerdict | null;
  /** Variante del mismo modelo (p. ej. "reglas ACE (8)"). */
  config_label?: string | null;
  /** La corrida se cortó (límite de tokens o de pasos). */
  truncated?: boolean;
  /** Si la tarea aprobó según el umbral del manifiesto. */
  passed?: boolean | null;
  check_results?: CheckResult[] | null;
  /** Juez asignado a este candidato (de otra familia), haya o no veredicto. */
  judge_model?: ModelRef | null;
  judge_family?: string | null;
  /** Por qué no hay veredicto del juez, si el export lo explica. */
  judge_skipped_reason?: string | null;
}

export interface ArenaRun {
  id: string;
  title: string;
  suite: string;
  split: "dev" | "test";
  env: string | null;
  /** null si el export no trae el prompt de sistema. */
  system: string | null;
  prompt: string;
  /** null si el export no trae la lista de tools. */
  tools: ArenaTool[] | null;
  checks: ArenaCheck[];
  scoring: { checks_weight: number; judge_weight: number; judge_rubric: string | null };
  judge_rule: string;
  candidates: RunCandidate[];
}

export interface SuiteInfo {
  id: string;
  label: string;
  n_tasks: number;
  verification: string;
}

export interface LeaderboardRow extends ModelRef {
  suite: string;
  status: "ok" | "pendiente";
  n: number | null;
  passed: number | null;
  pass_rate: number | null;
  score: number | null;
  cost_usd: number | null;
  cost_usd_equivalent_haiku: number | null;
  latency_p50_ms: number | null;
  config_label?: string | null;
  /** Familia del modelo, tal como la declara el export. */
  family?: string | null;
  /** Modelo que juzgó a esta fila y su familia. */
  judge?: ModelRef | null;
  judge_family?: string | null;
  score_ci?: Interval | null;
  latency_p90_ms?: number | null;
  /** Costo equivalente de todas las tareas (no por tarea). */
  cost_usd_equivalent_total?: number | null;
  note?: string | null;
}

export interface LeaderboardJudge extends ModelRef {
  role: string;
  status: "usado" | "pendiente";
}

export interface Leaderboard {
  generated_at: string;
  source: string;
  dataset_version: string;
  suites: SuiteInfo[];
  scoring: { checks_weight: number; judge_weight: number; note?: string };
  judges: LeaderboardJudge[];
  price_source: string;
  rows: LeaderboardRow[];
  overall: LeaderboardRow[];
  notes?: string[];
  /** Texto del costo de referencia, p. ej. "estimación: si fuera claude-haiku-5-5". */
  reference_label?: string | null;
}

export type RuleStatus = "aprobada" | "propuesta" | "retirada";

export interface PlaybookRule {
  id: string;
  /** Máximo 200 caracteres, una idea. */
  text: string;
  suite: string;
  status: RuleStatus;
  /** Ids de traza que motivaron la regla. */
  evidence: string[];
  helped: number;
  harmed: number;
  added_at: string;
  retired_reason?: string;
  /** null = nadie la aprobó todavía (export real). Ausente en los fixtures. */
  approved_by?: string | null;
  proposed_by?: ModelRef | null;
}

export type Interval = [number, number];

export interface Estimate {
  value: number;
  ci95: Interval;
}

export interface AceComparison {
  scope: string;
  label: string;
  metric: string;
  higher_is_better: boolean;
  n: number;
  before: Estimate;
  after: Estimate;
  delta: Estimate;
}

export interface AceReport {
  /** Discrimina el reporte detallado (fixtures) del resumen del export real. */
  kind?: "detalle";
  generated_at: string;
  source: string;
  method: {
    paper: string;
    reflector: ModelRef;
    curator: string;
    approval: string;
    rule_max_chars: number;
  };
  candidate: ModelRef;
  split: { learn: string; eval: string; n_test: number; note: string };
  bootstrap: { resamples: number; paired: boolean; seed: number; ci: number; method: string };
  playbook: PlaybookRule[];
  comparisons: AceComparison[];
  tasks_fixed: string[];
  tasks_broken: string[];
  extra_cost: {
    playbook_rules_in_prompt: number;
    tokens_in_extra_per_task: number;
    cost_usd_per_task: number;
    cost_usd_equivalent_haiku_per_task: number | null;
    cost_usd_equivalent_haiku_test_split: number | null;
    price_source: string | null;
  };
}

export interface AceScoreSnapshot {
  mean_score: number;
  pass_rate: number;
  n_tasks: number;
  cost_usd: number | null;
}

/** Resumen ACE del export real: un solo antes/después, sin IC por punto. */
export interface AceSummary {
  kind: "resumen";
  source: string | null;
  candidate: ModelRef;
  reflector: ModelRef | null;
  split: string;
  before: AceScoreSnapshot;
  after: AceScoreSnapshot;
  /** Cambio en puntaje medio con su IC 95 %. */
  delta: Estimate;
  /** Lo que declara el export; la UI igual mira si el IC cruza 0. */
  conclusive: boolean | null;
  tasks_fixed: string[];
  tasks_broken: string[];
  extra_prompt_tokens: number | null;
  extra_cost_usd: number | null;
  rules: PlaybookRule[];
  rules_status_note: string | null;
  eval_ids: { before: string | null; after: string | null };
}

export interface KappaBySuite {
  suite: string;
  n: number;
  kappa: number;
  ci95: Interval;
}

export interface JudgeAgreement {
  /** Discrimina la auditoría completa (fixtures) del resumen del export real. */
  kind?: "detalle";
  generated_at: string;
  source: string;
  judge: ModelRef;
  labels: { source: string; labeler: string; note: string };
  threshold: number;
  n: number;
  agreement: number;
  kappa: number;
  ci95: Interval;
  bootstrap: { resamples: number; seed: number; method: string };
  by_suite: KappaBySuite[];
  position_inconsistency: { pairs: number; flipped: number; rate: number; note?: string };
  length_correlation: { method: string; rho: number; ci95: Interval; n: number; note?: string };
}

/** Resumen del juez en el export real: puede estar pendiente de etiquetas humanas. */
export interface JudgeSummary {
  kind: "resumen";
  status: "pendiente_etiquetas" | "medido";
  source: string | null;
  judges: ModelRef[];
  /** Etiquetas humanas disponibles. */
  n: number;
  /** null mientras no haya etiquetas: nunca se inventa. */
  kappa: number | null;
  ci95: Interval | null;
  agreement: number | null;
  /** Spearman entre puntaje del juez y longitud de la respuesta. */
  length_correlation: number | null;
  positional_inconsistency_rate: number | null;
  notes: string[];
}

export type ArenaFormat = "fixture" | "export";

/** Lo que el server component arma y pasa a la parte cliente. */
export interface ArenaData {
  repoUrl: string;
  /** De dónde salen los datos: fixtures del hub o export real del proyecto. */
  format?: ArenaFormat;
  runs: ArenaRun[];
  /** Trazas por trace_path. Solo las que existen en disco. */
  traces: Record<string, Trace>;
  leaderboard: Leaderboard | null;
  ace: AceReport | AceSummary | null;
  judge: JudgeAgreement | JudgeSummary | null;
}
