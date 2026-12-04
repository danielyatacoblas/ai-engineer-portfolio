import { describe, expect, it } from "vitest";
import {
  bm25Idf,
  bm25Search,
  browserEmbedderDim,
  buildBm25,
  cosine,
  createEngine,
  fakeEmbed,
  fnv1a32,
  fold,
  highlight,
  reciprocalRank,
  recallAtK,
  rrfFuse,
  search,
  tokenize,
  words,
} from "./engine";

describe("tokenización", () => {
  it("pliega mayúsculas, tildes y eñes", () => {
    expect(fold("Política ÑANDÚ")).toBe("politica nandu");
    expect(words("¿Envío a Cusco? ¡Sí, 3 días!")).toEqual(["envio", "a", "cusco", "si", "3", "dias"]);
  });

  it("quita stopwords españolas pero conserva negaciones", () => {
    expect(tokenize("¿Cuántos días tengo para DEVOLVER un producto?")).toEqual(["dias", "devolver", "producto"]);
    expect(tokenize("¿Qué no cubre la garantía?")).toEqual(["no", "cubre", "garantia"]);
    expect(tokenize("el gato", new Set())).toEqual(["el", "gato"]);
  });
});

describe("BM25 (valores calculados a mano)", () => {
  // d1 = [gato, negro] (len 2), d2 = [gato, gato, blanco] (len 3), d3 = [perro, negro, grande] (len 3).
  // avgdl = 8/3, k1 = 1,2, b = 0,75.
  const index = buildBm25([
    { id: "d1", text: "El gato negro" },
    { id: "d2", text: "Gato, gato blanco" },
    { id: "d3", text: "Un perro negro y grande" },
  ]);

  it("cuenta longitudes sin stopwords", () => {
    expect(index.docLen).toEqual([2, 3, 3]);
    expect(index.avgdl).toBeCloseTo(8 / 3, 12);
  });

  it("idf de Lucene: ln(1 + (N - df + 0,5) / (df + 0,5))", () => {
    expect(bm25Idf(index, "gato")).toBeCloseTo(Math.log(1.6), 12); // df = 2
    expect(bm25Idf(index, "blanco")).toBeCloseTo(Math.log(1 + 2.5 / 1.5), 12); // df = 1
    expect(bm25Idf(index, "ausente")).toBeCloseTo(Math.log(1 + 3.5 / 0.5), 12); // df = 0
  });

  it("puntúa 'gato': d2 (tf 2) gana a d1 (tf 1); d3 no aparece", () => {
    // d1: norm = 1 + 1,2 · (0,25 + 0,75 · 2 / (8/3)) = 1,975  → ln(1,6) · 2,2 / 1,975 ≈ 0,52355
    // d2: norm = 2 + 1,2 · (0,25 + 0,75 · 3 / (8/3)) = 3,3125 → ln(1,6) · 2 · 2,2 / 3,3125 ≈ 0,62431
    const hits = bm25Search(index, "¿El gato?");
    expect(hits.map((h) => h.id)).toEqual(["d2", "d1"]);
    expect(hits[0].score).toBeCloseTo(0.62431, 5);
    expect(hits[1].score).toBeCloseTo(0.52355, 5);
  });

  it("suma términos y no cuenta dos veces un término repetido en la consulta", () => {
    // 'negro': df = 2. d1: ln(1,6) · 2,2 / 1,975. d3: norm = 1 + 1,2 · 1,09375 = 2,3125.
    const once = bm25Search(index, "gato negro");
    const twice = bm25Search(index, "gato negro negro");
    expect(twice).toEqual(once);
    const d1 = once.find((h) => h.id === "d1")!;
    expect(d1.score).toBeCloseTo(2 * ((Math.log(1.6) * 2.2) / 1.975), 10);
    const d3 = once.find((h) => h.id === "d3")!;
    expect(d3.score).toBeCloseTo((Math.log(1.6) * 2.2) / 2.3125, 10);
    expect(once[0].id).toBe("d1");
  });
});

describe("RRF", () => {
  it("suma 1 / (k + rank) y ordena", () => {
    const fused = rrfFuse(
      {
        bm25: [
          { id: "x", score: 9 },
          { id: "y", score: 5 },
          { id: "z", score: 1 },
        ],
        vector: [
          { id: "y", score: 0.9 },
          { id: "w", score: 0.8 },
        ],
      },
      60,
    );
    expect(fused.map((h) => h.id)).toEqual(["y", "x", "w", "z"]);
    expect(fused[0].rrf).toBeCloseTo(1 / 62 + 1 / 61, 12);
    expect(fused[0].byMethod).toEqual({ bm25: { score: 5, rank: 2 }, vector: { score: 0.9, rank: 1 } });
    expect(fused[3].rrf).toBeCloseTo(1 / 63, 12);
  });

  it("desempata por mejor rank y luego por id", () => {
    const fused = rrfFuse({ a: [{ id: "q", score: 1 }], b: [{ id: "p", score: 1 }] });
    expect(fused.map((h) => h.id)).toEqual(["p", "q"]);
  });
});

