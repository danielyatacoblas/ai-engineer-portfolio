import { GITHUB_USER } from "@/lib/projects";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Hecho por{" "}
          <a href="https://github.com/danielyatacoblas" className="text-fg underline decoration-border-strong underline-offset-4 hover:decoration-fg">
            {GITHUB_USER}
          </a>{" "}
          · Código Apache-2.0 ·{" "}
          <a href="https://github.com/danielyatacoblas/ai-engineer-portfolio" className="underline decoration-border-strong underline-offset-4 hover:text-fg">
            código de este sitio
          </a>
        </p>
        <p className="font-mono text-xs text-faint">
          Sin APIs pagas: todo corre en tu navegador o viene grabado, con su origen a la vista.
        </p>
      </div>
    </footer>
  );
}
