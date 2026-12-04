// Piezas visuales pequeñas compartidas por las secciones de la demo de Arena.
import type { ReactNode } from "react";

export type Tone = "ok" | "warn" | "bad" | "muted" | "arena";

const TONE: Record<Tone, string> = {
  ok: "border-ok/40 bg-ok/10 text-ok",
  warn: "border-warn/40 bg-warn/10 text-warn",
  bad: "border-bad/40 bg-bad/10 text-bad",
  muted: "border-border-strong bg-surface-2 text-muted",
  arena: "border-arena/40 bg-arena/10 text-arena",
};

export function Pill({ tone = "muted", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] leading-5 ${TONE[tone]}`}
    >
      {children}
    </span>
  );
}

export function SectionHeader({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-1.5">
      <p className="eyebrow">
        <span className="text-arena">{eyebrow}</span>
      </p>
      <h3 id={id} className="text-xl font-semibold tracking-tight sm:text-2xl">
        {title}
      </h3>
      {children ? <div className="max-w-3xl text-sm text-muted">{children}</div> : null}
    </header>
  );
}

/**
 * Nombre legible de un modelo: "deepseek-r1:8b" queda igual; se agrega el proveedor aparte.
 * `config` distingue variantes del mismo modelo (p. ej. "reglas ACE (8)").
 */
export function ModelName({ provider, model, config }: { provider: string; model: string; config?: string | null }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-mono text-sm text-fg" title={model}>
        {model}
      </span>
      {config ? <span className="font-mono text-[11px] text-arena">+ {config}</span> : null}
      <span className="font-mono text-[11px] text-faint">{provider}</span>
    </span>
  );
}

/** Origen de un dato, siempre visible: `source: ollama:llama3.2:3b`. */
export function SourceText({ source }: { source: string | null | undefined }) {
  return <span className="break-all font-mono text-[10px] text-faint">source: {source ?? "—"}</span>;
}

export function suiteLabeler(suites: { id: string; label: string }[] | undefined) {
  const map = new Map((suites ?? []).map((s) => [s.id, s.label]));
  return (id: string) => map.get(id) ?? id;
}
