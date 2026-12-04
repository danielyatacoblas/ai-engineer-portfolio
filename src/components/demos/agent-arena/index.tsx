// Demo de Agent Arena: lee los datos en servidor, los normaliza (fixtures o export real)
// y los pasa a la parte cliente.
import { readDemoJson, readManifest } from "@/lib/demo-data";
import { normalizeArena, runTracePaths } from "@/lib/agent-arena/adapt";
import { ArenaDemo } from "./ArenaDemo";

const SLUG = "agent-arena" as const;

export default async function AgentArenaDemo() {
  const manifest = await readManifest(SLUG);
  if (!manifest) {
    return (
      <p className="card p-6 text-muted">
        Sin datos de Agent Arena. Corre <code className="font-mono">node scripts/sync-demos.ts --slug agent-arena</code>.
      </p>
    );
  }

  const pathOf = (kind: string, fallback: string) => manifest.items.find((i) => i.kind === kind)?.path ?? fallback;

  const runs = (
    await Promise.all(manifest.items.filter((i) => i.kind === "run").map((i) => readDemoJson<unknown>(SLUG, i.path)))
  ).filter((r) => r != null);

  // Solo se leen las trazas que algún candidato referencia; las que no existen quedan fuera.
  const tracePaths = [...new Set(runs.flatMap(runTracePaths))];
  const traceEntries = await Promise.all(tracePaths.map(async (p) => [p, await readDemoJson<unknown>(SLUG, p)] as const));
  const traces: Record<string, unknown> = {};
  for (const [p, t] of traceEntries) if (t) traces[p] = t;

  const [leaderboard, ace, judge] = await Promise.all([
    readDemoJson<unknown>(SLUG, pathOf("leaderboard", "leaderboard.json")),
    readDemoJson<unknown>(SLUG, pathOf("ace", "ace.json")),
    readDemoJson<unknown>(SLUG, pathOf("judge_agreement", "judge_agreement.json")),
  ]);

  const data = normalizeArena({
    repoUrl: manifest.repo_url ?? `https://github.com/danielyatacoblas/${SLUG}`,
    manifest,
    runs,
    traces,
    leaderboard,
    ace,
    judge,
  });
  return <ArenaDemo data={data} />;
}
