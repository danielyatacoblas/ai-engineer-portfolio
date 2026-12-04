import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contractErrors, type Manifest, type Trace } from "../contract";
import { exampleSource, isAgentYamlItem, normalizeTrace, pendingLiveRuns, priceSourceText } from "./adapt";
import { validateAgentYaml } from "./validate";

const ROOT = path.join(__dirname, "..", "..", "..");
const DIRS = {
  fixtures: path.join(ROOT, "fixtures", "agent-forge"),
  publicado: path.join(ROOT, "public", "demos", "agent-forge"),
};

const read = <T>(dir: string, rel: string): T => JSON.parse(readFileSync(path.join(dir, rel), "utf8")) as T;

describe("adaptador agent-forge: unidades", () => {
  it("price_source objeto → texto con fecha", () => {
    expect(priceSourceText({ url: "https://x.test/p", checked: "2026-11-05", verified: true })).toBe(
      "https://x.test/p (consultado 2026-11-05)",
    );
    expect(priceSourceText("ya es texto")).toBe("ya es texto");
    expect(priceSourceText(null)).toBeNull();
  });

  it("mueve equivalent_cost al campo del contrato y saca provider/model de los pasos", () => {
    const raw = {
      id: "t",
      title: "T",
      source: "ollama:qwen3:4b",
      input: "hola",
      output: "ok",
      steps: [{ type: "llm", provider: "ollama", model: "qwen3:4b", started_ms: 0, duration_ms: 5 }],
      metrics: {
        latency_ms: 5,
        equivalent_cost: {
          model: "claude-haiku-5-5",
          cost_usd_estimated: 0.001,
          price_source: { url: "https://p.test", checked: "2026-11-05" },
        },
      },
    } as unknown as Trace;
    const t = normalizeTrace(raw);
    expect(t.metrics.cost_usd_equivalent_haiku).toBe(0.001);
    expect(t.metrics.price_source).toBe("https://p.test (consultado 2026-11-05)");
    expect((t.metrics as unknown as Record<string, unknown>).equivalent_cost).toBeUndefined();
    expect(t.provider).toBe("ollama");
    expect(t.model).toBe("qwen3:4b");
  });

  it("acepta kind agent (export) y agent_yaml (fixtures)", () => {
    const base = { id: "a", title: "a", path: "agents/a.yaml" };
    expect(isAgentYamlItem({ ...base, kind: "agent" })).toBe(true);
    expect(isAgentYamlItem({ ...base, kind: "agent_yaml" })).toBe(true);
    expect(isAgentYamlItem({ ...base, kind: "trace" })).toBe(false);
    expect(exampleSource({ ...base, kind: "agent" })).toBe("local:agent-forge");
  });
});

for (const [name, dir] of Object.entries(DIRS)) {
  describe.skipIf(!existsSync(path.join(dir, "manifest.json")))(`datos ${name}`, () => {
    type Item = Manifest["items"][number] & { valid?: boolean };
    const manifest = read<Omit<Manifest, "items"> & { items: Item[] }>(dir, "manifest.json");
    const schema = read<object>(dir, manifest.items.find((i) => i.kind === "schema")!.path);

    it("hay ejemplos de agent.yaml y trazas", () => {
      expect(manifest.items.filter(isAgentYamlItem).length).toBeGreaterThan(2);
      expect(manifest.items.filter((i) => i.kind === "trace").length).toBeGreaterThan(0);
    });

    it("las trazas normalizadas cumplen el contrato y llevan proveedor", () => {
      for (const item of manifest.items.filter((i) => i.kind === "trace")) {
        const t = normalizeTrace(read<Trace>(dir, item.path));
        expect(contractErrors("trace", t)).toEqual([]);
        expect(t.provider).toBeTruthy();
        if (t.source.startsWith("ollama:")) expect(t.metrics.cost_usd_equivalent_haiku).toBeGreaterThan(0);
      }
    });

    it("el validador del navegador coincide con el `valid` que declara el export", () => {
      for (const item of manifest.items.filter((i) => isAgentYamlItem(i) && typeof i.valid === "boolean")) {
        const text = readFileSync(path.join(dir, item.path), "utf8");
        expect({ id: item.id, ok: validateAgentYaml(text, schema).ok }).toEqual({ id: item.id, ok: item.valid });
      }
    });

    it("proveedores pagos pendientes, si el export los declara", () => {
      for (const r of pendingLiveRuns(manifest as Manifest)) expect(r.status).toMatch(/pendiente/);
    });
  });
}
