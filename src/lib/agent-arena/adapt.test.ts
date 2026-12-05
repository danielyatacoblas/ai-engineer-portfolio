// Adaptador de agent-arena: carga los fixtures del hub y el export real sincronizado en
// public/demos/agent-arena/, y comprueba cifras y rótulos que la UI debe mostrar.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArenaDemo } from "@/components/demos/agent-arena/ArenaDemo";
import type { Manifest } from "@/lib/contract";
import { detectFormat, normalizeArena, runTracePaths, splitModelId, type ArenaRaw } from "./adapt";
import {
  aceSummaryVerdict,
  ACE_VERDICT_LABEL,
  candidateState,
  fmtDec,
  fmtInterval,
  isRowPending,
  judgeSummaryLabel,
  ruleStatusLabel,
  sortRows,
} from "./logic";
import type { AceSummary, ArenaData, JudgeSummary } from "./types";

const ROOT = process.cwd();
const FIXTURE_DIR = path.join(ROOT, "fixtures", "agent-arena");
const EXPORT_DIR = path.join(ROOT, "public", "demos", "agent-arena");

const readJson = (dir: string, rel: string): unknown => JSON.parse(readFileSync(path.join(dir, rel), "utf8"));

/** Lee los archivos como lo hace el server component (index.tsx). */
function loadRaw(dir: string): ArenaRaw {
  const manifest = readJson(dir, "manifest.json") as Manifest;
  const pathOf = (kind: string, fb: string) => manifest.items.find((i) => i.kind === kind)?.path ?? fb;
  const runs = manifest.items.filter((i) => i.kind === "run").map((i) => readJson(dir, i.path));
  const traces: Record<string, unknown> = {};
  for (const p of new Set(runs.flatMap(runTracePaths))) traces[p] = readJson(dir, p);
  return {
    repoUrl: manifest.repo_url ?? "https://github.com/danielyatacoblas/agent-arena",
    manifest,
    runs,
    traces,
    leaderboard: readJson(dir, pathOf("leaderboard", "leaderboard.json")),
    ace: readJson(dir, pathOf("ace", "ace.json")),
    judge: readJson(dir, pathOf("judge_agreement", "judge_agreement.json")),
  };
}

const loadArena = (dir: string): ArenaData => normalizeArena(loadRaw(dir));

describe("detección de formato", () => {
  it("fixtures → fixture y export → export", () => {
    expect(detectFormat(loadRaw(FIXTURE_DIR))).toBe("fixture");
    expect(detectFormat(loadRaw(EXPORT_DIR))).toBe("export");
  });

  it("splitModelId separa el proveedor", () => {
    expect(splitModelId("ollama/qwen3:4b?think=false")).toEqual({ provider: "ollama", model: "qwen3:4b?think=false" });
    expect(splitModelId("claude-haiku-5-5", "claude")).toEqual({ provider: "claude", model: "claude-haiku-5-5" });
  });
});

describe("fixtures: pasan sin cambios", () => {
  const raw = loadRaw(FIXTURE_DIR);
  const data = normalizeArena(raw);

  it("runs, leaderboard, ACE y juez quedan iguales", () => {
    expect(data.format).toBe("fixture");
    expect(data.runs).toEqual(raw.runs);
    expect(data.leaderboard).toEqual(raw.leaderboard);
    expect(data.ace).toEqual(raw.ace);
    expect(data.judge).toEqual(raw.judge);
    expect(data.ace?.kind).toBeUndefined();
    expect(data.judge?.kind).toBeUndefined();
  });

  it("las trazas mantienen el equivalente Haiku y su fuente", () => {
    for (const t of Object.values(data.traces)) {
      expect(t.metrics.cost_usd_equivalent_haiku).toBeGreaterThan(0);
      expect(t.metrics.price_source).toContain("platform.claude.com");
    }
  });
});

