import "server-only";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import type { DemoOrigin, Manifest, Slug, Trace } from "./contract";

// Lee los datos que scripts/sync-demos.mjs dejó en public/demos/<slug>/.
// Todo se resuelve en build (prerender), por eso va con "use cache".

const DEMOS_DIR = path.join(process.cwd(), "public", "demos");

function demoPath(slug: Slug, rel: string): string {
  const full = path.join(DEMOS_DIR, slug, rel);
  if (!full.startsWith(path.join(DEMOS_DIR, slug))) throw new Error(`Ruta fuera de la demo: ${rel}`);
  return full;
}

export async function readDemoText(slug: Slug, rel: string): Promise<string | null> {
  "use cache";
  cacheLife("max");
  try {
    return await readFile(demoPath(slug, rel), "utf8");
  } catch {
    return null;
  }
}

export async function readDemoJson<T>(slug: Slug, rel: string): Promise<T | null> {
  "use cache";
  cacheLife("max");
  const txt = await readDemoText(slug, rel);
  if (txt == null) return null;
  return JSON.parse(txt) as T;
}

export async function readManifest(slug: Slug): Promise<Manifest | null> {
  "use cache";
  cacheLife("max");
  return readDemoJson<Manifest>(slug, "manifest.json");
}

export async function readOrigin(slug: Slug): Promise<DemoOrigin> {
  "use cache";
  cacheLife("max");
  return (
    (await readDemoJson<DemoOrigin>(slug, ".origin.json")) ?? {
      origin: "fixture",
      synced_at: "",
      from: "desconocido",
    }
  );
}

/** Todas las trazas listadas en el manifiesto (kind === "trace"). */
export async function readTraces(slug: Slug): Promise<Trace[]> {
  "use cache";
  cacheLife("max");
  const manifest = await readManifest(slug);
  if (!manifest) return [];
  const out: Trace[] = [];
  for (const item of manifest.items.filter((i) => i.kind === "trace")) {
    const t = await readDemoJson<Trace>(slug, item.path);
    if (t) out.push(t);
  }
  return out;
}

/** ¿Hay video del repo copiado por sync-demos en public/media/<slug>/demo.mp4? */
export async function hasDemoVideo(slug: Slug): Promise<boolean> {
  "use cache";
  cacheLife("max");
  try {
    await access(path.join(process.cwd(), "public", "media", slug, "demo.mp4"));
    return true;
  } catch {
    return false;
  }
}
