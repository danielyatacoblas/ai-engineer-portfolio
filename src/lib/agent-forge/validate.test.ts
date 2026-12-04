import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { forgeRunCommand, modelOf, shellQuote } from "./command";
import { compilePythonRegex, pointerToSegments, segmentsToPath, semanticIssues, validateAgentYaml } from "./validate";

const FIX = path.resolve(__dirname, "../../../fixtures/agent-forge");
const schema = JSON.parse(readFileSync(path.join(FIX, "schema.json"), "utf8")) as object;
const agent = (name: string) => readFileSync(path.join(FIX, "agents", `${name}.yaml`), "utf8");

const MIN = `version: 1
name: minimo
model:
  provider: ollama
  id: deepseek-r1:8b
prompt:
  system: Hola.
`;

describe("ejemplos de fixtures", () => {
  it.each(["soporte-es", "asistente-rag", "ferreteria-haiku"])("%s es válido", (name) => {
    const r = validateAgentYaml(agent(name), schema);
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it("invalido.yaml falla con errores de schema y semánticos, cada uno en su línea", () => {
    const r = validateAgentYaml(agent("invalido"), schema);
    expect(r.ok).toBe(false);
    const at = (line: number) => r.issues.filter((i) => i.line === line);
    expect(at(3)[0]).toMatchObject({ kind: "schema", path: "name" }); // name: Soporte_Mal
    expect(at(7)[0]).toMatchObject({ kind: "schema", path: "model", message: 'campo desconocido "temperature"' });
    expect(at(8)[0]).toMatchObject({ kind: "semantic", path: "model.cache" });
    expect(at(12)[0]).toMatchObject({ kind: "schema", path: "tools[0].mcp" }); // command y url a la vez
    expect(at(14)[0]).toMatchObject({ kind: "schema", path: "guardrails.max_steps", message: "debe ser ≥ 1" });
    expect(at(15)[0]).toMatchObject({ kind: "semantic", path: "guardrails.allow_hosts[0]" });
    expect(r.issues).toHaveLength(6);
  });

  it("todos los archivos de agents/ están cubiertos por los tests", () => {
    expect(readdirSync(path.join(FIX, "agents")).sort()).toEqual([
      "asistente-rag.yaml",
      "ferreteria-haiku.yaml",
      "invalido.yaml",
      "soporte-es.yaml",
    ]);
  });
});

describe("validación", () => {
  it("acepta el mínimo", () => {
    expect(validateAgentYaml(MIN, schema).ok).toBe(true);
  });

  it("error de sintaxis YAML con línea", () => {
    const r = validateAgentYaml("version: 1\nname: x\nmodel: [a, b\n", schema);
    expect(r.ok).toBe(false);
    expect(r.value).toBeNull();
    expect(r.issues[0].kind).toBe("yaml");
    expect(r.issues[0].line).toBeGreaterThanOrEqual(3);
  });

  it("documento vacío: error en la línea 1", () => {
    const r = validateAgentYaml("", schema);
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ kind: "schema", line: 1, path: "(raíz)" });
  });

  it("campo obligatorio faltante apunta a la clave del bloque padre", () => {
    const r = validateAgentYaml(MIN.replace("  id: deepseek-r1:8b\n", ""), schema);
    expect(r.issues).toEqual([
      expect.objectContaining({ kind: "schema", line: 3, path: "model", message: 'falta el campo obligatorio "id"' }),
    ]);
  });

  it("proveedor desconocido: enum en la línea del valor, sin ruido de anyOf/null", () => {
    const r = validateAgentYaml(MIN.replace("provider: ollama", "provider: openai"), schema);
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]).toMatchObject({ line: 4, col: 13, path: "model.provider" });
    expect(r.issues[0].message).toContain("anthropic");
  });

  it("campo opcional nullable con valor inválido da un solo error concreto", () => {
    const r = validateAgentYaml(`${MIN}guardrails:\n  max_usd_per_run: -1\n`, schema);
    expect(r.issues).toEqual([
      expect.objectContaining({ line: 9, path: "guardrails.max_usd_per_run", message: "debe ser > 0" }),
    ]);
  });
});

describe("reglas semánticas", () => {
  it("cache con un proveedor sin caché falla en validación", () => {
    const yaml = MIN.replace("  id: deepseek-r1:8b\n", "  id: deepseek-r1:8b\n  cache: { system: 5m }\n");
    const r = validateAgentYaml(yaml, schema);
    expect(r.ok).toBe(false);
    expect(r.issues).toEqual([
      expect.objectContaining({ kind: "semantic", line: 6, path: "model.cache" }),
    ]);
    // El mismo bloque con anthropic es válido.
    const ok = validateAgentYaml(yaml.replace("provider: ollama", "provider: anthropic"), schema);
    expect(ok.ok).toBe(true);
  });

  it("tools con deepseek-vertex (sin tool calling verificado)", () => {
    const issues = semanticIssues({ model: { provider: "deepseek-vertex", id: "x" }, tools: [{ mcp: { command: "a" } }] });
    expect(issues.map((i) => segmentsToPath(i.segs))).toEqual(["tools"]);
  });

  it("vertex solo con anthropic; host de DeepSeek bloqueado en tools", () => {
    const issues = semanticIssues({
      model: { provider: "ollama", id: "x", vertex: true },
      tools: [{ mcp: { url: "https://api.deepseek.com/mcp" } }],
    });
    expect(issues.map((i) => segmentsToPath(i.segs))).toEqual(["model.vertex", "tools[0].mcp.url"]);
  });

  it("deny_patterns: acepta flags de Python y rechaza regex rotas", () => {
    expect(compilePythonRegex("(?i)tarjeta\\s+\\d{4}").test("TARJETA 1234")).toBe(true);
    const issues = semanticIssues({ model: { provider: "ollama", id: "x" }, guardrails: { deny_patterns: ["(abc"] } });
    expect(issues).toHaveLength(1);
    expect(segmentsToPath(issues[0].segs)).toBe("guardrails.deny_patterns[0]");
  });

  it("no revienta con estructuras inesperadas", () => {
    expect(semanticIssues(null)).toEqual([]);
    expect(semanticIssues("texto")).toEqual([]);
    expect(semanticIssues({ model: 3, tools: "x", guardrails: [] })).toEqual([]);
  });
});

describe("utilidades", () => {
  it("pointer ↔ ruta legible", () => {
    expect(pointerToSegments("/tools/0/mcp")).toEqual(["tools", 0, "mcp"]);
    expect(segmentsToPath(["tools", 0, "mcp"])).toBe("tools[0].mcp");
    expect(segmentsToPath([])).toBe("(raíz)");
  });

  it("comando forge equivalente", () => {
    expect(shellQuote("deepseek-r1:8b")).toBe("deepseek-r1:8b");
    expect(shellQuote("it's")).toBe(`'it'\\''s'`);
    const { provider, model } = modelOf({ model: { provider: "ollama", id: "deepseek-r1:8b" } });
    expect(forgeRunCommand({ provider, model, input: "Hola, ¿qué tal?" })).toBe(
      "forge run agent.yaml --provider ollama --model deepseek-r1:8b --input 'Hola, ¿qué tal?'",
    );
    expect(modelOf(null)).toEqual({ provider: null, model: null });
  });
});
