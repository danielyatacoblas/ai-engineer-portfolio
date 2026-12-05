// Adaptador de formatos de la demo de Bot Gateway.
//
// Hay dos formas de datos en public/demos/bot-gateway/:
// - "fixture": escrita a mano en fixtures/bot-gateway/ (FORMATO.md). Un turno = entrada + respuesta,
//   con `index`, `trigger_option`, `inbound`, `outbound`, `degraded_parts`, `payloads`, `author`...
// - "export": la que genera el proyecto real (portafolio-bot-gateway/packages/demo). Turnos alternos
//   `role: "user"` (con `webhook` firmado y `normalized` en snake_case) y `role: "assistant"`
//   (con `generated_by`, `parts`, `degraded_parts` y las llamadas `outbound` grabadas con un fetch falso).
//   Las trazas cubren la conversación completa y traen el costo equivalente con otros nombres.
//
// Todo aquí es puro: detecta la forma y normaliza a los tipos de la UI (types.ts). No inventa datos:
// lo que el export no trae queda vacío o con un rótulo genérico.

import { isPaidProvider, sourceKind, type Manifest, type ManifestItem, type Trace, type TraceMetrics } from "@/lib/contract";
import {
  CHANNEL_LABEL,
  CHANNELS,
  DEMO_CHANNELS,
  type Capabilities,
  type Channel,
  type ChannelConversation,
  type ChannelPayload,
  type ConversationTurn,
  type DemoChannel,
  type InboundMessage,
  type OutboundMessage,
  type Part,
  type TurnAuthor,
  type WebhookRecord,
} from "./types";

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

export type ConversationFormat = "fixture" | "export" | "unknown";

export function isChannel(v: unknown): v is Channel {
  return typeof v === "string" && (CHANNELS as readonly string[]).includes(v);
}

// ---------- Manifiesto ----------

/** Campos extra que el export real añade al manifiesto del contrato. */
export interface ManifestHonesty {
  repoStatus: string | null;
  honesty: string | null;
}

export function manifestHonesty(manifest: Manifest): ManifestHonesty {
  const m = manifest as Manifest & Obj;
  return { repoStatus: str(m.repo_status) ?? null, honesty: str(m.honesty) ?? null };
}

/**
 * Canal de un item del manifiesto: campo `channel` (export real) o, si falta,
 * el prefijo del archivo `conversations/<canal>-<id>.json` (fixtures).
 */
export function itemChannel(item: ManifestItem): Channel | null {
  const declared = (item as ManifestItem & Obj).channel;
  if (isChannel(declared)) return declared;
  const file = item.path.split("/").pop() ?? "";
  const prefix = file.split("-")[0];
  return isChannel(prefix) ? prefix : null;
}

export interface ConversationRef {
  item: ManifestItem;
  channel: DemoChannel;
}

/** Items `kind: "conversation"` con canal conocido, en el orden de pantalla y sin canales repetidos. */
export function conversationRefs(manifest: Manifest): ConversationRef[] {
  const seen = new Set<Channel>();
  const out: ConversationRef[] = [];
  for (const item of manifest.items) {
    if (item.kind !== "conversation") continue;
    const channel = itemChannel(item);
    if (!channel || seen.has(channel) || !(DEMO_CHANNELS as readonly string[]).includes(channel)) continue;
    seen.add(channel);
    out.push({ item, channel: channel as DemoChannel });
  }
  const order = (c: DemoChannel) => DEMO_CHANNELS.indexOf(c);
  return out.sort((a, b) => order(a.channel) - order(b.channel));
}

// ---------- Conversaciones ----------

export function detectConversationFormat(raw: unknown): ConversationFormat {
  if (!isObj(raw) || !Array.isArray(raw.turns)) return "unknown";
  const first = raw.turns[0];
  if (!isObj(first)) return raw.turns.length === 0 && isChannel(raw.channel) ? "export" : "unknown";
  if ("role" in first) return "export";
  if ("outbound" in first && "degraded_parts" in first) return "fixture";
  return "unknown";
}

/** Normaliza una conversación de cualquiera de los dos formatos. null si no se reconoce. */
export function normalizeConversation(raw: unknown, fallbackChannel?: Channel): ChannelConversation | null {
  switch (detectConversationFormat(raw)) {
    case "fixture":
      return fromFixture(raw as ChannelConversation);
    case "export":
      return fromExport(raw as Obj, fallbackChannel);
    default:
      return null;
  }
}

