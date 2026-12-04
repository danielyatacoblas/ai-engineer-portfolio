import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { contractErrors, type Slug } from "../src/lib/contract.ts";

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Valida manifest.json y cada traza listada. Devuelve la lista de errores. */
export function validateDemoDir(dir: string, slug: Slug): string[] {
  const errs: string[] = [];
  const manifestFile = path.join(dir, "manifest.json");
  if (!existsSync(manifestFile)) return [`${slug}: falta manifest.json`];
  const manifest = readJson(manifestFile) as { project?: string; items?: { path: string; kind: string }[] };
  errs.push(...contractErrors("manifest", manifest).map((e) => `${slug}: ${e}`));
  if (manifest.project !== slug) errs.push(`${slug}: manifest.project es "${manifest.project}"`);
  for (const item of manifest.items ?? []) {
    const file = path.join(dir, item.path);
    if (!existsSync(file)) {
      errs.push(`${slug}: el manifiesto apunta a ${item.path} y no existe`);
      continue;
    }
    if (item.kind === "trace") {
      errs.push(...contractErrors("trace", readJson(file)).map((e) => `${slug}/${item.path}: ${e}`));
    }
  }
  return errs;
}
