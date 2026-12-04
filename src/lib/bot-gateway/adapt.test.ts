// Normalización de los dos formatos de datos de Bot Gateway:
// fixtures/bot-gateway/ (escritos a mano) y public/demos/bot-gateway/ (export real del proyecto).

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contractErrors, type Manifest, type Trace } from "@/lib/contract";
import {
  alignTurns,
  conversationRefs,
  detectConversationFormat,
  detectWidget,
  generatedByLabel,
  itemChannel,
  loadBotGatewayData,
  normalizeConversation,
  normalizeTrace,
  paidProviderStatus,
  signatureOf,
  type BotGatewayData,
} from "./adapt";
import { DEMO_CHANNELS, type ChannelConversation } from "./types";

const ROOT = path.resolve(__dirname, "..", "..", "..");
const FIXTURES = path.join(ROOT, "fixtures", "bot-gateway");
const PUBLIC = path.join(ROOT, "public", "demos", "bot-gateway");

function reader(dir: string) {
  const text = async (rel: string) => {
    const full = path.join(dir, rel);
    return existsSync(full) ? readFileSync(full, "utf8") : null;
  };
  const json = async (rel: string) => {
    const t = await text(rel);
    return t == null ? null : (JSON.parse(t) as unknown);
  };
  const manifest = JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8")) as Manifest;
  return { manifest, json, text, load: () => loadBotGatewayData(manifest, json, text) };
}

/** ¿public/ tiene el export real (items con `channel`) o una copia de los fixtures? */
const publicIsExport = (() => {
  if (!existsSync(path.join(PUBLIC, "manifest.json"))) return false;
  const m = reader(PUBLIC).manifest;
  return m.items.some((i) => i.kind === "conversation" && "channel" in i);
})();

function checkCommon(data: BotGatewayData) {
  expect(data.conversations.length).toBeGreaterThan(0);
  const order = data.conversations.map((c) => DEMO_CHANNELS.indexOf(c.channel as (typeof DEMO_CHANNELS)[number]));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order.every((i) => i !== -1)).toBe(true);
  const n = data.conversations[0].turns.length;
  for (const c of data.conversations) {
    expect(c.turns.length, c.channel).toBe(n);
    c.turns.forEach((t, i) => {
      expect(t.index).toBe(i);
      expect(t.outbound.channel).toBe(c.channel);
      expect(t.degraded_parts.length).toBeGreaterThan(0);
      if (t.inbound) {
        expect(t.inbound.channel).toBe(c.channel);
        expect(t.inbound.contactId.startsWith(`${c.channel}:`)).toBe(true);
        expect(t.outbound.replyTo).toBe(t.inbound.id);
        expect(t.outbound.idempotencyKey).toBe(`reply:${c.channel}:${t.inbound.id}`);
      }
      if (t.trace_id) expect(data.traces.some((tr) => tr.id === t.trace_id), t.trace_id).toBe(true);
    });
  }
  for (const t of data.traces) expect(contractErrors("trace", t), t.id).toEqual([]);
  expect(data.paid.map((p) => p.provider)).toEqual(["Claude", "Gemini"]);
}

describe("fixtures/bot-gateway (formato fixture)", () => {
  const fx = reader(FIXTURES);

  it("detecta el formato y lo deja igual salvo los campos de presentación", async () => {
    const item = fx.manifest.items.find((i) => i.kind === "conversation")!;
    const raw = (await fx.json(item.path)) as ChannelConversation;
    expect(detectConversationFormat(raw)).toBe("fixture");
    const c = normalizeConversation(raw)!;
    expect(c.turns).toEqual(raw.turns);
    expect(c.format).toBe("fixture");
    expect(c.handle).toBe("Altura");
    expect(c.trace_scope).toBe("turn");
  });

  it("carga desde el manifiesto: 5 canales sin sim, trazas por turno y widget clásico", async () => {
    const data = await fx.load();
    checkCommon(data);
    expect(data.conversations.map((c) => c.channel)).toEqual(["whatsapp", "telegram", "slack", "discord", "web"]);
    expect(data.conversations[0].turns.some((t) => t.trigger_option)).toBe(true);
    expect(data.widget?.info.tag).toBe("bot-gateway-chat");
    expect(data.widget?.info.module).toBe(false);
    expect(data.widget?.info.modes).toEqual([]);
    expect(data.widget?.info.attributes).toEqual(expect.arrayContaining(["heading", "accent", "theme"]));
    expect(data.widget?.replayPath).toBeNull();
    expect(data.honesty).toEqual({ repoStatus: null, honesty: null });
    expect(data.paid.every((p) => p.pending)).toBe(true);
  });
});

describe.runIf(existsSync(path.join(PUBLIC, "manifest.json")))("public/demos/bot-gateway (cualquier formato)", () => {
  it("carga desde el manifiesto con la misma forma normalizada", async () => {
    checkCommon(await reader(PUBLIC).load());
  });
});

