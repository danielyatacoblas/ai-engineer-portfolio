"use client";

import { useState } from "react";
import { TraceViewer } from "@/components/TraceViewer";
import { forgeRunCommand } from "@/lib/agent-forge/command";
import type { Trace } from "@/lib/contract";
import { CommandBlock } from "./CommandBlock";

/** Paso de la traza donde un guardrail cortó la corrida, si lo hay. */
function guardrailStop(trace: Trace): { name: string; content: string } | null {
  const step = trace.steps.find((s) => typeof s.data?.guardrail === "string");
  return step ? { name: String(step.data!.guardrail), content: step.content ?? "" } : null;
}

/** Selector de trazas de corrida + visor paso a paso compartido. */
export function TraceExplorer({ traces }: { traces: Trace[] }) {
  const [id, setId] = useState(traces[0]?.id ?? "");
  const trace = traces.find((t) => t.id === id) ?? traces[0];
  if (!trace) return <p className="card p-6 text-muted">No hay trazas en el manifiesto.</p>;
  const stop = guardrailStop(trace);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Trazas de corrida">
        {traces.map((t) => {
          const active = t.id === trace.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={active}
              onClick={() => setId(t.id)}
              className={`min-w-0 rounded-lg border px-3 py-2 text-left transition-colors ${
                active ? "border-forge/60 bg-forge/10" : "border-border hover:border-border-strong"
              }`}
            >
              <span className={`block text-sm leading-snug ${active ? "text-fg" : "text-muted"}`}>{t.title}</span>
              <span className="mt-1 block truncate font-mono text-[11px] text-faint">
                {t.provider ?? "—"} · {t.model ?? "—"}
              </span>
            </button>
          );
        })}
      </div>

      {stop ? (
        <p className="rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-sm text-muted">
          <strong className="font-medium text-warn">Cortada por guardrail {stop.name}.</strong> {stop.content}
        </p>
      ) : null}

      <div className="card min-w-0 p-4 sm:p-5">
        <TraceViewer key={trace.id} trace={trace} />
      </div>

      <CommandBlock
        label="Comando que produce esta traza"
        lines={[forgeRunCommand({ file: "agent.yaml", provider: trace.provider, model: trace.model, input: trace.input })]}
      />
    </div>
  );
}
