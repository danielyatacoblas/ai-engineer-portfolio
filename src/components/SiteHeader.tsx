import Link from "next/link";
import { PROJECTS } from "@/lib/projects";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-medium tracking-tight">
          <span aria-hidden className="grid h-6 w-6 place-items-center rounded-md border border-border-strong font-mono text-[11px]">
            DY
          </span>
          <span className="sr-only sm:not-sr-only">danielyatacoblas</span>
        </Link>
        <nav aria-label="Proyectos" className="ml-auto flex items-center gap-1 overflow-x-auto text-sm">
          {PROJECTS.map((p) => (
            <Link
              key={p.slug}
              href={`/proyectos/${p.slug}`}
              aria-label={`${p.order}. ${p.name}`}
              className="whitespace-nowrap rounded-md px-2 py-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <span className="sm:hidden">{p.order}</span>
              <span className="hidden sm:inline">{p.name}</span>
            </Link>
          ))}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
