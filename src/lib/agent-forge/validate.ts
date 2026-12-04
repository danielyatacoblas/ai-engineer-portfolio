// Validación de agent.yaml en el navegador: sintaxis YAML, JSON Schema (ajv, draft 2020-12)
// y reglas semánticas del proyecto real. Cada problema lleva línea y columna (1-based).
// Lógica pura: no depende de React ni de Next, así se prueba con vitest.

import Ajv2020, { type ErrorObject, type ValidateFunction } from "ajv/dist/2020";
import { isMap, isScalar, isSeq, LineCounter, parseDocument, type Document } from "yaml";
import { BLOCKED_HOSTS, CAPABILITIES } from "./capabilities";

export type IssueKind = "yaml" | "schema" | "semantic";
export type PathSegment = string | number;

export interface Issue {
  kind: IssueKind;
  line: number;
  col: number;
  /** Ruta legible: `model.cache.system`, `tools[0].mcp`, `(raíz)`. */
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: Issue[];
  /** El YAML como objeto JS (null si la sintaxis falla). */
  value: unknown;
}

// ---------------------------------------------------------------- schema

const compiled = new WeakMap<object, ValidateFunction>();

/** Compila el schema una sola vez por objeto. */
export function compileSchema(schema: object): ValidateFunction {
  let fn = compiled.get(schema);
  if (!fn) {
    // strict: false porque el schema lo genera pydantic (title, default, oneOf solo con required).
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    fn = ajv.compile(schema);
    compiled.set(schema, fn);
  }
  return fn;
}

// ---------------------------------------------------------------- rutas y líneas

/** `/tools/0/mcp` → `["tools", 0, "mcp"]` (los números quedan como número). */
export function pointerToSegments(pointer: string): PathSegment[] {
  if (!pointer) return [];
  return pointer
    .split("/")
    .slice(1)
    .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"))
    .map((s) => (/^\d+$/.test(s) ? Number(s) : s));
}

/** `["tools", 0, "mcp"]` → `tools[0].mcp`. */
export function segmentsToPath(segs: PathSegment[]): string {
  if (!segs.length) return "(raíz)";
  return segs.reduce<string>((acc, s) => (typeof s === "number" ? `${acc}[${s}]` : acc ? `${acc}.${s}` : s), "");
}

interface Ranged {
  range?: [number, number, number] | null;
}

/**
 * Busca la posición de una ruta dentro del documento YAML.
 * `preferKey`: apunta a la clave (`cache:`) en lugar del valor; útil para campos
 * desconocidos, faltantes o reglas sobre el bloque entero.
 * Si la ruta no existe completa, devuelve el nodo más profundo que sí existe.
 */
export function locate(
  doc: Document,
  lineCounter: LineCounter,
  segs: PathSegment[],
  preferKey = false,
): { line: number; col: number } {
  let node: unknown = doc.contents;
  let keyOffset: number | null = null;
  let offset = (node as Ranged | null)?.range?.[0] ?? 0;

  for (const seg of segs) {
    if (isMap(node)) {
      const pair = node.items.find((p) => isScalar(p.key) && String(p.key.value) === String(seg));
      if (!pair) break;
      keyOffset = (pair.key as Ranged).range?.[0] ?? offset;
      node = pair.value;
      offset = (node as Ranged | null)?.range?.[0] ?? keyOffset;
    } else if (isSeq(node)) {
      const item = node.items[Number(seg)];
      if (!item) break;
      keyOffset = null;
      node = item;
      offset = (item as Ranged).range?.[0] ?? offset;
    } else break;
  }

  const at = preferKey && keyOffset != null ? keyOffset : offset;
  const pos = lineCounter.linePos(at);
  // Documento vacío: LineCounter no tiene líneas y devuelve línea 0.
  return { line: Math.max(1, pos.line), col: Math.max(1, pos.col) };
}

// ---------------------------------------------------------------- mensajes ajv