describe.runIf(publicIsExport)("public/demos/bot-gateway (export real)", () => {
  const ex = reader(PUBLIC);

  it("el manifiesto declara canal en cada conversación y no hay que adivinarlo por el nombre", () => {
    const refs = conversationRefs(ex.manifest);
    expect(refs.map((r) => r.channel)).toEqual(["whatsapp", "telegram", "slack", "discord", "web", "sim"]);
    for (const r of refs) expect((r.item as unknown as { channel: string }).channel).toBe(r.channel);
  });

  it("normaliza 6 canales (con sim) de turnos user/assistant a turnos de la UI", async () => {
    const data = await ex.load();
    checkCommon(data);
    expect(data.conversations.map((c) => c.channel)).toEqual(["whatsapp", "telegram", "slack", "discord", "web", "sim"]);
    for (const c of data.conversations) {
      expect(c.format).toBe("export");
      expect(c.trace_scope).toBe("conversation");
      expect(c.source).toBe("synthetic");
      expect(c.mode_after).toBe("human");
      expect(c.turns).toHaveLength(4);
      expect(c.turns.map((t) => t.inbound?.parts[0])).toEqual([
        { type: "text", text: "hola" },
        { type: "text", text: "me llamo Ana" },
        { type: "text", text: "¿cómo me llamo?" },
        { type: "text", text: "quiero hablar con una persona" },
      ]);
      const [first, , third, last] = c.turns;
      expect(first.author).toBe("agent");
      expect(first.generated_by).toBe("fake:fake");
      expect(first.trace_id).toBe(c.id);
      expect(third.outbound.parts).toEqual([{ type: "text", text: "Te llamas Ana." }]);
      expect(last.handoff).toBe(true);
      expect(last.author).toBe("system");
      expect(last.trace_id).toBeNull();
      expect(first.webhook?.response.status).toBe(200);
      expect(signatureOf(first.webhook?.headers)?.value).toBe("[firma válida, redactada]");
      expect(first.payloads.length).toBeGreaterThan(0);
    }
  });

  it("firmas y llamadas salientes por canal", async () => {
    const data = await ex.load();
    const by = Object.fromEntries(data.conversations.map((c) => [c.channel, c]));
    const sig = (ch: string) => signatureOf(by[ch].turns[0].webhook?.headers)?.short;
    expect(sig("sim")).toBe("HMAC v1");
    expect(sig("whatsapp")).toBe("HMAC-SHA256");
    expect(sig("slack")).toBe("Slack v0");
    expect(sig("discord")).toBe("Ed25519");
    expect(sig("telegram")).toBe("secret token");
    expect(sig("web")).toBe("sesión firmada");

    const wa = by.whatsapp.turns[0].payloads[0];
    expect(wa.method).toBe("POST");
    expect(wa.url).toMatch(/^https:\/\/graph\.facebook\.com\//);
    expect(by.discord.turns[0].payloads[0].method).toBe("PATCH");
    expect(by.sim.turns[0].payloads[0]).toEqual({
      method: "SimChannel.send (memoria)",
      body: { parts: [{ type: "text", text: "(turno 1) Recibí: hola" }] },
    });
    expect(by.web.turns[0].payloads[0].method).toBe("SSE event: reply");
    expect(by.web.turns[0].payloads[0].body.id).toMatch(/^reply:web:/);
  });

  it("trazas: costo equivalente al contrato, proveedor del paso llm y source visible", async () => {
    const data = await ex.load();
    expect(data.traces).toHaveLength(6);
    for (const t of data.traces) {
      expect(t.source).toBe("synthetic");
      expect(t.provider).toBe("fake");
      expect(typeof t.metrics.cost_usd_equivalent_haiku).toBe("number");
      expect(t.metrics.price_source).toMatch(/pricing/);
    }
  });

  it("honestidad del manifiesto y proveedores pagados pendientes", async () => {
    const data = await ex.load();
    expect(data.honesty.repoStatus).toMatch(/pendiente/);
    expect(data.honesty.honesty).toMatch(/Claude y Gemini: pendiente de corrida real/);
    expect(data.paid).toEqual([
      { provider: "Claude", pending: true },
      { provider: "Gemini", pending: true },
    ]);
  });

  it("widget real: módulo ES, mismo tag, modos y replay de la conversación web", async () => {
    const data = await ex.load();
    const w = data.widget!;
    expect(w.info.tag).toBe("bot-gateway-chat");
    expect(w.info.module).toBe(true);
    expect(w.info.modes).toEqual(["mock", "replay", "live"]);
    expect(w.info.attributes).toEqual(expect.arrayContaining(["mode", "src", "endpoint", "heading"]));
    expect(w.info.cssVars).toContain("--bgc-accent");
    expect(w.replayPath).toBe("conversations/web-demo-ana.json");
  });
});

describe("piezas puras", () => {
  it("el índice usa channel y path del manifiesto, no nombres de archivo", async () => {
    const conv = {
      id: "x",
      channel: "telegram",
      title: "t",
      source: "ollama:qwen3:8b",
      capabilities: { maxButtons: 8, image: true, audio: false, location: true, maxTextLength: 4096 },
      turns: [
        { role: "user", text: "hola", normalized: { id: "1", channel: "telegram", contact_id: "telegram:1", conversation_id: "telegram:1", received_at: "2026-12-04T00:00:00.000Z", parts: [{ type: "text", text: "hola" }] } },
        { role: "assistant", text: "Hola", generated_by: "ollama:qwen3:8b", parts: [{ type: "text", text: "Hola" }], degraded_parts: [{ type: "text", text: "Hola" }], outbound: [] },
      ],
    };
    const manifest = {
      project: "bot-gateway",
      version: "1",
      generated_at: "",
      repo_url: null,
      items: [
        { id: "a", title: "a", kind: "conversation", channel: "telegram", path: "datos/cualquier-nombre.json", source: "ollama:qwen3:8b" },
        { id: "b", title: "b", kind: "trace", path: "t.json", source: "x" },
      ],
    } as unknown as Manifest;
    const data = await loadBotGatewayData(manifest, async (rel) => (rel === "datos/cualquier-nombre.json" ? conv : null), async () => null);
    expect(data.conversations.map((c) => c.channel)).toEqual(["telegram"]);
    expect(data.conversations[0].turns[0].generated_by).toBe("ollama:qwen3:8b");
    expect(data.sources).toEqual(["ollama:qwen3:8b"]);
    expect(data.widget).toBeNull();
  });

  it("canal del item: campo channel o prefijo del archivo", () => {
    const base = { id: "", title: "", kind: "conversation", source: "" };
    expect(itemChannel({ ...base, path: "conversations/slack-soporte-tienda.json" })).toBe("slack");
    expect(itemChannel({ ...base, path: "conversations/otra.json", channel: "sim" } as never)).toBe("sim");
    expect(itemChannel({ ...base, path: "conversations/otra.json" })).toBeNull();
  });

  it("formato desconocido no rompe: se descarta", () => {
    expect(detectConversationFormat({ turns: [{ foo: 1 }] })).toBe("unknown");
    expect(detectConversationFormat(null)).toBe("unknown");
    expect(normalizeConversation({ nada: true })).toBeNull();
  });

  it("alinea canales al menor número de turnos", () => {
    const mk = (n: number) => ({ turns: Array.from({ length: n }, (_, i) => ({ index: i })) }) as unknown as ChannelConversation;
    expect(alignTurns([mk(4), mk(3)]).map((c) => c.turns.length)).toEqual([3, 3]);
  });

  it("detecta otro nombre de etiqueta y modo clásico", () => {
    const literal = detectWidget(`class X extends HTMLElement { connectedCallback(){ this.getAttribute("titulo"); } }\ncustomElements.define("gw-chat", X);`);
    expect(literal).toMatchObject({ tag: "gw-chat", module: false, attributes: ["titulo"], modes: [] });
    const viaConst = detectWidget(`export const TAG = "mi-chat";\nif (!customElements.get(TAG)) customElements.define(TAG, C);`);
    expect(viaConst.tag).toBe("mi-chat");
    expect(viaConst.module).toBe(true);
    expect(detectWidget("").tag).toBe("bot-gateway-chat");
  });

  it("generated_by nunca presenta el doble determinista como LLM", () => {
    expect(generatedByLabel("fake:fake")).toMatch(/no es un LLM/);
    expect(generatedByLabel("system:handoff")).toMatch(/sin LLM/);
    expect(generatedByLabel("ollama:qwen3:8b")).toBe("Ollama local · qwen3:8b");
    expect(generatedByLabel("anthropic:claude-haiku-5-5")).toMatch(/pendiente de corrida real/);
  });

  it("Claude o Gemini solo dejan de estar pendientes con una traza live:*", () => {
    const t = (source: string, provider?: string) => ({ source, provider }) as Trace;
    expect(paidProviderStatus([t("synthetic", "anthropic")])[0].pending).toBe(true);
    expect(paidProviderStatus([t("live:anthropic:claude-haiku-5-5", "anthropic")])[0].pending).toBe(false);
    expect(paidProviderStatus([t("live:anthropic:claude-haiku-5-5", "anthropic")])[1].pending).toBe(true);
  });

  it("normalizeTrace respeta los campos del contrato si ya vienen", () => {
    const tr = {
      id: "x", title: "", source: "synthetic", input: "", output: "", steps: [],
      metrics: { latency_ms: 1, cost_usd_equivalent_haiku: 0.5, price_source: "a", equivalent_if_claude_haiku_5_5_usd_estimated: 9 },
    } as unknown as Trace;
    const n = normalizeTrace(tr);
    expect(n.metrics.cost_usd_equivalent_haiku).toBe(0.5);
    expect(n.metrics.price_source).toBe("a");
    expect(n.provider).toBeUndefined();
  });
});
