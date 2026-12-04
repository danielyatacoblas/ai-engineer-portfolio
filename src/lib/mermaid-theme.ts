// Colores marcadores para pre-renderizar Mermaid: después del render se
// reemplazan por variables CSS, así un solo SVG sirve en modo claro y oscuro.
export const MERMAID_PLACEHOLDERS: Record<string, string> = {
  "#a10001": "var(--surface)",
  "#a10002": "var(--surface-2)",
  "#a10003": "var(--fg)",
  "#a10004": "var(--border-strong)",
  "#a10005": "var(--faint)",
  "#a10006": "var(--bg)",
  "#a10007": "var(--border)",
};

export const MERMAID_THEME_VARIABLES = {
  darkMode: true,
  background: "#a10001",
  primaryColor: "#a10002",
  primaryTextColor: "#a10003",
  primaryBorderColor: "#a10004",
  lineColor: "#a10005",
  secondaryColor: "#a10001",
  tertiaryColor: "#a10001",
  clusterBkg: "#a10006",
  clusterBorder: "#a10007",
  edgeLabelBackground: "#a10001",
  nodeTextColor: "#a10003",
  textColor: "#a10003",
  titleColor: "#a10003",
  fontSize: "14px",
};

// Colores que Mermaid deriva de los marcadores (inversos, transparencias, degradados).
const DERIVED: [RegExp, string][] = [
  [/#5efffe/gi, "var(--faint)"],
  [/rgba\(161,\s*0,\s*1,\s*0\.5\)/g, "color-mix(in srgb, var(--surface) 50%, transparent)"],
  [/hsl\(359\.[0-9]+,\s*60%,\s*41\.[0-9]+%\)/g, "var(--border-strong)"],
];

export function placeholdersToVars(svg: string): string {
  let out = svg;
  for (const [re, v] of DERIVED) out = out.replace(re, v);
  for (const [hex, v] of Object.entries(MERMAID_PLACEHOLDERS)) {
    out = out.replace(new RegExp(hex, "gi"), v);
  }
  return out;
}

/** SHA-1 hex del texto Mermaid: detecta SVG desactualizados. */
export async function chartHash(chart: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(chart));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
