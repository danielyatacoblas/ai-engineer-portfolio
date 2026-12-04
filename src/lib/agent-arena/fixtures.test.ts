// Integridad de fixtures/agent-arena: cumple el contrato y las reglas de honestidad.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contractErrors, isPaidProvider, sourceKind, type Manifest, type Trace } from "@/lib/contract";
import type { AceReport, ArenaRun, JudgeAgreement, Leaderboard } from "./types";

const DIR = path.resolve(__dirname, "../../../fixtures/agent-arena");
const read = <T>(rel: string): T => JSON.parse(readFileSync(path.join(DIR, rel), "utf8")) as T;

const manifest = read<Manifest>("manifest.json");
const runs = manifest.items.filter((i) => i.kind === "run").map((i) => read<ArenaRun>(i.path));

describe("fixtures agent-arena", () => {
  it("manifest cumple el contrato y todos los paths existen", () => {
    expect(contractErrors("manifest", manifest)).toEqual([]);
    expect(manifest.project).toBe("agent-arena");
    for (const it of manifest.items) expect(existsSync(path.join(DIR, it.path)), it.path).toBe(true);
  });

  it("trazas cumplen el contrato, son synthetic y traen equivalente Haiku con fuente", () => {
    for (const it of manifest.items.filter((i) => i.kind === "trace")) {
      const t = read<Trace>(it.path);
      expect(contractErrors("trace", t), it.path).toEqual([]);
      expect(t.source).toBe("synthetic");
      expect(isPaidProvider(t.provider)).toBe(false);
      expect(t.metrics.cost_usd_estimated).toBe(0);
      expect(t.metrics.cost_usd_equivalent_haiku).toBeGreaterThan(0);
      expect(t.metrics.price_source).toContain("platform.claude.com");
    }
  });

  it("ningún candidato de pago trae traza o puntaje sin corrida live", () => {
    expect(runs.length).toBeGreaterThanOrEqual(2);
    for (const r of runs) {
      for (const c of r.candidates) {
        if (!isPaidProvider(c.provider)) continue;
        if (c.trace_path) {
          const t = read<Trace>(c.trace_path);
          expect(sourceKind(t.source)).toBe("live");
        } else {
          expect(c.score).toBeNull();
          expect(c.checks_passed).toBeNull();
          expect(c.judge).toBeNull();
        }
      }
    }
  });

  it("checks_passed coincide con los checks de cada candidato", () => {
    for (const r of runs) {
      for (const c of r.candidates.filter((x) => x.checks)) {
        expect(c.checks!.length).toBe(r.checks.length);
        expect(c.checks!.filter(Boolean).length).toBe(c.checks_passed);
      }
    }
  });

  it("filas de pago del leaderboard no traen números sin live", () => {
    const lb = read<Leaderboard>("leaderboard.json");
    for (const row of [...lb.rows, ...lb.overall]) {
      if (isPaidProvider(row.provider) && sourceKind(row.source) !== "live") {
        expect(row.pass_rate).toBeNull();
        expect(row.score).toBeNull();
      }
    }
  });

  it("reglas ACE de 200 caracteres como máximo y con evidencia", () => {
    const ace = read<AceReport>("ace.json");
    for (const r of ace.playbook) {
      expect(r.text.length).toBeLessThanOrEqual(200);
      expect(r.evidence.length).toBeGreaterThan(0);
    }
    for (const c of ace.comparisons) {
      expect(c.delta.ci95[0]).toBeLessThanOrEqual(c.delta.ci95[1]);
    }
  });

  it("acuerdo del juez con n = 60 y n por suite que suma 60", () => {
    const j = read<JudgeAgreement>("judge_agreement.json");
    expect(j.n).toBe(60);
    expect(j.by_suite.reduce((s, x) => s + x.n, 0)).toBe(60);
  });
});