function fromFixture(c: ChannelConversation): ChannelConversation {
  return {
    ...c,
    format: "fixture",
    // El fixture menciona al bot por el último nombre del negocio ("Tostaduría Altura" → @Altura).
    handle: c.handle ?? c.business.split(" ").at(-1),
    trace_scope: c.trace_scope ?? "turn",
  };
}

const DEFAULT_CAPS: Capabilities = { maxButtons: 0, image: false, audio: false, location: false, maxTextLength: 4096 };

function capabilitiesOf(v: unknown): Capabilities {
  if (!isObj(v)) return DEFAULT_CAPS;
  return {
    maxButtons: typeof v.maxButtons === "number" ? v.maxButtons : 0,
    image: v.image === true,
    audio: v.audio === true,
    location: v.location === true,
    maxTextLength: typeof v.maxTextLength === "number" ? v.maxTextLength : 4096,
  };
}

function partsOf(v: unknown): Part[] {
  return Array.isArray(v) ? (v.filter((p) => isObj(p) && typeof p.type === "string") as Part[]) : [];
}

function textParts(text: string | undefined): Part[] {
  return text ? [{ type: "text", text }] : [];
}

function webhookOf(v: unknown): WebhookRecord | undefined {
  if (!isObj(v)) return undefined;
  const headers: Record<string, string> = {};
  if (isObj(v.headers)) for (const [k, h] of Object.entries(v.headers)) if (typeof h === "string") headers[k] = h;
  const res = isObj(v.response) ? v.response : {};
  return {
    headers,
    body: v.body ?? null,
    response: { status: typeof res.status === "number" ? res.status : 0, body: res.body ?? null },
  };
}

/** `normalized` del export (snake_case) → InboundMessage del core (camelCase). */
function inboundOf(n: unknown, channel: Channel, userText: string | undefined, index: number): InboundMessage {
  const o = isObj(n) ? n : {};
  const parts = partsOf(o.parts);
  const replyContext = o.reply_context;
  return {
    id: str(o.id) ?? `${channel}-${index + 1}`,
    channel: isChannel(o.channel) ? o.channel : channel,
    contactId: str(o.contact_id) ?? "",
    conversationId: str(o.conversation_id) ?? "",
    receivedAt: str(o.received_at) ?? "",
    parts: parts.length > 0 ? parts : textParts(userText),
    ...(typeof replyContext === "string" || isObj(replyContext)
      ? { replyContext: replyContext as InboundMessage["replyContext"] }
      : {}),
  };
}

/** Llamadas `outbound` grabadas → ChannelPayload. HTTP: {method,url,body}; en memoria/SSE: {channel_call,...}. */
export function payloadsOf(v: unknown): ChannelPayload[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).map((call) => {
    const channelCall = str(call.channel_call);
    if (channelCall) {
      const rest: Obj = { ...call };
      delete rest.channel_call;
      return { method: channelCall, body: rest };
    }
    const body = isObj(call.body) ? call.body : { valor: call.body ?? null };
    return { method: str(call.method) ?? "POST", ...(str(call.url) ? { url: str(call.url) } : {}), body };
  });
}

function authorOf(generatedBy: string | undefined): TurnAuthor {
  if (generatedBy?.startsWith("system:")) return "system";
  if (generatedBy?.startsWith("human:")) return "human";
  return "agent";
}

/** Rótulo honesto de `generated_by`: nunca presenta un doble determinista como LLM. */
export function generatedByLabel(generatedBy: string | undefined): string {
  if (!generatedBy) return "origen no indicado";
  const [kind, ...rest] = generatedBy.split(":");
  const model = rest.join(":");
  if (kind === "fake") return "doble determinista FakeLlm (no es un LLM)";
  if (kind === "system") return model === "handoff" ? "regla de handoff, sin LLM" : `regla del sistema (${model}), sin LLM`;
  if (kind === "human") return "persona desde el panel, sin LLM";
  if (kind === "ollama") return `Ollama local · ${model}`;
  if (isPaidProvider(kind)) return `${generatedBy} · pendiente de corrida real`;
  return generatedBy;
}

