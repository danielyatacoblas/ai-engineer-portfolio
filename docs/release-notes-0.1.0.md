First public release of the platform that shows four open-source AI engineering projects working in the browser, with zero API spend.

## Highlights

- **Home and four project pages** (Agent Forge, ragmark, Bot Gateway, Agent Arena): pitch, Mermaid architecture pre-rendered to SVG, stack, interactive demo, repository link and each project's demo video.
- **Agent Forge demo:** `agent.yaml` editor validated live against its JSON Schema and provider capability rules, with errors mapped to lines; step-by-step trace viewer.
- **ragmark demo:** live hybrid search (BM25 + vectors + RRF) on the project's real export, matching its 30 recorded queries; recorded answers with citations; benchmark table.
- **Bot Gateway demo:** the project's real export on six simulated channels side by side, signed webhooks, handoff to a human, embedded widget.
- **Agent Arena demo:** synchronized side-by-side replay, sortable leaderboard, ACE before/after with bootstrap confidence intervals, judge agreement.
- **Data honesty:** every trace shows its `source`; Claude and Gemini show "pending real run" until a paid run exists.
- **`sync-demos`:** copies each project's export and video, and rejects exports that break the data contract.
- **Infrastructure:** Dockerfile and docker-compose for local runs; Vercel Hobby template (not applied).

## Quality

177 tests passing, lint and typecheck clean, production build with no warnings, CI on every push.

## Known limitations

- Agent Forge and Agent Arena show synthetic fixtures until their exports meet the data contract.
- Not deployed yet: the Vercel link comes with the first deploy.
- Mobile Lighthouse performance must be re-checked on the deployed site.

Attached: `demo.mp4` (64 s walkthrough with captions).
