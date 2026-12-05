"use client";

import { useMemo, useState } from "react";
import type { ArenaData } from "@/lib/agent-arena/types";
import { AcePanel } from "./AcePanel";
import { Comparator } from "./Comparator";
import { JudgePanel } from "./JudgePanel";
import { LeaderboardTable } from "./LeaderboardTable";
import { suiteLabeler } from "./ui";

const NAV = [
  { href: "#arena-comparador", label: "Comparador" },
  { href: "#arena-leaderboard", label: "Leaderboard" },
  { href: "#arena-ace", label: "ACE antes/después" },
  { href: "#arena-juez", label: "Acuerdo del juez" },
];

/** Raíz cliente: comparte la tarea elegida entre el comparador y la evidencia de ACE. */
export function ArenaDemo({ data }: { data: ArenaData }) {
  const [runId, setRunId] = useState(data.runs[0]?.id ?? "");
  const suiteLabel = useMemo(() => suiteLabeler(data.leaderboard?.suites), [data.leaderboard]);

  // id de traza → id de tarea, para que la evidencia de ACE abra la traza en el comparador.
  const traceToRun = useMemo(() => {
    const m: Record<string, string> = {};
    for (const r of data.runs) {
      for (const c of r.candidates) {
        const t = c.trace_path ? data.traces[c.trace_path] : null;
        if (t) m[t.id] = r.id;
      }
    }
    return m;
  }, [data]);

  const openTrace = (traceId: string) => {
    const r = traceToRun[traceId];
    if (!r) return;
    setRunId(r);
    document.getElementById("arena-comparador")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex min-w-0 flex-col gap-14">
      <nav aria-label="Secciones de la demo" className="flex flex-wrap gap-2 text-sm">
        {NAV.map((n) => (
          <a key={n.href} href={n.href} className="rounded-md border border-border px-2.5 py-1 text-muted hover:border-border-strong hover:text-fg">
            {n.label}
          </a>
        ))}
      </nav>

      {data.runs.length > 0 ? (
        <Comparator runs={data.runs} traces={data.traces} runId={runId} onRunChange={setRunId} suiteLabel={suiteLabel} />
      ) : (
        <p className="card p-6 text-muted">No hay tareas exportadas (runs/*.json).</p>
      )}

      {data.leaderboard ? (
        <LeaderboardTable
          lb={data.leaderboard}
          judge={data.judge?.kind === "resumen" ? null : data.judge}
          // El export real se ordena por puntaje medio; los fixtures, por pass rate.
          initialSort={data.format === "export" ? "score" : "pass_rate"}
        />
      ) : null}

      {data.ace ? <AcePanel ace={data.ace} suiteLabel={suiteLabel} traceToRun={traceToRun} onOpenTrace={openTrace} /> : null}

      {data.judge ? <JudgePanel judge={data.judge} suiteLabel={suiteLabel} /> : null}
    </div>
  );
}
