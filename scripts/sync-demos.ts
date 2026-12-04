// Copia las exportaciones de cada proyecto a public/demos/<slug>/.
//
//   npm run sync-demos                    # export real si existe; si no, fixtures
//   npm run sync-demos -- --slug ragmark  # solo un proyecto
//   npm run sync-demos -- --fixtures      # fuerza fixtures (synthetic) en todos
//   npm run sync-demos -- --check         # solo valida public/demos contra el contrato
//
// Origen real: ../portafolio-<slug>/demo/export/ (lo escribe el `demo export` de cada proyecto).
// Respaldo: fixtures/<slug>/ (datos de ejemplo, source "synthetic").
// Video: ../portafolio-<slug>/docs/media/demo.mp4 → public/media/<slug>/.
// Se ejecuta con Node 24 (type stripping nativo): node scripts/sync-demos.ts

import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SLUGS, type Slug } from "../src/lib/contract.ts";
import { validateDemoDir } from "./validate-demo-dir.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJECTS_DIR = path.resolve(ROOT, "..");
const PUBLIC_DEMOS = path.join(ROOT, "public", "demos");
const PUBLIC_MEDIA = path.join(ROOT, "public", "media");
// Video del repo (README-ESTANDAR): docs/media/demo.mp4. El GIF no se usa en el sitio.
const MEDIA_FILES = ["demo.mp4"];

const args = process.argv.slice(2);
const only = args.includes("--slug") ? (args[args.indexOf("--slug") + 1] as Slug) : null;
const forceFixtures = args.includes("--fixtures");
const checkOnly = args.includes("--check");

if (only && !SLUGS.includes(only)) {
  console.error(`Slug desconocido: ${only}. Usa uno de: ${SLUGS.join(", ")}`);
  process.exit(2);
}

let failed = false;
for (const slug of SLUGS) {
  if (only && slug !== only) continue;
  const dest = path.join(PUBLIC_DEMOS, slug);

  if (checkOnly) {
    const errs = validateDemoDir(dest, slug);
    if (errs.length) {
      failed = true;
      errs.forEach((e) => console.error(`✗ ${e}`));
    } else console.log(`✓ ${slug}: cumple el contrato`);
    continue;
  }

  // Video del repo: se copia aunque el export no cumpla el contrato.
  const mediaSrc = path.join(PROJECTS_DIR, `portafolio-${slug}`, "docs", "media");
  const mediaDest = path.join(PUBLIC_MEDIA, slug);
  const videos = MEDIA_FILES.filter((f) => existsSync(path.join(mediaSrc, f)));
  if (videos.length) {
    mkdirSync(mediaDest, { recursive: true });
    for (const f of videos) copyFileSync(path.join(mediaSrc, f), path.join(mediaDest, f));
    console.log(`✓ ${slug}: video ${videos.join(", ")} → public/media/${slug}/`);
  }

  const exportDir = path.join(PROJECTS_DIR, `portafolio-${slug}`, "demo", "export");
  const fixtureDir = path.join(ROOT, "fixtures", slug);
  const useExport = !forceFixtures && existsSync(path.join(exportDir, "manifest.json"));
  const src = useExport ? exportDir : fixtureDir;

  if (!existsSync(src)) {
    console.error(`✗ ${slug}: no hay export ni fixtures (${src})`);
    failed = true;
    continue;
  }

  const errs = validateDemoDir(src, slug);
  if (errs.length) {
    // Un export roto no pisa lo que ya está publicado.
    console.error(`✗ ${slug}: ${useExport ? "el export" : "los fixtures"} no cumplen el contrato; no se copia.`);
    errs.forEach((e) => console.error(`  - ${e}`));
    failed = true;
    continue;
  }

  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  // FORMATO.md documenta el fixture; no es dato de la demo.
  cpSync(src, dest, { recursive: true, filter: (f) => path.basename(f) !== "FORMATO.md" });
  writeFileSync(
    path.join(dest, ".origin.json"),
    JSON.stringify(
      {
        origin: useExport ? "export" : "fixture",
        synced_at: new Date().toISOString(),
        from: path.relative(ROOT, src).replaceAll("\\", "/"),
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`✓ ${slug}: ${useExport ? "export real" : "fixtures (datos de ejemplo)"} → public/demos/${slug}/`);
}

process.exit(failed ? 1 : 0);
