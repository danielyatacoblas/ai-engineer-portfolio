"use client";

// Un canal simulado: muestra la conversación tal como la vería el cliente en ese canal,
// a partir de las partes YA degradadas (degraded_parts) de cada turno.

import { useEffect, useRef, type ReactNode } from "react";
import { conversationSignature } from "@/lib/bot-gateway/adapt";
import { degradationNotes } from "@/lib/bot-gateway/degrade";
import type { ChannelConversation, ConversationTurn, DemoChannel, Part } from "@/lib/bot-gateway/types";
import { Avatar, ImageCard, LocationCard, SystemNotice } from "./parts";

export interface ChoiceProps {
  canChoose: (optionId: string) => boolean;
  onChoose: (optionId: string) => void;
}

interface Props extends ChoiceProps {
  conv: ChannelConversation;
  path: number[];
  id?: string;
  labelledBy?: string;
  className?: string;
}

const CUSTOMER = "Cliente";
const HUMAN_AGENT = "Carla · ventas";

/** Forma de cada canal: burbujas (WhatsApp, Telegram, web, simulador) o filas con avatar (Slack, Discord). */
const LAYOUT: Record<DemoChannel, "bubbles" | "rows"> = {
  whatsapp: "bubbles",
  telegram: "bubbles",
  web: "bubbles",
  sim: "bubbles",
  slack: "rows",
  discord: "rows",
};

type BubbleChannel = "whatsapp" | "telegram" | "web" | "sim";

const BODY_BG: Record<DemoChannel, string> = {
  whatsapp: "bg-surface-2",
  telegram: "bg-surface-2",
  web: "bg-bg",
  slack: "bg-surface",
  discord: "bg-surface-2",
  sim: "bg-bg",
};

const BUBBLE: Record<BubbleChannel, { me: string; bot: string }> = {
  whatsapp: {
    me: "rounded-2xl rounded-br-sm border border-gateway/30 bg-gateway/20",
    bot: "rounded-2xl rounded-bl-sm border border-border bg-surface",
  },
  telegram: {
    me: "rounded-2xl rounded-br-md border border-gateway/25 bg-gateway/15",
    bot: "rounded-2xl rounded-bl-md border border-border bg-surface",
  },
  web: {
    me: "rounded-xl border border-gateway/35 bg-gateway/20",
    bot: "rounded-xl border border-border bg-surface-2",
  },
  // Simulador: canal propio de pruebas, estilo neutro de consola.
  sim: {
    me: "rounded-md border border-gateway/35 bg-gateway/15 font-mono",
    bot: "rounded-md border border-border bg-surface font-mono",
  },
};

/** Contexto de la conversación en los canales de filas, según el origen de los datos. */
function rowsContext(channel: DemoChannel, fromExport: boolean): string {
  if (fromExport) return channel === "slack" ? "Mensaje directo · Events API" : "Comando /preguntar · acuse diferido";
  return channel === "slack" ? "Hilo en #soporte" : "Canal #pedidos del servidor de la tienda";
}

function hhmm(iso: string | undefined): string {
  // UTC fijo: mismo texto en servidor y navegador (las horas del escenario son ficticias).
  return iso ? iso.slice(11, 16) : "";
}

export function ChannelView({ conv, path, id, labelledBy, className = "", canChoose, onChoose }: Props) {
  const channel = conv.channel as DemoChannel;
  const scroller = useRef<HTMLDivElement>(null);
  const turns = path.map((i) => conv.turns[i]).filter((t): t is ConversationTurn => Boolean(t));
  const last = turns.at(-1);
  const notes = last ? degradationNotes(last.outbound.parts, conv.capabilities) : [];
  const caps = conv.capabilities;
  const signature = conversationSignature(conv);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [path.length]);

  return (
    <section
      id={id}
      role={labelledBy ? "tabpanel" : undefined}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : `Canal ${conv.channel_label}`}
      className={`card h-[440px] min-w-0 flex-col overflow-hidden sm:h-[480px] ${className}`}
    >
      <header className="flex flex-col gap-1.5 border-b border-border px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="truncate text-sm font-semibold">{conv.channel_label}</h4>
          <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-faint">
            {channel === "sim" ? "canal propio · simulado" : "simulado"}
          </span>
        </div>
        <ul className="flex flex-wrap gap-1 font-mono text-[10px] text-muted" aria-label="Capacidades del canal">
          <li className="rounded border border-border px-1.5">botones ≤{caps.maxButtons}</li>
          <li className="rounded border border-border px-1.5">ubicación {caps.location ? "sí" : "no"}</li>
          <li className="rounded border border-border px-1.5">texto ≤{caps.maxTextLength}</li>
          {signature ? (
            <li className="rounded border border-ok/40 px-1.5 text-ok" title={`${signature.scheme} · ${signature.header}: ${signature.value}`}>
              firma {signature.short}
            </li>
          ) : null}
        </ul>
        {notes.length > 0 ? (
          <p className="rounded-md border border-warn/40 bg-warn/10 px-2 py-1 text-[11px] leading-4 text-warn">
            Degradado: {notes.map((n) => n.text).join(" · ")}
          </p>
        ) : (
          <p className="px-0.5 text-[11px] leading-4 text-faint">Sin degradación en este turno.</p>
        )}
      </header>

      <div
        ref={scroller}
        tabIndex={0}
        role="log"
        aria-label={`Mensajes en ${conv.channel_label}`}
        className={`flex flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-3 ${BODY_BG[channel]}`}
      >
        {LAYOUT[channel] === "rows" ? (
          <p className="mb-1 border-b border-border pb-1.5 text-[11px] text-faint">
            {rowsContext(channel, conv.format === "export")}
          </p>
        ) : null}
        {turns.map((t) => (
          <Turn key={t.index} turn={t} conv={conv} canChoose={canChoose} onChoose={onChoose} />
        ))}
      </div>

      {last?.note ? (
        <p className="border-t border-border bg-surface px-3 py-2 text-[11px] leading-4 text-muted">{last.note}</p>
      ) : null}
    </section>
  );
}

