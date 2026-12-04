// Tipos de la demo de Bot Gateway.
//
// Los tipos normalizados (Channel, Part, InboundMessage, OutboundMessage, Capabilities)
// son copia de portafolio-bot-gateway/packages/core/src/{message,capabilities}.ts.
// Se serializan tal cual (camelCase), igual que en el core. El envoltorio de la demo
// (ChannelConversation, ConversationTurn, ChannelPayload) usa snake_case como el contrato.
// Forma exacta de los fixtures: fixtures/bot-gateway/FORMATO.md. El export real del proyecto
// (packages/demo) trae otra forma; adapt.ts lo normaliza a estos tipos.

export const CHANNELS = ["whatsapp", "telegram", "discord", "slack", "web", "sim"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Canales que muestra la demo, en orden de pantalla. `sim` solo llega con el export real. */
export const DEMO_CHANNELS = ["whatsapp", "telegram", "slack", "discord", "web", "sim"] as const satisfies readonly Channel[];
export type DemoChannel = (typeof DEMO_CHANNELS)[number];

export const CHANNEL_LABEL: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  discord: "Discord",
  slack: "Slack",
  web: "Widget web",
  sim: "Simulador",
};

export type Part =
  | { type: "text"; text: string }
  | { type: "image"; url: string; mime: string; caption?: string }
  | { type: "audio"; url: string; mime: string; transcript?: string }
  | { type: "location"; lat: number; lng: number; label?: string }
  | { type: "buttons"; text: string; options: { id: string; label: string }[] }
  | { type: "button_reply"; id: string; label: string };

export type PartType = Part["type"];

export interface InboundMessage {
  id: string;
  channel: Channel;
  contactId: string;
  conversationId: string;
  receivedAt: string;
  parts: Part[];
  /** En el export real llega redactado como texto ("[contexto de respuesta]"). */
  replyContext?: Record<string, string> | string;
  raw?: unknown;
}

export interface OutboundMessage {
  channel: Channel;
  conversationId: string;
  replyTo?: string;
  replyContext?: Record<string, string>;
  parts: Part[];
  idempotencyKey: string;
}

/** Lo que un canal sabe mostrar. Cada adaptador declara las suyas. */
export interface Capabilities {
  /** Máximo de botones por mensaje. 0 = sin botones. */
  maxButtons: number;
  image: boolean;
  audio: boolean;
  location: boolean;
  /** Largo máximo de un texto; los textos más largos se parten. */
  maxTextLength: number;
}

/** Una llamada a la API del canal tal como la arma el adaptador. */
export interface ChannelPayload {
  /** Método o endpoint, p. ej. "sendMessage" o "POST /{phone_number_id}/messages". */
  method: string;
  /** URL de la llamada (solo en el export real; tokens ya redactados por el exportador). */
  url?: string;
  body: Record<string, unknown>;
}

/** Webhook entrante tal como lo grabó el exportador real (firma redactada). */
export interface WebhookRecord {
  headers: Record<string, string>;
  body: unknown;
  response: { status: number; body: unknown };
}

export type TurnAuthor = "agent" | "system" | "human";

export interface ConversationTurn {
  index: number;
  /** Opción de botón que lleva a este turno (id de `buttons.options`), o null si es texto libre. */
  trigger_option: string | null;
  /** Mensaje del usuario normalizado. null cuando responde una persona desde el panel. */
  inbound: InboundMessage | null;
  /** Respuesta normalizada, antes de degradar. Igual en todos los canales salvo ids y replyContext. */
  outbound: OutboundMessage;
  /** `degrade(outbound.parts, capabilities)`: lo que el canal recibe de verdad. */
  degraded_parts: Part[];
  /** Llamadas a la API del canal para `degraded_parts`. */
  payloads: ChannelPayload[];
  author: TurnAuthor;
  /** true si este turno pasa la conversación a una persona. */
  handoff: boolean;
  /** Id de la traza del worker (traces/<id>.json), si el turno pasó por el LLM. */
  trace_id: string | null;
  /** Nota breve para la UI (por qué se degradó, qué regla actuó). */
  note?: string;
  /** Solo export real: request del webhook con cabeceras de firma redactadas. */
  webhook?: WebhookRecord;
  /** Solo export real: quién generó la respuesta, p. ej. "fake:fake", "ollama:qwen3" o "system:handoff". */
  generated_by?: string;
}

export interface ChannelConversation {
  /** Id de la conversación en el escenario, p. ej. "soporte-tienda". */
  id: string;
  scenario: string;
  channel: Channel;
  channel_label: string;
  title: string;
  source: string;
  /** Nombre del negocio ficticio y del agente, para la UI. */
  business: string;
  agent_name: string;
  capabilities: Capabilities;
  turns: ConversationTurn[];
  /** De dónde salió: fixture escrito a mano o export real del proyecto. */
  format?: "fixture" | "export";
  /** Nota general del export (cómo se grabaron los payloads). */
  note?: string;
  /** Modo de la conversación al terminar ("bot" | "human"), si el export lo trae. */
  mode_after?: string | null;
  /** Nombre corto del bot para menciones (@Altura en Slack). Sin valor, no se pinta mención. */
  handle?: string;
  /** La traza cubre un turno (fixtures) o la conversación completa (export real). */
  trace_scope?: "turn" | "conversation";
}