const TYPE_ES: Record<string, string> = {
  object: "un objeto (bloque clave: valor)",
  array: "una lista",
  string: "texto",
  integer: "un entero",
  number: "un número",
  boolean: "true o false",
  null: "null",
};

function ajvMessage(e: ErrorObject, segs: PathSegment[]): string {
  const p = e.params as Record<string, unknown>;
  const last = segs[segs.length - 1];
  switch (e.keyword) {
    case "required":
      return `falta el campo obligatorio "${String(p.missingProperty)}"`;
    case "additionalProperties":
      return `campo desconocido "${String(p.additionalProperty)}"`;
    case "enum":
      return `valor no permitido; usa uno de: ${(p.allowedValues as unknown[]).map(String).join(", ")}`;
    case "const":
      return `debe ser ${JSON.stringify(p.allowedValue)}`;
    case "type":
      return `se esperaba ${TYPE_ES[String(p.type)] ?? String(p.type)}`;
    case "pattern":
      return last === "name"
        ? "solo minúsculas, dígitos y '-', empezando por letra o dígito (máx. 63)"
        : `no cumple el patrón ${String(p.pattern)}`;
    case "minimum":
      return `debe ser ≥ ${String(p.limit)}`;
    case "maximum":
      return `debe ser ≤ ${String(p.limit)}`;
    case "exclusiveMinimum":
      return `debe ser > ${String(p.limit)}`;
    case "minLength":
      return p.limit === 1 ? "no puede estar vacío" : `mínimo ${String(p.limit)} caracteres`;
    case "oneOf":
      return last === "mcp"
        ? 'declara exactamente uno de "command" (stdio) o "url" (HTTP)'
        : "debe cumplir exactamente una de las variantes";
    case "anyOf":
      return "valor no válido";
    default:
      return e.message ?? `regla ${e.keyword}`;
  }
}

/**
 * Quita el ruido de ajv: ramas `null` de los campos opcionales (anyOf [X, null]),
 * ramas internas de oneOf y el anyOf padre cuando ya hay un error más concreto.
 */
export function filterAjvErrors(errors: ErrorObject[]): ErrorObject[] {
  const base = errors.filter(
    (e) =>
      !(e.keyword === "type" && (e.params as { type?: string }).type === "null") &&
      !/\/oneOf\/\d+\//.test(e.schemaPath),
  );
  return base.filter(
    (e) =>
      e.keyword !== "anyOf" ||
      !base.some((o) => o !== e && o.keyword !== "anyOf" && o.instancePath.startsWith(e.instancePath)),
  );
}

// ---------------------------------------------------------------- reglas semánticas

export interface SemanticIssue {
  segs: PathSegment[];
  message: string;
  preferKey?: boolean;
}

function obj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Compila un patrón escrito para Python `re` con RegExp de JS.
 * Aproximación: traduce flags en línea al inicio (`(?i)`) y grupos `(?P<n>`.
 */
