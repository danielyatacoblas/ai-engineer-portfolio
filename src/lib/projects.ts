import type { Slug } from "./contract";
import published from "./published.json";

export const GITHUB_USER = "danielyatacoblas";

export interface Project {
  slug: Slug;
  order: number;
  name: string;
  repo: string;
  /** Verbo de la historia de la serie. */
  chapter: string;
  tagline: string;
  pitch: string;
  audience: string;
  proves: string[];
  stack: { group: string; items: string[] }[];
  mermaid: string;
  language: "Python" | "TypeScript";
  accent: string;
}

export function repoUrl(p: Pick<Project, "repo">): string {
  return `https://github.com/${GITHUB_USER}/${p.repo}`;
}

/** URL del repo si ya es público (lo marca `npm run check-repos`); si no, null. */
export function publishedRepoUrl(p: Pick<Project, "slug">): string | null {
  return (published.repos as Record<string, string>)[p.slug] ?? null;
}

export const PROJECTS: Project[] = [
  {
    slug: "agent-forge",
    order: 1,
    name: "Agent Forge",
    repo: "agent-forge",
    chapter: "Crear",
    tagline: "Un agent.yaml portable que corre igual en Claude, Gemini o DeepSeek.",
    pitch:
      "Un archivo agent.yaml describe el agente: modelo, prompt, herramientas MCP, memoria, guardrails y evals. Forge lo ejecuta igual en Claude, Gemini (Vertex) o DeepSeek (Vertex MaaS u Ollama) y dice cuánto costó cada llamada.",
    audience:
      "Ingenieros que comparan proveedores sin reescribir el agente y equipos chicos que quieren evals y costo visibles desde el día 1.",
    proves: [
      "Diseño de abstracciones: adaptadores aislados con capacidades declaradas",
      "Validación temprana con JSON Schema, no errores en producción",
      "MCP por stdio y HTTP, trazas OpenTelemetry y ledger de costo",
    ],
    stack: [
      { group: "Núcleo", items: ["Python 3.12", "uv", "pydantic", "Typer"] },
      { group: "Proveedores", items: ["anthropic", "google-genai (Vertex)", "DeepSeek vía Vertex MaaS u Ollama"] },
      { group: "Runtime", items: ["MCP (stdio + HTTP)", "SQLite", "OpenTelemetry", "FastAPI + SSE"] },
      { group: "Calidad", items: ["pytest", "ruff", "pyright", "GitHub Actions con mocks"] },
    ],
    mermaid: `flowchart LR
  Y[agent.yaml] --> L[spec: loader + JSON Schema]
  CLI[CLI forge] --> RT[runtime: bucle del agente]
  L --> RT
  RT --> AD{adaptadores}
  AD --> C[Claude API / Vertex]
  AD --> G[Gemini Vertex]
  AD --> DV[DeepSeek Vertex MaaS]
  AD --> DO[DeepSeek Ollama]
  RT --> MC[cliente MCP] --> MS[servidores MCP]
  RT --> MEM[memoria sqlite]
  RT --> GR[guardrails: pasos, USD, hosts]
  RT --> TR[trazas OTel]
  RT --> CL[ledger de costo]
  EV[evals: casos + juez] --> RT
  SRV[serve: FastAPI] --> RT`,
    language: "Python",
    accent: "var(--accent-forge)",
  },
  {
    slug: "ragmark",
    order: 2,
    name: "ragmark",
    repo: "ragmark",
    chapter: "Dar conocimiento",
    tagline: "RAG híbrido con un benchmark reproducible, no opiniones.",
    pitch:
      "Librería y servicio de RAG en Python. Su fuerte es el harness de evaluación: mide RAG híbrido (BM25 + embeddings + RRF) contra solo-vector y contra Vertex AI RAG Engine, con recall, MRR, fidelidad, costo y latencia por consulta.",
    audience:
      "Equipos con bases chicas (1K a 100K chunks, español e inglés) que quieren saber si necesitan un servicio gestionado.",
    proves: [
      "Retrieval híbrido con fusión RRF y citas verificadas",
      "Evaluación rigurosa con hipótesis pre-registradas",
      "Benchmark reproducible con un solo make bench",
    ],
    stack: [
      { group: "Núcleo", items: ["Python 3.12", "uv", "FastAPI", "Typer"] },
      { group: "Retrieval", items: ["SQLite FTS5 (BM25)", "sqlite-vec", "pgvector", "RRF k=60"] },
      { group: "Modelos", items: ["bge-m3 local", "Claude Haiku 5.5 (juez)", "Gemini y DeepSeek opcionales"] },
      { group: "Evaluación", items: ["recall@k", "MRR", "faithfulness", "USD por 1.000 consultas"] },
    ],
    mermaid: `flowchart LR
  subgraph Ingesta
    A[PDF HTML MD DOCX] --> P[parsers]
    P --> C[chunker]
    C --> X[contextualizer + prompt cache]
  end
  X --> E[embedder]
  X --> L[índice BM25]
  E --> S[(SQLite + sqlite-vec / pgvector)]
  L --> S
  Q[consulta] --> R[retriever híbrido: vector + BM25 + RRF]
  S --> R
  R --> K[reranker opcional]
  K --> G[generador con citas]
  G --> O[respuesta + citas + costo + latencia]
  subgraph Eval
    D[datasets] --> H[harness: recall MRR fidelidad]
    H --> B[bench: configs + Vertex + baseline]
    B --> T[reporte]
  end
  R -. mismo contrato .-> H`,
    language: "Python",
    accent: "var(--accent-rag)",
  },
  {
    slug: "bot-gateway",
    order: 3,
    name: "Bot Gateway",
    repo: "bot-gateway",
    chapter: "Llevar a los canales",
    tagline: "Un agente, muchos canales: WhatsApp, Telegram, Slack, Discord y web.",
    pitch:
      "Servidor TypeScript que pone el mismo agente detrás de WhatsApp, Telegram, Discord, Slack y un widget web de un solo <script>. Normaliza mensajes, guarda sesión por contacto, responde en cola con reintentos idempotentes, pasa a humano y mide el costo por conversación.",
    audience:
      "Equipos chicos y agencias que quieren un agente en varios canales sin pagar una plataforma, y devs que prueban sin cuentas gracias al simulador.",
    proves: [
      "Integración real: webhooks firmados, dedupe e idempotencia",
      "Mensaje normalizado con degradación por capacidades del canal",
      "Colas con reintentos, handoff humano y costo por conversación",
    ],
    stack: [
      { group: "Núcleo", items: ["TypeScript", "Node", "pnpm monorepo", "Hono"] },
      { group: "Estado", items: ["SQLite (local)", "Postgres SKIP LOCKED", "outbox con reintentos"] },
      { group: "Canales", items: ["Telegram", "WhatsApp Cloud API", "Slack", "Discord", "Web Component"] },
      { group: "Calidad", items: ["Vitest", "Biome", "OpenTelemetry gen_ai.*", "fixtures por canal"] },
    ],
    mermaid: `flowchart LR
  subgraph Canales
    WA[WhatsApp]
    TG[Telegram]
    DC[Discord]
    SL[Slack]
    WW[Widget web]
    SIM[Simulador]
  end
  Canales --> WH[Webhooks / WebSocket]
  WH --> V[firma + dedupe]
  V --> N[a mensaje normalizado]
  N --> Q[(cola inbox)]
  Q --> W[worker]
  W --> S[(sesión y memoria)]
  W --> A{agente}
  A -->|por defecto| LLM[Claude / Gemini / DeepSeek]
  A -->|handoff| H[(bandeja humana)]
  W --> O[(outbox con reintentos)]
  O --> AD[a formato del canal]
  AD --> Canales
  W --> T[OTel + costo]`,
    language: "TypeScript",
    accent: "var(--accent-gateway)",
  },
  {
    slug: "agent-arena",
    order: 4,
    name: "Agent Arena",
    repo: "agent-arena",
    chapter: "Medir y mejorar",
    tagline: "La misma tarea en varios modelos, juez con control de sesgo y aprendizaje ACE.",
    pitch:
      "Laboratorio para medir agentes. Corre la misma tarea con las mismas tools simuladas en Claude, Gemini y DeepSeek, y muestra cada paso: tool calls, tokens, costo, latencia y primer token. Un juez con control de sesgo puntúa, y un bucle estilo ACE propone reglas que un humano aprueba antes de re-evaluar.",
    audience:
      "Ingenieros que eligen modelo con datos propios en español y quien aprende agentes viendo el bucle completo con costos.",
    proves: [
      "Evals con checks deterministas antes del juez",
      "LLM-as-judge auditado: kappa contra etiquetas humanas",
      "Aprendizaje por feedback con antes/después en split test",
    ],
    stack: [
      { group: "Núcleo", items: ["Python 3.12", "uv", "proveedores propios (sin LiteLLM)"] },
      { group: "Web", items: ["FastAPI", "HTMX + SSE", "Jinja", "sitio estático de replay"] },
      { group: "Datos", items: ["SQLite + JSONL", "cassettes grabadas", "OTLP opcional"] },
      { group: "Evals", items: ["juez de otro proveedor", "kappa de Cohen", "IC bootstrap", "ACE"] },
    ],
    mermaid: `flowchart LR
  CLI[CLI arena] --> RUN
  WEB[Web FastAPI + HTMX + SSE] --> RUN
  RUN[runner] --> LOOP[bucle de agente + tools simuladas]
  LOOP --> PROV[proveedores propios]
  PROV --> C1[Claude]
  PROV --> C2[Gemini Vertex]
  PROV --> C3[DeepSeek: Vertex MaaS u Ollama]
  PROV -.replay.-> CAS[(cassettes)]
  LOOP --> TR[(trazas SQLite + JSONL)]
  TR --> EV[evals: checks + juez]
  EV --> BIAS[auditoría del juez vs humanos]
  TR --> FB[marcas del usuario]
  FB --> ACE[reflector + curador] --> HUM{aprobación humana} --> PB[(playbook.yaml)]
  PB --> LOOP
  EV --> LB[leaderboard]`,
    language: "Python",
    accent: "var(--accent-arena)",
  },
];

export function getProject(slug: string): Project | undefined {
  return PROJECTS.find((p) => p.slug === slug);
}
