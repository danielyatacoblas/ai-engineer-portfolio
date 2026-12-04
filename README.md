<div align="center">

# AI Engineer Portfolio

**Four open-source AI engineering projects, one story, every demo running in your browser for $0.**

[![CI](https://github.com/danielyatacoblas/ai-engineer-portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/danielyatacoblas/ai-engineer-portfolio/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/danielyatacoblas/ai-engineer-portfolio?include_prereleases&label=release)](https://github.com/danielyatacoblas/ai-engineer-portfolio/releases)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
![Node 24+](https://img.shields.io/badge/Node-24%2B-339933?logo=node.js&logoColor=white)
![API spend: $0](https://img.shields.io/badge/API_spend-%240-black)

![AI Engineer Portfolio: agent.yaml editor, agent comparison and the mobile home page](docs/showcase.png)

<img src="docs/media/demo.gif" alt="Walkthrough: agent.yaml validation, hybrid search, one agent on six channels, side-by-side agent replay" width="720">

<sub><a href="docs/media/demo.mp4">Full demo video (MP4, 64 s, with captions)</a> · Live site on Vercel: link coming with the first deploy</sub>

</div>

> Portfolio project by [danielyatacoblas](https://github.com/danielyatacoblas). Demo data is labeled with its origin on every screen; nothing shown as a Claude or Gemini result is fake.

**Contents:** [Problem](#2-the-problem) · [Purpose](#3-purpose--objective) · [Solution](#4-the-solution) · [Who it's for](#5-who-its-for) · [Value](#6-why-it-matters--value-proposition) · [Architecture](#7-architecture--tech) · [Infrastructure](#8-infrastructure) · [Quality](#9-quality) · [Try it](#10-try-it) · [Roadmap](#11-roadmap) · [Gitflow](#branching-strategy-gitflow) · [License](#12-license-credits--author) · [Español](#resumen-en-español)

---

## 2. The problem

**Who:** engineers and recruiters who need to judge AI engineering work quickly.

**What goes wrong today:**

- Most AI portfolios are screenshots and claims. The interesting parts (traces, costs, evaluation, failure handling) are invisible.
- Live demos need an API key or the author's credits. They break when the key expires, or they quietly cost money on every visit.
- Results are rarely labeled honestly: a hand-written example, a local model run and a paid frontier model look the same on screen.
- Four separate repositories do not tell a story. A visitor sees four READMEs, not how the pieces fit together.

## 3. Purpose & objective

Show, in one place, that the same engineer can **create** agents, give them **knowledge**, take them to the **channels** where people are, and **measure and improve** them, with working demos, real architecture and honest data.

Objectives for v0.1.0:

- Every demo runs in the browser with no API key, no backend and no spend.
- Every trace and result shows its `source`: real local run (`ollama:*`), local computation without an LLM (`local:*`), hand-made or test-double data (`synthetic`), or paid run (`live:*`).
- Each project publishes its own data through a common contract, and the platform rejects data that breaks it.

## 4. The solution

A Next.js site with a home page that tells the series and one page per project: pitch, architecture diagram, stack, interactive demo, repository link and the project's own demo video.

| | | |
|---|---|---|
| ![Home](docs/screens/home.png) | ![Agent Forge](docs/screens/agent-forge.png) | ![ragmark](docs/screens/ragmark.png) |
| **Home:** the series in four chapters, with the data origin of each demo. | **Agent Forge:** edit an `agent.yaml` and validate it live against its JSON Schema and provider capability rules; each error points to its line. | **ragmark:** live hybrid search in the browser (BM25 + vectors + RRF) with the score and rank of each method, recorded answers with citations and the benchmark table. |
| ![Bot Gateway](docs/screens/bot-gateway.png) | ![Agent Arena](docs/screens/agent-arena.png) | ![Architecture](docs/screens/architecture.png) |
| **Bot Gateway:** one agent on six simulated channels side by side, signed webhooks, handoff to a human, and the embeddable widget running. | **Agent Arena:** the same task on several models with synchronized trace replay; Claude and Gemini stay "pending real run" until a paid run exists. | **Architecture:** every project shows its full Mermaid diagram, pre-rendered to SVG. |

Also: dark and light themes, responsive from 360 to 1440 px ([mobile home](docs/screens/mobile-home.png)), and each project's demo video when its repository has one.

### Why these choices

- **Static and in the browser.** No server, no database, no keys: nothing to leak and nothing that stops working when credits run out.
- **Exports, not live calls.** Each project runs its own `demo export` (with Ollama or mocks) and the site shows the result. Live calls belong to each project, behind spending limits.
- **Fail closed.** `sync-demos` refuses an export that breaks the data contract and keeps what is already published.
- **Honesty in code.** `isPendingRealRun()` decides what may be shown as a Claude or Gemini result, and tests cover it.

## 5. Who it's for

- **Recruiters and hiring managers** who want to see working AI systems in two minutes.
- **AI engineers** looking for reference implementations: provider-agnostic agents, hybrid RAG with a benchmark, multi-channel bots, LLM-as-judge with bias control.
- **Small teams and agencies** evaluating whether to build these pieces or buy a platform.

## 6. Why it matters / value proposition

One link shows the whole life cycle of an agent with evidence, not adjectives: traces, token counts, latency, cost estimates with their price source, evaluation with confidence intervals and judge agreement.

### Costs

| Item | Cost | Source |
|---|---|---|
| Hosting | $0 on Vercel Hobby (personal, non-commercial use) | Project demo contract, 2026-12-03; confirm current terms on vercel.com before deploying |
| Model calls from the site | $0: none are made | - |
| "Equivalent if it were Claude Haiku 5.5" next to local runs | Estimate at $0.10 / $0.50 per million input / output tokens | platform.claude.com/docs/en/about-claude/pricing, consulted 2026-12-03 |

## 7. Architecture & tech

```mermaid
flowchart LR
  subgraph Repos["Project repositories"]
    F["agent-forge/demo/export"]
    R["ragmark/demo/export"]
    G["bot-gateway/demo/export"]
    A["agent-arena/demo/export"]
    V["*/docs/media/demo.mp4"]
  end
  Repos -->|npm run sync-demos| S["sync-demos<br/>contract validation"]
  FX["fixtures/&lt;slug&gt;<br/>synthetic fallback"] --> S
  S --> P["public/demos, public/media"]
  P --> L["demo-data loader<br/>read at build ('use cache')"]
  L --> PG["App Router pages"]
  D["src/diagrams/*.svg"] --> PG
  PG --> B["Browser: BM25, RRF, ajv,<br/>trace replay, widget"]
```

### Modules

| Module | Path | Responsibility |
|---|---|---|
| Data contract | `src/lib/contract.ts` | Types for `manifest.json` and traces, `source` classification, "pending real run" rule, validation |
| Demo data loader | `src/lib/demo-data.ts` | Reads `public/demos/<slug>/` at build time with `"use cache"` |
| Project catalog | `src/lib/projects.ts`, `src/data/repos.ts` | Pitch, stack and Mermaid source; `repos.ts` is the single source of truth for each repository and whether it is published |
| Shared UI | `src/components/` | Header, footer, theme toggle, `TraceViewer`, `SourceBadge`, `DataNotice`, `MermaidDiagram` |
| Demos | `src/components/demos/<slug>/`, `src/lib/<slug>/` | One server component per demo, client components, pure logic, adapters from each project's export format, tests |
| Sync | `scripts/sync-demos.ts`, `scripts/validate-demo-dir.ts` | Copies exports and videos, validates them against the contract |
| Fixtures | `fixtures/<slug>/` | Synthetic example data and `FORMATO.md` describing each project's own files |
| Media tooling | `scripts/record-demo.ts`, `scripts/capture-screens.ts` | Playwright scripts for the demo video and README screenshots |

### Repository layout

```
ai-engineer-portfolio/
  .github/         CI workflow, pull request and issue templates
  docs/            architecture notes, showcase, screenshots, demo video, release notes
  fixtures/        synthetic example data per project + FORMATO.md
  infra/           Dockerfile, docker-compose.yml, vercel.json template (not applied)
  public/demos/    synced demo data (committed; the host serves it)
  public/media/    synced demo videos from each project repository
  scripts/         sync-demos, contract validator, check-repos, video and screenshot recorders
  src/app/         pages: home, /proyectos/[slug], dev-only diagram export
  src/components/  shared UI and one folder per demo
  src/diagrams/    pre-rendered Mermaid SVGs
  src/lib/         contract, data loader, project catalog, per-demo logic
```

### Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components, prerendering), React 19, TypeScript |
| Styling | Tailwind CSS 4 with CSS variables, Geist, Geist Mono and Fraunces fonts |
| In-browser logic | `ajv` (JSON Schema 2020-12), `yaml`, own BM25 / cosine / RRF engine |
| Diagrams | Mermaid, rendered once to SVG |
| Tests and tooling | Vitest, ESLint, `tsc`, Playwright (`playwright-core` with the installed Chrome), ffmpeg |
| Hosting | Vercel Hobby via CLI (planned); Docker image for any container host |

### Key decisions

- **Cache Components + prerendering:** every page is static HTML; demo data is read once at build.
- **Mermaid without runtime JavaScript:** diagrams are rendered to SVG with CSS variables as colors, so one file works in light and dark mode. A test fails if an SVG no longer matches its source.
- **Adapters per project:** the UI keeps one internal shape per demo and adapts each project's real export to it, so fixtures and real exports both work.
- **Repository links only when real:** each project page links its repository only when `published` is `true` in `src/data/repos.ts`; otherwise it says "próximamente". `npm run check-repos` compares that file with GitHub.

### Security & privacy

- No secrets, API keys or `.env` files: the site needs none.
- No visitor data leaves the browser: searches, YAML edits and replays run locally. No analytics.
- Only public demo data is shown. Webhook signatures in Bot Gateway's export are redacted.
- The embedded widget runs on recorded conversations and makes no model calls.
- Report issues as described in [SECURITY.md](SECURITY.md).

## 8. Infrastructure

```mermaid
flowchart LR
  subgraph Local["Developer machine"]
    E["project exports"] -->|npm run sync-demos| P["public/demos, public/media"]
    P --> G["git push"]
  end
  G --> V["Vercel CLI deploy<br/>(Hobby, no git integration)"]
  V --> CDN["Static HTML + JS on Vercel's CDN"]
  CDN --> U["Visitor's browser runs the demos"]
  P -.optional.-> D["docker compose up<br/>localhost:3000"]
```

| File | Use |
|---|---|
| [`infra/Dockerfile`](infra/Dockerfile) | Production image (Node 24, `next start`), no environment variables needed; built and smoke-tested in CI |
| [`infra/docker-compose.yml`](infra/docker-compose.yml) | `docker compose -f infra/docker-compose.yml up --build` serves the site on `localhost:3000` |
| [`infra/vercel.json`](infra/vercel.json) | Template for Vercel Hobby with security headers; documented, not applied |

Deploying to Vercel needs the owner's login (`npx vercel login`) and approval. Cost of the demo: $0. Details: [`infra/README.md`](infra/README.md).

## 9. Quality

| Check | Result |
|---|---|
| `npm run lint` (ESLint, Next.js core web vitals + TypeScript) | No issues (2026-12-04) |
| `npm run typecheck` | No errors (2026-12-04) |
| `npm test` (Vitest) | 209 passing in 16 files (2026-12-04) |
| `npm run check-demos` | 4 / 4 demos meet the data contract |
| `npm run build` | Succeeds with no warnings |
| CI | Lint, typecheck, tests, contract check and build on every push to `main`, `staging`, `develop` and every pull request; a second job builds the Docker image and smoke-tests two pages |

- **Contract and honesty:** `source` classification, "pending real run" for Claude and Gemini, contract validation of every fixture and export.
- **Per demo:** YAML-to-line error mapping and provider rules (Forge); BM25 against hand-computed values, RRF, browser embedder equal to the project's Python one (ragmark); channel degradation and payloads (Bot Gateway); leaderboard order, ACE verdict, kappa verdict (Arena); server render of every demo with fixtures and real exports.
- **Diagrams:** each SVG matches its Mermaid source.

### Results

| Measure | Result | Source |
|---|---|---|
| Agent Arena leaderboard (Ollama, 8 tasks) | `deepseek-r1:8b` 0.755, `llama3.2:3b` 0.721, `qwen3:4b` (think off) + 8 ACE rules 0.505, `qwen3:4b` (think off) 0.302; each judged by a model of another family | `public/demos/agent-arena/leaderboard.json`; Claude, Gemini and DeepSeek MaaS rows stay "pending real run" |
| Agent Arena ACE before/after | +0.203 with 95 % CI [-0.075, 0.578]: **not conclusive**; the 8 rules are proposals, not approved | `ace.json`; judge agreement still pending human labels |
| Agent Forge validator in the browser vs. the project's own validation | Same valid / invalid verdict on all 10 exported `agent.yaml` examples | `src/lib/agent-forge/adapt.test.ts` on the real export |
| ragmark live search vs. the project's recorded queries | 30 / 30 queries with the same top-5 and the same BM25, vector and RRF scores | `src/lib/ragmark/adapt.test.ts` on the real export |
| Lighthouse, desktop | 98-100 in performance, accessibility, best practices and SEO on all pages | Lighthouse 12, local production build, 2026-12-04 |
| Lighthouse, mobile | Accessibility 100, best practices 96-100, SEO 100; performance 80-97 | Same runs; the machine was at 90-100 % CPU, re-check on the deployed site |
| Layout | No horizontal scroll at 360, 390 and 1440 px on any page | Checked in the browser, 2026-12-04 |

Current data origin: all four demos show their projects' real exports (Ollama runs and local computations). Synthetic fixtures remain in `fixtures/` as a fallback and for tests.

## 10. Try it

**Requirements:** Node 24 or newer and npm. No `.env` and no keys.

```bash
git clone https://github.com/danielyatacoblas/ai-engineer-portfolio.git
cd ai-engineer-portfolio
npm install
npm run dev            # http://localhost:3000
```

With Docker instead: `docker compose -f infra/docker-compose.yml up --build`.

Other commands:

```bash
npm run sync-demos                    # copy exports from ../portafolio-<slug>/demo/export (or fixtures)
npm run sync-demos -- --slug ragmark  # one project only
npm run check-demos                   # validate public/demos against the contract
npm run check-repos                   # compare src/data/repos.ts with GitHub (uses gh, changes nothing)
npm run capture-screens               # README screenshots (needs a running build)
npm run record-demo                   # demo video and GIF (needs a running build and ffmpeg)
```

Step-by-step local guide, tested: [`docs/LOCAL-DEMO.md`](docs/LOCAL-DEMO.md).

`public/demos/` is committed because the host has no access to sibling folders: never run `sync-demos` in the deploy build. To change a diagram, edit its Mermaid text in `src/lib/projects.ts`, open `/dev/diagramas` in development and click "Guardar en src/diagrams".

## 11. Roadmap

- **v0.2:** first Vercel deploy and Lighthouse on the live site; English version of the site.
- **v0.3:** one combined demo where Forge uses ragmark as a tool and Arena scores it; paid runs for Claude and Gemini once spending is approved.
- **Known limitations:** free-text vector search in ragmark works only when the exported embedder can run in the browser; Bot Gateway's export uses a deterministic test double, so its channels show text-only replies.

### Branching strategy (Gitflow)

| Branch | Purpose | Merges into |
|---|---|---|
| `main` | Released code; every release is tagged. | - |
| `staging` | Release candidate, checked in the browser at 390 and 1440 px. | `main` |
| `develop` | Integration of finished work for the next release. | `staging` |
| `feature/*` | One feature, e.g. `feature/ragmark-demo`. | `develop` |
| `test/*`, `chore/*`, `docs/*` | Tests, tooling and CI, documentation. | `develop` |
| `hotfix/*` | Urgent fix to released code; starts from `main`. | `main`, then `staging` and `develop` |

**Flow:** `feature/*` → `develop` → `staging` → `main` → version tag on `main`, with merge commits so the history shows each step.

Real history up to v0.1.1:

```mermaid
gitGraph
   commit id: "Scaffold Next.js app"
   branch staging
   checkout main
   branch develop
   checkout develop
   branch chore/tooling
   commit id: "Tooling: deps, TS, lint, Vitest"
   checkout develop
   merge chore/tooling
   branch feature/design-system
   commit id: "Design system, layout, theme"
   checkout develop
   merge feature/design-system
   branch feature/data-contract
   commit id: "Data contract, loader, TraceViewer"
   checkout develop
   merge feature/data-contract
   branch feature/project-pages
   commit id: "Home, project pages, Mermaid SVGs"
   checkout develop
   merge feature/project-pages
   branch feature/agent-forge-demo
   commit id: "agent.yaml editor and traces"
   checkout develop
   merge feature/agent-forge-demo
   branch feature/ragmark-demo
   commit id: "Hybrid search, answers, bench"
   checkout develop
   merge feature/ragmark-demo
   branch feature/bot-gateway-demo
   commit id: "Channels side by side, widget"
   checkout develop
   merge feature/bot-gateway-demo
   branch feature/agent-arena-demo
   commit id: "Comparator, leaderboard, ACE"
   checkout develop
   merge feature/agent-arena-demo
   branch feature/sync-demos
   commit id: "sync-demos, exports, videos"
   checkout develop
   merge feature/sync-demos
   branch test/contract-and-diagrams
   commit id: "Fixture contract and diagram tests"
   checkout develop
   merge test/contract-and-diagrams
   branch chore/ci
   commit id: "CI and GitHub templates"
   checkout develop
   merge chore/ci
   branch chore/infra
   commit id: "Dockerfile, compose, Vercel template"
   checkout develop
   merge chore/infra
   branch chore/media
   commit id: "Video and screenshot recorders"
   checkout develop
   merge chore/media
   branch docs/readme
   commit id: "README, docs, showcase"
   checkout develop
   merge docs/readme
   branch chore/release-0.1.0
   commit id: "Changelog and release notes"
   checkout develop
   merge chore/release-0.1.0
   branch chore/docker-ci
   commit id: "CI builds and smoke-tests the image"
   checkout develop
   merge chore/docker-ci
   checkout staging
   merge develop
   checkout main
   merge staging tag: "v0.1.0"
   branch hotfix/ci-typegen
   commit id: "CI: generate route types before tsc"
   checkout main
   merge hotfix/ci-typegen tag: "v0.1.1"
   checkout staging
   merge hotfix/ci-typegen
   checkout develop
   merge hotfix/ci-typegen
```

### How to contribute

Read [CONTRIBUTING.md](CONTRIBUTING.md). In short:

1. Open an issue (bug or feature template) before a large pull request.
2. Branch from `develop`, keep the change small and open the pull request against `develop` with the template.
3. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` before pushing.
4. Never label data as a Claude or Gemini result without a `live:*` trace.

**Suggested good first issues:**
- Add an English version of the site texts.
- Show recall@1 and nDCG from ragmark's benchmark export in the table.
- Add keyboard shortcuts to the trace replay (space to play, arrows to step).

## 12. License, credits & author

- **License:** Apache-2.0, see [LICENSE](LICENSE).
- **Fonts:** Geist and Geist Mono (SIL Open Font License 1.1), Fraunces (SIL Open Font License 1.1), served through `next/font`.
- **Libraries:** Next.js, React, Tailwind CSS, Mermaid, ajv, yaml, Vitest, ESLint, playwright-core.
- **Demo data:** produced by each project's own export; corpus licenses are stated in each export (ragmark's corpus: CC BY 4.0).
- **Author:** [danielyatacoblas](https://github.com/danielyatacoblas)

---

## Resumen en español

**AI Engineer Portfolio** es la plataforma que reúne cuatro proyectos open-source sobre agentes de IA y cuenta una sola historia: **crear** agentes (Agent Forge), darles **conocimiento** (ragmark), llevarlos a los **canales** (Bot Gateway) y **medirlos y mejorarlos** (Agent Arena). Cada proyecto tiene su página con pitch, arquitectura, stack, video y una demo que corre en el navegador, sin claves ni gasto.

- **Honestidad de datos:** cada traza muestra su origen (`ollama:*`, `local:*`, `synthetic` o `live:*`). Claude y Gemini figuran como "pendiente de corrida real" hasta que haya una corrida pagada.
- **Calidad:** 209 pruebas automáticas, lint y typecheck limpios, build sin warnings y CI en cada push.
- **Probarlo:** `npm install` y `npm run dev`, o `docker compose -f infra/docker-compose.yml up --build`.
- **Pendiente:** primer despliegue en Vercel (falta el login del dueño), etiquetas humanas para auditar al juez de Agent Arena, y medir Lighthouse móvil en el sitio desplegado.
