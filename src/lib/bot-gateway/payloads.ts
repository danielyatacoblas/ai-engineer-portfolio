// Payload por canal para unas partes YA degradadas. Versión reducida de los
// adaptadores reales (packages/channel-*/src), sin red ni secretos: sirve para
// generar y validar los fixtures. La fuente de verdad es el adaptador real;
// cuando exista `demo export`, sus payloads reemplazan a estos.

import type { ChannelPayload, OutboundMessage, Part } from "./types";

/** Texto plano de unas partes (copia de partsToText del core). */
export function partsToText(parts: Part[]): string {
  return parts.map(partToText).join("\n").trim();
}

function partToText(p: Part): string {
  switch (p.type) {
    case "text":
      return p.text;
    case "image":
      return p.caption ? `[imagen] ${p.caption}` : "[imagen]";
    case "audio":
      return p.transcript ? `[audio] ${p.transcript}` : "[audio]";
    case "location":
      return `[ubicación] ${p.label ?? `${p.lat},${p.lng}`}`;
    case "buttons":
      return `${p.text}\n${p.options.map((o) => `- ${o.label}`).join("\n")}`;
    case "button_reply":
      return p.label;
  }
}

// ---------- WhatsApp Cloud API (channel-whatsapp/src/outbound.ts) ----------

function waBody(p: Part): Record<string, unknown> {
  switch (p.type) {
    case "text":
      return { type: "text", text: { preview_url: false, body: p.text } };
    case "buttons":
      return {
        type: "interactive",
        interactive: {
          type: "button",
          body: { text: p.text.slice(0, 1024) },
          action: {
            buttons: p.options.map((o) => ({ type: "reply", reply: { id: o.id, title: o.label.slice(0, 20) } })),
          },
        },
      };
    case "image":
      return { type: "image", image: { link: p.url, ...(p.caption !== undefined ? { caption: p.caption } : {}) } };
    case "audio":
      return { type: "audio", audio: { link: p.url } };
    case "location":
      return {
        type: "location",
        location: { latitude: p.lat, longitude: p.lng, ...(p.label !== undefined ? { name: p.label } : {}) },
      };
    case "button_reply":
      return waBody({ type: "text", text: p.label });
  }
}

function whatsapp(msg: OutboundMessage, parts: Part[]): ChannelPayload[] {
  const to = msg.conversationId.replace(/^whatsapp:/, "");
  return parts.map((p) => ({
    method: "POST /{phone_number_id}/messages",
    body: { messaging_product: "whatsapp", to, ...waBody(p) },
  }));
}

// ---------- Telegram Bot API (channel-telegram/src/channel.ts) ----------

function telegram(msg: OutboundMessage, parts: Part[]): ChannelPayload[] {
  const chat_id = Number(msg.conversationId.replace(/^telegram:/, ""));
  const out: ChannelPayload[] = [];
  for (const p of parts) {
    switch (p.type) {
      case "text":
        if (p.text.trim()) out.push({ method: "sendMessage", body: { chat_id, text: p.text } });
        break;
      case "buttons":
        out.push({
          method: "sendMessage",
          body: {
            chat_id,
            text: p.text.trim() ? p.text : "Elige una opción:",
            reply_markup: { inline_keyboard: p.options.map((o) => [{ text: o.label, callback_data: o.id }]) },
          },
        });
        break;
      case "image":
        out.push({
          method: "sendPhoto",
          body: { chat_id, photo: p.url, ...(p.caption !== undefined ? { caption: p.caption } : {}) },
        });
        break;
      case "location":
        if (p.label) out.push({ method: "sendMessage", body: { chat_id, text: p.label } });
        out.push({ method: "sendLocation", body: { chat_id, latitude: p.lat, longitude: p.lng } });
        break;
      case "audio":
        out.push({ method: "sendMessage", body: { chat_id, text: p.transcript ?? `Audio: ${p.url}` } });
        break;
      case "button_reply":
        out.push({ method: "sendMessage", body: { chat_id, text: p.label } });
        break;
    }
  }
  return out;
}

// ---------- Slack chat.postMessage (channel-slack/src/outbound.ts) ----------

