// Adapta el export real de agent-forge (demo/export/) a la forma que usa la UI,
// sin romper los fixtures del hub (fixtures/agent-forge/).
//
// Diferencias del export real:
// - Los ejemplos de agent.yaml llegan con `kind: "agent"` (fixtures: "agent_yaml") y sin `source`.
// - El costo equivalente va en `metrics.equivalent_cost`, con `price_source` como objeto
//   `{ url, checked, verified }` (contrato: `cost_usd_equivalent_haiku` y un string).
// - `provider` y `model` solo están en los pasos, no a nivel traza.
// - El manifiesto trae `pending_live_runs`: proveedores con adaptador probado con mocks y sin corrida pagada.

import type { Manifest, ManifestItem, Trace } from "../contract";

export const AGENT_YAML_KINDS = ["agent_yaml", "agent"];

/** Origen de un archivo de ejemplo del repo (no sale de un modelo). */
export const EXAMPLE_SOURCE = "local:agent-forge";

export function isAgentYamlItem(item: ManifestItem): boolean {
  return AGENT_YAML_KINDS.includes(item.kind);
}

export function exampleSource(item: ManifestItem): string {
  return item.source ?? EXAMPLE_SOURCE;
}

interface PriceSourceObject {
  url?: string;
  checked?: string;
  verified?: boolean;
}

/** `{url, checked}` → "url (consultado fecha)"; un string se deja igual. */
export function priceSourceText(ps: unknown): string | null {
  if (ps == null) return null;
  if (typeof ps === "string") return ps;
  const o = ps as PriceSourceObject;
  if (!o.url) return null;
  return o.checked ? `${o.url} (consultado ${o.checked})` : o.url;
}

interface EquivalentCost {
  provider?: string;
  model?: string;
  cost_usd_estimated?: number;
  price_source?: unknown;
}

/** Normaliza una traza del export real o de fixtures al contrato que lee el visor. */
export function normalizeTrace(raw: Trace): Trace {
  const t: Trace = { ...raw, metrics: { ...raw.metrics }, steps: raw.steps.map((s) => ({ ...s })) };
  const m = t.metrics as Trace["metrics"] & { equivalent_cost?: EquivalentCost };

  const eq = m.equivalent_cost;
  if (eq && m.cost_usd_equivalent_haiku == null && eq.model === "claude-haiku-5-5") {
    m.cost_usd_equivalent_haiku = eq.cost_usd_estimated ?? null;
    m.price_source = priceSourceText(eq.price_source);
  }
  delete m.equivalent_cost;
  if (m.price_source != null && typeof m.price_source !== "string") m.price_source = priceSourceText(m.price_source);

  for (const s of t.steps) {
    if (s.price_source != null && typeof s.price_source !== "string") s.price_source = priceSourceText(s.price_source);
  }

  if (!t.provider || !t.model) {
    const llm = t.steps.find((s) => s.type === "llm" && s.provider);
    if (llm) {
      t.provider ??= llm.provider ?? undefined;
      t.model ??= llm.model ?? undefined;
    }
  }
  return t;
}

export interface PendingLiveRun {
  provider: string;
  model: string;
  status: string;
  note?: string;
}

/** Proveedores pagos aún sin corrida real, si el export los declara. */
export function pendingLiveRuns(manifest: Manifest | null): PendingLiveRun[] {
  const list = (manifest as (Manifest & { pending_live_runs?: PendingLiveRun[] }) | null)?.pending_live_runs;
  return Array.isArray(list) ? list.filter((x) => x && typeof x.provider === "string") : [];
}
