"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * Renderiza Mermaid en el navegador. La librería se carga solo cuando el
 * diagrama entra en pantalla, para no pesar en la carga inicial.
 */
export function MermaidClient({ chart, label }: { chart: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const read = () => setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    read();
    window.addEventListener("themechange", read);
    return () => window.removeEventListener("themechange", read);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        const css = getComputedStyle(document.documentElement);
        const v = (n: string) => css.getPropertyValue(n).trim();
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          fontFamily: "var(--font-geist-sans), ui-sans-serif, sans-serif",
          themeVariables: {
            darkMode: theme === "dark",
            background: v("--surface"),
            primaryColor: v("--surface-2"),
            primaryTextColor: v("--fg"),
            primaryBorderColor: v("--border-strong"),
            lineColor: v("--faint"),
            secondaryColor: v("--surface"),
            tertiaryColor: v("--surface"),
            clusterBkg: v("--bg"),
            clusterBorder: v("--border"),
            edgeLabelBackground: v("--surface"),
            fontSize: "14px",
          },
          flowchart: { curve: "basis", htmlLabels: true, padding: 10 },
        });
        const { svg } = await mermaid.render(`m${id}${theme}`, chart);
        if (!cancelled) setSvg(svg);
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, theme, chart, id]);

  return (
    <figure className="card overflow-hidden">
      <div
        ref={ref}
        role="img"
        aria-label={label}
        className="mermaid-wrap flex min-h-[280px] items-center justify-center overflow-x-auto p-4 sm:p-6"
      >
        {svg ? (
          <div className="w-full min-w-[560px]" dangerouslySetInnerHTML={{ __html: svg }} />
        ) : error ? (
          <pre className="code w-full overflow-auto p-3 text-xs">{chart}</pre>
        ) : (
          <span className="font-mono text-xs text-faint">cargando diagrama…</span>
        )}
      </div>
      <figcaption className="border-t border-border px-4 py-2 text-xs text-faint">
        Diagrama Mermaid · desliza en horizontal en pantallas chicas
      </figcaption>
    </figure>
  );
}
