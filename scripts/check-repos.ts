// Marca qué repos de los proyectos ya existen en GitHub y son públicos.
// Escribe src/lib/published.json; la página enlaza el repo solo si figura ahí.
//
//   npm run check-repos   (usa la sesión local de `gh`; sin tokens en el repo)

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// Los repos se llaman igual que su slug (ver src/lib/projects.ts).
import { SLUGS } from "../src/lib/contract.ts";

const GITHUB_USER = "danielyatacoblas";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repos: Record<string, string> = {};

for (const slug of SLUGS) {
  const name = `${GITHUB_USER}/${slug}`;
  try {
    const out = execFileSync("gh", ["repo", "view", name, "--json", "url,visibility"], { stdio: ["ignore", "pipe", "ignore"] });
    const { url, visibility } = JSON.parse(out.toString()) as { url: string; visibility: string };
    if (visibility === "PUBLIC") repos[slug] = url;
    console.log(`${visibility === "PUBLIC" ? "✓" : "·"} ${name}: ${visibility.toLowerCase()}`);
  } catch {
    console.log(`· ${name}: no existe todavía`);
  }
}

writeFileSync(
  path.join(ROOT, "src", "lib", "published.json"),
  JSON.stringify({ checked_at: new Date().toISOString(), repos }, null, 2) + "\n",
);
