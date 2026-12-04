# Changelog

All notable changes to this project are documented here. Format based on Keep a Changelog; versions follow SemVer.

## [Unreleased]

## [0.1.1] - 2026-12-04

### Fixed
- CI typecheck failed on a clean checkout: `npm run typecheck` now runs `next typegen` before `tsc`, so the route types (`PageProps`, `LayoutProps`) exist.
- GitHub Actions moved to `actions/checkout@v5` and `actions/setup-node@v5` (Node 20 actions are deprecated).

## [0.1.0] - 2026-12-04

### Added
- Home page with the four-project series and one page per project (pitch, Mermaid architecture, stack, demo, repo link, demo video when available).
- Demos: Agent Forge `agent.yaml` editor and trace viewer; ragmark live hybrid search, recorded answers and benchmark; Bot Gateway multi-channel view and widget; Agent Arena comparator, leaderboard, ACE and judge agreement.
- `sync-demos` with contract validation, synthetic fixtures fallback and video copy.
- Pre-rendered Mermaid diagrams with a freshness test.
- Dark and light themes, responsive 360-1440 px.
- Adapters for the real ragmark and Bot Gateway exports; `local:*` source kind; `repo_url` may be `null`.
- Repository links that turn live when a project repository is public (`npm run check-repos`).
- `infra/` with Dockerfile, docker-compose and a Vercel template.
- Playwright scripts for the demo video and README screenshots.
