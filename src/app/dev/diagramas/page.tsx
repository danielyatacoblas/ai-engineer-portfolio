import { notFound } from "next/navigation";
import { PROJECTS } from "@/lib/projects";
import { DiagramExporter } from "./DiagramExporter";

// Solo en desarrollo: renderiza los diagramas y deja los SVG en window.__diagramas
// para guardarlos en src/diagrams/ (ver README, "Diagramas").
export default function DiagramasDev() {
  if (process.env.NODE_ENV === "production") notFound();
  return <DiagramExporter charts={PROJECTS.map((p) => ({ slug: p.slug, chart: p.mermaid }))} />;
}
