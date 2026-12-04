import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 py-24 sm:px-6">
      <p className="eyebrow">404</p>
      <h1 className="text-4xl font-semibold tracking-tight">Esta página no existe</h1>
      <p className="text-muted">Quizá buscabas uno de los cuatro proyectos de la serie.</p>
      <Link href="/" className="rounded-lg border border-border-strong px-4 py-2 text-sm hover:bg-surface-2">
        Volver al inicio
      </Link>
    </section>
  );
}
