# Formato de exportación de agent-arena

Forma exacta de los archivos que `arena demo export` debe escribir en `demo/export/`.
La plataforma los lee tal cual (tipos en `portafolio-hub/src/lib/agent-arena/types.ts`).
JSON en UTF-8, claves en snake_case. Los fixtures de esta carpeta son `source: "synthetic"`.

```
manifest.json
traces/<tarea>.<modelo-con-guiones>.json   (p. ej. reservas-001.qwen3-8b.json)
runs/<tarea>.json
leaderboard.json
ace.json
judge_agreement.json
```

## Regla de honestidad (la aplica la UI, no solo el export)

- Un candidato o fila cuyo `provider` sea de pago (`anthropic`, `claude`, `google`, `gemini`, `vertex`) solo se
  muestra con números si su traza tiene `source` que empieza con `live:` (p. ej. `live:anthropic:claude-haiku-5-5`).
  Con cualquier otro source se muestra "pendiente de corrida real", aunque el JSON traiga puntajes.
- Para pasar a real basta con exportar la traza live y poner su ruta en `trace_path`. No hay que tocar la UI.
- Ollama cuesta 0: `metrics.cost_usd_estimated = 0` y se agrega `metrics.cost_usd_equivalent_haiku`
  con `metrics.price_source` (URL y fecha). Haiku 5.5 = 0,10 USD/MTok entrada y 0,50 USD/MTok salida.

## manifest.json

Contrato común (`CONTRATO-DEMO.md`). `kind` por archivo:

| kind | path |
|---|---|
| `trace` | `traces/*.json` |
| `run` | `runs/*.json` |
| `leaderboard` | `leaderboard.json` |
| `ace` | `ace.json` |
| `judge_agreement` | `judge_agreement.json` |

## traces/*.json

Contrato común, más `provider` y `model` a nivel traza. Mapeo desde `RunTrace`/`StepTrace` del proyecto:

- Cada `StepTrace` → un paso `llm` (`duration_ms = t_end - t_start`, `tokens_in`, `tokens_out`,
  `data.ttft_ms`, `data.finish_reason`, `data.tokens_reasoning`), seguido de un `tool_call` y un `tool_result`
  por cada entrada de `tool_calls` (`data.call_id`, `data.tool_name`, `data.tool_args`; en el resultado `data.is_error`).
- `final_text` → paso `message` y `output`.
- `metrics.latency_ms = latency_ms`, `metrics.ttft_ms = first_ttft_ms`, `metrics.tokens_total = in + out` (sin caché).

## runs/<tarea>.json

```jsonc
{
  "id": "reservas-001",
  "title": "Reserva con fallo temporal de tool",
  "suite": "agente",                       // agente | extraccion_json | rag_simple | instrucciones_es
  "split": "dev",                          // dev | test
  "env": "reservas",                       // entorno simulado o null
  "system": "…",
  "prompt": "…",
  "tools": [{ "name": "crear_reserva", "description": "…", "fault_calls": [1] }],
  "checks": [{ "id": "estado_reserva", "description": "…", "kind": "determinista" }],   // kind: determinista | juez
  "scoring": { "checks_weight": 0.7, "judge_weight": 0.3, "judge_rubric": "…" },        // judge_rubric puede ser null
  "judge_rule": "El juez nunca es del mismo proveedor que el candidato.",
  "candidates": [
    {
      "provider": "ollama", "model": "qwen3:8b", "source": "synthetic",
      "trace_path": "traces/reservas-001.qwen3-8b.json",
      "status": "ok",
      "score": 0.85,                       // 0..1
      "checks_passed": 4,
      "checks": [true, true, true, false, true],   // mismo orden que "checks"
      "judge": { "provider": "ollama", "model": "gemma3:12b", "source": "synthetic", "score": 4, "max": 5, "reason": "…" }   // o null
    },
    {
      "provider": "anthropic", "model": "claude-haiku-5-5", "source": null,
      "trace_path": null, "status": "pendiente",
      "pending_reason": "Requiere API de pago. Sin OK de gasto todavía: no hay traza ni puntaje.",
      "score": null, "checks_passed": null, "checks": null, "judge": null
    }
  ]
}
```

Puntaje: `checks_weight × (checks_passed / checks) + judge_weight × (judge.score − 1) / (max − 1)`.

## leaderboard.json

