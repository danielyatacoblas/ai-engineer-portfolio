import { describe, expect, it } from "vitest";
import type { Trace } from "@/lib/contract";
import {
  aceVerdict,
  candidateState,
  ciCrossesZero,
  extremes,
  fmtPp,
  isRowPending,
  kappaVerdict,
  sortRows,
  traceStats,
} from "./logic";
import type { LeaderboardRow, RunCandidate } from "./types";

function trace(source: string, provider?: string): Trace {
  return {
    id: "t",
    title: "t",
    source,
    provider,
    model: "m",
    input: "",
    output: "",
    steps: [
      { type: "llm", started_ms: 0, duration_ms: 10, tokens_in: 5, tokens_out: 5 },
      { type: "tool_call", started_ms: 10, duration_ms: 1 },
      { type: "tool_result", started_ms: 11, duration_ms: 1, data: { is_error: true } },
    ],
    metrics: { latency_ms: 12, ttft_ms: 3, tokens_total: 10, cost_usd_estimated: 0, cost_usd_equivalent_haiku: 0.001 },
  };
}

function cand(provider: string, model = "x"): RunCandidate {
  return {
    provider,
    model,
    trace_path: null,
    status: "ok",
    score: 0.9,
    checks_passed: 3,
    checks: [true, true, true],
    judge: null,
  };
}

describe("candidateState: pendiente vs live", () => {
  it("Claude sin traza queda pendiente", () => {
    expect(candidateState(cand("anthropic", "claude-haiku-5-5"), null).kind).toBe("pending");
  });
  it("Gemini sin traza queda pendiente", () => {
    expect(candidateState(cand("google", "gemini-3.5-flash-lite"), undefined).kind).toBe("pending");
  });
  it("Claude con traza synthetic sigue pendiente", () => {
    expect(candidateState(cand("anthropic"), trace("synthetic", "anthropic")).kind).toBe("pending");
  });
  it("Claude con traza ollama:* o desconocida sigue pendiente", () => {
    expect(candidateState(cand("anthropic"), trace("ollama:claude", "anthropic")).kind).toBe("pending");
    expect(candidateState(cand("claude"), trace("manual", "claude")).kind).toBe("pending");
  });
  it("Claude con traza live:* se muestra", () => {
    const st = candidateState(cand("anthropic"), trace("live:anthropic:claude-haiku-5-5", "anthropic"));
    expect(st.kind).toBe("ready");
  });
  it("Gemini con traza live:* se muestra", () => {
    expect(candidateState(cand("google"), trace("live:google:gemini-3.5-flash-lite", "google")).kind).toBe("ready");
  });
  it("traza de pago mal rotulada como ollama en el candidato sigue pendiente", () => {
    expect(candidateState(cand("ollama"), trace("synthetic", "anthropic")).kind).toBe("pending");
  });
  it("modelo local con traza synthetic se muestra", () => {
    expect(candidateState(cand("ollama"), trace("synthetic", "ollama")).kind).toBe("ready");
  });
  it("modelo local sin traza queda como faltante, no como pendiente de gasto", () => {
    expect(candidateState(cand("ollama"), null).kind).toBe("missing");
  });
});

function row(model: string, provider: string, source: string | null, pass_rate: number | null, extra: Partial<LeaderboardRow> = {}): LeaderboardRow {
  return {
    provider,
    model,
    source,
    suite: "agente",
    status: pass_rate == null ? "pendiente" : "ok",
    n: pass_rate == null ? null : 20,
    passed: null,
    pass_rate,
    score: pass_rate,
    cost_usd: 0,
    cost_usd_equivalent_haiku: pass_rate == null ? null : 0.001 * (1 - pass_rate),
    latency_p50_ms: pass_rate == null ? null : 1000 * pass_rate,
    ...extra,
  };
}