function fromExport(c: Obj, fallbackChannel?: Channel): ChannelConversation | null {
  const channel = isChannel(c.channel) ? c.channel : fallbackChannel;
  if (!channel) return null;
  const id = str(c.id) ?? `${channel}-export`;
  const rawTurns = (c.turns as unknown[]).filter(isObj);
  const turns: ConversationTurn[] = [];

  for (let i = 0; i < rawTurns.length; i++) {
    const t = rawTurns[i];
    if (t.role !== "user" && t.role !== "assistant") continue;
    const user = t.role === "user" ? t : null;
    const reply = user ? (rawTurns[i + 1]?.role === "assistant" ? rawTurns[i + 1] : null) : t;
    if (user && reply) i++;

    const index = turns.length;
    const inbound = user ? inboundOf(user.normalized, channel, str(user.text), index) : null;
    const generatedBy = reply ? str(reply.generated_by) : undefined;
    const parts = reply ? partsOf(reply.parts) : [];
    const outParts = parts.length > 0 ? parts : textParts(reply ? str(reply.text) : undefined);
    const degraded = reply ? partsOf(reply.degraded_parts) : [];
    const author = reply ? authorOf(generatedBy) : "system";
    // Mismas reglas que el core: replyTo = id del entrante e idempotencyKey = reply:<canal>:<id>.
    const outbound: OutboundMessage = {
      channel,
      conversationId: inbound?.conversationId ?? "",
      ...(inbound ? { replyTo: inbound.id } : {}),
      parts: outParts,
      idempotencyKey: inbound ? `reply:${channel}:${inbound.id}` : `${author}:${channel}:${index + 1}`,
    };
    const handoff = generatedBy === "system:handoff";
    const note = !reply
      ? "El export no grabó respuesta para este mensaje."
      : handoff
        ? "Regla de handoff antes del LLM: sin llamada al modelo. La conversación pasa a modo humano."
        : `Respuesta: ${generatedByLabel(generatedBy)}.`;
    turns.push({
      index,
      trigger_option: null,
      inbound,
      outbound,
      degraded_parts: degraded.length > 0 ? degraded : outParts,
      payloads: reply ? payloadsOf(reply.outbound) : [],
      author,
      handoff,
      // La traza del export cubre toda la conversación y comparte id con ella; solo la enlazan los turnos con LLM.
      trace_id: reply && author === "agent" ? id : null,
      note,
      ...(user ? { webhook: webhookOf(user.webhook) } : {}),
      ...(generatedBy ? { generated_by: generatedBy } : {}),
    });
  }

  return {
    id,
    scenario: id.startsWith(`${channel}-`) ? id.slice(channel.length + 1) : id,
    channel,
    channel_label: CHANNEL_LABEL[channel],
    title: str(c.title) ?? CHANNEL_LABEL[channel],
    source: str(c.source) ?? "desconocido",
    business: "Guion de prueba",
    agent_name: "Bot",
    capabilities: capabilitiesOf(c.capabilities),
    turns,
    format: "export",
    ...(str(c.note) ? { note: str(c.note) } : {}),
    mode_after: str(c.mode_after) ?? null,
    trace_scope: "conversation",
  };
}

/**
 * Alinea las conversaciones al mismo número de turnos (la demo avanza todas a la vez).
 * Si un canal grabó menos turnos, se recortan todos al menor: mejor que mostrar huecos.
 */
export function alignTurns(conversations: ChannelConversation[]): ChannelConversation[] {
  if (conversations.length === 0) return conversations;
  const min = Math.min(...conversations.map((c) => c.turns.length));
  return conversations.map((c) => (c.turns.length === min ? c : { ...c, turns: c.turns.slice(0, min) }));
}

// ---------- Firmas de webhook ----------

/** Cabeceras de firma conocidas → esquema legible. Orden: la primera que aparezca gana. */
const SIGNATURES: { header: string; short: string; scheme: string }[] = [
  { header: "x-sim-signature", short: "HMAC v1", scheme: "HMAC v1 del canal propio (x-sim-signature + x-sim-timestamp)" },
  { header: "x-hub-signature-256", short: "HMAC-SHA256", scheme: "HMAC-SHA256 de Meta (X-Hub-Signature-256)" },
  { header: "x-slack-signature", short: "Slack v0", scheme: "firma v0 de Slack, HMAC-SHA256 con timestamp" },
  { header: "x-signature-ed25519", short: "Ed25519", scheme: "Ed25519 de Discord (firma + timestamp)" },
  { header: "x-telegram-bot-api-secret-token", short: "secret token", scheme: "secret token del webhook de Telegram" },
  { header: "x-session-token", short: "sesión firmada", scheme: "token de sesión firmado del widget" },
];