describe("export real", () => {
  const data = loadArena(EXPORT_DIR);
  const lb = data.leaderboard!;

  describe("leaderboard", () => {
    const sorted = sortRows(lb.overall, "score", "desc");
    const measured = sorted.filter((r) => !isRowPending(r));
    const pending = sorted.filter((r) => isRowPending(r));

    it("4 filas medidas en orden de puntaje medio, con familia, juez y familia del juez", () => {
      expect(
        measured.map((r) => ({
          model: r.model,
          config: r.config_label,
          score: fmtDec(r.score!, 3),
          family: r.family,
          judge: r.judge?.model,
          judge_family: r.judge_family,
        })),
      ).toEqual([
        { model: "deepseek-r1:8b", config: null, score: "0,755", family: "qwen", judge: "llama3.2:3b", judge_family: "llama" },
        { model: "llama3.2:3b", config: null, score: "0,721", family: "llama", judge: "qwen3:4b?think=false", judge_family: "qwen" },
        {
          model: "qwen3:4b?think=false",
          config: "reglas ACE (8)",
          score: "0,505",
          family: "qwen",
          judge: "llama3.2:3b",
          judge_family: "llama",
        },
        { model: "qwen3:4b?think=false", config: null, score: "0,302", family: "qwen", judge: "llama3.2:3b", judge_family: "llama" },
      ]);
    });

    it("cada fila medida trae source ollama, costo real 0 y equivalente estimado con fuente", () => {
      for (const r of measured) {
        expect(r.source).toMatch(/^ollama:/);
        expect(r.cost_usd).toBe(0);
        expect(r.cost_usd_equivalent_haiku).toBeGreaterThan(0);
        expect(r.n).toBe(8);
      }
      // Equivalente por tarea = total / 8 (deepseek: 0,0026816 en total).
      expect(measured[0].cost_usd_equivalent_haiku).toBeCloseTo(0.0026816 / 8, 10);
      expect(lb.price_source).toContain("platform.claude.com");
      expect(lb.price_source).toContain("2026-12-03");
    });

    it("filas de pago pendientes, al final y sin números", () => {
      expect(pending.map((r) => r.model).sort()).toEqual(
        ["claude-haiku-5-5", "claude-sonnet-5-5", "deepseek-v4.1-flash-maas", "gemini-3.5-flash-lite"].sort(),
      );
      expect(sorted.slice(-4)).toEqual(pending);
      for (const r of pending) {
        expect(r.status).toBe("pendiente");
        expect(r.score).toBeNull();
        expect(r.pass_rate).toBeNull();
        expect(r.cost_usd_equivalent_haiku).toBeNull();
        expect(r.latency_p50_ms).toBeNull();
        expect(r.source).toBeNull();
      }
    });

    it("filas por suite: puntaje de by_suite y pass rate recalculado desde runs", () => {
      expect(lb.suites.map((s) => s.id).sort()).toEqual(["agente", "extraccion", "instrucciones", "rag"]);
      const ds = lb.rows.find((r) => r.suite === "agente" && r.model === "deepseek-r1:8b")!;
      expect(ds.score).toBeCloseTo(0.208334, 6);
      expect(ds.n).toBe(2);
      expect(ds.pass_rate).toBe(0);
      expect(isRowPending(ds)).toBe(false);
      const ll = lb.rows.find((r) => r.suite === "rag" && r.model === "llama3.2:3b")!;
      expect(ll.pass_rate).toBe(1);
    });

    it("jueces del manifiesto, con su source", () => {
      expect(lb.judges.map((j) => j.model).sort()).toEqual(["llama3.2:3b", "qwen3:4b?think=false"]);
      for (const j of lb.judges) expect(j.source).toMatch(/^ollama:/);
    });
  });

  describe("comparador", () => {
    it("8 tareas, 4 candidatos medidos con traza lista y 4 pendientes", () => {
      expect(data.runs).toHaveLength(8);
      for (const run of data.runs) {
        const states = run.candidates.map((c) => candidateState(c, c.trace_path ? data.traces[c.trace_path] : null));
        expect(states.filter((s) => s.kind === "ready")).toHaveLength(4);
        const pend = run.candidates.filter((_, i) => states[i].kind === "pending");
        expect(pend.map((c) => c.model).sort()).toEqual(
          ["claude-haiku-5-5", "claude-sonnet-5-5", "deepseek-v4.1-flash-maas", "gemini-3.5-flash-lite"].sort(),
        );
        for (const c of pend) {
          expect(c.score).toBeNull();
          expect(c.trace_path).toBeNull();
        }
      }
    });

    it("checks por modelo, truncadas rotuladas y juez asignado", () => {
      const run = data.runs.find((r) => r.id === "agente-002")!;
      expect(run.checks.map((c) => c.id)).toEqual(["reserva_creada", "reintento", "status_ok", "id_en_respuesta"]);
      const qwen = run.candidates.find((c) => c.model === "qwen3:4b?think=false" && !c.config_label)!;
      expect(qwen.truncated).toBe(true);
      expect(qwen.checks_passed).toBe(0);
      expect(qwen.check_results?.find((r) => r.id === "status_ok")?.detail).toContain("truncated");
      expect(qwen.judge_model?.model).toBe("llama3.2:3b");
      const llama = run.candidates.find((c) => c.model === "llama3.2:3b")!;
      expect(llama.truncated).toBe(false);
      expect(llama.checks).toEqual([true, true, true, true]);
      expect(llama.judge_model?.model).toBe("qwen3:4b?think=false");
      expect(llama.judge_family).toBe("qwen");
    });

    it("veredicto del juez en rag con escala 1..5 y motivo de juez omitido", () => {
      const run = data.runs.find((r) => r.id === "rag-004")!;
      const ds = run.candidates.find((c) => c.model === "deepseek-r1:8b")!;
      expect(ds.judge).toMatchObject({ model: "llama3.2:3b", score: 4, max: 5, source: "ollama:llama3.2:3b" });
      const llama = run.candidates.find((c) => c.model === "llama3.2:3b")!;
      expect(llama.judge).toBeNull();
      expect(llama.judge_skipped_reason).toContain("juez sin veredicto");
    });

    it("trazas normalizadas: equivalente Haiku con fuente de precios y modelo", () => {
      const t = data.traces["traces/d70b93d32ca1.json"];
      expect(t.metrics.cost_usd_estimated).toBe(0);
      expect(t.metrics.cost_usd_equivalent_haiku).toBeCloseTo(0.0010785, 10);
      expect(t.metrics.price_source).toContain("platform.claude.com");
      expect(t.provider).toBe("ollama");
      expect(t.model).toBe("qwen3:4b?think=false");
      expect(t.source).toBe("ollama:qwen3:4b");
    });
  });

  describe("ACE", () => {
    const ace = data.ace as AceSummary;

    it("delta +0,203 con IC [−0,075; 0,578], no concluyente", () => {
      expect(ace.kind).toBe("resumen");
      expect(fmtDec(ace.delta.value, 3, true)).toBe("+0,203");
      expect(fmtInterval(ace.delta.ci95, (n) => fmtDec(n, 3))).toBe("[−0,075; 0,578]");
      expect(ACE_VERDICT_LABEL[aceSummaryVerdict(ace)]).toBe("no concluyente");
    });

    it("aunque el export dijera concluyente, un IC que cruza 0 no es mejora", () => {
      expect(aceSummaryVerdict({ ...ace, conclusive: true })).toBe("no_concluyente");
    });

    it("antes/después, split, tareas arregladas, costo extra y reflector", () => {
      expect(fmtDec(ace.before.mean_score, 3)).toBe("0,302");
      expect(fmtDec(ace.after.mean_score, 3)).toBe("0,505");
      expect(ace.split).toBe("test");
      expect(ace.tasks_fixed).toEqual(["agente-002"]);
      expect(ace.tasks_broken).toEqual([]);
      expect(ace.extra_prompt_tokens).toBe(1168);
      expect(ace.extra_cost_usd).toBe(0);
      expect(ace.reflector?.model).toBe("llama3.2:3b");
      expect(ace.candidate.source).toBe("ollama:qwen3:4b");
    });

    it("las 8 reglas son propuestas sin aprobar", () => {
      expect(ace.rules).toHaveLength(8);
      for (const r of ace.rules) {
        expect(r.status).toBe("propuesta");
        expect(r.approved_by).toBeNull();
        expect(ruleStatusLabel(r)).toBe("propuesta, sin aprobar");
        expect(r.proposed_by?.model).toBe("llama3.2:3b");
      }
    });
  });

  describe("juez", () => {
    const judge = data.judge as JudgeSummary;

    it("pendiente de etiquetas humanas, sin kappa inventado", () => {
      expect(judge.kind).toBe("resumen");
      expect(judge.status).toBe("pendiente_etiquetas");
      expect(judgeSummaryLabel(judge)).toBe("pendiente de etiquetas humanas");
      expect(judge.kappa).toBeNull();
      expect(judge.ci95).toBeNull();
      expect(judge.n).toBe(0);
      expect(judge.source).toBe("pending");
    });

    it("sesgo de longitud (Spearman 0,95) y modelos juez", () => {
      expect(judge.length_correlation).toBeCloseTo(0.95, 2);
      expect(judge.notes.join(" ")).toContain("sesgo de longitud");
      expect(judge.judges.map((j) => j.model)).toEqual(["llama3.2:3b", "qwen3:4b?think=false"]);
    });
  });

  describe("render SSR con el export", () => {
    // React separa nodos de texto con <!-- -->; se quitan para buscar frases completas.
    const html = renderToString(createElement(ArenaDemo, { data })).replace(/<!-- -->/g, "");

    it("muestra cifras y rótulos de honestidad", () => {
      for (const id of ["arena-comparador", "arena-leaderboard", "arena-ace", "arena-juez"]) expect(html).toContain(`id="${id}"`);
      for (const s of [
        "0,755",
        "0,721",
        "0,505",
        "0,302",
        "reglas ACE (8)",
        "familia qwen",
        "juez llama3.2:3b (llama)",
        "pendiente de corrida real",
        "no concluyente",
        "+0,203",
        "[−0,075; 0,578]",
        "propuesta, sin aprobar",
        "pendiente de etiquetas humanas",
        "n = 0",
        "Spearman ρ = 0,95",
        "truncada",
        "agente-002",
        "source: ollama:deepseek-r1:8b",
        "real: $0 (local)",
      ]) {
        expect(html, s).toContain(s);
      }
      expect(html).not.toContain("juez no confiable");
      expect(html).not.toContain("κ =");
    });

    it("el leaderboard arranca ordenado por puntaje medio", () => {
      const i = (s: string) => html.indexOf(s, html.indexOf('id="arena-leaderboard"'));
      expect(i("0,755")).toBeLessThan(i("0,721"));
      expect(i("0,721")).toBeLessThan(i("0,505"));
      expect(i("0,505")).toBeLessThan(i("0,302"));
    });
  });
});
