// Fuente única de los repositorios de GitHub que enlaza el sitio.
// Al publicar un repo, cambia su `published` a true: la página pasa de
// "próximamente" al enlace real. `npm run check-repos` compara esto con GitHub.

export const GITHUB_USER = "danielyatacoblas";

export interface RepoInfo {
  /** Nombre del repo en github.com/danielyatacoblas/<name>. */
  name: string;
  /** true solo cuando el repo existe y es público. */
  published: boolean;
}

export const REPOS = {
  "agent-forge": { name: "agent-forge", published: false },
  ragmark: { name: "ragmark", published: false },
  "bot-gateway": { name: "bot-gateway", published: true },
  "agent-arena": { name: "agent-arena", published: false },
  /** Este sitio. */
  hub: { name: "ai-engineer-portfolio", published: true },
} as const satisfies Record<string, RepoInfo>;

export type RepoKey = keyof typeof REPOS;

export function repoUrl(key: RepoKey): string {
  return `https://github.com/${GITHUB_USER}/${REPOS[key].name}`;
}

/** URL del repo si está publicado; si no, null (la UI muestra "próximamente"). */
export function publishedRepoUrl(key: RepoKey): string | null {
  return REPOS[key].published ? repoUrl(key) : null;
}
