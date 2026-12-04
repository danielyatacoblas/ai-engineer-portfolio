import { describe, expect, it } from "vitest";
import { contractErrors, isPendingRealRun, sourceKind, sourceLabel } from "./contract";

describe("sourceKind", () => {
  it("clasifica los tres orígenes del contrato", () => {
    expect(sourceKind("synthetic")).toBe("synthetic");
    expect(sourceKind("ollama:deepseek-r1:8b")).toBe("ollama");
    expect(sourceKind("live:anthropic:claude-haiku-5-5")).toBe("live");
    expect(sourceKind("otro")).toBe("unknown");
    expect(sourceKind(undefined)).toBe("unknown");
  });

  it("rotula sin inflar el origen", () => {
    expect(sourceLabel("synthetic")).toMatch(/ejemplo/i);
    expect(sourceLabel("ollama:qwen3:8b")).toContain("qwen3:8b");
    expect(sourceLabel("live:gemini:gemini-3.5-flash")).toContain("gemini");
  });
});

describe("isPendingRealRun", () => {
  it("Claude o Gemini sin live:* quedan pendientes", () => {
    expect(isPendingRealRun({ provider: "anthropic", source: "synthetic" })).toBe(true);
    expect(isPendingRealRun({ provider: "gemini-vertex", source: "ollama:x" })).toBe(true);
  });
  it("con live:* ya no están pendientes", () => {
    expect(isPendingRealRun({ provider: "anthropic", source: "live:anthropic:claude-haiku-5-5" })).toBe(false);
  });
  it("Ollama nunca queda pendiente", () => {
    expect(isPendingRealRun({ provider: "ollama", source: "synthetic" })).toBe(false);
  });
});

describe("contractErrors", () => {
  const trace = {
    id: "t",
    title: "T",
    source: "synthetic",
    input: "hola",
    steps: [{ type: "llm", started_ms: 0, duration_ms: 10 }],
    output: "ok",
    metrics: { latency_ms: 10 },
  };

  it("acepta una traza válida", () => {
    expect(contractErrors("trace", trace)).toEqual([]);
  });
  it("rechaza tipos de paso fuera del contrato", () => {
    const bad = { ...trace, steps: [{ type: "pensar", started_ms: 0, duration_ms: 1 }] };
    expect(contractErrors("trace", bad).join()).toMatch(/type inválido/);
  });
  it("exige los campos del manifiesto", () => {
    expect(contractErrors("manifest", { project: "x" }).length).toBeGreaterThan(0);
  });
});

describe("repos publicados", () => {
  it("cada proyecto tiene su entrada en src/data/repos.ts y, sin publicar, no enlaza", async () => {
    const { PROJECTS, publishedRepoUrl } = await import("./projects");
    const { REPOS } = await import("../data/repos");
    for (const p of PROJECTS) {
      const r = REPOS[p.slug];
      expect(r.name).toBe(p.repo);
      expect(publishedRepoUrl(p)).toBe(r.published ? `https://github.com/danielyatacoblas/${r.name}` : null);
    }
  });
});
