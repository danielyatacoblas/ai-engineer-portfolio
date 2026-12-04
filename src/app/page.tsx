import Link from "next/link";
import { SourceBadge } from "@/components/SourceBadge";
import { SLUGS } from "@/lib/contract";
import { readManifest, readOrigin } from "@/lib/demo-data";
import { PROJECTS } from "@/lib/projects";

const DEMO_HIGHLIGHT: Record<string, string> = {
  "agent-forge": "Edita un agent.yaml y valídalo en vivo contra su JSON Schema. Recorre trazas paso a paso.",
  ragmark: "Busca en vivo con BM25, vectores y RRF en tu navegador. Mira el benchmark y las citas.",
  "bot-gateway": "El mismo agente en cinco canales simulados a la vez, y el widget web funcionando.",
  "agent-arena": "Replay lado a lado de la misma tarea en varios modelos, leaderboard y antes/después de ACE.",
};

export default async function Home() {
  const status = await Promise.all(
    SLUGS.map(async (s) => {
      const [m, o] = await Promise.all([readManifest(s), readOrigin(s)]);
      const sources = [...new Set(m?.items.flatMap((i) => (i.source ? [i.source] : [])) ?? [])];
      return { slug: s, origin: o.origin, sources };
    }),
  );
  const byslug = Object.fromEntries(status.map((x) => [x.slug, x]));

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div aria-hidden className="grid-bg absolute inset-0" />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pb-24 sm:pt-24">
          <p className="eyebrow">AI Engineer · Portafolio 2026</p>
          <h1 className="mt-4 max-w-4xl text-[2.6rem] font-semibold leading-[1.05] tracking-tight sm:text-7xl">
            Agentes de IA que se construyen, se conectan{" "}
            <span className="font-display font-normal italic text-muted">y se miden.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
            Soy{" "}
            <a href="https://github.com/danielyatacoblas" className="text-fg underline decoration-border-strong underline-offset-4 hover:decoration-fg">
              danielyatacoblas
            </a>
            . Esta es una serie de cuatro proyectos open-source que cuentan una sola historia:
            crear un agente, darle conocimiento, llevarlo a los canales donde está la gente y medir si mejora. Cada uno
            tiene su arquitectura completa y una demo que corre aquí mismo, sin gastar un centavo en APIs.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="#serie" className="rounded-lg bg-fg px-4 py-2.5 text-sm font-medium text-bg transition-opacity hover:opacity-90">
              Ver la serie
            </Link>
            <Link
              href="/proyectos/agent-forge"
              className="rounded-lg border border-border-strong px-4 py-2.5 text-sm font-medium transition-colors hover:bg-surface-2"
            >
              Empezar por Agent Forge →
            </Link>
          </div>
        </div>
      </section>

      {/* La historia */}
      <section id="serie" className="scroll-mt-16 mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">La serie</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Crear → conocimiento → canales → medir</h2>
          </div>
          <p className="max-w-sm text-sm text-muted">Cada pieza funciona sola. Juntas, cubren el ciclo de vida de un agente en producción.</p>
        </div>

        <ol className="mt-10 grid gap-4 md:grid-cols-2">
          {PROJECTS.map((p) => {
            const st = byslug[p.slug];
            return (
              <li key={p.slug}>
                <Link
                  href={`/proyectos/${p.slug}`}
                  className="group card relative flex h-full flex-col overflow-hidden p-6 transition-colors hover:border-border-strong"
                >
                  <span aria-hidden className="absolute inset-x-0 top-0 h-px" style={{ background: p.accent }} />
                  <div className="flex items-center justify-between gap-3">
                    <span className="eyebrow">
                      <span style={{ color: p.accent }}>0{p.order}</span> · {p.chapter}
                    </span>
                    <span className="font-mono text-xs text-faint">{p.language}</span>
                  </div>
                  <h3 className="mt-4 text-2xl font-semibold tracking-tight">{p.name}</h3>
                  <p className="mt-2 text-muted">{p.tagline}</p>
                  <p className="mt-4 text-sm leading-relaxed">{DEMO_HIGHLIGHT[p.slug]}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">
                    {st?.sources.slice(0, 2).map((s) => <SourceBadge key={s} source={s} />)}
                    <span className="ml-auto text-sm font-medium transition-transform group-hover:translate-x-0.5" style={{ color: p.accent }}>
                      Abrir demo →
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Cómo encajan */}
      <section className="border-y border-border bg-surface/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="eyebrow">Cómo encajan</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Opcional, nunca bloqueante</h2>
            <p className="mt-4 text-muted">
              ragmark sirve de herramienta de recuperación para Forge. Forge publica agentes por HTTP que Bot Gateway
              pone en cada canal. Arena evalúa los agentes de Forge, la suite RAG de ragmark y conversaciones reales
              anonimizadas del Gateway.
            </p>
          </div>
          <FlowStrip />
        </div>
      </section>

      {/* Principios */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="eyebrow">Principios</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Principle title="Honestidad de datos">
            Cada traza muestra su origen: <code className="font-mono text-xs">ollama:*</code> es salida real local,{" "}
            <code className="font-mono text-xs">synthetic</code> es un ejemplo hecho a mano y{" "}
            <code className="font-mono text-xs">live:*</code> es una corrida pagada. Claude y Gemini figuran como
            pendientes hasta tener corridas reales.
          </Principle>
          <Principle title="Costo visible">
            Cada paso lleva tokens y costo estimado con su fuente de precios. Lo local cuesta cero, y se muestra aparte
            cuánto costaría en Claude Haiku 5.5.
          </Principle>
          <Principle title="Arquitectura real">
            Adaptadores de proveedor reales detrás de configuración, tests con mocks y CI. Lo único que no corre aquí
            es el gasto.
          </Principle>
        </div>
      </section>
    </>
  );
}

function Principle({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <h3 className="font-medium">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{children}</p>
    </div>
  );
}

function FlowStrip() {
  const rows = [
    { from: "ragmark", to: "Agent Forge", what: "retriever como tool" },
    { from: "Agent Forge", to: "Bot Gateway", what: "agente por HTTP (serve)" },
    { from: "Agent Forge", to: "Agent Arena", what: "agentes a evaluar" },
    { from: "ragmark", to: "Agent Arena", what: "suite RAG" },
    { from: "Bot Gateway", to: "Agent Arena", what: "conversaciones anonimizadas" },
  ];
  const color = Object.fromEntries(PROJECTS.map((p) => [p.name, p.accent]));
  return (
    <ul className="flex flex-col gap-2" aria-label="Integraciones entre proyectos">
      {rows.map((r) => (
        <li key={r.from + r.to} className="card flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
          <span className="font-medium" style={{ color: color[r.from] }}>
            {r.from}
          </span>
          <span aria-hidden className="text-faint">
            ──▶
          </span>
          <span className="font-medium" style={{ color: color[r.to] }}>
            {r.to}
          </span>
          <span className="w-full font-mono text-xs text-faint sm:ml-auto sm:w-auto">{r.what}</span>
        </li>
      ))}
    </ul>
  );
}
