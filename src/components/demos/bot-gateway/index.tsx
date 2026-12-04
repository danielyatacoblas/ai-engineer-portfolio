// Demo de Bot Gateway: "un agente, muchos canales".
// Server component: lee los datos de public/demos/bot-gateway/ a partir del manifiesto
// (sirve tanto el export real del proyecto como los fixtures) y los pasa a la vista.

import { loadBotGatewayData } from "@/lib/bot-gateway/adapt";
import { readDemoJson, readDemoText, readManifest } from "@/lib/demo-data";
import { BotGatewayView } from "./BotGatewayView";

const SLUG = "bot-gateway" as const;

export default async function BotGatewayDemo() {
  const manifest = await readManifest(SLUG);
  if (!manifest) return <p className="card p-6 text-muted">No hay datos de Bot Gateway.</p>;

  const data = await loadBotGatewayData(
    manifest,
    (rel) => readDemoJson<unknown>(SLUG, rel),
    (rel) => readDemoText(SLUG, rel),
  );
  return <BotGatewayView data={data} />;
}
