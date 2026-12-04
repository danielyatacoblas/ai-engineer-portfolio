# Contributing

1. Branch from `develop`: `feature/<short-name>` or `fix/<short-name>`.
2. Keep changes small and focused. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` before opening a pull request.
3. Demo data comes from each project's export. Do not hand-edit `public/demos/`: change the project's export or the fixtures in `fixtures/<slug>/`, then run `npm run sync-demos`.
4. Every trace must keep its `source`. Never label data as a Claude or Gemini result without a `live:*` trace.
5. If you change a Mermaid diagram in `src/lib/projects.ts`, regenerate its SVG (see the README, "Usage").
6. Open the pull request against `develop` using the template.
