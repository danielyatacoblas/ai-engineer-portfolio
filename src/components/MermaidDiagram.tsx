import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import { MermaidClient } from "./MermaidClient";

/** Lee el SVG pre-renderizado si coincide con el texto Mermaid actual. */
async function readPrerendered(slug: string, chart: string): Promise<string | null> {
  "use cache";
  cacheLife("max");
  try {
    const svg = await readFile(path.join(process.cwd(), "src", "diagrams", `${slug}.svg`), "utf8");
    const hash = createHash("sha1").update(chart).digest("hex");
    return svg.includes(`data-source-hash="${hash}"`) ? svg : null;
  } catch {
    return null;
  }
}

/**
 * Diagrama Mermaid. En producción se sirve el SVG pre-renderizado (cero JS);
 * si falta o está desactualizado, se renderiza en el navegador.
 */
export async function MermaidDiagram({ slug, chart, label }: { slug: string; chart: string; label: string }) {
  const svg = await readPrerendered(slug, chart);
  if (!svg) return <MermaidClient chart={chart} label={label} />;
  return (
    <figure className="card cv-auto overflow-hidden">
      <div role="img" aria-label={label} className="mermaid-wrap overflow-x-auto p-4 sm:p-6">
        <div className="w-full min-w-[560px]" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <figcaption className="border-t border-border px-4 py-2 text-xs text-faint">
        Diagrama Mermaid · desliza en horizontal en pantallas chicas
      </figcaption>
    </figure>
  );
}
