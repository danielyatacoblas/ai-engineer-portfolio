"use client";

import { SourceBadge } from "@/components/SourceBadge";
import { fmtInterval, fmtNum, fmtPct, KAPPA_LABEL, kappaVerdict, type KappaLevel } from "@/lib/agent-arena/logic";
import type { Interval, JudgeAgreement } from "@/lib/agent-arena/types";
import { Pill, SectionHeader, type Tone } from "./ui";

const LEVEL_TONE: Record<KappaLevel, Tone> = { confiable: "ok", con_reserva: "warn", no_confiable: "bad" };
const f2 = (n: number) => fmtNum(n, 2);

export function JudgePanel({ judge, suiteLabel }: { judge: JudgeAgreement; suiteLabel: (id: string) => string }) {
  const level = kappaVerdict(judge.kappa, judge.ci95, judge.threshold);
  const pi = judge.position_inconsistency;
  const lc = judge.length_correlation;

  return (
    <section id="arena-juez" aria-labelledby="arena-juez-t" className="flex scroll-mt-20 flex-col gap-5">
      <SectionHeader id="arena-juez-t" eyebrow="04 · Auditoría del juez" title="¿Se puede confiar en el juez?">
        Kappa de Cohen entre el juez y etiquetas humanas a ciegas. Criterio fijo: κ &lt; {fmtNum(judge.threshold, 1)} marca la
        suite como «juez no confiable». Sin esta sección el leaderboard no se publica.
      </SectionHeader>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="card flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-xs">{judge.judge.model}</code>
            <SourceBadge source={judge.judge.source ?? null} compact />
          </div>
          <div>
            <p className="eyebrow">Acuerdo global</p>
            <p className="mt-1 font-mono text-4xl tabular-nums">κ = {f2(judge.kappa)}</p>
            <p className="mt-1 font-mono text-sm text-muted">
              IC95 {fmtInterval(judge.ci95, f2)} · n = {judge.n} · acuerdo bruto {fmtPct(judge.agreement, 0)}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Pill tone={LEVEL_TONE[level]}>{KAPPA_LABEL[level]}</Pill>
            {level === "con_reserva" ? (
              <p className="text-xs text-muted">
                El valor supera {fmtNum(judge.threshold, 1)}, pero el intervalo baja del umbral: hacen falta más etiquetas para
                afirmarlo.
              </p>
            ) : null}
          </div>
          <KappaBar kappa={judge.kappa} ci={judge.ci95} threshold={judge.threshold} label="global" />
          <p className="text-xs text-faint">{judge.labels.note}</p>
        </div>

        <div className="card flex min-w-0 flex-col gap-4 p-4 sm:p-5">
          <p className="eyebrow">Por suite · línea punteada = umbral {fmtNum(judge.threshold, 1)}</p>
          <ul className="flex flex-col gap-3">
            {judge.by_suite.map((s) => {
              const lv = kappaVerdict(s.kappa, s.ci95, judge.threshold);
              return (
                <li key={s.suite} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
                  <span className="text-sm">
                    {suiteLabel(s.suite)} <span className="font-mono text-[11px] text-faint">n={s.n}</span>
                  </span>
                  <KappaBar kappa={s.kappa} ci={s.ci95} threshold={judge.threshold} label={suiteLabel(s.suite)} />
                  <span className="flex items-center gap-2 sm:justify-end">
                    <span className="font-mono text-xs tabular-nums">κ {f2(s.kappa)}</span>
                    <Pill tone={LEVEL_TONE[lv]}>{KAPPA_LABEL[lv]}</Pill>
                  </span>
                </li>
              );
            })}
          </ul>

          <dl className="grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="eyebrow">Inconsistencia posicional</dt>
              <dd className="mt-1 font-mono text-lg tabular-nums">
                {fmtPct(pi.rate, 0)} <span className="text-xs text-muted">({pi.flipped}/{pi.pairs} pares)</span>
              </dd>
              {pi.note ? <dd className="text-xs text-faint">{pi.note}</dd> : null}
            </div>
            <div>
              <dt className="eyebrow">Puntaje vs longitud</dt>
              <dd className="mt-1 font-mono text-lg tabular-nums">
                ρ = {f2(lc.rho)} <span className="text-xs text-muted">IC95 {fmtInterval(lc.ci95, f2)}</span>
              </dd>
              {lc.note ? <dd className="text-xs text-faint">{lc.note}</dd> : null}
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

/** Barra 0..1 con el IC de kappa, el punto estimado y la línea del umbral. */
function KappaBar({ kappa, ci, threshold, label }: { kappa: number; ci: Interval; threshold: number; label: string }) {
  const W = 300;
  const H = 18;
  const P = 6;
  const x = (v: number) => P + Math.max(0, Math.min(1, v)) * (W - 2 * P);
  const below = kappa < threshold;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`${label}: kappa ${f2(kappa)}, IC95 ${fmtInterval(ci, f2)}, umbral ${fmtNum(threshold, 1)}`}
    >
      <line x1={x(0)} x2={x(1)} y1={H / 2} y2={H / 2} className="stroke-border" strokeWidth={4} strokeLinecap="round" />
      <line x1={x(ci[0])} x2={x(ci[1])} y1={H / 2} y2={H / 2} className={below ? "stroke-bad/60" : "stroke-arena/60"} strokeWidth={4} strokeLinecap="round" />
      <line x1={x(threshold)} x2={x(threshold)} y1={1} y2={H - 1} className="stroke-fg" strokeWidth={1} strokeDasharray="2 2" />
      <circle cx={x(kappa)} cy={H / 2} r={5} className={below ? "fill-bad" : "fill-arena"} />
    </svg>
  );
}
