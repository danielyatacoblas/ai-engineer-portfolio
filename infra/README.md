# Infrastructure

Everything here is a template: nothing is applied automatically.

| File | Use |
|---|---|
| `Dockerfile` | Production image (Node 24, `next start`). No env vars or secrets needed. CI builds it and smoke-tests two pages. |
| `docker-compose.yml` | Run the site locally with one command. |
| `vercel.json` | Settings for Vercel Hobby (framework, build command, security headers). Copy it to the repo root before deploying if you want the headers. |

```mermaid
flowchart LR
  subgraph Local["Developer machine"]
    E["../portafolio-*/demo/export"] -->|npm run sync-demos| P["public/demos, public/media"]
    P --> G["git push"]
  end
  G --> V["Vercel CLI deploy (Hobby, no git integration)"]
  V --> CDN["Static HTML + JS on Vercel's CDN"]
  CDN --> U["Visitor's browser runs the demos"]
  P -.optional.-> D["docker compose up (localhost:3000)"]
```

Cost: $0. The site serves static files and makes no model calls. Vercel Hobby is for personal, non-commercial use: confirm the current terms before deploying.

Deploy (only with the owner's approval):

```bash
npx vercel login
npx vercel whoami
npx vercel deploy --prod
```
