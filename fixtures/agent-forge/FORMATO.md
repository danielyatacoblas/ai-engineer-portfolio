# Formato de la exportación de Agent Forge

Qué debe escribir `demo export` del proyecto real en `proyectos/portafolio-agent-forge/demo/export/`
para que la plataforma lo muestre igual que estos fixtures. Contrato común:
`entregables/portafolio-ai-2026-12-03/CONTRATO-DEMO.md`. Tipos: `portafolio-hub/src/lib/contract.ts`.

```
demo/export/
  manifest.json
  schema.json            # JSON Schema de agent.yaml
  agents/<id>.yaml       # ejemplos de agent.yaml
  traces/<id>.json       # trazas de corrida
```

JSON en UTF-8, claves en snake_case. Los ids son únicos dentro del manifiesto (una traza y un
ejemplo no comparten id).

## manifest.json

```json
{
  "project": "agent-forge",
  "version": "0.1.0",
  "generated_at": "2026-12-03T00:00:00Z",
  "repo_url": "https://github.com/danielyatacoblas/agent-forge",
  "items": [
    { "id": "soporte-ollama-mcp", "title": "…", "kind": "trace",      "path": "traces/soporte-ollama-mcp.json", "source": "ollama:deepseek-r1:8b" },
    { "id": "soporte-es",         "title": "…", "kind": "agent_yaml", "path": "agents/soporte-es.yaml",         "source": "synthetic" },
    { "id": "agent-schema",       "title": "…", "kind": "schema",     "path": "schema.json",                    "source": "synthetic" }
  ]
}
```

- `kind`: `trace` | `agent_yaml` | `schema`. Exactamente un item `schema`.
- El orden de los items es el orden en la UI. El primer `agent_yaml` se abre por defecto; el
  primer `trace` se muestra primero.
- `title` de un `agent_yaml` es el texto del botón del selector: corto (≤ 45 caracteres).
- `source` de una traza: `ollama:<modelo>` (salida real local), `synthetic` (a mano o adaptador
  `fake`) o `live:<proveedor>:<modelo>` (solo con OK de gasto). Para `agent_yaml` y `schema`,
  `synthetic`.

## schema.json

Copia literal de `schemas/agent.schema.json` (draft 2020-12, lo genera pydantic). El navegador lo
compila con ajv (`ajv/dist/2020`, `allErrors: true`, `strict: false`). Si cambia la estructura,
la UI no requiere cambios; si cambian los mensajes, solo se traducen los keywords estándar
(`required`, `additionalProperties`, `enum`, `type`, `pattern`, `minimum`, `maximum`,
`exclusiveMinimum`, `minLength`, `const`, `oneOf`).

## agents/<id>.yaml

Un `agent.yaml` completo por archivo. Los comentarios al inicio se muestran tal cual en el editor.
Debe incluir al menos un ejemplo inválido a propósito (aquí `invalido.yaml`) que dispare errores de
schema y reglas semánticas.

Reglas semánticas que replica el navegador (espejo de `spec/capabilities.py` y `semantic_issues`):

| Regla | Ruta del error |
|---|---|
| `model.cache` con proveedor sin caché (`ollama`, `deepseek-vertex`) | `model.cache` |
| `tools` con proveedor sin tool calling (`deepseek-vertex`) | `tools` |
| `model.vertex: true` con proveedor distinto de `anthropic` | `model.vertex` |
| `guardrails.deny_patterns[i]` no compila como regex | `guardrails.deny_patterns[i]` |
| `guardrails.allow_hosts[i]` en hosts bloqueados (`api.deepseek.com`) | `guardrails.allow_hosts[i]` |
| `tools[i].mcp.url` con host bloqueado | `tools[i].mcp.url` |

Si cambian `CAPABILITIES` o `BLOCKED_HOSTS` en el proyecto real, actualizar
`portafolio-hub/src/lib/agent-forge/capabilities.ts`.

## traces/<id>.json

```json
{
  "id": "soporte-ollama-mcp",
  "title": "Soporte en español con tool MCP (Ollama, deepseek-r1:8b)",
  "source": "ollama:deepseek-r1:8b",
  "provider": "ollama",
  "model": "deepseek-r1:8b",
  "input": "Hola, ¿en qué estado está mi pedido 4521?",
  "steps": [
    { "type": "llm", "provider": "ollama", "model": "deepseek-r1:8b",
      "started_ms": 0, "duration_ms": 1840, "tokens_in": 612, "tokens_out": 148,
      "cost_usd_estimated": 0, "price_source": null,
      "content": "…", "data": { "stop_reason": "tool_use", "tool_calls": ["read_query"] } },
    { "type": "tool_call", "provider": "mcp", "model": null, "started_ms": 1840, "duration_ms": 4,
      "content": "read_query({…})",
      "data": { "id": "call_1", "server": "mcp-server-sqlite (stdio)", "arguments": {}, "approved": true } },
    { "type": "tool_result", "provider": "mcp", "model": null, "started_ms": 1844, "duration_ms": 38,
      "content": "[…]", "data": { "id": "call_1", "is_error": false } }
  ],
  "output": "…",
  "metrics": {
    "latency_ms": 4192, "ttft_ms": 420, "tokens_total": 1557, "cost_usd_estimated": 0,
    "cost_usd_equivalent_haiku": 0.0002533,
    "price_source": "https://platform.claude.com/docs/en/about-claude/pricing (consultado 2026-12-03)"
  }
}
```

Campos y reglas:

- `provider` y `model` a nivel traza: obligatorios aquí. El visor los usa para el rótulo
  "pendiente de corrida real" (Claude/Gemini sin `live:*`) y para el comando equivalente.
- `steps[].type`: `llm` | `tool_call` | `tool_result` | `message`. En `tool_call`/`tool_result`,
  `provider: "mcp"` y `data.id` enlaza la llamada con su resultado.
- `price_source`: **string** con URL y fecha de consulta (no objeto). `null` si el costo es 0.
- Ollama: `cost_usd_estimated: 0` en pasos y métricas. En `metrics` va además
  `cost_usd_equivalent_haiku` = `tokens_in × 0.10 / 1e6 + tokens_out × 0.50 / 1e6` (Claude Haiku
  5.5, $0.10 / $0.50 por MTok) y `metrics.price_source`. Se muestra rotulado como estimación.
- Corridas de Claude: `cost_usd_estimated` por paso y total, con `price_source`; sin
  `cost_usd_equivalent_haiku`.
- Corte por guardrail: un paso final `type: "message"` con
  `data: { "guardrail": "max_steps" | "max_usd_per_run" | …, "limit": <n>, "error": "<mensaje del runtime>" }`
  y `output: ""`. La UI detecta `data.guardrail` y muestra el aviso de corte.
- `metrics.latency_ms` = fin del último paso.

## Diferencias con el `TraceRecorder` actual del proyecto real (`obs/trace.py`)

Para que el export encaje sin tocar la plataforma, `demo export` debe:

1. Escribir `price_source` como string (`"<url> (consultado <fecha>)"`), no el objeto
   `{url, checked, verified}` de `Price.source_ref`.
2. Escribir `metrics.cost_usd_equivalent_haiku` y `metrics.price_source` en lugar de
   `metrics.equivalent_cost { … }`.
3. Agregar `provider` y `model` a nivel traza.
4. Al cortar por guardrail, agregar el paso `message` con `data.guardrail` (el campo `error` de
   nivel traza puede seguir, la plataforma lo ignora).
