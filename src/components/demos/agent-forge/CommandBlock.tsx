"use client";

import { useState } from "react";

/** Comandos `forge` equivalentes, solo como texto. La demo no ejecuta nada. */
export function CommandBlock({ lines, label = "Comando equivalente" }: { lines: string[]; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Sin permiso de portapapeles: el texto sigue visible y seleccionable.
    }
  }

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="eyebrow">{label}</p>
        <button
          type="button"
          onClick={copy}
          className="rounded-md border border-border px-2 py-0.5 font-mono text-[11px] text-muted hover:border-border-strong hover:text-fg"
        >
          <span aria-live="polite">{copied ? "copiado" : "copiar"}</span>
        </button>
      </div>
      <pre className="code overflow-x-auto px-3 py-2.5">
        {lines.map((l, i) => (
          <code key={i} className="block whitespace-pre">
            <span aria-hidden className="select-none text-faint">$ </span>
            {l}
          </code>
        ))}
      </pre>
      <p className="mt-1.5 text-xs text-faint">Solo texto: se muestra para copiarlo en tu terminal; aquí no se ejecuta.</p>
    </div>
  );
}