function Turn({ turn, conv, canChoose, onChoose }: { turn: ConversationTurn; conv: ChannelConversation } & ChoiceProps) {
  const channel = conv.channel as DemoChannel;
  const botName = turn.author === "human" ? HUMAN_AGENT : conv.agent_name;
  const human = turn.author === "human";
  const time = hhmm(turn.inbound?.receivedAt);
  const choice = { canChoose, onChoose, channel, label: conv.channel_label };

  const inbound = turn.inbound ? <Inbound parts={turn.inbound.parts} channel={channel} time={time} handle={conv.handle} /> : null;
  const outbound = turn.degraded_parts.map((p, i) => <OutPart key={i} part={p} {...choice} />);

  return (
    <>
      {inbound}
      {LAYOUT[channel] === "rows" ? (
        <Row name={botName} tag={human ? "persona" : "APP"} square={channel === "slack"} human={human}>
          {outbound}
        </Row>
      ) : (
        <div className="flex max-w-[88%] flex-col items-start gap-1.5 self-start">
          {human || turn.author === "system" ? (
            <span className={`text-[11px] ${human ? "text-ok" : "text-muted"}`}>{human ? HUMAN_AGENT : conv.agent_name}</span>
          ) : null}
          {turn.degraded_parts.map((p, i) => (
            <BubblePart key={i} part={p} {...choice} />
          ))}
        </div>
      )}
      {turn.handoff ? <SystemNotice>Conversación en modo humano: el bot deja de responder.</SystemNotice> : null}
    </>
  );
}

function Row({ name, tag, square, human, children }: { name: string; tag: string; square: boolean; human?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-w-0 gap-2.5">
      <Avatar name={name} square={square} human={human} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="flex flex-wrap items-center gap-1.5 text-sm leading-5">
          <span className="font-semibold">{name}</span>
          <span
            className={`rounded px-1 font-mono text-[9px] uppercase leading-4 ${human ? "bg-ok/15 text-ok" : "bg-gateway/15 text-gateway"}`}
          >
            {tag}
          </span>
        </p>
        {children}
      </div>
    </div>
  );
}

function Inbound({ parts, channel, time, handle }: { parts: Part[]; channel: DemoChannel; time: string; handle?: string }) {
  if (LAYOUT[channel] === "rows") {
    return (
      <>
        {parts.map((p, i) =>
          p.type === "button_reply" ? (
            <ActionNote key={i} label={p.label} />
          ) : (
            <div key={i} className="flex min-w-0 gap-2.5">
              <Avatar name={CUSTOMER} square={channel === "slack"} human />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm leading-5">
                  <span className="font-semibold">{CUSTOMER}</span>
                  <span className="text-[11px] text-faint">{time}</span>
                </p>
                {channel === "discord" ? (
                  <p className="mt-0.5 text-[11px] text-muted">
                    usó <span className="rounded bg-gateway/15 px-1 font-mono text-gateway">/preguntar</span>
                  </p>
                ) : null}
                <p className="whitespace-pre-wrap break-words text-sm">
                  {channel === "slack" && handle ? <span className="rounded bg-gateway/15 px-0.5 text-gateway">@{handle}</span> : null}
                  {channel === "slack" && handle ? " " : null}
                  {p.type === "text" ? p.text : null}
                </p>
              </div>
            </div>
          ),
        )}
      </>
    );
  }

  // Burbujas: en Telegram pulsar un botón no crea mensaje visible; en WhatsApp y web sí.
  return (
    <>
      {parts.map((p, i) =>
        p.type === "button_reply" && channel === "telegram" ? (
          <ActionNote key={i} label={p.label} />
        ) : (
          <div
            key={i}
            className={`max-w-[85%] self-end whitespace-pre-wrap break-words px-3 py-1.5 text-sm ${BUBBLE[channel as BubbleChannel].me}`}
          >
            {p.type === "text" ? p.text : p.type === "button_reply" ? p.label : null}
            <span className="ml-2 align-bottom font-mono text-[10px] text-muted">{time}</span>
          </div>
        ),
      )}
    </>
  );
}

