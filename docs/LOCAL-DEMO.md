# Local demo

How to run, check and record the platform on your own machine. No keys, no `.env`, no spend.

## 1. Requirements

- Node 24 or newer, npm.
- Google Chrome (only for `record-demo` and `capture-screens`).
- ffmpeg on the `PATH` (only for `record-demo`).
- Docker with its daemon running (optional, only for the container).

## 2. Install and run

```bash
git clone https://github.com/danielyatacoblas/ai-engineer-portfolio.git
cd ai-engineer-portfolio
npm ci
npm run dev                 # http://localhost:3000, hot reload
```

Production build on your machine:

```bash
npm run build
npm start                   # http://localhost:3000
```

Pages to open: `/`, `/proyectos/agent-forge`, `/proyectos/ragmark`, `/proyectos/bot-gateway`, `/proyectos/agent-arena`.

## 3. Checks (all must be green)

```bash
npm run lint
npm run typecheck           # generates Next.js route types, then tsc
npm test
npm run check-demos         # public/demos meets the data contract
npm run build               # must finish with no warnings
```

## 4. Update the demo data

The project repositories must sit next to this one, as `../portafolio-<slug>/`.

```bash
npm run sync-demos                     # every project: real export if valid, else fixtures
npm run sync-demos -- --slug agent-arena
npm run check-demos
```

Each project's `demo/export/` goes to `public/demos/<slug>/`, and its `docs/media/demo.mp4` goes to `public/media/<slug>/`. An export that breaks the contract is not copied and the script exits with an error.

## 5. Repository links

`src/data/repos.ts` decides which project repositories are linked. When a repository becomes public, set its `published` to `true`. To compare that file with GitHub (needs the `gh` CLI signed in; changes nothing):

```bash
npm run check-repos
```

## 6. Screenshots and demo video

With a production server running (`npm start`, or any port through `BASE_URL`):

```bash
BASE_URL=http://localhost:3000 npm run capture-screens   # docs/screens/*.png, docs/showcase.png
BASE_URL=http://localhost:3000 npm run record-demo       # docs/media/demo.mp4 and demo.gif
```

On Windows PowerShell set the variable first: `$env:BASE_URL="http://localhost:3000"`.

## 7. Container (optional)

```bash
docker compose -f infra/docker-compose.yml up --build   # http://localhost:3000
```

CI builds the same image and smoke-tests two pages on every push.

## 8. Diagrams

Edit the Mermaid text in `src/lib/projects.ts`, run `npm run dev`, open `http://localhost:3000/dev/diagramas` and click "Guardar en src/diagrams". `npm test` fails if a diagram SVG no longer matches its source.
