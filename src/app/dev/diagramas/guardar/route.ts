import { writeFile } from "node:fs/promises";
import path from "node:path";
import { SLUGS, type Slug } from "@/lib/contract";

// Solo en desarrollo: guarda los SVG exportados en src/diagrams/<slug>.svg.
export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return new Response("No disponible", { status: 404 });
  const body = (await req.json()) as Record<string, string>;
  const saved: string[] = [];
  for (const [slug, svg] of Object.entries(body)) {
    if (!SLUGS.includes(slug as Slug) || !svg.startsWith("<svg")) continue;
    await writeFile(path.join(process.cwd(), "src", "diagrams", `${slug}.svg`), svg + "\n", "utf8");
    saved.push(slug);
  }
  return Response.json({ saved });
}