export interface SignatureInfo {
  header: string;
  /** Nombre corto para chips. */
  short: string;
  scheme: string;
  /** Valor tal como viene en el export (redactado). */
  value: string;
}

export function signatureOf(headers: Record<string, string> | undefined): SignatureInfo | null {
  if (!headers) return null;
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  for (const s of SIGNATURES) if (s.header in lower) return { ...s, value: lower[s.header] };
  return null;
}

/** Firma del canal a partir del primer webhook grabado de la conversación. */
export function conversationSignature(conv: ChannelConversation): SignatureInfo | null {
  const t = conv.turns.find((x) => x.webhook);
  return signatureOf(t?.webhook?.headers);
}

// ---------- Trazas ----------

/**
 * Normaliza una traza al contrato. El export real trae el costo equivalente como
 * `equivalent_if_claude_haiku_5_5_usd_estimated` y la fuente como `equivalent_price_source`;
 * aquí pasan a `cost_usd_equivalent_haiku` y `price_source`. Si la traza no declara
 * `provider`, se toma de sus pasos `llm` cuando todos coinciden.
 */
export function normalizeTrace(raw: Trace): Trace {
  const m = (raw.metrics ?? {}) as TraceMetrics & Obj;
  const metrics: TraceMetrics = { ...m, latency_ms: typeof m.latency_ms === "number" ? m.latency_ms : 0 };
  const eq = m.equivalent_if_claude_haiku_5_5_usd_estimated;
  if (metrics.cost_usd_equivalent_haiku == null && typeof eq === "number") metrics.cost_usd_equivalent_haiku = eq;
  const eqSource = str(m.equivalent_price_source);
  if (metrics.price_source == null && eqSource) metrics.price_source = eqSource;

  const providers = [...new Set((raw.steps ?? []).filter((s) => s.type === "llm" && s.provider).map((s) => s.provider as string))];
  const models = [...new Set((raw.steps ?? []).filter((s) => s.type === "llm" && s.model).map((s) => s.model as string))];
  return {
    ...raw,
    metrics,
    ...(raw.provider == null && providers.length === 1 ? { provider: providers[0] } : {}),
    ...(raw.model == null && models.length === 1 ? { model: models[0] } : {}),
  };
}

// ---------- Proveedores pagados ----------

export interface PaidProviderStatus {
  provider: "Claude" | "Gemini";
  /** true mientras no haya una traza live:* de ese proveedor. */
  pending: boolean;
}

/** Claude y Gemini solo cuentan como corridos si hay trazas `live:*` suyas. */
export function paidProviderStatus(traces: Trace[]): PaidProviderStatus[] {
  const live = (match: RegExp) =>
    traces.some((t) => sourceKind(t.source) === "live" && match.test(`${t.provider ?? ""} ${t.source}`.toLowerCase()));
  return [
    { provider: "Claude", pending: !live(/anthropic|claude/) },
    { provider: "Gemini", pending: !live(/gemini|google|vertex/) },
  ];
}

// ---------- Widget ----------

export type WidgetMode = "mock" | "replay" | "live";

export interface WidgetInfo {
  /** Nombre del custom element que define el archivo. */
  tag: string;
  /** true si es un módulo ES (export/import): se carga con <script type="module">. */
  module: boolean;
  /** Atributos que lee el componente (this.getAttribute / hasAttribute). */
  attributes: string[];
  /** Modos que soporta (atributo `mode`). Vacío si el widget no tiene modos. */
  modes: WidgetMode[];
  /** Variables CSS --bgc-* que acepta. */
  cssVars: string[];
}

const FALLBACK_TAG = "bot-gateway-chat";

