import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DataNotice } from "@/components/DataNotice";
import { MermaidDiagram } from "@/components/MermaidDiagram";
import { DEMOS } from "@/components/demos";
import { SLUGS, type Slug } from "@/lib/contract";
import { hasDemoVideo, readManifest, readOrigin } from "@/lib/demo-data";
import { getProject, PROJECTS, publishedRepoUrl, repoUrl } from "@/lib/projects";

export function generateStaticParams() {
  return SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/proyectos/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = getProject(slug);
  if (!p) return {};
  return { title: p.name, description: p.tagline };
}

export default async function ProjectPage({ params }: PageProps<"/proyectos/[slug]">) {
  const { slug } = await params;
  const p = getProject(slug);
  if (!p) notFound();
  const s = slug as Slug;
  const [manifest, origin, video] = await Promise.all([readManifest(s), readOrigin(s), hasDemoVideo(s)]);
  const sources = manifest?.items.flatMap((i) => (i.source ? [i.source] : [])) ?? [];
  const Demo = DEMOS[s];
  const next = PROJECTS.find((x) => x.order === p.order + 1);
  const prev = PROJECTS.find((x) => x.order === p.order - 1);
  const repo = publishedRepoUrl(p);

  return (
    <article style={{ ["--accent" as string]: p.accent }}>
      {/* Cabecera */}
      <section className="relative overflow-hidden border-b border-border">
        <div aria-hidden className="grid-bg absolute inset-0 opacity-60" />
        <div className="relative mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6 sm:pt-16">
          <p className="eyebrow">
            <span style={{ color: p.accent }}>0{p.order}</span> · {p.chapter} · {p.language}
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">{p.name}</h1>
          <p className="mt-4 max-w-3xl font-display text-xl italic text-muted sm:text-2xl">{p.tagline}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
            <a href="#demo" className="rounded-lg px-3.5 py-2 font-medium text-bg" style={{ background: p.accent }}>
              Probar la demo
            </a>
            {repo ? (
              <a
                href={repo}
                className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-lg border border-border-strong px-3.5 py-2 transition-colors hover:bg-surface-2"
              >
                <GithubIcon />
                <span className="min-w-0 truncate font-mono text-xs">
                  <span className="hidden sm:inline">github.com/</span>danielyatacoblas/{p.repo}
                </span>
              </a>
            ) : (
              <span
                className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-lg border border-border px-3.5 py-2 text-muted"
                title={repoUrl(p)}
              >
                <GithubIcon />
                <span className="min-w-0 truncate font-mono text-xs">
                  <span className="hidden sm:inline">github.com/</span>danielyatacoblas/{p.repo}
                </span>
                <span className="shrink-0 rounded-full border border-border-strong px-1.5 text-[10px] uppercase tracking-wider">
                  próximamente
                </span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Pitch + qué demuestra */}
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="eyebrow">Pitch</h2>
          <p className="mt-3 text-lg leading-relaxed">{p.pitch}</p>
          <p className="mt-4 text-muted">
            <span className="text-fg">Para quién:</span> {p.audience}
          </p>
        </div>
        <div className="card p-5">
          <h2 className="eyebrow">Qué demuestra</h2>
          <ul className="mt-3 flex flex-col gap-2.5 text-sm">
            {p.proves.map((x) => (
              <li key={x} className="flex gap-2.5">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: p.accent }} />
                {x}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Video del repo, si sync-demos lo copió */}
      {video ? (
        <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">En funcionamiento</h2>
          <p className="mt-1 text-muted">Grabación de la demo del repositorio.</p>
          <video
            className="card mt-5 aspect-video w-full bg-surface-2"
            controls
            muted
            playsInline
            preload="none"
            aria-label={`Video de ${p.name} en funcionamiento`}
          >
            <source src={`/media/${s}/demo.mp4`} type="video/mp4" />
          </video>
        </section>
      ) : null}

      {/* Arquitectura */}
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight">Arquitectura</h2>
        <p className="mt-1 text-muted">Completa, con adaptadores reales detrás de configuración. Lo único que no corre aquí es el gasto.</p>
        <div className="mt-5">
          <MermaidDiagram slug={p.slug} chart={p.mermaid} label={`Diagrama de arquitectura de ${p.name}`} />
        </div>
      </section>

      {/* Stack */}
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight">Stack</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {p.stack.map((g) => (
            <div key={g.group} className="card p-4">
              <h3 className="eyebrow">{g.group}</h3>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {g.items.map((i) => (
                  <li key={i} className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs">
                    {i}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Demo */}
      <section id="demo" className="scroll-mt-16 border-t border-border bg-surface/40">
        <div className="cv-auto mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Demo interactiva</h2>
          <p className="mt-1 text-muted">Corre en tu navegador, sin llamadas a APIs pagas.</p>
          <div className="mt-4">
            <DataNotice origin={origin} sources={sources} />
          </div>
          <div className="mt-6">
            {manifest ? (
              // Suspense: la demo hidrata aparte, sin bloquear el resto de la página.
              <Suspense fallback={<p className="card p-6 text-muted">Cargando demo…</p>}>
                <Demo />
              </Suspense>
            ) : (
              <p className="card p-6 text-muted">
                Aún no hay datos en <code className="font-mono">public/demos/{s}/</code>. Corre{" "}
                <code className="font-mono">npm run sync-demos</code>.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Navegación de la serie */}
      <nav aria-label="Serie" className="mx-auto grid max-w-6xl gap-3 px-4 py-10 sm:grid-cols-2 sm:px-6">
        {prev ? (
          <Link href={`/proyectos/${prev.slug}`} className="card p-4 transition-colors hover:border-border-strong">
            <span className="eyebrow">← Anterior · {prev.chapter}</span>
            <span className="mt-1 block font-medium">{prev.name}</span>
          </Link>
        ) : (
          <Link href="/" className="card p-4 transition-colors hover:border-border-strong">
            <span className="eyebrow">← Inicio</span>
            <span className="mt-1 block font-medium">La serie completa</span>
          </Link>
        )}
        {next ? (
          <Link href={`/proyectos/${next.slug}`} className="card p-4 text-right transition-colors hover:border-border-strong">
            <span className="eyebrow">Siguiente · {next.chapter} →</span>
            <span className="mt-1 block font-medium">{next.name}</span>
          </Link>
        ) : (
          <Link href="/" className="card p-4 text-right transition-colors hover:border-border-strong">
            <span className="eyebrow">Inicio →</span>
            <span className="mt-1 block font-medium">La serie completa</span>
          </Link>
        )}
      </nav>
    </article>
  );
}

function GithubIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}
