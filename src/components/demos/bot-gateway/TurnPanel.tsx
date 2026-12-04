"use client";

// Panel del turno actual: mensaje normalizado, payload por canal, capacidades y métricas.

import { useState, type KeyboardEvent } from "react";
import { SourceBadge } from "@/components/SourceBadge";
import { formatMs, formatUsd, type Trace } from "@/lib/contract";
import { generatedByLabel, signatureOf } from "@/lib/bot-gateway/adapt";
import { degradationNotes } from "@/lib/bot-gateway/degrade";
import type { ChannelConversation, ConversationTurn, DemoChannel } from "@/lib/bot-gateway/types";

type Tab = "webhook" | "normalizado" | "payload" | "capacidades";

const ALL_TABS: { id: Tab; label: string }[] = [
  { id: "webhook", label: "Webhook" },
  { id: "normalizado", label: "Normalizado" },
  { id: "payload", label: "Payload" },
  { id: "capacidades", label: "Capacidades" },
];

interface Props {
  conversations: ChannelConversation[];
  turnIndex: number;
  channel: DemoChannel;
  onChannelChange: (c: DemoChannel) => void;
  trace: Trace | null;
  traceOpen: boolean;
  onToggleTrace: () => void;
}

function json(v: unknown): string {
  return JSON.stringify(v, null, 2);
}

