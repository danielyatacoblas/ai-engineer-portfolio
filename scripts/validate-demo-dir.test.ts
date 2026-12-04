import path from "node:path";
import { describe, expect, it } from "vitest";
import { SLUGS } from "../src/lib/contract";
import { validateDemoDir } from "./validate-demo-dir";

// Los fixtures de cada proyecto deben cumplir el contrato (CONTRATO-DEMO.md).
describe("fixtures cumplen el contrato", () => {
  for (const slug of SLUGS) {
    it(slug, () => {
      expect(validateDemoDir(path.join(__dirname, "..", "fixtures", slug), slug)).toEqual([]);
    });
  }
});
