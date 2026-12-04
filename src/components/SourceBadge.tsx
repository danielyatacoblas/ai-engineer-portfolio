import { sourceKind, sourceLabel } from "@/lib/contract";

const STYLES: Record<string, string> = {
  synthetic: "border-warn/40 bg-warn/10 text-warn",
  ollama: "border-ok/40 bg-ok/10 text-ok",
  live: "border-rag/40 bg-rag/10 text-rag",
  local: "border-gateway/40 bg-gateway/10 text-gateway",
  unknown: "border-border-strong bg-surface-2 text-muted",
};

/** Muestra el `source` de una traza o item tal cual, con color por tipo. */
export function SourceBadge({ source, compact = false }: { source: string | null | undefined; compact?: boolean }) {
  const kind = sourceKind(source);
  return (
    <span
      title={`source: ${source ?? "—"}`}
      className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-full border px-2 py-0.5 font-mono text-[11px] leading-5 ${STYLES[kind]}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      <span className="truncate">{compact ? (source ?? "—") : sourceLabel(source)}</span>
    </span>
  );
}

/** Rótulo de "pendiente de corrida real" para Claude y Gemini sin trazas live:*. */
export function PendingRealRun({ provider }: { provider?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border-strong px-2 py-0.5 font-mono text-[11px] leading-5 text-muted">
      <span aria-hidden>◌</span>
      {provider ? `${provider}: ` : ""}pendiente de corrida real
    </span>
  );
}
