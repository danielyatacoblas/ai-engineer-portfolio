// Graba el recorrido por las 4 demos y genera docs/media/demo.mp4 y docs/media/demo.gif.
//
//   npm run build && npm start               # en otra terminal (puerto 3000)
//   npm run record-demo                      # o BASE_URL=http://localhost:3217 npm run record-demo
//
// Usa playwright-core con el Chrome instalado (channel "chrome") y ffmpeg del sistema.
// Solo muestra datos de demo: nada de secretos ni datos personales.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = path.join(ROOT, "docs", "media");
const SIZE = { width: 1280, height: 720 };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Subtítulo fijo abajo: la narración del video va en texto. */
async function caption(page: Page, text: string) {
  await page.evaluate((t) => {
    let el = document.getElementById("__caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "__caption";
      el.style.cssText =
        "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9999;max-width:80%;" +
        "padding:10px 18px;border-radius:10px;background:rgba(11,13,17,.88);color:#e8eaef;" +
        "font:500 18px/1.4 system-ui,sans-serif;border:1px solid #353d4b;text-align:center;pointer-events:none";
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
}

async function scrollTo(page: Page, selector: string, offset = 80) {
  await page.evaluate(
    ([sel, off]) => {
      const el = document.querySelector(sel as string);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (off as number), behavior: "smooth" });
    },
    [selector, offset],
  );
  await wait(900);
}

async function scrollBy(page: Page, y: number) {
  await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: "smooth" }), y);
  await wait(900);
}

/** Cada paso es tolerante: si un botón cambió de texto, el video sigue. */
async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.warn(`  (paso "${name}" incompleto: ${(e as Error).message.split("\n")[0]})`);
  }
}

async function go(page: Page, route: string) {
  await page.goto(BASE + route, { waitUntil: "networkidle" });
  await wait(600);
}

async function main() {
  const tmp = mkdtempSync(path.join(tmpdir(), "record-demo-"));
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: SIZE,
    colorScheme: "dark",
    recordVideo: { dir: tmp, size: SIZE },
  });
  const page = await context.newPage();

  await step("portada", async () => {
    await go(page, "/");
    await caption(page, "Cuatro proyectos open-source, una historia: crear, conocer, conectar, medir");
    await wait(2500);
    await scrollTo(page, "#serie");
    await wait(2000);
  });

  await step("forge", async () => {
    await go(page, "/proyectos/agent-forge");
    await caption(page, "Agent Forge: un agent.yaml que corre igual en varios proveedores");
    await wait(1800);
    await scrollTo(page, "#demo");
    await caption(page, "La spec se valida en el navegador contra su JSON Schema");
    await scrollBy(page, 260);
    await page.getByRole("button", { name: /misspelled|inv[aá]lido/i }).first().click();
    await caption(page, "Un YAML inválido: cada error con su línea, antes de llegar a producción");
    await wait(3000);
    await page.getByRole("button", { name: /reproducir/i }).first().scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /reproducir/i }).first().click();
    await caption(page, "Trazas paso a paso: modelo, tools MCP, tokens, latencia y costo");
    await wait(4000);
  });

  await step("ragmark", async () => {
    await go(page, "/proyectos/ragmark");
    await caption(page, "ragmark: RAG híbrido con benchmark reproducible");
    await wait(1500);
    const input = page.getByRole("searchbox").first();
    await input.scrollIntoViewIfNeeded();
    await scrollBy(page, -120);
    await input.fill("");
    await input.pressSequentially(process.env.RAG_QUERY ?? "¿qué valor usar para la constante k de RRF?", { delay: 60 });
    await caption(page, "Búsqueda en vivo: BM25 + vectores + RRF, con el puntaje de cada método");
    await wait(3500);
    await scrollBy(page, 420);
    await wait(1500);
  });

  await step("gateway", async () => {
    await go(page, "/proyectos/bot-gateway");
    await caption(page, "Bot Gateway: un agente, muchos canales");
    await wait(1500);
    const next = page.getByRole("button", { name: /siguiente/i }).first();
    await next.scrollIntoViewIfNeeded();
    await scrollBy(page, 140);
    await caption(page, "El mismo mensaje normalizado, adaptado a lo que soporta cada canal");
    for (let i = 0; i < 3; i++) {
      await next.click();
      await wait(1300);
    }
    await wait(1500);
  });

  await step("arena", async () => {
    await go(page, "/proyectos/agent-arena");
    await caption(page, "Agent Arena: la misma tarea en varios modelos, lado a lado");
    await wait(1500);
    const play = page.getByRole("button", { name: /reproducir/i }).first();
    await play.scrollIntoViewIfNeeded();
    await scrollBy(page, 120);
    await play.click();
    await caption(page, "Replay sincronizado; Claude y Gemini quedan pendientes hasta tener corridas reales");
    await wait(4500);
    await scrollTo(page, "table", 140);
    await caption(page, "Leaderboard, juez auditado y antes/después del aprendizaje ACE");
    await wait(3000);
  });

  await step("arquitectura", async () => {
    await go(page, "/proyectos/bot-gateway");
    await page.locator(".mermaid-wrap").first().scrollIntoViewIfNeeded();
    await wait(800);
    await caption(page, "Cada proyecto con su arquitectura completa. Todo corre en el navegador, a $0");
    await wait(3500);
  });

  const video = page.video();
  await context.close();
  await browser.close();
  const webm = await video!.path();

  mkdirSync(OUT, { recursive: true });
  const mp4 = path.join(OUT, "demo.mp4");
  const gif = path.join(OUT, "demo.gif");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-c:v", "libx264", "-crf", "28", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
  // GIF corto: el recorrido acelerado para caber en ~30 s y pocos MB.
  const seconds = Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4]).toString().trim(),
  );
  const speed = Math.max(1, seconds / 28);
  execFileSync("ffmpeg", [
    // Desde el MP4: menos ruido que el webm, el GIF pesa la mitad.
    "-y", "-loglevel", "error", "-i", mp4,
    // stats_mode=diff + diff_mode=rectangle: solo se recodifica lo que cambia (GIF < 8 MB).
    "-vf",
    `setpts=PTS/${speed.toFixed(2)},fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
    gif,
  ]);
  rmSync(tmp, { recursive: true, force: true });
  const mb = (f: string) => (statSync(f).size / 1024 / 1024).toFixed(1);
  console.log(`✓ ${path.relative(ROOT, mp4)} (${seconds.toFixed(0)} s, ${mb(mp4)} MB)`);
  console.log(`✓ ${path.relative(ROOT, gif)} (~${(seconds / speed).toFixed(0)} s, ${mb(gif)} MB)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
