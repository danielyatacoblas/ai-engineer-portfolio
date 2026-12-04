// Forma de los fixtures de bot-gateway (fixtures/bot-gateway/), solo ese formato.
// El export real del proyecto trae otra forma (turnos user/assistant, webhooks firmados,
// trazas por conversación): la normaliza adapt.ts y la cubre adapt.test.ts.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contractErrors, type Manifest } from "@/lib/contract";
import { CHANNEL_CAPABILITIES, degrade } from "./degrade";
import { toChannelPayloads } from "./payloads";
import { CHANNELS, DEMO_CHANNELS, type ChannelConversation, type Part } from "./types";

const DIR = path.resolve(__dirname, "..", "..", "..", "fixtures", "bot-gateway");
const read = <T>(rel: string): T => JSON.parse(readFileSync(path.join(DIR, rel), "utf8")) as T;

const manifest = read<Manifest>("manifest.json");
const convItems = manifest.items.filter((i) => i.kind === "conversation");
const conversations = convItems.map((i) => read<ChannelConversation>(i.path));

const PART_TYPES = ["text", "image", "audio", "location", "buttons", "button_reply"];

function checkPart(p: Part): string[] {
  const errs: string[] = [];
  if (!PART_TYPES.includes(p.type)) errs.push(`tipo de parte desconocido: ${p.type}`);
  if (p.type === "text" && typeof p.text !== "string") errs.push("text.text");
  if (p.type === "buttons" && (!Array.isArray(p.options) || p.options.some((o) => !o.id || !o.label))) errs.push("buttons.options");
  if (p.type === "location" && (typeof p.lat !== "number" || typeof p.lng !== "number")) errs.push("location.lat/lng");
  if (p.type === "image" && (typeof p.url !== "string" || typeof p.mime !== "string")) errs.push("image.url/mime");
  if (p.type === "button_reply" && (!p.id || !p.label)) errs.push("button_reply.id/label");
  return errs;
}

describe("manifest de bot-gateway", () => {
  it("cumple el contrato y apunta a archivos que existen", () => {
    expect(contractErrors("manifest", manifest)).toEqual([]);
    expect(manifest.project).toBe("bot-gateway");
    expect(manifest.repo_url).toBe("https://github.com/danielyatacoblas/bot-gateway");
    for (const item of manifest.items) expect(existsSync(path.join(DIR, item.path)), item.path).toBe(true);
  });

  it("todo es synthetic: no hay salidas reales de ningún proveedor", () => {
    expect(manifest.items.every((i) => i.source === "synthetic")).toBe(true);
  });

  it("lista conversaciones, al menos una traza y el widget", () => {
    expect(convItems.length).toBeGreaterThanOrEqual(4);
    expect(manifest.items.some((i) => i.kind === "trace")).toBe(true);
    expect(manifest.items.find((i) => i.kind === "widget")?.path).toBe("widget/widget.js");
  });

  it("no hay conversaciones sueltas fuera del manifiesto", () => {
    const files = readdirSync(path.join(DIR, "conversations")).map((f) => `conversations/${f}`);
    expect(files.sort()).toEqual(convItems.map((i) => i.path).sort());
  });
});

describe("trazas", () => {
  for (const item of manifest.items.filter((i) => i.kind === "trace")) {
    it(`${item.id}: contrato, ollama y source synthetic`, () => {
      const t = read<Record<string, unknown>>(item.path);
      expect(contractErrors("trace", t)).toEqual([]);
      expect(t.source).toBe("synthetic");
      expect(t.provider).toBe("ollama");
      expect((t.metrics as { cost_usd_estimated: number }).cost_usd_estimated).toBe(0);
    });
  }
});