function ActionNote({ label }: { label: string }) {
  return (
    <p className="self-end text-[11px] italic text-muted">
      {CUSTOMER} pulsó «{label}»
    </p>
  );
}

type PartProps = { part: Part; channel: DemoChannel; label: string } & ChoiceProps;

function OptionButton({
  option,
  className,
  canChoose,
  onChoose,
  label,
}: { option: { id: string; label: string }; className: string; label: string } & ChoiceProps) {
  const enabled = canChoose(option.id);
  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={() => onChoose(option.id)}
      aria-label={`${option.label} (en ${label})`}
      className={`${className} transition-colors disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {option.label}
    </button>
  );
}

/** Parte de salida en canales de burbujas (WhatsApp, Telegram, web, simulador). */
function BubblePart({ part, channel, label, canChoose, onChoose }: PartProps) {
  const style = BUBBLE[channel as BubbleChannel];
  const text = (t: string) => <div className={`whitespace-pre-wrap break-words px-3 py-1.5 text-sm ${style.bot}`}>{t}</div>;
  switch (part.type) {
    case "text":
      return text(part.text);
    case "image":
      return <ImageCard caption={part.caption} />;
    case "location":
      return <LocationCard lat={part.lat} lng={part.lng} label={part.label} />;
    case "buttons": {
      const choice = { canChoose, onChoose, label };
      if (channel === "whatsapp")
        return (
          <div className={`flex w-full max-w-[260px] flex-col overflow-hidden ${style.bot}`}>
            <p className="whitespace-pre-wrap px-3 py-1.5 text-sm">{part.text}</p>
            {part.options.map((o) => (
              <OptionButton key={o.id} option={o} {...choice} className="border-t border-border px-3 py-1.5 text-sm font-medium text-gateway hover:bg-surface-2" />
            ))}
          </div>
        );
      if (channel === "telegram")
        return (
          <div className="flex w-full max-w-[260px] flex-col gap-1">
            {text(part.text)}
            {part.options.map((o) => (
              <OptionButton key={o.id} option={o} {...choice} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-fg hover:border-gateway/60" />
            ))}
          </div>
        );
      return (
        <div className="flex flex-col gap-1.5">
          {text(part.text)}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={part.text}>
            {part.options.map((o) => (
              <OptionButton key={o.id} option={o} {...choice} className="rounded-full border border-gateway/50 px-2.5 py-1 text-xs text-gateway hover:bg-gateway/10" />
            ))}
          </div>
        </div>
      );
    }
    default:
      return text(part.type === "button_reply" ? part.label : "[audio]");
  }
}

/** Parte de salida en canales de filas (Slack, Discord). */
function OutPart({ part, channel, label, canChoose, onChoose }: PartProps) {
  if (LAYOUT[channel] !== "rows") return null;
  const choice = { canChoose, onChoose, label };
  switch (part.type) {
    case "text":
      return <p className="whitespace-pre-wrap break-words text-sm">{part.text}</p>;
    case "image":
      return channel === "discord" ? (
        <div className="border-l-4 border-gateway/60 pl-2">
          <ImageCard caption={part.caption} rounded="rounded-md" />
        </div>
      ) : (
        <ImageCard caption={part.caption} rounded="rounded-md" />
      );
    case "location":
      return <LocationCard lat={part.lat} lng={part.lng} label={part.label} />;
    case "buttons":
      return (
        <div className="flex flex-col gap-1.5">
          <p className="whitespace-pre-wrap text-sm">{part.text}</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={part.text}>
            {part.options.map((o) => (
              <OptionButton
                key={o.id}
                option={o}
                {...choice}
                className={
                  channel === "slack"
                    ? "rounded-md border border-border-strong bg-surface px-2.5 py-1 text-xs font-semibold text-fg hover:bg-surface-2"
                    : "rounded-sm bg-gateway px-2.5 py-1 text-xs font-medium text-bg hover:opacity-90"
                }
              />
            ))}
          </div>
        </div>
      );
    default:
      return <p className="text-sm">{part.type === "button_reply" ? part.label : "[audio]"}</p>;
  }
}
