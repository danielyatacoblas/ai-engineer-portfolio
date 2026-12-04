// Demo de Agent Arena: lee los datos en servidor y los pasa a la parte cliente.
import type { Trace } from "@/lib/contract";
import { readDemoJson, readManifest } from "@/lib/demo-data";
import type { AceReport, ArenaData, ArenaRun, JudgeAgreement, Leaderboard } from "@/lib/agent-arena/types";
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
    await Promise.all(manifest.items.filter((i) => i.kind === "run").map((i) => readDemoJson<ArenaRun>(SLUG, i.path)))
  ).filter((r): r is ArenaRun => r != null);

  // Solo se leen las trazas que algún candidato referencia; las que no existen quedan fuera.
  const tracePaths = [...new Set(runs.flatMap((r) => r.candidates.map((c) => c.trace_path)).filter((p): p is string => !!p))];
  const traceEntries = await Promise.all(
    tracePaths.map(async (p) => [p, await readDemoJson<Trace>(SLUG, p)] as const),
  );
  const traces: Record<string, Trace> = {};
  for (const [p, t] of traceEntries) if (t) traces[p] = t;

  const [leaderboard, ace, judge] = await Promise.all([
    readDemoJson<Leaderboard>(SLUG, pathOf("leaderboard", "leaderboard.json")),
    readDemoJson<AceReport>(SLUG, pathOf("ace", "ace.json")),
    readDemoJson<JudgeAgreement>(SLUG, pathOf("judge_agreement", "judge_agreement.json")),
  ]);

  const data: ArenaData = { repoUrl: manifest.repo_url ?? `https://github.com/danielyatacoblas/${SLUG}`, runs, traces, leaderboard, ace, judge };
  return <ArenaDemo data={data} />;
}
