// Degradación por capacidades. Copia fiel de
// portafolio-bot-gateway/packages/core/src/capabilities.ts (degrade y splitText),
// más una explicación legible de qué cambió, para la UI.

import type { Capabilities, Channel, Part } from "./types";

/**
 * Capacidades declaradas por cada adaptador real (packages/channel-*), copiadas aquí.
 * Si cambian en el proyecto, el export real trae las nuevas en cada conversación.
 */
export const CHANNEL_CAPABILITIES: Record<Channel, Capabilities> = {
  whatsapp: { maxButtons: 3, image: true, audio: true, location: true, maxTextLength: 4096 },
  telegram: { maxButtons: 8, image: true, audio: false, location: true, maxTextLength: 4096 },
  slack: { maxButtons: 5, image: true, audio: false, location: false, maxTextLength: 3000 },
  discord: { maxButtons: 5, image: true, audio: false, location: false, maxTextLength: 2000 },
  web: { maxButtons: 4, image: true, audio: false, location: false, maxTextLength: 2000 },
  sim: { maxButtons: 3, image: true, audio: false, location: true, maxTextLength: 4096 },
};

/**
 * Adapta las partes a lo que el canal soporta, sin perder información:
 * botones a lista numerada, imagen/audio/ubicación a texto, texto largo partido.
 */
export function degrade(parts: Part[], caps: Capabilities): Part[] {
  const out: Part[] = [];
  for (const p of parts) {
    switch (p.type) {
      case "buttons":
        if (caps.maxButtons >= p.options.length) out.push(p);
        else
          out.push({
            type: "text",
            text: `${p.text}\n${p.options.map((o, i) => `${i + 1}. ${o.label}`).join("\n")}`,
          });
        break;
      case "image":
        out.push(caps.image ? p : { type: "text", text: `${p.caption ?? "Imagen"}: ${p.url}` });
        break;
      case "audio":
        out.push(caps.audio ? p : { type: "text", text: p.transcript ?? `Audio: ${p.url}` });
        break;
      case "location":
        out.push(
          caps.location
            ? p
            : {
                type: "text",
                text: `${p.label ? `${p.label} ` : ""}(${p.lat}, ${p.lng})`,
              },
        );
        break;
      default:
        out.push(p);
    }
  }
  return out.flatMap((p): Part[] =>
    p.type === "text" ? splitText(p.text, caps.maxTextLength).map((text) => ({ type: "text", text })) : [p],
  );
}

/** Parte un texto en trozos de `max` caracteres, prefiriendo cortar en salto de línea o espacio. */
export function splitText(text: string, max: number): string[] {
  if (max <= 0) throw new Error("maxTextLength debe ser mayor que 0");
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n", max);
    if (cut <= 0) cut = rest.lastIndexOf(" ", max);
    if (cut <= 0) cut = max;
    chunks.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  chunks.push(rest);
  return chunks;
}

export interface DegradationNote {
  part: Part["type"];
  /** Qué hizo el adaptador, en una frase. */
  text: string;
}

/** Lista legible de lo que `degrade` cambió para este canal. Vacía si nada cambió. */
export function degradationNotes(parts: Part[], caps: Capabilities): DegradationNote[] {
  const notes: DegradationNote[] = [];
  for (const p of parts) {
    switch (p.type) {
      case "buttons":
        if (caps.maxButtons < p.options.length)
          notes.push({
            part: "buttons",
            text:
              caps.maxButtons === 0
                ? `${p.options.length} botones → lista numerada (el canal no tiene botones)`
                : `${p.options.length} botones → lista numerada (máx. ${caps.maxButtons} por mensaje)`,
          });
        break;
      case "image":
        if (!caps.image) notes.push({ part: "image", text: "imagen → texto con enlace" });
        break;
      case "audio":
        if (!caps.audio) notes.push({ part: "audio", text: "audio → transcripción en texto" });
        break;
      case "location":
        if (!caps.location) notes.push({ part: "location", text: "ubicación → texto con coordenadas" });
        break;
      case "text": {
        const n = splitText(p.text, caps.maxTextLength).length;
        if (n > 1) notes.push({ part: "text", text: `texto partido en ${n} mensajes (límite ${caps.maxTextLength})` });
        break;
      }
    }
  }
  return notes;
}