export function compilePythonRegex(pattern: string): RegExp {
  let flags = "";
  let src = pattern;
  const m = /^\(\?([aiLmsux]+)\)/.exec(src);
  if (m) {
    flags = [...new Set(m[1].split("").filter((f) => "ims".includes(f)))].join("");
    src = src.slice(m[0].length);
  }
  src = src.replace(/\(\?P</g, "(?<").replace(/\(\?P=(\w+)\)/g, "\\k<$1>");
  return new RegExp(src, flags);
}

/**
 * Reglas que cruzan campos (espejo de `semantic_issues` del proyecto real).
 * Defensivas: corren aunque el schema falle, para mostrar todo a la vez.
 */
export function semanticIssues(value: unknown): SemanticIssue[] {
  const out: SemanticIssue[] = [];
  const spec = obj(value);
  if (!spec) return out;
  const model = obj(spec.model);
  const provider = typeof model?.provider === "string" ? model.provider : null;
  const caps = provider ? CAPABILITIES[provider] : undefined;

  if (caps && model?.cache != null && !caps.caching) {
    out.push({
      segs: ["model", "cache"],
      preferKey: true,
      message: `el proveedor "${provider}" no soporta prompt caching; quita "cache" o usa otro proveedor`,
    });
  }
  if (caps && Array.isArray(spec.tools) && spec.tools.length > 0 && !caps.tools) {
    out.push({
      segs: ["tools"],
      preferKey: true,
      message: `el proveedor "${provider}" no soporta tool calling; quita "tools" o usa otro proveedor`,
    });
  }
  if (model?.vertex === true && provider !== "anthropic") {
    out.push({ segs: ["model", "vertex"], message: 'solo es válido con provider "anthropic"' });
  }

  const guard = obj(spec.guardrails);
  if (Array.isArray(guard?.deny_patterns)) {
    guard.deny_patterns.forEach((p, i) => {
      if (typeof p !== "string") return;
      try {
        compilePythonRegex(p);
      } catch (err) {
        out.push({
          segs: ["guardrails", "deny_patterns", i],
          message: `regex inválida: ${(err as Error).message}`,
        });
      }
    });
  }
  if (Array.isArray(guard?.allow_hosts)) {
    guard.allow_hosts.forEach((h, i) => {
      if (typeof h === "string" && BLOCKED_HOSTS.has(h.toLowerCase())) {
        out.push({
          segs: ["guardrails", "allow_hosts", i],
          message: `host "${h}" bloqueado por política de datos (API alojada de DeepSeek; usa deepseek-vertex u ollama)`,
        });
      }
    });
  }
  if (Array.isArray(spec.tools)) {
    spec.tools.forEach((t, i) => {
      const url = obj(obj(t)?.mcp)?.url;
      if (typeof url === "string" && BLOCKED_HOSTS.has(hostOf(url))) {
        out.push({
          segs: ["tools", i, "mcp", "url"],
          message: `host "${hostOf(url)}" bloqueado por política de datos`,
        });
      }
    });
  }
  return out;
}

// ---------------------------------------------------------------- entrada principal

function yamlMessage(message: string): string {
  // `yaml` agrega " at line N, column M:" y un extracto; la línea ya va aparte.
  return message.split("\n")[0].replace(/ at line \d+, column \d+:?$/, "");
}

export function validateAgentYaml(text: string, schema: object): ValidationResult {
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter, prettyErrors: true });

  if (doc.errors.length) {
    const issues = doc.errors.map<Issue>((e) => {
      const pos = e.linePos?.[0] ?? lineCounter.linePos(e.pos[0]);
      return { kind: "yaml", line: pos.line, col: pos.col, path: "(sintaxis)", message: yamlMessage(e.message) };
    });
    return { ok: false, issues, value: null };
  }

  const value: unknown = doc.toJS();
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const push = (issue: Issue) => {
    const k = `${issue.kind}|${issue.path}|${issue.message}`;
    if (!seen.has(k)) {
      seen.add(k);
      issues.push(issue);
    }
  };

  const check = compileSchema(schema);
  if (!check(value)) {
    for (const e of filterAjvErrors(check.errors ?? [])) {
      let segs = pointerToSegments(e.instancePath);
      let preferKey = e.keyword === "required" || e.keyword === "oneOf";
      if (e.keyword === "additionalProperties") {
        segs = [...segs, String((e.params as { additionalProperty: string }).additionalProperty)];
        preferKey = true;
      }
      const pos = locate(doc, lineCounter, segs, preferKey);
      const shown = e.keyword === "additionalProperties" ? segs.slice(0, -1) : segs;
      push({ kind: "schema", ...pos, path: segmentsToPath(shown), message: ajvMessage(e, segs) });
    }
  }

  for (const s of semanticIssues(value)) {
    const pos = locate(doc, lineCounter, s.segs, s.preferKey);
    push({ kind: "semantic", ...pos, path: segmentsToPath(s.segs), message: s.message });
  }

  issues.sort((a, b) => a.line - b.line || a.col - b.col);
  return { ok: issues.length === 0, issues, value };
}
