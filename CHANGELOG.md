# Changelog

All notable changes to this project are documented here. Format based on Keep a Changelog; versions follow SemVer.

## [Unreleased]

## [0.1.4] - 2026-12-15

### Changed
- Agent Arena is public on GitHub: its page and links now point to `danielyatacoblas/agent-arena`, and its page plays the v0.1.1 demo video.
- Agent Arena demo data re-synced from its v0.1.1 export (same results, manifest version 0.1.1).

## [0.1.3] - 2026-12-15

### Changed
- ragmark is public on GitHub: its page and links now point to `danielyatacoblas/ragmark`, and its page plays the v0.1.1 demo video.

## [0.1.2] - 2026-12-05

### Added
- Agent Forge demo runs on the project's real export: 10 `agent.yaml` examples, 4 traces from `ollama:qwen3:4b`, and the paid providers listed as pending.
- `src/data/repos.ts`: single source of truth for repository links; `npm run check-repos` compares it with GitHub.
- `docs/LOCAL-DEMO.md`: how to run, check and record the platform locally.
- Agent Arena demo runs on the project's real export: leaderboard with model family and judge, ACE before/after labeled not conclusive with its 8 rules as unapproved proposals, judge agreement pending human labels, paid providers pending.

### Changed
- Data contract: `source` is required on traces and optional on project files (schema, YAML examples).
- Demo video and screenshots recorded again with the real Agent Forge export.
- Agent Forge is public on GitHub: its page and links now point to `danielyatacoblas/agent-forge`, and its demo video is the v0.1.0 one.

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