```jsonc
{
  "generated_at": "2026-12-03T12:00:00Z",
  "source": "synthetic",
  "dataset_version": "v0.1 (100 tareas, hash …)",
  "suites": [{ "id": "agente", "label": "Agente con tools simuladas", "n_tasks": 20, "verification": "…" }],
  "scoring": { "checks_weight": 0.7, "judge_weight": 0.3, "note": "…" },
  "judges": [{ "provider": "ollama", "model": "gemma3:12b", "source": "synthetic", "role": "…", "status": "usado" }],   // status: usado | pendiente
  "price_source": "https://… (consultado AAAA-MM-DD)",
  "rows": [   // una fila por modelo y suite
    {
      "provider": "ollama", "model": "qwen3:8b", "suite": "agente", "source": "synthetic", "status": "ok",
      "n": 20, "passed": 12, "pass_rate": 0.6, "score": 0.7,
      "cost_usd": 0, "cost_usd_equivalent_haiku": 0.00031, "latency_p50_ms": 7100
    }
    // filas pendientes: source null, status "pendiente" y todos los números en null
  ],
  "overall": [ /* misma forma, suite "global", una fila por modelo; latency_p50_ms sobre todas las tareas */ ]
}
```

## ace.json

```jsonc
{
  "generated_at": "…", "source": "synthetic",
  "method": {
    "paper": "Agentic Context Engineering (arXiv 2510.04618)",
    "reflector": { "provider": "ollama", "model": "qwen3:8b", "source": "synthetic" },
    "curator": "…", "approval": "…", "rule_max_chars": 200
  },
  "candidate": { "provider": "ollama", "model": "llama3.2:3b", "source": "synthetic" },
  "split": { "learn": "dev", "eval": "test", "n_test": 48, "note": "…" },
  "bootstrap": { "resamples": 10000, "paired": true, "seed": 7, "ci": 0.95, "method": "percentil" },
  "playbook": [
    {
      "id": "R1", "text": "… (≤ 200 caracteres)", "suite": "agente",
      "status": "aprobada",                // aprobada | propuesta | retirada
      "evidence": ["reservas-001.llama3-2-3b"],   // ids de traza
      "helped": 9, "harmed": 0, "added_at": "2026-11-24",
      "retired_reason": "…"                // solo si status = retirada
    }
  ],
  "comparisons": [   // primero "global", luego una por suite
    {
      "scope": "global", "label": "Global (test)", "metric": "pass_rate", "higher_is_better": true, "n": 48,
      "before": { "value": 0.458, "ci95": [0.313, 0.604] },
      "after":  { "value": 0.563, "ci95": [0.417, 0.708] },
      "delta":  { "value": 0.104, "ci95": [-0.021, 0.229] }   // IC bootstrap pareado
    }
  ],
  "tasks_fixed": ["reservas-012"], "tasks_broken": ["instrucciones-024"],
  "extra_cost": {
    "playbook_rules_in_prompt": 3, "tokens_in_extra_per_task": 260,
    "cost_usd_per_task": 0, "cost_usd_equivalent_haiku_per_task": 0.000026,
    "cost_usd_equivalent_haiku_test_split": 0.001248, "price_source": "…"
  }
}
```

Veredicto: si `delta.ci95` toca o cruza 0 → "no concluyente"; si no, "mejora" o "empeora" según `higher_is_better`.

## judge_agreement.json

```jsonc
{
  "generated_at": "…", "source": "synthetic",
  "judge": { "provider": "ollama", "model": "gemma3:12b", "source": "synthetic" },
  "labels": { "source": "synthetic", "labeler": "…", "note": "…" },
  "threshold": 0.6,
  "n": 60, "agreement": 0.82, "kappa": 0.64, "ci95": [0.45, 0.8],
  "bootstrap": { "resamples": 10000, "seed": 7, "method": "percentil" },
  "by_suite": [{ "suite": "agente", "n": 15, "kappa": 0.71, "ci95": [0.42, 0.93] }],
  "position_inconsistency": { "pairs": 40, "flipped": 6, "rate": 0.15, "note": "…" },
  "length_correlation": { "method": "spearman", "rho": 0.31, "ci95": [0.06, 0.52], "n": 60, "note": "…" }
}
```

Veredicto: κ < `threshold` → "juez no confiable"; κ ≥ umbral con IC que baja del umbral → "confiable con reserva";
si no, "juez confiable".
