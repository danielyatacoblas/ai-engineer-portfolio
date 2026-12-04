import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const root = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Sin archivos de instrucciones para asistentes de código en el repo.
  agentRules: false,
  partialPrefetching: true,
  // Las páginas leen public/demos/ con fs: se incluye en la función por si revalida en Vercel.
  outputFileTracingIncludes: {
    "/*": ["./public/demos/**/*"],
    "/proyectos/*": ["./public/demos/**/*", "./public/media/**/*", "./src/diagrams/**/*"],
  },
  turbopack: {
    root,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