export function TurnPanel({ conversations, turnIndex, channel, onChannelChange, trace, traceOpen, onToggleTrace }: Props) {
  const [tab, setTab] = useState<Tab>("normalizado");
  const conv = conversations.find((c) => c.channel === channel) ?? conversations[0];
  const turn: ConversationTurn | undefined = conv?.turns[turnIndex];
  if (!conv || !turn) return null;
  // La pestaña Webhook solo existe si el export grabó el request entrante.
  const hasWebhook = conversations.some((c) => c.turns.some((t) => t.webhook));
  const TABS = hasWebhook ? ALL_TABS : ALL_TABS.filter((t) => t.id !== "webhook");
  const signature = signatureOf(turn.webhook?.headers);

  const onKeyTabs = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
    setTab(next.id);
    document.getElementById(`bg-panel-tab-${next.id}`)?.focus();
  };

  return (
    <section aria-label="Turno actual: mensaje normalizado y payloads" className="card flex h-[440px] min-w-0 flex-col overflow-hidden sm:h-[480px]">
      <header className="flex flex-col gap-2 border-b border-border px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">Turno {turnIndex + 1} · por dentro</h4>
          <label className="flex items-center gap-1.5 text-[11px] text-muted">
            <span>Canal</span>
            <select
              value={channel}
              onChange={(e) => onChannelChange(e.target.value as DemoChannel)}
              className="rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-xs text-fg"
            >
              {conversations.map((c) => (
                <option key={c.channel} value={c.channel}>
                  {c.channel_label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Metrics
          turn={turn}
          trace={trace}
          traceOpen={traceOpen}
          onToggleTrace={onToggleTrace}
          wholeConversation={conv.trace_scope === "conversation"}
        />
        <div role="tablist" aria-label="Vista del turno" className="flex gap-1" onKeyDown={onKeyTabs}>
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`bg-panel-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              aria-controls="bg-panel-body"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-2 py-1 text-xs ${
                tab === t.id ? "bg-gateway/15 text-gateway" : "text-muted hover:text-fg"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div
        id="bg-panel-body"
        role="tabpanel"
        aria-labelledby={`bg-panel-tab-${tab}`}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto p-3"
      >
        {tab === "webhook" ? (
          turn.webhook ? (
            <div className="flex flex-col gap-3">
              <p className="text-[11px] leading-4 text-muted">
                {signature ? (
                  <>
                    Firma verificada: <span className="text-ok">{signature.scheme}</span>. El valor se redactó al exportar.
                  </>
                ) : (
                  "Este webhook no trae una cabecera de firma conocida."
                )}{" "}
                Respuesta del gateway: <span className="font-mono text-fg">HTTP {turn.webhook.response.status}</span>.
              </p>
              <Block title="Cabeceras" hint="firmas redactadas">
                {json(turn.webhook.headers)}
              </Block>
              <Block title="Body" hint={`payload de ${conv.channel_label} (sintético)`}>
                {json(turn.webhook.body)}
              </Block>
              <Block title={`HTTP ${turn.webhook.response.status}`} hint="respuesta inmediata del gateway">
                {json(turn.webhook.response.body)}
              </Block>
            </div>
          ) : (
            <p className="text-[11px] text-muted">Este turno no tiene webhook grabado.</p>
          )
        ) : null}
        {tab === "normalizado" ? (
          <div className="flex flex-col gap-3">
            <Block title="InboundMessage" hint={turn.inbound ? `entra por ${conv.channel_label}` : "sin entrada: responde una persona"}>
              {turn.inbound ? json(turn.inbound) : "null"}
            </Block>
            <Block
              title="OutboundMessage"
              hint={turn.generated_by ? `antes de degradar · ${generatedByLabel(turn.generated_by)}` : "lo que decide el agente, antes de degradar"}
            >
              {json(turn.outbound)}
            </Block>
          </div>
        ) : null}
        {tab === "payload" ? (
          <div className="flex flex-col gap-3">
            <Block title="degrade(parts, capabilities)" hint={`partes que recibe ${conv.channel_label}`}>
              {json(turn.degraded_parts)}
            </Block>
            {turn.payloads.map((p, i) => (
              <Block key={i} title={p.url ? `${p.method} ${p.url}` : p.method} hint={`llamada ${i + 1} de ${turn.payloads.length}`}>
                {json(p.body)}
              </Block>
            ))}
          </div>
        ) : null}
        {tab === "capacidades" ? <CapsTable conversations={conversations} turnIndex={turnIndex} /> : null}
        {tab === "payload" && turn.payloads.length === 0 ? (
          <p className="mt-3 text-[11px] text-muted">Sin llamadas salientes grabadas en este turno.</p>
        ) : null}
      </div>
    </section>
  );
}

function Block({ title, hint, children }: { title: string; hint?: string; children: string }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 flex flex-wrap items-baseline gap-x-2 text-[11px]">
        <span className="break-all font-mono text-gateway">{title}</span>
        {hint ? <span className="text-faint">{hint}</span> : null}
      </p>
      <pre className="code overflow-x-auto p-2.5">
        <code className="block text-[11px] leading-[1.5]">{children}</code>
      </pre>
    </div>
  );
}

function Metrics({
  turn,
  trace,
  traceOpen,
  onToggleTrace,
  wholeConversation,
}: {
  turn: ConversationTurn;
  trace: Trace | null;
  traceOpen: boolean;
  onToggleTrace: () => void;
  /** La traza cubre la conversación completa, no solo este turno. */
  wholeConversation: boolean;
}) {
  if (!trace) {
    return (
      <p className="text-[11px] leading-4 text-muted">
        {turn.author === "system"
          ? "Regla antes del LLM: sin llamada al modelo, costo $0."
          : turn.author === "human"
            ? "Respuesta de una persona desde el panel: sin LLM, costo $0."
            : "Este turno no tiene traza exportada."}
      </p>
    );
  }
  const m = trace.metrics;
  return (
    <div className="flex flex-col gap-1.5">
      {wholeConversation ? (
        <p className="text-[11px] leading-4 text-faint">Métricas de la conversación completa en este canal (todos los turnos).</p>
      ) : null}
      <dl className="grid grid-cols-3 gap-1.5 text-[11px]">
        <div className="rounded-md border border-border px-2 py-1">
          <dt className="text-faint">Latencia</dt>
          <dd className="font-mono text-fg">{formatMs(m.latency_ms)}</dd>
        </div>
        <div className="rounded-md border border-border px-2 py-1">
          <dt className="text-faint">Tokens</dt>
          <dd className="font-mono text-fg">{m.tokens_total ?? "—"}</dd>
        </div>
        <div className="rounded-md border border-border px-2 py-1">
          <dt className="text-faint">Costo</dt>
          <dd className="font-mono text-fg">{formatUsd(m.cost_usd_estimated)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceBadge source={trace.source} compact />
        {m.cost_usd_equivalent_haiku != null ? (
          <span className="text-[11px] text-faint" title={m.price_source ?? undefined}>
            ≈ {formatUsd(m.cost_usd_equivalent_haiku)} si fuera Claude Haiku 5.5 (estimación)
          </span>
        ) : null}
        <button
          type="button"
          onClick={onToggleTrace}
          aria-expanded={traceOpen}
          aria-controls="bg-trace"
          className="ml-auto rounded-md border border-border px-2 py-0.5 text-[11px] text-muted hover:border-border-strong hover:text-fg"
        >
          {traceOpen ? "Ocultar traza" : "Ver traza"}
        </button>
      </div>
    </div>
  );
}

function CapsTable({ conversations, turnIndex }: { conversations: ChannelConversation[]; turnIndex: number }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] leading-4 text-muted">
        Cada adaptador declara sus capacidades; el gateway degrada sin perder información. En amarillo, lo que se degradó en este turno.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead className="text-faint">
            <tr>
              <th scope="col" className="py-1 pr-2 font-normal">Canal</th>
              <th scope="col" className="px-1 py-1 font-normal">Botones</th>
              <th scope="col" className="px-1 py-1 font-normal">Imagen</th>
              <th scope="col" className="px-1 py-1 font-normal">Ubicación</th>
              <th scope="col" className="px-1 py-1 font-normal">Texto</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {conversations.map((c) => {
              const t = c.turns[turnIndex];
              const kinds = new Set(t ? degradationNotes(t.outbound.parts, c.capabilities).map((n) => n.part) : []);
              const cell = (hit: boolean) => `px-1 py-1 ${hit ? "bg-warn/15 text-warn" : ""}`;
              return (
                <tr key={c.channel} className="border-t border-border">
                  <th scope="row" className="py-1 pr-2 font-sans font-normal text-fg">
                    {c.channel_label}
                  </th>
                  <td className={cell(kinds.has("buttons"))}>{c.capabilities.maxButtons}</td>
                  <td className={cell(kinds.has("image"))}>{c.capabilities.image ? "sí" : "no"}</td>
                  <td className={cell(kinds.has("location"))}>{c.capabilities.location ? "sí" : "no"}</td>
                  <td className={cell(kinds.has("text"))}>{c.capabilities.maxTextLength}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] leading-4 text-faint">
        Declaradas por los adaptadores reales (<span className="font-mono">packages/channel-*</span>). Audio: solo WhatsApp.
      </p>
    </div>
  );
}
