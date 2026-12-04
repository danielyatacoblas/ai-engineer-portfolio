"use client";

import { useRef, type Ref } from "react";

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Líneas (1-based) con algún error, se marcan en el margen. */
  errorLines: ReadonlySet<number>;
  invalid: boolean;
  describedBy?: string;
  ref?: Ref<HTMLTextAreaElement>;
}

/**
 * Textarea con numeración de líneas, sin librerías de editor.
 * El margen se sincroniza con el scroll del textarea; las líneas no se parten
 * (wrap="off"), así cada número coincide con una línea real del YAML.
 */
export function CodeEditor({ id, value, onChange, errorLines, invalid, describedBy, ref }: Props) {
  const gutter = useRef<HTMLDivElement>(null);
  const count = value.split("\n").length;

  return (
    <div className="code flex min-w-0 overflow-hidden focus-within:border-border-strong focus-within:ring-2 focus-within:ring-forge/50">
      <div
        ref={gutter}
        aria-hidden
        className="shrink-0 select-none overflow-hidden border-r border-border py-3 pb-10 text-right leading-6 text-faint"
      >
        {Array.from({ length: count }, (_, i) => {
          const bad = errorLines.has(i + 1);
          return (
            <div key={i} className={`pl-1.5 pr-2.5 tabular-nums ${bad ? "bg-bad/15 text-bad" : ""}`}>
              <span className="inline-block w-3 text-left text-[9px] align-middle">{bad ? "●" : ""}</span>
              <span className="inline-block min-w-[2ch]">{i + 1}</span>
            </div>
          );
        })}
      </div>
      <textarea
        id={id}
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
        }}
        wrap="off"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="block h-[26rem] min-h-40 w-full min-w-0 resize-y overflow-auto whitespace-pre bg-transparent px-3 py-3 leading-6 text-fg [tab-size:2] focus-visible:outline-none"
      />
    </div>
  );
}
