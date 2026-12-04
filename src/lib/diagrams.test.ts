import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROJECTS } from "./projects";

// Si cambias el Mermaid de un proyecto, regenera los SVG: README, "Diagramas".
describe("diagramas pre-renderizados al día", () => {
  for (const p of PROJECTS) {
    it(p.slug, () => {
      const svg = readFileSync(path.join(__dirname, "..", "diagrams", `${p.slug}.svg`), "utf8");
      const hash = createHash("sha1").update(p.mermaid).digest("hex");
      expect(svg).toContain(`data-source-hash="${hash}"`);
      expect(svg).not.toMatch(/#a1000\d/i);
    });
  }
});
