// Tipos del contrato de demo (entregables/portafolio-ai-2026-12-03/CONTRATO-DEMO.md).
// Claves en snake_case, tal como llegan en los JSON exportados.

export type Slug = "agent-forge" | "ragmark" | "bot-gateway" | "agent-arena";

export const SLUGS: Slug[] = ["agent-forge", "ragmark", "bot-gateway", "agent-arena"];

export type StepType = "llm" | "tool_call" | "tool_result" | "retrieval" | "message" | "judge";

export interface TraceStep {
  type: StepType;
  provider?: string | null;
  model?: string | null;
  started_ms: number;
  duration_ms: number;
  tokens_in?: number | null;
  tokens_out?: number | null;
  cost_usd_estimated?: number | null;
  price_source?: string | null;
  content?: string | null;
  data?: Record<string, unknown> | null;
}

export interface TraceMetrics {
  latency_ms: number;
  ttft_ms?: number | null;
  tokens_total?: number | null;
  cost_usd_estimated?: number | null;
  /** Costo equivalente si fuera Claude Haiku 5.5. Solo estimación. */
  cost_usd_equivalent_haiku?: number | null;
  price_source?: string | null;
}

export interface Trace {
  id: string;
  title: string;
  source: string;
  input: string;
  steps: TraceStep[];
  output: string;
  metrics: TraceMetrics;
  /** Opcional: proveedor/modelo de la corrida, útil en Arena. */
  provider?: string;
  model?: string;
}

export interface ManifestItem {
  id: string;
  title: string;
  kind: string;
  path: string;
  /** Obligatorio en trazas; opcional en archivos del proyecto (schema, YAML). */
  source?: string;
}

export interface Manifest {
  project: Slug;
  version: string;
  generated_at: string;
  repo_url: string | null;
  items: ManifestItem[];
}

/** Lo escribe scripts/sync-demos.mjs junto a cada carpeta copiada. */
export interface DemoOrigin {
  origin: "export" | "fixture";
  synced_at: string;
  from: string;
}

export type SourceKind = "ollama" | "synthetic" | "live" | "local" | "unknown";

export function sourceKind(source: string | null | undefined): SourceKind {
  if (!source) return "unknown";
  if (source === "synthetic") return "synthetic";
  if (source.startsWith("ollama:")) return "ollama";
  if (source.startsWith("live:")) return "live";
  // local:* = cálculo local sin LLM (p. ej. embeddings o línea base extractiva).
  if (source.startsWith("local:")) return "local";
  return "unknown";
}

/** Etiqueta legible del source, sin inflar lo que es. */
export function sourceLabel(source: string | null | undefined): string {
  const kind = sourceKind(source);
  switch (kind) {
    case "synthetic":
      return "Datos de ejemplo (synthetic)";
    case "ollama":
      return `Salida real local · ${source!.slice("ollama:".length)}`;
    case "live": {
      const [, provider, ...model] = source!.split(":");
      return `Corrida real · ${provider} ${model.join(":")}`.trim();
    }
    case "local":
      return `Cálculo local sin LLM · ${source!.slice("local:".length)}`;
    default:
      return source ? `Origen sin clasificar · ${source}` : "Origen desconocido";
  }
}

/**
 * Proveedores que solo cuentan como reales con trazas live:*.
 * Mientras no existan, la UI muestra "pendiente de corrida real".
 */
export const PAID_PROVIDERS = ["anthropic", "claude", "gemini", "google", "vertex"] as const;

export function isPaidProvider(provider: string | null | undefined): boolean {
  if (!provider) return false;
  const p = provider.toLowerCase();
  return PAID_PROVIDERS.some((x) => p.includes(x));
}

/**
 * Una traza de Claude o Gemini solo es "real" si su source es live:*.
 * Cualquier otra cosa se muestra como pendiente.
 */
export function isPendingRealRun(trace: Pick<Trace, "source" | "provider">): boolean {
  return isPaidProvider(trace.provider) && sourceKind(trace.source) !== "live";
}

export function formatUsd(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n === 0) return "$0";
  if (n < 0.01) return `$${n.toFixed(5)}`;
  return `$${n.toFixed(4)}`;
}

export function formatMs(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n < 1000) return `${Math.round(n)} ms`;
  return `${(n / 1000).toFixed(2)} s`;
}

// Validación mínima del contrato, usada por tests y por sync-demos (vía la copia .mjs).
export function contractErrors(kind: "manifest" | "trace", value: unknown): string[] {
  const errs: string[] = [];
  const o = value as Record<string, unknown>;
  if (!o || typeof o !== "object") return [`${kind}: no es un objeto`];
  const need = (k: string, t: string) => {
    if (t === "array" ? !Array.isArray(o[k]) : typeof o[k] !== t) errs.push(`${kind}.${k}: se esperaba ${t}`);
  };
  if (kind === "manifest") {
    need("project", "string");
    need("version", "string");
    need("generated_at", "string");
    // repo_url puede ser null mientras el repo no exista; la URL pública sale de src/lib/projects.ts.
    if (o.repo_url !== null && typeof o.repo_url !== "string") errs.push("manifest.repo_url: se esperaba string o null");
    need("items", "array");
    for (const [i, it] of ((o.items as unknown[]) ?? []).entries()) {
      const r = it as Record<string, unknown>;
      for (const k of ["id", "title", "kind", "path"]) {
        if (typeof r?.[k] !== "string") errs.push(`manifest.items[${i}].${k}: se esperaba string`);
      }
      // `source` es obligatorio en trazas (salidas de un modelo). En archivos del
      // proyecto (schema, YAML de ejemplo) es opcional: no salen de un modelo.
      if (r?.kind === "trace" ? typeof r?.source !== "string" : r?.source != null && typeof r.source !== "string") {
        errs.push(`manifest.items[${i}].source: se esperaba string`);
      }
    }
  } else {
    need("id", "string");
    need("title", "string");
    need("source", "string");
    need("input", "string");
    need("output", "string");
    need("steps", "array");
    need("metrics", "object");
    for (const [i, st] of ((o.steps as unknown[]) ?? []).entries()) {
      const s = st as Record<string, unknown>;
      if (!["llm", "tool_call", "tool_result", "retrieval", "message", "judge"].includes(s?.type as string)) {
        errs.push(`trace.steps[${i}].type inválido: ${String(s?.type)}`);
      }
      if (typeof s?.started_ms !== "number") errs.push(`trace.steps[${i}].started_ms: se esperaba number`);
      if (typeof s?.duration_ms !== "number") errs.push(`trace.steps[${i}].duration_ms: se esperaba number`);
    }
    const m = o.metrics as Record<string, unknown> | undefined;
    if (m && typeof m.latency_ms !== "number") errs.push("trace.metrics.latency_ms: se esperaba number");
  }
  return errs;
}

/** URL pública de un archivo de la demo, para fetch desde el navegador. */
export function demoUrl(slug: Slug, rel: string): string {
  return `/demos/${slug}/${rel.replace(/^\/+/, "")}`;
}
