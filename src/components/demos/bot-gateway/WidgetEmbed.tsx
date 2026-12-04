"use client";

// Widget web embebido. Lo que se monta sale de leer widget.js en el servidor (detectWidget):
// nombre del custom element, si es módulo ES, atributos y modos. El script se carga una sola
// vez (por id) y el elemento se crea a mano con setAttribute, para que los atributos estén
// puestos antes de que el componente arranque (lee `mode` y `src` al conectarse).

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { WidgetInfo, WidgetMode } from "@/lib/bot-gateway/adapt";

const noopSubscribe = () => () => {};
const SCRIPT_ID = "bot-gateway-widget";
const LOAD_TIMEOUT_MS = 10000;

interface Props {
  /** Ruta pública de widget.js (demoUrl("bot-gateway", "widget/widget.js")). */
  src: string;
  info: WidgetInfo;
  /** Conversación grabada para el modo replay (ruta pública), si el export trae una compatible. */
  replaySrc: string | null;
  heading: string;
}

const MODE_ORDER: WidgetMode[] = ["replay", "mock", "live"];

const MODE_LABEL: Record<WidgetMode, string> = {
  replay: "Conversación grabada",
  mock: "Simulado en el navegador",
  live: "En vivo",
};

/** Colores del sitio para las variables CSS del widget (se heredan dentro del shadow DOM). */
const THEME_VARS: Record<string, string> = {
  "--bgc-accent": "var(--accent-gateway)",
  "--bgc-bg": "var(--surface)",
  "--bgc-fg": "var(--fg)",
  "--bgc-muted": "var(--muted)",
  "--bgc-bot-bg": "var(--surface-2)",
  "--bgc-user-fg": "var(--bg)",
  "--bgc-border": "var(--border)",
  "--bgc-height": "500px",
};

function attrString(attrs: Record<string, string>): string {
  return Object.entries(attrs)
    .map(([k, v]) => (v === "" ? ` ${k}` : ` ${k}="${v}"`))
    .join("");
}

