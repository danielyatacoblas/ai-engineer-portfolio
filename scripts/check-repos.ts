// Compara src/data/repos.ts con GitHub: avisa si un repo marcado `published`
// no es público, o si uno público sigue marcado como no publicado.
// No modifica nada; el cambio se hace a mano en src/data/repos.ts.
//
//   npm run check-repos   (usa la sesión local de `gh`; sin tokens en el repo)

import { execFileSync } from "node:child_process";
import { GITHUB_USER, REPOS } from "../src/data/repos.ts";

let mismatches = 0;
for (const [key, repo] of Object.entries(REPOS)) {
  const name = `${GITHUB_USER}/${repo.name}`;
  let visibility = "NO EXISTE";
  try {
    const out = execFileSync("gh", ["repo", "view", name, "--json", "visibility"], { stdio: ["ignore", "pipe", "ignore"] });
    visibility = (JSON.parse(out.toString()) as { visibility: string }).visibility;
  } catch {
    /* no existe o sin acceso */
  }
  const isPublic = visibility === "PUBLIC";
  const ok = isPublic === repo.published;
  if (!ok) mismatches++;
  console.log(`${ok ? "✓" : "✗"} ${key}: published=${repo.published}, GitHub=${visibility.toLowerCase()}`);
}
if (mismatches) {
  console.log(`\n${mismatches} diferencia(s): ajusta \`published\` en src/data/repos.ts.`);
  process.exit(1);
}
