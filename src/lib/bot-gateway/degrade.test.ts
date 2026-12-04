import { describe, expect, it } from "vitest";
import { CHANNEL_CAPABILITIES, degradationNotes, degrade, splitText } from "./degrade";
import type { Capabilities, Part } from "./types";

const MENU: Part = {
  type: "buttons",
  text: "¿Qué quieres hacer?",
  options: [
    { id: "a", label: "Ver cafés" },
    { id: "b", label: "Ubicación y horario" },
    { id: "c", label: "Envíos" },
    { id: "d", label: "Hablar con una persona" },
  ],
};

const caps = (over: Partial<Capabilities> = {}): Capabilities => ({
  maxButtons: 4,
  image: true,
  audio: true,
  location: true,
  maxTextLength: 4096,
  ...over,
});

describe("degrade: botones", () => {
  it("deja los botones si el canal admite esa cantidad", () => {
    expect(degrade([MENU], caps({ maxButtons: 4 }))).toEqual([MENU]);
  });

  it("pasa a lista numerada si hay más botones que el máximo", () => {
    expect(degrade([MENU], caps({ maxButtons: 3 }))).toEqual([
      {
        type: "text",
        text: "¿Qué quieres hacer?\n1. Ver cafés\n2. Ubicación y horario\n3. Envíos\n4. Hablar con una persona",
      },
    ]);
  });

  it("pasa a lista numerada en un canal sin botones", () => {
    const [p] = degrade([MENU], caps({ maxButtons: 0 }));
    expect(p.type).toBe("text");
    expect(degradationNotes([MENU], caps({ maxButtons: 0 }))[0].text).toContain("no tiene botones");
  });

  it("WhatsApp (3 botones) degrada el menú de 4; el resto de canales no", () => {
    expect(degrade([MENU], CHANNEL_CAPABILITIES.whatsapp)[0].type).toBe("text");
    for (const ch of ["telegram", "slack", "discord", "web"] as const) {
      expect(degrade([MENU], CHANNEL_CAPABILITIES[ch])[0].type).toBe("buttons");
    }
  });
});

describe("degrade: medios y ubicación", () => {
  it("ubicación a texto con coordenadas si el canal no la soporta", () => {
    const loc: Part = { type: "location", lat: -12.12, lng: -77.03, label: "Tienda" };
    expect(degrade([loc], caps({ location: false }))).toEqual([{ type: "text", text: "Tienda (-12.12, -77.03)" }]);
    expect(degrade([loc], caps())).toEqual([loc]);
  });

  it("imagen a texto con enlace y audio a transcripción", () => {
    const img: Part = { type: "image", url: "https://x.example/a.jpg", mime: "image/jpeg", caption: "Foto" };
    const aud: Part = { type: "audio", url: "https://x.example/a.ogg", mime: "audio/ogg", transcript: "hola" };
    expect(degrade([img, aud], caps({ image: false, audio: false }))).toEqual([
      { type: "text", text: "Foto: https://x.example/a.jpg" },
      { type: "text", text: "hola" },
    ]);
  });
});

describe("degrade: límite de texto", () => {
  it("parte el texto largo en trozos que respetan el límite", () => {
    const text = Array.from({ length: 30 }, (_, i) => `palabra${i}`).join(" ");
    const out = degrade([{ type: "text", text }], caps({ maxTextLength: 50 }));
    expect(out.length).toBeGreaterThan(1);
    for (const p of out) {
      expect(p.type).toBe("text");
      if (p.type === "text") expect(p.text.length).toBeLessThanOrEqual(50);
    }
    // No se pierde contenido.
    expect(out.map((p) => (p.type === "text" ? p.text : "")).join(" ")).toBe(text);
  });

  it("prefiere cortar en salto de línea", () => {
    expect(splitText("aaaa\nbbbb", 6)).toEqual(["aaaa", "bbbb"]);
  });

  it("corta duro si no hay espacios", () => {
    expect(splitText("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });

  it("la lista numerada degradada también respeta el límite", () => {
    const out = degrade([MENU], caps({ maxButtons: 0, maxTextLength: 30 }));
    expect(out.length).toBeGreaterThan(1);
    expect(out.every((p) => p.type === "text" && p.text.length <= 30)).toBe(true);
  });

  it("rechaza un límite no positivo", () => {
    expect(() => splitText("x", 0)).toThrow();
  });
});