export function WidgetEmbed({ src, info, replaySrc, heading }: Props) {
  // Orden de pantalla: primero lo grabado por el export, luego lo simulado y al final lo que necesita backend.
  const modes = MODE_ORDER.filter((m) => info.modes.includes(m));
  const usable = modes.filter((m) => m !== "live" && (m !== "replay" || replaySrc));
  const [mode, setMode] = useState<WidgetMode | null>(usable[0] ?? null);
  const [status, setStatus] = useState<"cargando" | "listo" | "error">("cargando");
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  // Origen del sitio solo en el navegador; en el servidor el snippet usa la ruta relativa.
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "",
  );

  const has = (a: string) => info.attributes.includes(a);

  /** Atributos del elemento montado en esta página. */
  const attrs = useMemo(() => {
    const a: Record<string, string> = {};
    if (mode) a.mode = mode;
    if (mode === "replay" && replaySrc) a.src = replaySrc;
    if (info.attributes.includes("heading")) a.heading = heading;
    if (info.attributes.includes("theme")) a.theme = "auto";
    return a;
  }, [mode, replaySrc, heading, info.attributes]);
  const attrsKey = JSON.stringify(attrs);

  // Carga del script, una vez por página.
  useEffect(() => {
    let done = false;
    let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = SCRIPT_ID;
      if (info.module) script.type = "module";
      else script.defer = true;
      script.src = src;
      document.head.appendChild(script);
    }
    const fail = () => {
      if (!done) setStatus("error");
    };
    script.addEventListener("error", fail);
    const timer = window.setTimeout(fail, LOAD_TIMEOUT_MS);
    customElements.whenDefined(info.tag).then(() => {
      window.clearTimeout(timer);
      if (!done) setStatus("listo");
    });
    return () => {
      done = true;
      window.clearTimeout(timer);
      script?.removeEventListener("error", fail);
    };
  }, [src, info.module, info.tag]);

  // Montaje del elemento: se recrea al cambiar de modo (el widget lee el modo al conectarse).
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const node = document.createElement(info.tag);
    for (const [k, v] of Object.entries(JSON.parse(attrsKey) as Record<string, string>)) node.setAttribute(k, v);
    el.replaceChildren(node);
    return () => node.remove();
  }, [info.tag, attrsKey]);

  const scriptTag = info.module
    ? `<script type="module" src="${origin}${src}"></script>`
    : `<script src="${origin}${src}" defer></script>`;
  const snippetAttrs: Record<string, string> = { ...attrs };
  if (snippetAttrs.src) snippetAttrs.src = `${origin}${snippetAttrs.src}`;
  if (has("accent")) snippetAttrs.accent = "#6d4fd8";
  const lines = [scriptTag, `<${info.tag}${attrString(snippetAttrs)}></${info.tag}>`];
  if (info.modes.includes("live")) {
    lines.push(`<!-- En vivo: <${info.tag} mode="live" endpoint="https://tu-gateway.ejemplo.com"></${info.tag}> -->`);
  }
  const snippet = lines.join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const themeStyle: CSSProperties = Object.fromEntries(
    Object.entries(THEME_VARS).filter(([k]) => k === "--bgc-height" || info.cssVars.includes(k)),
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        {info.modes.length > 0 ? (
          <>
            <p className="text-sm leading-relaxed text-muted">
              El canal web es un web component sin dependencias, con shadow DOM
              {info.module ? ", cargado como módulo ES" : ""}. Muestra siempre de dónde salen las respuestas. Aquí no hay
              gateway desplegado: puedes reproducir la conversación grabada por el export o probar el modo simulado, que
              responde con reglas fijas en tu navegador.
            </p>
            <div role="radiogroup" aria-label="Modo del widget" className="flex flex-wrap gap-1.5">
              {modes.map((m) => {
                const disabled = !usable.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    disabled={disabled}
                    onClick={() => setMode(m)}
                    className={`rounded-lg border px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                      mode === m ? "border-gateway/50 bg-gateway/15 text-gateway" : "border-border text-muted hover:border-border-strong"
                    }`}
                  >
                    {MODE_LABEL[m]}
                    <span className="ml-1.5 font-mono text-[11px] text-faint">mode=&quot;{m}&quot;</span>
                  </button>
                );
              })}
            </div>
            <ul className="flex flex-col gap-1 text-xs text-muted">
              {info.modes.includes("replay") ? (
                <li>
                  <span className="font-mono text-fg">replay</span>:{" "}
                  {replaySrc ? (
                    <>
                      reproduce <span className="font-mono text-fg">{replaySrc.split("/").pop()}</span>, la conversación del
                      canal web grabada por el export. Usa Siguiente o Reproducir dentro del widget.
                    </>
                  ) : (
                    "no hay conversación grabada compatible en los datos."
                  )}
                </li>
              ) : null}
              {info.modes.includes("mock") ? (
                <li>
                  <span className="font-mono text-fg">mock</span>: sin LLM y sin red; repite lo que escribes y recuerda tu
                  nombre. Prueba «hola», «me llamo Ana» y «¿cómo me llamo?».
                </li>
              ) : null}
              {info.modes.includes("live") ? (
                <li>
                  <span className="font-mono text-fg">live</span>: desactivado. Necesita un gateway desplegado (
                  <span className="font-mono text-fg">endpoint</span>, sesión firmada y SSE) y aquí no hay ninguno.
                </li>
              ) : null}
            </ul>
          </>
        ) : (
          <p className="text-sm leading-relaxed text-muted">
            El canal web es un web component sin dependencias, con shadow DOM. Se instala con dos líneas en cualquier
            página. Esta copia responde con <span className="text-fg">respuestas grabadas</span> por palabras clave: no
            llama a ningún servidor ni guarda lo que escribas. Prueba: «¿dónde quedan?», «¿hacen envíos?» o «quiero
            hablar con una persona».
          </p>
        )}
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="eyebrow">Snippet</span>
            <button
              type="button"
              onClick={copy}
              className="rounded-md border border-border px-2 py-0.5 text-xs text-muted hover:border-border-strong hover:text-fg"
            >
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <pre className="code overflow-x-auto p-3">
            <code className="block text-xs leading-relaxed">{snippet}</code>
          </pre>
          <p className="sr-only" aria-live="polite">
            {copied ? "Snippet copiado al portapapeles" : ""}
          </p>
        </div>
        {info.attributes.length > 0 ? (
          <p className="text-xs text-muted">
            Atributos que lee el componente:{" "}
            {info.attributes.map((a, i) => (
              <span key={a}>
                {i > 0 ? " · " : ""}
                <span className="font-mono text-fg">{a}</span>
              </span>
            ))}
            .{" "}
            {info.cssVars.length > 0 ? (
              <>
                Estilo con variables CSS <span className="font-mono text-fg">{info.cssVars.join(", ")}</span>.
              </>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="relative min-h-[500px] min-w-0" style={themeStyle}>
        <div ref={host} />
        {status !== "listo" ? (
          <div
            role="status"
            className="absolute inset-0 grid place-items-center rounded-[14px] border border-border bg-surface p-4 text-center text-sm text-muted"
          >
            {status === "error" ? `No se pudo cargar widget.js o no definió <${info.tag}>.` : "Cargando widget…"}
          </div>
        ) : null}
      </div>
    </div>
  );
}
