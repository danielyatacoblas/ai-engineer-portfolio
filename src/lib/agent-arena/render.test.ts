// Smoke test: la demo cliente renderiza con los fixtures y respeta la regla de pendientes.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArenaDemo } from "@/components/demos/agent-arena/ArenaDemo";
import type { Manifest, Trace } from "@/lib/contract";
import type { AceReport, ArenaData, ArenaRun, JudgeAgreement, Leaderboard } from "./types";

const DIR = path.resolve(__dirname, "../../../fixtures/agent-arena");
const read = <T>(rel: string): T => JSON.parse(readFileSync(path.join(DIR, rel), "utf8")) as T;

function load(): ArenaData {
  const m = read<Manifest>("manifest.json");
  const runs = m.items.filter((i) => i.kind === "run").map((i) => read<ArenaRun>(i.path));
  const traces: Record<string, Trace> = {};
  for (const r of runs) for (const c of r.candidates) if (c.trace_path) traces[c.trace_path] = read<Trace>(c.trace_path);
  return {
    repoUrl: m.repo_url ?? "https://github.com/danielyatacoblas/agent-arena",
    runs,
    traces,
    leaderboard: read<Leaderboard>("leaderboard.json"),
    ace: read<AceReport>("ace.json"),
    judge: read<JudgeAgreement>("judge_agreement.json"),
  };
}

describe("ArenaDemo (SSR)", () => {
  it("renderiza las 4 secciones con datos de ejemplo", () => {
    const html = renderToString(createElement(ArenaDemo, { data: load() }));
    for (const id of ["arena-comparador", "arena-leaderboard", "arena-ace", "arena-juez"]) expect(html).toContain(`id="${id}"`);
    expect(html).toContain("pendiente de corrida real");
    expect(html).toContain("no concluyente");
    expect(html).toContain("juez no confiable");
    expect(html).toContain("deepseek-r1:8b");
  });

  it("una traza synthetic de Claude no se muestra como real", () => {
    const data = load();
    const run = data.runs[0];
    const fake: Trace = { ...Object.values(data.traces)[0], id: "fake-claude", provider: "anthropic", model: "claude-haiku-5-5", output: "SALIDA-FALSA" };
    data.traces["traces/fake-claude.json"] = fake;
    run.candidates = run.candidates.map((c) => (c.provider === "anthropic" ? { ...c, trace_path: "traces/fake-claude.json" } : c));
    const html = renderToString(createElement(ArenaDemo, { data }));
    expect(html).not.toContain("SALIDA-FALSA");
  });

  it("una traza live de Claude sí se muestra", () => {
    const data = load();
    const run = data.runs[0];
    const live: Trace = {
      ...Object.values(data.traces)[0],
      id: "live-claude",
      source: "live:anthropic:claude-haiku-5-5",
      provider: "anthropic",
      model: "claude-haiku-5-5",
      output: "SALIDA-LIVE",
    };
    data.traces["traces/live-claude.json"] = live;
    run.candidates = run.candidates.map((c) => (c.provider === "anthropic" ? { ...c, trace_path: "traces/live-claude.json" } : c));
    const html = renderToString(createElement(ArenaDemo, { data }));
    expect(html).toContain("SALIDA-LIVE");
  });
});
