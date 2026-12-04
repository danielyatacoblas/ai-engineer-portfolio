// Capacidades por proveedor, espejo de agent_forge/spec/capabilities.py del proyecto real.
// Si el YAML pide algo que el proveedor no tiene, falla en validación, no en producción.

export interface Capabilities {
  tools: boolean;
  caching: boolean;
  thinking: boolean;
}

export const CAPABILITIES: Record<string, Capabilities> = {
  anthropic: { tools: true, caching: true, thinking: true },
  "gemini-vertex": { tools: true, caching: true, thinking: true },
  // Tool calling en DeepSeek MaaS sin verificar: el proyecto real es conservador.
  "deepseek-vertex": { tools: false, caching: false, thinking: true },
  ollama: { tools: true, caching: false, thinking: true },
  fake: { tools: true, caching: true, thinking: false },
};

/** Política de datos: la API alojada de DeepSeek nunca se permite. */
export const BLOCKED_HOSTS: ReadonlySet<string> = new Set(["api.deepseek.com"]);
