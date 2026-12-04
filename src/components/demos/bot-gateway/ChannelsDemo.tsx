"use client";

// Mismo agente en varios canales simulados, lado a lado.
// El visitante avanza el escenario (siguiente / reproducción automática) o elige una opción;
// cada canal pinta el mismo mensaje normalizado degradado a sus capacidades.

import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { TraceViewer } from "@/components/TraceViewer";
import { partsToText } from "@/lib/bot-gateway/payloads";
import type { ChannelConversation, DemoChannel } from "@/lib/bot-gateway/types";
import type { Trace } from "@/lib/contract";
import { ChannelView } from "./ChannelView";
import { TurnPanel } from "./TurnPanel";

const AUTOPLAY_MS = 2600;

interface Props {
  conversations: ChannelConversation[];
  traces: Trace[];
}

export function ChannelsDemo({ conversations, traces }: Props) {
  const reference = conversations[0];
  const total = reference.turns.length;
  const [path, setPath] = useState<number[]>([0]);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<DemoChannel>(reference.channel as DemoChannel);
  const [traceOpen, setTraceOpen] = useState(false);

  const last = path[path.length - 1];
  const canNext = last + 1 < total;
  const running = playing && canNext;
  const turn = reference.turns[last];
  // Traza del canal activo (en el export real cada canal tiene la suya); si no, la del canal de referencia.
  const activeConv = conversations.find((c) => c.channel === active) ?? reference;
  const traceId = activeConv.turns[last]?.trace_id ?? turn.trace_id;
  const trace = useMemo(() => traces.find((t) => t.id === traceId) ?? null, [traces, traceId]);
  const hasOptions = reference.turns.some((t) => t.outbound.parts.some((p) => p.type === "buttons"));
  const fromExport = reference.format === "export";

  const next = () => setPath((p) => (p[p.length - 1] + 1 < total ? [...p, p[p.length - 1] + 1] : p));

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setPath((p) => (p[p.length - 1] + 1 < total ? [...p, p[p.length - 1] + 1] : p)), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [running, path, total]);

  /** Turno al que lleva una opción: el primero con ese trigger, posterior al actual y no visto. */
  const targetOf = (optionId: string) =>
    reference.turns.find((t) => t.trigger_option === optionId && t.index > last && !path.includes(t.index));

  const choice = {
    canChoose: (id: string) => Boolean(targetOf(id)),
    onChoose: (id: string) => {
      const t = targetOf(id);
      if (t) setPath((p) => [...p, t.index]);
    },
  };

  const reset = () => {
    setPlaying(false);
    setPath([0]);
  };

  const onKeyTabs = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = conversations.findIndex((c) => c.channel === active);
    const n = conversations.length;
    const c = conversations[(i + (e.key === "ArrowRight" ? 1 : n - 1)) % n];
    setActive(c.channel as DemoChannel);
    document.getElementById(`bg-tab-${c.channel}`)?.focus();
  };

  const announce = `Turno ${last + 1} de ${total}. ${turn.inbound ? `Cliente: ${partsToText(turn.inbound.parts)}. ` : ""}Respuesta: ${partsToText(turn.outbound.parts)}`;

  return (
    <div className="flex flex-col gap-4">
      {/* Controles */}
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm">
            <span className="font-medium">{reference.business}</span>{" "}
            <span className="text-muted">
              {fromExport
                ? `· «${reference.scenario}» · mismo guion en ${conversations.length} canales`
                : `· negocio ficticio · ${reference.title.toLowerCase()}`}
            </span>
          </p>
          <p className="text-xs text-muted">
            Turno <span className="font-mono text-fg">{last + 1}</span> de <span className="font-mono">{total}</span>.{" "}
            {hasOptions
              ? "Pulsa un botón dentro de cualquier canal para elegir esa opción."
              : "Avanza con Siguiente mensaje o Reproducir."}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={reset}
            disabled={path.length === 1 && !playing}
            className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted hover:border-border-strong hover:text-fg disabled:opacity-50"
          >
            Reiniciar
          </button>
          <button
            type="button"
            onClick={() => setPlaying((p) => !(p && canNext))}
            disabled={!canNext}
            aria-pressed={running}
            className="rounded-lg border border-border px-3 py-1.5 text-sm hover:border-border-strong disabled:opacity-50"
          >
            {running ? "Pausar" : "Reproducir"}
          </button>
          <button
            type="button"
            onClick={next}
            disabled={!canNext}
            className="rounded-lg border border-gateway/50 bg-gateway/15 px-3 py-1.5 text-sm font-medium text-gateway hover:bg-gateway/25 disabled:opacity-50"
          >
            Siguiente mensaje
          </button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {/* Pestañas en móvil */}
      <div
        role="tablist"
        aria-label="Canal"
        onKeyDown={onKeyTabs}
        className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 md:hidden"
      >
        {conversations.map((c) => (
          <button
            key={c.channel}
            id={`bg-tab-${c.channel}`}
            role="tab"
            type="button"
            aria-selected={active === c.channel}
            aria-controls={`bg-chan-${c.channel}`}
            tabIndex={active === c.channel ? 0 : -1}
            onClick={() => setActive(c.channel as DemoChannel)}
            className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm ${
              active === c.channel ? "border-gateway/50 bg-gateway/15 text-gateway" : "border-border text-muted"
            }`}
          >
            {c.channel_label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {conversations.map((c) => (
          <ChannelView
            key={c.channel}
            id={`bg-chan-${c.channel}`}
            labelledBy={`bg-tab-${c.channel}`}
            conv={c}
            path={path}
            className={active === c.channel ? "flex" : "hidden md:flex"}
            {...choice}
          />
        ))}
        <TurnPanel
          conversations={conversations}
          turnIndex={last}
          channel={active}
          onChannelChange={setActive}
          trace={trace}
          traceOpen={traceOpen}
          onToggleTrace={() => setTraceOpen((o) => !o)}
        />
      </div>

      {trace && traceOpen ? (
        <div id="bg-trace" className="flex flex-col gap-2">
          <p className="text-xs text-muted">
            {activeConv.trace_scope === "conversation"
              ? `Traza del worker para la conversación completa en ${activeConv.channel_label} (todos los turnos, no solo este).`
              : "Traza del worker para este turno (canal web como referencia; el agente es el mismo en todos los canales)."}
          </p>
          <TraceViewer key={trace.id} trace={trace} />
        </div>
      ) : null}
    </div>
  );
}
