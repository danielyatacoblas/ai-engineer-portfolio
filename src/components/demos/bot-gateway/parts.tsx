// Piezas visuales comunes a los canales simulados: imagen, ubicación y avatar.
// Estilo genérico (sin logos ni marcas): cada canal cambia la forma, no la marca.

import type { ReactNode } from "react";

/** Imagen simulada: no se descarga nada, se muestra un marcador con la leyenda. */
export function ImageCard({ caption, rounded = "rounded-xl" }: { caption?: string; rounded?: string }) {
  return (
    <figure className={`m-0 w-full max-w-[220px] overflow-hidden border border-border bg-surface ${rounded}`}>
      <div
        aria-hidden
        className="grid h-24 place-items-center text-faint"
        style={{
          background:
            "repeating-linear-gradient(135deg, var(--surface-2) 0 10px, var(--surface) 10px 20px)",
        }}
      >
        <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="9" cy="10" r="2" />
          <path d="m21 16-5-5-9 9" />
        </svg>
      </div>
      <figcaption className="px-2.5 py-1.5 text-xs text-muted">{caption ?? "Imagen"} · imagen simulada</figcaption>
    </figure>
  );
}

/** Ubicación nativa: mapa genérico con pin (no es un mapa real). */
export function LocationCard({ lat, lng, label }: { lat: number; lng: number; label?: string }) {
  return (
    <figure className="m-0 w-full max-w-[240px] overflow-hidden rounded-xl border border-border bg-surface">
      <div
        aria-hidden
        className="relative h-24"
        style={{
          backgroundColor: "var(--surface-2)",
          backgroundImage:
            "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        <svg viewBox="0 0 24 24" className="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-[70%] text-gateway" fill="currentColor">
          <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
        </svg>
      </div>
      <figcaption className="px-2.5 py-1.5 text-xs">
        <span className="block text-fg">{label ?? "Ubicación"}</span>
        <span className="font-mono text-[11px] text-faint">
          {lat}, {lng} · ubicación nativa
        </span>
      </figcaption>
    </figure>
  );
}

export function Avatar({ name, square = false, human = false }: { name: string; square?: boolean; human?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid h-8 w-8 shrink-0 place-items-center text-xs font-semibold ${square ? "rounded-md" : "rounded-full"} ${
        human ? "border border-ok/40 bg-ok/10 text-ok" : "border border-gateway/40 bg-gateway/15 text-gateway"
      }`}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** Aviso centrado del sistema (handoff). */
export function SystemNotice({ children }: { children: ReactNode }) {
  return (
    <p className="mx-auto my-1 max-w-[92%] rounded-lg border border-dashed border-border-strong px-2.5 py-1.5 text-center text-xs text-muted">
      {children}
    </p>
  );
}
