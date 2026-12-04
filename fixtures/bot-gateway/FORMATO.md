# Formato de la exportación de bot-gateway

Lo que `demo export` de `portafolio-bot-gateway` debe escribir en `demo/export/` para que la plataforma lo muestre sin cambios. Estos fixtures (`source: "synthetic"`) siguen esta forma exacta. Contrato común: `entregables/portafolio-ai-2026-12-03/CONTRATO-DEMO.md`.

Regla de claves: el envoltorio de la demo va en snake_case (como el contrato). Los objetos del core (`InboundMessage`, `OutboundMessage`, `Part`, `Capabilities`) se serializan **tal cual** salen de `packages/core` (camelCase). No se renombran.

```
demo/export/
  manifest.json
  conversations/<canal>-<id>.json     un archivo por canal y escenario
  traces/<id>.json                    turnos del worker que pasaron por el LLM
  widget/widget.js                    build del web component <bot-gateway-chat>
```

## manifest.json

Contrato común. `kind` usados por esta demo:

| kind | path | uso |
|---|---|---|
| `conversation` | `conversations/<canal>-<id>.json` | un canal simulado en la vista lado a lado |
| `trace` | `traces/<id>.json` | métricas del turno y visor de trazas |
| `widget` | `widget/widget.js` | script que se embebe (uno solo) |

```json
{
  "project": "bot-gateway",
  "version": "0.1.0",
  "generated_at": "2026-12-03T00:00:00Z",
  "repo_url": "https://github.com/danielyatacoblas/bot-gateway",
  "items": [
    { "id": "whatsapp-soporte-tienda", "title": "WhatsApp · …", "kind": "conversation", "path": "conversations/whatsapp-soporte-tienda.json", "source": "synthetic" },
    { "id": "turno-consulta", "title": "Turno 1 · …", "kind": "trace", "path": "traces/turno-consulta.json", "source": "synthetic" },
    { "id": "widget", "title": "Web component …", "kind": "widget", "path": "widget/widget.js", "source": "synthetic" }
  ]
}
```

`source` de cada item: `"synthetic"` (hecho a mano), `"ollama:<modelo>"` (corrida local real) o `"live:<proveedor>:<modelo>"` (solo con OK de gasto).

## conversations/<canal>-<id>.json

`<canal>`: `whatsapp | telegram | slack | discord | web`. `<id>`: id del escenario (el mismo en todos los canales). Todas las conversaciones de un escenario deben tener los mismos turnos, el mismo `trigger_option` por turno y la misma `outbound.parts`: solo cambian ids, `replyContext`, `degraded_parts` y `payloads`.

```ts
interface ChannelConversation {
  id: string;                 // "soporte-tienda"
  scenario: string;           // igual que id
  channel: Channel;           // "whatsapp" | "telegram" | "slack" | "discord" | "web"
  channel_label: string;      // "WhatsApp", "Widget web", …
  title: string;
  source: string;             // ver manifest
  business: string;           // negocio (ficticio) del escenario
  agent_name: string;
  capabilities: Capabilities; // las del adaptador: WHATSAPP_CAPABILITIES, etc. (core/capabilities.ts)
  turns: ConversationTurn[];
}

interface ConversationTurn {
  index: number;                    // 0..n-1, en orden
  trigger_option: string | null;    // id de buttons.options que lleva a este turno; null = texto libre
  inbound: InboundMessage | null;   // tal cual lo produce el adaptador; null si responde una persona
  outbound: OutboundMessage;        // TurnReply.message del gateway, ANTES de degradar
  degraded_parts: Part[];           // degrade(outbound.parts, capabilities)
  payloads: { method: string; body: object }[]; // lo que el adaptador manda a la API del canal
  author: "agent" | "system" | "human"; // system = regla del gateway (handoff); human = replyAsHuman
  handoff: boolean;                 // true si este turno pasa la conversación a modo humano
  trace_id: string | null;          // id en traces/ si el turno pasó por el LLM
  note?: string;                    // una frase para la UI
}
```

Reglas que valida `src/lib/bot-gateway/fixtures.test.ts`:

- `inbound.channel` y `outbound.channel` = canal del archivo; `contactId` y `conversationId` empiezan con `<canal>:`.
- `outbound.replyTo` = `inbound.id`; `outbound.idempotencyKey` = `reply:<canal>:<inbound.id>` (lo que arma `Gateway.toReply`). Turnos de persona: `inbound: null` y `idempotencyKey` que empieza con `human:`.
- `degraded_parts` = `degrade(outbound.parts, capabilities)` del core.
- `payloads` = salida del adaptador para `degraded_parts`:
  - WhatsApp: una llamada por parte, `method: "POST /{phone_number_id}/messages"`, `body` = `{ messaging_product: "whatsapp", to, ...partToBody(p) }`.
  - Telegram: `method` = nombre del método (`sendMessage`, `sendPhoto`, `sendLocation`), `body` = parámetros.
  - Slack: `method: "chat.postMessage"`, `body` = `SlackPost` de `buildPosts`.
  - Discord: `method: "PATCH /webhooks/{application_id}/{interaction_token}/messages/@original"` para la primera respuesta a un comando, si no `POST /webhooks/{application_id}/{interaction_token}`; `body` = `toDiscordMessages`.
  - Web: `method: "SSE event: reply"`, `body` = `WebEvent` (`{ id, parts }`).
- `inbound.raw` no lleva el payload original (puede tener datos personales): solo `{ "resumen": "...", "nota": "..." }`. Tokens en `replyContext` van redactados (`"<token-de-interaccion-redactado>"`).
- Nada de datos personales reales: teléfonos, ids y nombres son ficticios.

## traces/<id>.json

Contrato común (`Trace`). Un archivo por turno del worker que llamó al LLM. Pasos esperados: `message` (toma de la cola inbox) → `retrieval` (sesión y memoria) → `llm` (→ `tool_call` → `tool_result` → `llm`) → `message` (outbox). `provider: "ollama"`, `cost_usd_estimated: 0` y `metrics.cost_usd_equivalent_haiku` con `price_source` (URL y fecha). Los turnos de handoff y de persona no tienen traza.

## widget/widget.js

Script único, sin dependencias ni imports, que define `<bot-gateway-chat>` (con `customElements.get` antes de `define`, para poder cargarse dos veces). Shadow DOM. Atributos: `heading`, `accent`, `theme` (`auto | light | dark`; `auto` sigue `data-theme` del `<html>` y si no `prefers-color-scheme`), `placeholder`, `greeting`. Alto con la variable CSS `--bgc-height`. En la demo no hace red: responde con respuestas grabadas del escenario (partes ya degradadas para el canal web) y lo rotula ("demo con respuestas grabadas"). El build real de `packages/channel-web` puede añadir un atributo de endpoint, pero sin él debe comportarse igual que este.
