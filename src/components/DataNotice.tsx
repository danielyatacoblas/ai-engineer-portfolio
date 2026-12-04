import type { DemoOrigin } from "@/lib/contract";

/** Aviso honesto del origen de los datos de una demo. */
export function DataNotice({ origin, sources }: { origin: DemoOrigin; sources: string[] }) {
  const fromExport = origin.origin === "export";
  const someSynthetic = sources.some((s) => s === "synthetic");
  const anyLive = sources.some((s) => s.startsWith("live:"));
  const date = origin.synced_at ? ` el ${origin.synced_at.slice(0, 10)}` : "";
  const noPaid = anyLive ? null : " Ninguna salida de Claude o Gemini aquí es real.";

  // Export real sin datos de ejemplo: aviso verde.
  if (fromExport && !someSynthetic) {
    return (
      <p className="rounded-lg border border-ok/30 bg-ok/5 px-3 py-2 text-sm text-muted">
        Datos exportados por el proyecto{date}. Cada traza muestra su origen.{noPaid}
      </p>
    );
  }

  // Export real con partes synthetic (dobles deterministas, líneas base): se dice tal cual.
  if (fromExport) {
    return (
      <div role="note" className="flex gap-3 rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-sm">
        <span aria-hidden className="mt-0.5 font-mono text-warn">!</span>
        <p className="text-muted">
          <strong className="font-medium text-warn">Export real del proyecto{date}.</strong> Las partes marcadas{" "}
          <code className="font-mono text-xs">synthetic</code> no salen de un LLM (dobles de prueba o líneas base); cada
          elemento muestra su origen.{noPaid}
        </p>
      </div>
    );
  }

  // Fixtures del hub.
  return (
    <div role="note" className="flex gap-3 rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-sm">
      <span aria-hidden className="mt-0.5 font-mono text-warn">!</span>
      <p className="text-muted">
        <strong className="font-medium text-warn">Datos de ejemplo.</strong> Esta demo usa fixtures hechos a mano
        (source: synthetic) que cumplen el contrato de datos. Se reemplazan por la exportación real del proyecto cuando
        esté lista.{noPaid}
      </p>
    </div>
  );
}
