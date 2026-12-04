// Capturas para el README: docs/screens/*.png y docs/showcase.png.
//
//   npm run build && npm start               # en otra terminal (puerto 3000)
//   npm run capture-screens                  # o BASE_URL=http://localhost:3217 npm run capture-screens
//
// Usa playwright-core con el Chrome instalado. Solo datos de demo.

import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SCREENS = path.join(ROOT, "docs", "screens");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function open(page: Page, route: string) {
  await page.goto(BASE + route, { waitUntil: "networkidle" });
  await wait(500);
}

/** Lleva un elemento arriba de la vista, debajo del header fijo. */
async function top(page: Page, selector: string, offset = 72) {
  await page.evaluate(
    ([sel, off]) => {
      const el = document.querySelector(sel as string);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (off as number), behavior: "instant" });
    },
    [selector, offset],
  );
  await wait(700);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: path.join(SCREENS, `${name}.png`) });
  console.log(`✓ docs/screens/${name}.png`);
}

async function main() {
  mkdirSync(SCREENS, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const desk = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  await open(desk, "/");
  await shot(desk, "home");

  await open(desk, "/proyectos/agent-forge");
  await desk.getByRole("button", { name: /misspelled|inv[aá]lido/i }).first().click();
  await top(desk, "#forge-editor", 150);
  await shot(desk, "agent-forge");

  await open(desk, "/proyectos/ragmark");
  const box = desk.getByRole("searchbox").first();
  await box.fill("¿qué valor usar para la constante k de RRF?");
  await wait(600);
  await top(desk, "#demo", 0);
  await desk.evaluate(() => {
    const el = document.querySelector("input[type=search]");
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 140, behavior: "instant" });
  });
  await wait(600);
  await shot(desk, "ragmark");

  await open(desk, "/proyectos/bot-gateway");
  const next = desk.getByRole("button", { name: /siguiente/i }).first();
  await next.scrollIntoViewIfNeeded();
  for (let i = 0; i < 3; i++) await next.click();
  // El bloque de controles queda arriba y los canales debajo.
  await desk.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /siguiente/i.test(x.textContent ?? ""));
    const box = b?.closest(".card") ?? b;
    if (box) window.scrollTo({ top: box.getBoundingClientRect().top + window.scrollY - 80, behavior: "instant" });
  });
  await wait(800);
  await shot(desk, "bot-gateway");

  await open(desk, "/proyectos/agent-arena");
  const play = desk.getByRole("button", { name: /reproducir/i }).first();
  await play.click();
  await wait(4500);
  await top(desk, "table", 220);
  await shot(desk, "agent-arena");

  await open(desk, "/proyectos/bot-gateway");
  await top(desk, ".mermaid-wrap", 140);
  await shot(desk, "architecture");

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: "dark", deviceScaleFactor: 2 });
  await open(mobile, "/");
  await shot(mobile, "mobile-home");

  // Showcase: tres vistas juntas sobre el fondo del sitio.
  const img = (n: string) => `data:image/png;base64,${readFileSync(path.join(SCREENS, `${n}.png`)).toString("base64")}`;
  const show = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await show.setContent(`<!doctype html><html><body style="margin:0;background:#0b0d11;font-family:system-ui,sans-serif">
    <div style="position:relative;width:1600px;height:900px;overflow:hidden">
      <div style="position:absolute;inset:0;background-image:linear-gradient(to right,#1a1f28 1px,transparent 1px),linear-gradient(to bottom,#1a1f28 1px,transparent 1px);background-size:44px 44px"></div>
      <p style="position:absolute;left:64px;top:44px;margin:0;color:#a1a9b8;font:500 15px ui-monospace,monospace;letter-spacing:.08em">AI ENGINEER PORTFOLIO · 4 OPEN-SOURCE PROJECTS · DEMOS RUN IN THE BROWSER</p>
      <img src="${img("agent-forge")}" style="position:absolute;left:64px;top:96px;width:760px;border-radius:14px;border:1px solid #353d4b;box-shadow:0 30px 80px rgba(0,0,0,.6)">
      <img src="${img("agent-arena")}" style="position:absolute;left:520px;top:400px;width:760px;border-radius:14px;border:1px solid #353d4b;box-shadow:0 30px 80px rgba(0,0,0,.6)">
      <img src="${img("mobile-home")}" style="position:absolute;right:64px;top:96px;width:300px;border-radius:28px;border:1px solid #353d4b;box-shadow:0 30px 80px rgba(0,0,0,.6)">
    </div></body></html>`);
  await wait(500);
  await show.screenshot({ path: path.join(ROOT, "docs", "showcase.png") });
  console.log("✓ docs/showcase.png");

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