describe("leaderboard", () => {
  const rows = [
    row("qwen3:8b", "ollama", "synthetic", 0.6),
    row("claude-haiku-5-5", "anthropic", null, null),
    row("deepseek-r1:8b", "ollama", "synthetic", 0.65),
    row("gemini-3.5-flash-lite", "google", "synthetic", 0.99), // números pero no live: pendiente
    row("llama3.2:3b", "ollama", "synthetic", 0.3),
  ];

  it("fila de pago sin live es pendiente aunque traiga números", () => {
    expect(isRowPending(rows[3])).toBe(true);
    expect(isRowPending(rows[1])).toBe(true);
    expect(isRowPending(rows[0])).toBe(false);
    expect(isRowPending(row("claude-haiku-5-5", "anthropic", "live:anthropic:claude-haiku-5-5", 0.8))).toBe(false);
  });

  it("ordena por pass rate desc con pendientes al final", () => {
    const out = sortRows(rows, "pass_rate", "desc").map((r) => r.model);
    expect(out).toEqual(["deepseek-r1:8b", "qwen3:8b", "llama3.2:3b", "claude-haiku-5-5", "gemini-3.5-flash-lite"]);
  });

  it("ordena asc y las pendientes siguen al final", () => {
    const out = sortRows(rows, "pass_rate", "asc").map((r) => r.model);
    expect(out.slice(0, 3)).toEqual(["llama3.2:3b", "qwen3:8b", "deepseek-r1:8b"]);
    expect(out.slice(3)).toEqual(["claude-haiku-5-5", "gemini-3.5-flash-lite"]);
  });

  it("ordena por nombre y por latencia", () => {
    expect(sortRows(rows, "model", "asc").map((r) => r.model).slice(0, 3)).toEqual(["deepseek-r1:8b", "llama3.2:3b", "qwen3:8b"]);
    expect(sortRows(rows, "latency_p50_ms", "asc")[0].model).toBe("llama3.2:3b");
  });

  it("no muta la entrada", () => {
    const copy = rows.map((r) => r.model);
    sortRows(rows, "score", "desc");
    expect(rows.map((r) => r.model)).toEqual(copy);
  });

  it("una fila live de Claude entra al ranking con su número", () => {
    const live = row("claude-haiku-5-5", "anthropic", "live:anthropic:claude-haiku-5-5", 0.7);
    expect(sortRows([...rows, live], "pass_rate", "desc")[0].model).toBe("claude-haiku-5-5");
  });
});

describe("veredicto ACE", () => {
  const cmp = (lo: number, hi: number, higher_is_better = true) => ({
    higher_is_better,
    delta: { value: (lo + hi) / 2, ci95: [lo, hi] as [number, number] },
  });

  it("IC que cruza 0 es no concluyente", () => {
    expect(aceVerdict(cmp(-0.021, 0.229))).toBe("no_concluyente");
  });
  it("IC que toca 0 también es no concluyente", () => {
    expect(ciCrossesZero([0, 0.21])).toBe(true);
    expect(aceVerdict(cmp(0, 0.214))).toBe("no_concluyente");
  });
  it("IC positivo es mejora", () => {
    expect(aceVerdict(cmp(0.1, 0.7))).toBe("mejora");
  });
  it("IC negativo es empeora", () => {
    expect(aceVerdict(cmp(-0.3, -0.05))).toBe("empeora");
  });
  it("si menos es mejor (costo, latencia) el signo se invierte", () => {
    expect(aceVerdict(cmp(-0.3, -0.05, false))).toBe("mejora");
    expect(aceVerdict(cmp(0.1, 0.2, false))).toBe("empeora");
  });
  it("formatea delta en pp con signo", () => {
    expect(fmtPp(0.104)).toBe("+10,4 pp");
    expect(fmtPp(-0.071)).toBe("−7,1 pp");
  });
});

describe("veredicto de kappa", () => {
  it("kappa < 0,6 es juez no confiable", () => {
    expect(kappaVerdict(0.59)).toBe("no_confiable");
    expect(kappaVerdict(0.44, [0.1, 0.74])).toBe("no_confiable");
  });
  it("kappa ≥ 0,6 con IC bajo el umbral es con reserva", () => {
    expect(kappaVerdict(0.64, [0.45, 0.8])).toBe("con_reserva");
  });
  it("kappa ≥ 0,6 con IC sobre el umbral es confiable", () => {
    expect(kappaVerdict(0.6)).toBe("confiable");
    expect(kappaVerdict(0.78, [0.62, 0.9])).toBe("confiable");
  });
});

describe("comparador", () => {
  it("cuenta pasos, tool calls y errores de tool", () => {
    const s = traceStats(trace("synthetic", "ollama"));
    expect(s).toMatchObject({ steps: 3, tool_calls: 1, tool_errors: 1, tokens: 10, cost: 0.001, latency: 12, ttft: 3 });
  });
  it("destaca mejor y peor solo si hay diferencia", () => {
    expect(extremes([3, 1, null, 5])).toEqual({ best: 1, worst: 5 });
    expect(extremes([2, 2])).toEqual({ best: null, worst: null });
    expect(extremes([2, null])).toEqual({ best: null, worst: null });
  });
});
