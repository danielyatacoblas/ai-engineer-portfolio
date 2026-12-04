import { validateAgentYaml, type ValidationResult } from "@/lib/agent-forge/validate";
import { readDemoJson, readDemoText, readManifest, readTraces } from "@/lib/demo-data";
import { AgentEditor, type AgentExample } from "./AgentEditor";
import { TraceExplorer } from "./TraceExplorer";

// Demo de Agent Forge: lee manifest, schema, ejemplos de agent.yaml y trazas en el
// servidor (build) y los pasa a los componentes cliente. Nada se ejecuta de verdad.
export default async function AgentForgeDemo() {
  const manifest = await readManifest("agent-forge");
  const items = manifest?.items ?? [];
  const schemaItem = items.find((i) => i.kind === "schema");

  const [schema, traces, examples] = await Promise.all([
    schemaItem ? readDemoJson<object>("agent-forge", schemaItem.path) : Promise.resolve(null),
    readTraces("agent-forge"),
    Promise.all(
      items
        .filter((i) => i.kind === "agent_yaml")
        .map(async (i): Promise<AgentExample | null> => {
          const text = await readDemoText("agent-forge", i.path);
          return text == null ? null : { id: i.id, title: i.title, source: i.source, path: i.path, text };
        }),
    ).then((list) => list.filter((x): x is AgentExample => x != null)),
  ]);

  // Validación inicial de cada ejemplo hecha en el build: el navegador solo
  // compila el schema cuando el visitante edita (menos trabajo al cargar).
  const initialResults: Record<string, ValidationResult> = {};
  if (schema) for (const ex of examples) initialResults[ex.id] = validateAgentYaml(ex.text, schema);

  return (
    <div className="flex min-w-0 flex-col gap-10">
      <section aria-labelledby="forge-editor" className="card min-w-0 p-4 sm:p-6">
        <p className="eyebrow">1 · Spec</p>
        <h3 id="forge-editor" className="mt-1 text-lg font-semibold tracking-tight">
          Edita un agent.yaml y valídalo en vivo
        </h3>
        <p className="mt-1 mb-5 max-w-2xl text-sm text-muted">
          Un agente se declara una vez y corre con cualquier proveedor. Si el YAML pide algo que el proveedor no tiene
          (por ejemplo, caché en Ollama), falla aquí, no en producción.
        </p>
        {schema ? (
          <AgentEditor schema={schema} examples={examples} initialResults={initialResults} />
        ) : (
          <p className="text-muted">Falta schema.json en el manifiesto de la demo.</p>
        )}
      </section>

      <section aria-labelledby="forge-traces" className="min-w-0">
        <p className="eyebrow">2 · Corridas</p>
        <h3 id="forge-traces" className="mt-1 text-lg font-semibold tracking-tight">
          Trazas paso a paso: modelo, tools MCP y guardrails
        </h3>
        <p className="mt-1 mb-5 max-w-2xl text-sm text-muted">
          Cada paso registra tokens, latencia y costo estimado. Ollama corre en local y cuesta $0; se muestra aparte lo
          que costaría con Claude Haiku 5.5, como estimación.
        </p>
        <TraceExplorer traces={traces} />
      </section>
    </div>
  );
}