describe("embedder fake (réplica de ragmark/embed/fake.py)", () => {
  it("FNV-1a 32 sobre UTF-8 coincide con Python", () => {
    expect(fnv1a32("")).toBe(2166136261);
    expect(fnv1a32("w:hola")).toBe(654924946);
    expect(fnv1a32("c:#ñ#")).toBe(40929634);
  });

  it("reproduce los vectores de FakeEmbedder(256) en Python", () => {
    // Valores obtenidos con FakeEmbedder(256).embed_query(...) del proyecto real.
    const v = fakeEmbed("Política", 256);
    const nz = v.flatMap((x, i) => (x !== 0 ? [[i, Number(x.toFixed(6))]] : []));
    expect(nz).toEqual([
      [60, -0.228748],
      [83, -0.228748],
      [100, 0.228748],
      [116, 0.228748],
      [123, -0.228748],
      [182, -0.228748],
      [213, 0.762493],
      [225, 0.228748],
      [249, 0.228748],
    ]);
    const q = fakeEmbed("¿Cuántos días tengo para devolver un producto?", 256);
    const nzq = q.flatMap((x, i) => (x !== 0 ? [[i, Number(x.toFixed(6))]] : []));
    expect(nzq).toHaveLength(42);
    expect(nzq.slice(0, 8)).toEqual([
      [1, -0.097849],
      [7, -0.195698],
      [23, 0.326164],
      [29, -0.097849],
      [34, 0.097849],
      [36, 0.097849],
      [42, 0.097849],
      [55, 0.097849],
    ]);
  });

  it("es determinista, normalizado y respeta la dimensión", () => {
    const a = fakeEmbed("envío gratis a provincias", 64);
    expect(a).toHaveLength(64);
    expect(fakeEmbed("envío gratis a provincias", 64)).toEqual(a);
    expect(Math.hypot(...a)).toBeCloseTo(1, 12);
    expect(cosine(a, fakeEmbed("ENVIO gratis a provincias", 64))).toBeCloseTo(1, 12);
    expect(fakeEmbed("", 16).every((x) => x === 0)).toBe(true);
  });

  it("solo los specs fake se pueden embeber en el navegador", () => {
    expect(browserEmbedderDim("fake")).toBe(256);
    expect(browserEmbedderDim("fake:128")).toBe(128);
    expect(browserEmbedderDim("bge-m3")).toBeNull();
    expect(browserEmbedderDim("st:BAAI/bge-m3")).toBeNull();
  });
});

describe("búsqueda completa", () => {
  const chunks = [
    { id: "a#1", doc_id: "a", title: "A", text: "Devolver un producto en 30 días" },
    { id: "b#1", doc_id: "b", title: "B", text: "Envío gratis desde 199 soles" },
    { id: "c#1", doc_id: "c", title: "C", text: "Garantía de 12 meses" },
  ];
  const vectors = { ids: chunks.map((c) => c.id), vectors: chunks.map((c) => fakeEmbed(c.text, 64)) };
  const engine = createEngine(chunks, {}, vectors);

  it("híbrido trae puntaje y rank de cada método", () => {
    const q = "¿Puedo devolver el producto?";
    const r = search(engine, q, { method: "hybrid", queryVector: fakeEmbed(q, 64) });
    expect(r.method).toBe("hybrid");
    expect(r.hits[0].chunk.id).toBe("a#1");
    expect(r.hits[0].bm25?.rank).toBe(1);
    expect(r.hits[0].vector?.rank).toBe(1);
    expect(r.hits[0].rrf?.score).toBeCloseTo(2 / 61, 12);
    expect(r.terms).toEqual(["devolver", "producto"]);
  });

  it("sin vector de consulta cae a BM25", () => {
    const r = search(engine, "garantía", { method: "hybrid", queryVector: null });
    expect(r.method).toBe("bm25");
    expect(r.hits.map((h) => h.chunk.id)).toEqual(["c#1"]);
    expect(r.hits[0].vector).toBeNull();
  });
});

describe("resaltado y métricas", () => {
  it("marca palabras del texto original cuyo plegado coincide", () => {
    expect(highlight("La Garantía cubre 12 meses.", ["garantia", "meses"])).toEqual([
      { text: "La ", hit: false },
      { text: "Garantía", hit: true },
      { text: " cubre 12 ", hit: false },
      { text: "meses", hit: true },
      { text: ".", hit: false },
    ]);
  });

  it("recall@k y reciprocal rank a nivel documento", () => {
    expect(recallAtK(["a", "b", "c"], ["c", "z"], 3)).toBe(0.5);
    expect(recallAtK(["a", "b", "c"], ["c"], 2)).toBe(0);
    expect(reciprocalRank(["a", "b", "c"], ["c"])).toBeCloseTo(1 / 3, 12);
    expect(reciprocalRank(["a"], ["z"])).toBe(0);
  });
});