describe.each(conversations.map((c) => [c.channel, c] as const))("conversación %s", (channel, conv) => {
  it("nombre de archivo <canal>-<id>.json y canal válido", () => {
    expect(CHANNELS).toContain(channel);
    expect(DEMO_CHANNELS).toContain(channel);
    expect(convItems.find((i) => i.path === `conversations/${channel}-${conv.id}.json`)).toBeTruthy();
    expect(conv.source).toBe("synthetic");
  });

  it("declara las capacidades del adaptador real", () => {
    expect(conv.capabilities).toEqual(CHANNEL_CAPABILITIES[channel as keyof typeof CHANNEL_CAPABILITIES]);
  });

  it("mensajes normalizados con la forma del core", () => {
    for (const t of conv.turns) {
      const errs: string[] = [];
      if (t.inbound) {
        const m = t.inbound;
        if (m.channel !== channel) errs.push("inbound.channel");
        if (!m.contactId.startsWith(`${channel}:`)) errs.push("inbound.contactId");
        if (!m.conversationId.startsWith(`${channel}:`)) errs.push("inbound.conversationId");
        if (Number.isNaN(Date.parse(m.receivedAt))) errs.push("inbound.receivedAt");
        if (!m.id) errs.push("inbound.id");
        m.parts.forEach((p) => errs.push(...checkPart(p)));
        if (t.outbound.replyTo !== m.id) errs.push("outbound.replyTo");
        if (t.outbound.idempotencyKey !== `reply:${channel}:${m.id}`) errs.push("outbound.idempotencyKey");
      } else {
        if (t.author !== "human") errs.push("turno sin inbound que no es de persona");
        if (!t.outbound.idempotencyKey.startsWith("human:")) errs.push("idempotencyKey humano");
      }
      if (t.outbound.channel !== channel) errs.push("outbound.channel");
      t.outbound.parts.forEach((p) => errs.push(...checkPart(p)));
      expect(errs, `turno ${t.index}`).toEqual([]);
    }
  });

  it("degraded_parts y payloads coinciden con degrade() y el adaptador", () => {
    for (const t of conv.turns) {
      expect(t.degraded_parts, `turno ${t.index}`).toEqual(degrade(t.outbound.parts, conv.capabilities));
      expect(t.payloads, `turno ${t.index}`).toEqual(toChannelPayloads(t.outbound, t.degraded_parts));
    }
  });

  it("las trazas referidas existen", () => {
    const ids = new Set(manifest.items.filter((i) => i.kind === "trace").map((i) => i.id));
    for (const t of conv.turns) if (t.trace_id) expect(ids.has(t.trace_id), t.trace_id).toBe(true);
  });
});

describe("mismo escenario en todos los canales", () => {
  it("misma cantidad de turnos, mismos triggers y misma salida normalizada", () => {
    const [ref, ...rest] = conversations;
    for (const c of rest) {
      expect(c.turns.map((t) => t.trigger_option)).toEqual(ref.turns.map((t) => t.trigger_option));
      expect(c.turns.map((t) => t.outbound.parts)).toEqual(ref.turns.map((t) => t.outbound.parts));
      expect(c.turns.map((t) => t.handoff)).toEqual(ref.turns.map((t) => t.handoff));
    }
  });

  it("el escenario muestra degradación: botones en WhatsApp y ubicación en Slack/Discord/web", () => {
    const by = Object.fromEntries(conversations.map((c) => [c.channel, c]));
    const hasType = (parts: Part[], type: Part["type"]) => parts.some((p) => p.type === type);
    const menuTurn = by.whatsapp.turns.find((t) => hasType(t.outbound.parts, "buttons"))!;
    expect(hasType(menuTurn.degraded_parts, "buttons")).toBe(false);
    expect(hasType(by.telegram.turns[menuTurn.index].degraded_parts, "buttons")).toBe(true);
    const locTurn = by.whatsapp.turns.find((t) => hasType(t.outbound.parts, "location"))!;
    for (const ch of ["slack", "discord", "web"]) expect(hasType(by[ch].turns[locTurn.index].degraded_parts, "location")).toBe(false);
    for (const ch of ["whatsapp", "telegram"]) expect(hasType(by[ch].turns[locTurn.index].degraded_parts, "location")).toBe(true);
  });

  it("hay un handoff seguido de una respuesta de persona", () => {
    const ref = conversations[0];
    const h = ref.turns.findIndex((t) => t.handoff);
    expect(h).toBeGreaterThan(0);
    expect(ref.turns[h + 1]?.author).toBe("human");
  });
});
