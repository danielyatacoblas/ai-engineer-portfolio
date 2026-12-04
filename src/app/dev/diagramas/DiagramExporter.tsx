"use client";

import { useEffect, useState } from "react";
import { chartHash, MERMAID_THEME_VARIABLES, placeholdersToVars } from "@/lib/mermaid-theme";

declare global {
  interface Window {
    __diagramas?: Record<string, string>;
  }
}

export function DiagramExporter({ charts }: { charts: { slug: string; chart: string }[] }) {
  const [out, setOut] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<string>("");

  async function save() {
    const r = await fetch("/dev/diagramas/guardar", { method: "POST", body: JSON.stringify(out) });
    const j = (await r.json()) as { saved: string[] };
    setSaved(`Guardados: ${j.saved.join(", ")}`);
  }

  useEffect(() => {
    (async () => {
      const { default: mermaid } = await import("mermaid");
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        fontFamily: "var(--font-geist-sans), ui-sans-serif, sans-serif",
        themeVariables: MERMAID_THEME_VARIABLES,
        flowchart: { curve: "basis", htmlLabels: true, padding: 10 },
      });
      const res: Record<string, string> = {};
      for (const c of charts) {
        const { svg } = await mermaid.render(`diagram-${c.slug}`, c.chart);
        const hash = await chartHash(c.chart);
        res[c.slug] = placeholdersToVars(svg).replace("<svg ", `<svg data-source-hash="${hash}" `);
      }
      window.__diagramas = res;
      setOut(res);
    })();
  }, [charts]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-semibold">Exportar diagramas</h1>
      <p className="text-muted">{Object.keys(out).length ? "Listo: window.__diagramas" : "Renderizando…"}</p>
      <button
        type="button"
        disabled={!Object.keys(out).length}
        onClick={save}
        className="mt-3 rounded-lg border border-border-strong px-3 py-1.5 text-sm disabled:opacity-40"
      >
        Guardar en src/diagrams
      </button>
      <p className="mt-2 font-mono text-xs text-muted" aria-live="polite">{saved}</p>
      {Object.entries(out).map(([slug, svg]) => (
        <figure key={slug} className="card mt-6 p-4">
          <figcaption className="eyebrow">{slug}</figcaption>
          <div className="mermaid-wrap" dangerouslySetInnerHTML={{ __html: svg }} />
        </figure>
      ))}
    </section>
  );
}