function escapeMrkdwn(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function slackSection(text: string): Record<string, unknown> {
  return { type: "section", text: { type: "mrkdwn", text: escapeMrkdwn(text) } };
}

function slack(msg: OutboundMessage, parts: Part[]): ChannelPayload[] {
  const ctx = msg.replyContext ?? {};
  const base = { channel: ctx.channel ?? "C000", ...(ctx.thread_ts ? { thread_ts: ctx.thread_ts } : {}) };
  const rich = parts.some((p) => p.type === "buttons" || p.type === "image");
  if (!rich) {
    return parts
      .map((p) => partsToText([p]))
      .filter((t) => t.length > 0)
      .map((t) => ({ method: "chat.postMessage", body: { ...base, text: escapeMrkdwn(t) } }));
  }
  const blocks: Record<string, unknown>[] = [];
  for (const p of parts) {
    switch (p.type) {
      case "buttons":
        if (p.text.trim()) blocks.push(slackSection(p.text));
        blocks.push({
          type: "actions",
          elements: p.options.map((o, i) => ({
            type: "button",
            action_id: `opcion_${i}`,
            value: o.id,
            text: { type: "plain_text", text: o.label.slice(0, 75) || o.id },
          })),
        });
        break;
      case "image":
        blocks.push({
          type: "image",
          image_url: p.url,
          alt_text: p.caption ?? "imagen",
          ...(p.caption ? { title: { type: "plain_text", text: p.caption } } : {}),
        });
        break;
      default: {
        const t = partsToText([p]);
        if (t) blocks.push(slackSection(t));
      }
    }
  }
  return [{ method: "chat.postMessage", body: { ...base, text: escapeMrkdwn(partsToText(parts)), blocks } }];
}

// ---------- Discord interacciones (channel-discord/src/channel.ts) ----------

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function discord(msg: OutboundMessage, parts: Part[]): ChannelPayload[] {
  const noMentions = { parse: [] as string[] };
  const bodies = parts.flatMap((p): Record<string, unknown>[] => {
    switch (p.type) {
      case "text":
        return p.text.trim() === "" ? [] : [{ content: clip(p.text, 2000), allowed_mentions: noMentions }];
      case "buttons":
        return [
          {
            content: clip(p.text, 2000),
            components: [
              {
                type: 1,
                components: p.options.slice(0, 5).map((o) => ({
                  type: 2,
                  style: 1,
                  label: clip(o.label, 80),
                  custom_id: o.id.slice(0, 100),
                })),
              },
            ],
            allowed_mentions: noMentions,
          },
        ];
      case "image":
        return [
          {
            embeds: [{ image: { url: p.url }, ...(p.caption ? { description: clip(p.caption, 4096) } : {}) }],
            allowed_mentions: noMentions,
          },
        ];
      default: {
        const text = partsToText([p]);
        return text === "" ? [] : [{ content: clip(text, 2000), allowed_mentions: noMentions }];
      }
    }
  });
  // La primera respuesta a un comando edita el mensaje original ("pensando…");
  // a un botón (component), todo va como follow-up. Igual que el adaptador real.
  const editOriginal = msg.replyContext?.interaction_kind !== "component";
  return bodies.map((body, i) => ({
    method:
      editOriginal && i === 0
        ? "PATCH /webhooks/{application_id}/{interaction_token}/messages/@original"
        : "POST /webhooks/{application_id}/{interaction_token}",
    body,
  }));
}

// ---------- Widget web por SSE (channel-web/src/channel.ts) ----------

function web(msg: OutboundMessage, parts: Part[]): ChannelPayload[] {
  return [{ method: "SSE event: reply", body: { id: msg.idempotencyKey, parts } }];
}

/** Llamadas a la API del canal para unas partes ya degradadas. */
export function toChannelPayloads(msg: OutboundMessage, degradedParts: Part[]): ChannelPayload[] {
  switch (msg.channel) {
    case "whatsapp":
      return whatsapp(msg, degradedParts);
    case "telegram":
      return telegram(msg, degradedParts);
    case "slack":
      return slack(msg, degradedParts);
    case "discord":
      return discord(msg, degradedParts);
    case "web":
    case "sim":
      return web(msg, degradedParts);
  }
}
