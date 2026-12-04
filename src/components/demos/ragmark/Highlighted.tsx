import { highlight } from "@/lib/ragmark/engine";

/** Texto de un chunk con los términos de la consulta resaltados. */
export function Highlighted({ text, terms }: { text: string; terms: readonly string[] }) {
  if (!terms.length) return <>{text}</>;
  return (
    <>
      {highlight(text, terms).map((s, i) =>
        s.hit ? (
          <mark key={i} className="rounded-sm bg-rag/20 px-0.5 text-fg">
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

/** Formato corto de puntajes: BM25 con 2 decimales, coseno con 3, RRF con 4. */
export function fmtScore(kind: "bm25" | "vector" | "rrf", n: number | null | undefined): string {
  if (n == null) return "—";
  return n.toFixed(kind === "bm25" ? 2 : kind === "vector" ? 3 : 4);
}
