// Vista de la demo de Bot Gateway con los datos ya normalizados (adapt.ts).
// Sin hooks ni lectura de disco: la usa index.tsx y se puede renderizar en tests.

import { PendingRealRun, SourceBadge } from "@/components/SourceBadge";
import type { BotGatewayData } from "@/lib/bot-gateway/adapt";
import { degradationNotes } from "@/lib/bot-gateway/degrade";
import { demoUrl } from "@/lib/contract";
import { ChannelsDemo } from "./ChannelsDemo";
import { WidgetEmbed } from "./WidgetEmbed";

const SLUG = "bot-gateway" as const;

export function BotGatewayView({ data }: { data: BotGatewayData }) {
  const { conversations, traces, sources, honesty, paid, widget } = data;
  const fromExport = conversations[0]?.format === "export";
  const degrades = conversations.some((c) => c.turns.some((t) => degradationNotes(t.outbound.parts, c.capabilities).length > 0));
  const note = conversations.find((c) => c.note)?.note;

  return (
    <div className="flex flex-col gap-12">
      <section aria-labelledby="bg-canales" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-3xl">
            <p className="eyebrow"><span className="text-gateway">01</span> · Un agente, muchos canales</p>
            <h3 id="bg-canales" className="mt-1 text-xl font-semibold tracking-tight">
              El mismo mensaje normalizado, pintado por cada canal
            </h3>
            <p className="mt-1 text-sm text-muted">
              El agente responde una sola vez con partes normalizadas. Cada adaptador declara sus capacidades y degrada lo
              que no soporta.{" "}
              {degrades
                ? "En este escenario se ve: 4 botones pasan a lista numerada en WhatsApp y la ubicación pasa a texto en Slack, Discord y el widget."
                : "En esta corrida el agente responde solo texto, así que no hay degradación visible; las capacidades de cada canal son las que declara su adaptador."}{" "}
              Canales simulados: no hay cuentas ni bots reales.
            </p>
            {fromExport ? (
              <p className="mt-1 text-sm text-muted">
                Datos del export real del proyecto: webhooks con la forma de cada plataforma, firma verificada (y redactada
                aquí), mensaje normalizado y llamadas salientes grabadas.
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sources.map((s) => (
              <SourceBadge key={s} source={s} />
            ))}
            {paid.filter((p) => p.pending).map((p) => (
              <PendingRealRun key={p.provider} provider={p.provider} />
            ))}
          </div>
        </div>
        {honesty.honesty || honesty.repoStatus || note ? (
          <div className="flex flex-col gap-1 rounded-lg border border-dashed border-border-strong px-3 py-2 text-xs leading-5 text-muted">
            {honesty.honesty ? (
              <p>
                <span className="font-medium text-fg">Honestidad:</span> {honesty.honesty}
              </p>
            ) : null}
            {note ? (
              <p>
                <span className="font-medium text-fg">Cómo se grabó:</span> {note}
              </p>
            ) : null}
            {honesty.repoStatus ? (
              <p>
                <span className="font-medium text-fg">Repositorio:</span> {honesty.repoStatus}
              </p>
            ) : null}
          </div>
        ) : null}
        {conversations.length > 0 ? (
          <ChannelsDemo conversations={conversations} traces={traces} />
        ) : (
          <p className="card p-6 text-muted">No hay conversaciones en el manifiesto.</p>
        )}
      </section>

      {widget ? (
        <section aria-labelledby="bg-widget" className="flex flex-col gap-4">
          <div className="max-w-3xl">
            <p className="eyebrow"><span className="text-gateway">02</span> · Widget web embebido</p>
            <h3 id="bg-widget" className="mt-1 text-xl font-semibold tracking-tight">
              {`<${widget.info.tag}>`} funcionando en esta página
            </h3>
          </div>
          <WidgetEmbed
            src={demoUrl(SLUG, widget.path)}
            info={widget.info}
            replaySrc={widget.replayPath ? demoUrl(SLUG, widget.replayPath) : null}
            heading={fromExport ? "Bot Gateway · demo" : (conversations[0]?.business ?? "Asistente")}
          />
        </section>
      ) : null}
    </div>
  );
}
