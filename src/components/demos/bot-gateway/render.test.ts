// Smoke test SSR: la demo de Bot Gateway renderiza con los fixtures y con el export real.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadBotGatewayData } from "@/lib/bot-gateway/adapt";
import type { Manifest } from "@/lib/contract";
import { BotGatewayView } from "./BotGatewayView";

const ROOT = path.resolve(__dirname, "..", "..", "..", "..");

async function render(dir: string): Promise<string> {
  const read = (rel: string) => readFileSync(path.join(dir, rel), "utf8");
  const manifest = JSON.parse(read("manifest.json")) as Manifest;
  const data = await loadBotGatewayData(
    manifest,
    async (rel) => JSON.parse(read(rel)) as unknown,
    async (rel) => read(rel),
  );
  return renderToString(createElement(BotGatewayView, { data }));
}

describe("BotGatewayView (SSR)", () => {
  it("fixtures: 5 canales, mención del negocio y widget clásico", async () => {
    const html = await render(path.join(ROOT, "fixtures", "bot-gateway"));
    expect(html).toContain('id="bg-canales"');
    expect(html).toContain("Tostaduría Altura");
    expect(html).toContain("negocio ficticio");
    expect(html).toContain("&lt;bot-gateway-chat&gt;<!-- --> funcionando");
    expect(html).toContain("defer&gt;&lt;/script&gt;");
    expect(html).not.toContain("Simulador");
    expect(html).toContain("pendiente de corrida real");
  });

  const pub = path.join(ROOT, "public", "demos", "bot-gateway");
  const isExport = existsSync(path.join(pub, "conversations", "sim-demo-ana.json"));

  it.runIf(isExport)("export real: sim, firmas, webhook, source, honestidad y widget en módulo", async () => {
    const html = await render(pub);
    expect(html).toContain("Simulador");
    expect(html).toContain("canal propio · simulado");
    expect(html).toContain("firma <!-- -->HMAC v1");
    expect(html).toContain("firma <!-- -->Ed25519");
    expect(html).toContain("Webhook");
    expect(html).toContain("Datos de ejemplo (synthetic)");
    expect(html).toContain("Claude: <!-- -->pendiente de corrida real");
    expect(html).toContain("Gemini: <!-- -->pendiente de corrida real");
    expect(html).toContain("Honestidad:");
    expect(html).toContain("doble determinista FakeLlm (no es un LLM)");
    expect(html).toContain("type=&quot;module&quot;");
    expect(html).toContain("mode=&quot;replay&quot;");
    expect(html).toContain("conversations/web-demo-ana.json");
    expect(html).not.toContain("@Altura");
  });
});
