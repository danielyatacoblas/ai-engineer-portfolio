import { SourceBadge } from "@/components/SourceBadge";

/**
 * Badge de `source` que además entiende `local:<algo>`, el vocabulario del export real de ragmark
 * para índices y corridas medidas en la máquina local (sin LLM ni gasto). El resto va a SourceBadge.
 */
export function RagSource({ source, compact = false }: { source: string | null | undefined; compact?: boolean }) {
  if (!source?.startsWith("local:")) return <SourceBadge source={source} compact={compact} />;
  const what = source.slice("local:".length);
  return (
    <span
      title={`source: ${source}`}
      className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-ok/40 bg-ok/10 px-2 py-0.5 font-mono text-[11px] leading-5 text-ok"
    >
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      <span className="truncate">{compact ? source : `Medido en local · ${what}`}</span>
    </span>
  );
}
