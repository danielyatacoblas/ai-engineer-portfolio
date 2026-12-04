// Tipos de los archivos propios de agent-arena (ver fixtures/agent-arena/FORMATO.md).
// Claves en snake_case, tal como llegan del `demo export` del proyecto real.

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
}

export interface ArenaRun {
  id: string;
  title: string;
  suite: string;
  split: "dev" | "test";
  env: string | null;
  system: string;
  prompt: string;
  tools: ArenaTool[];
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

export interface KappaBySuite {
  suite: string;
  n: number;
  kappa: number;
  ci95: Interval;
}

export interface JudgeAgreement {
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

/** Lo que el server component arma y pasa a la parte cliente. */
export interface ArenaData {
  repoUrl: string;
  runs: ArenaRun[];
  /** Trazas por trace_path. Solo las que existen en disco. */
  traces: Record<string, Trace>;
  leaderboard: Leaderboard | null;
  ace: AceReport | null;
  judge: JudgeAgreement | null;
}