/** Lee widget.js como texto y detecta qué custom element define y cómo se configura. */
export function detectWidget(js: string): WidgetInfo {
  const consts = new Map<string, string>();
  for (const m of js.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*["']([a-z][a-z0-9]*-[a-z0-9-]+)["']/g)) {
    consts.set(m[1], m[2]);
  }
  let tag: string | undefined;
  for (const m of js.matchAll(/customElements\.define\(\s*(?:["']([a-z][a-z0-9]*-[a-z0-9-]+)["']|([A-Za-z_$][\w$]*))/g)) {
    tag = m[1] ?? consts.get(m[2]);
    if (tag) break;
  }
  tag ??= /<([a-z][a-z0-9]*-[a-z0-9-]+)[\s>]/.exec(js)?.[1] ?? FALLBACK_TAG;

  const isModule = /^\s*(?:export|import)\s/m.test(js);
  const attributes = [
    ...new Set([...js.matchAll(/this\.(?:get|has)Attribute\(\s*["']([\w-]+)["']\s*\)/g)].map((m) => m[1])),
  ].filter((a) => !a.startsWith("data-"));
  const modes: WidgetMode[] = attributes.includes("mode")
    ? (["mock", "replay", "live"] as const).filter((mode) => new RegExp(`["']${mode}["']`).test(js))
    : [];
  const cssVars = [...new Set([...js.matchAll(/--bgc-[a-z][a-z-]*/g)].map((m) => m[0]))];
  return { tag, module: isModule, attributes, modes, cssVars };
}

/** ¿La conversación sirve como grabación del widget en modo replay? ({ source, turns: [{ role, text }] }) */
export function isWidgetRecording(raw: unknown): boolean {
  if (!isObj(raw) || !Array.isArray(raw.turns) || raw.turns.length === 0) return false;
  return raw.turns.every((t) => isObj(t) && (t.role === "user" || t.role === "assistant") && typeof t.text === "string");
}

// ---------- Carga completa ----------

export interface BotGatewayData {
  conversations: ChannelConversation[];
  traces: Trace[];
  /** `source` de cada conversación listada en el manifiesto. */
  sources: string[];
  honesty: ManifestHonesty;
  paid: PaidProviderStatus[];
  widget: {
    path: string;
    info: WidgetInfo;
    /** Ruta (relativa a la demo) de una conversación grabada que el widget puede reproducir. */
    replayPath: string | null;
  } | null;
}

type ReadJson = (rel: string) => Promise<unknown>;
type ReadText = (rel: string) => Promise<string | null>;

/**
 * Arma los datos de la demo desde el manifiesto: lee solo los items que lista
 * (conversaciones con su `channel` y `path`, trazas y widget), nunca nombres de archivo fijos.
 */
export async function loadBotGatewayData(manifest: Manifest, readJson: ReadJson, readText: ReadText): Promise<BotGatewayData> {
  const refs = conversationRefs(manifest);
  const traceItems = manifest.items.filter((i) => i.kind === "trace");
  const widgetItem = manifest.items.find((i) => i.kind === "widget") ?? null;

  const [rawConvs, rawTraces, widgetJs] = await Promise.all([
    Promise.all(refs.map((r) => readJson(r.item.path))),
    Promise.all(traceItems.map((i) => readJson(i.path))),
    widgetItem ? readText(widgetItem.path) : Promise.resolve(null),
  ]);

  const conversations = alignTurns(
    refs
      .map((r, i) => {
        const c = normalizeConversation(rawConvs[i], r.channel);
        // El manifiesto manda: si el archivo dice otro canal, se usa el del item.
        return c && c.channel !== r.channel ? { ...c, channel: r.channel, channel_label: CHANNEL_LABEL[r.channel] } : c;
      })
      .filter((c): c is ChannelConversation => c != null && c.turns.length > 0),
  );
  const traces = rawTraces.filter(isObj).map((t) => normalizeTrace(t as unknown as Trace));

  let widget: BotGatewayData["widget"] = null;
  if (widgetItem) {
    const info = detectWidget(widgetJs ?? "");
    let replayPath: string | null = null;
    if (info.modes.includes("replay")) {
      const webIndex = refs.findIndex((r) => r.channel === "web");
      const pick = webIndex !== -1 && isWidgetRecording(rawConvs[webIndex]) ? webIndex : rawConvs.findIndex(isWidgetRecording);
      replayPath = pick !== -1 ? refs[pick].item.path : null;
    }
    widget = { path: widgetItem.path, info, replayPath };
  }

  return {
    conversations,
    traces,
    sources: [...new Set(refs.flatMap((r) => (r.item.source ? [r.item.source] : [])))],
    honesty: manifestHonesty(manifest),
    paid: paidProviderStatus(traces),
    widget,
  };
}
