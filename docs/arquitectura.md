# Architecture

## Data flow

1. Each project writes `demo/export/` with `manifest.json`, `traces/*.json` and its own files (see `fixtures/<slug>/FORMATO.md`).
2. `npm run sync-demos` validates every export against the data contract (`src/lib/contract.ts`, `scripts/validate-demo-dir.ts`). A valid export is copied to `public/demos/<slug>/` with `.origin.json` (`origin: "export"`). If there is no export, the synthetic fixtures are copied (`origin: "fixture"`). An invalid export is rejected and the published data stays as it was. Demo videos (`docs/media/demo.mp4`) are copied to `public/media/<slug>/`.
3. At build time, server components read `public/demos/` through `src/lib/demo-data.ts` (`"use cache"`, `cacheLife("max")`) and pass the data to client components.
4. Every page is prerendered. In the browser, demos run locally: BM25 + cosine + RRF for ragmark, ajv + yaml for Agent Forge, timed replay for traces.

## Honesty rules in code

- `sourceKind()` classifies `ollama:*`, `synthetic` and `live:*`.
- `isPendingRealRun()` keeps Claude and Gemini results hidden unless the trace source is `live:*`.
- `DataNotice` labels every demo built from fixtures as "Datos de ejemplo".

## Rendering choices

- Cache Components with prerendering: the whole site is static HTML plus small client bundles.
- Mermaid is rendered once per diagram to SVG, with placeholder colors replaced by CSS variables (`src/lib/mermaid-theme.ts`). The project page inlines the SVG, so there is no Mermaid JavaScript in production. If an SVG is missing or stale, the page falls back to client-side rendering.
- Below-the-fold sections use `content-visibility: auto`; each demo hydrates inside its own `Suspense` boundary.

## Why no backend

The goal is zero spend and zero secrets. Live model calls belong to each project's own demo mode, behind spending limits and Daniel's approval.
