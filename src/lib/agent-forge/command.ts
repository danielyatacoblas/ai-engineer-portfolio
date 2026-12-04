// Arma el comando `forge` equivalente, solo como texto (la demo nunca lo ejecuta).

/** Cita un argumento para shell POSIX solo si hace falta. */
export function shellQuote(arg: string): string {
  if (/^[A-Za-z0-9_./:@=+-]+$/.test(arg)) return arg;
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

export interface ForgeRunOptions {
  file?: string;
  provider?: string | null;
  model?: string | null;
  input?: string;
}

/** `forge run agent.yaml --provider … --model … --input …` (flags del CLI real). */
export function forgeRunCommand({ file = "agent.yaml", provider, model, input = "Hola" }: ForgeRunOptions): string {
  const parts = ["forge", "run", shellQuote(file)];
  if (provider) parts.push("--provider", shellQuote(provider));
  if (model) parts.push("--model", shellQuote(model));
  parts.push("--input", shellQuote(input));
  return parts.join(" ");
}

/** Lee provider e id de un agent.yaml ya parseado, sin asumir que es válido. */
export function modelOf(value: unknown): { provider: string | null; model: string | null } {
  const m = (value as { model?: { provider?: unknown; id?: unknown } } | null)?.model;
  return {
    provider: typeof m?.provider === "string" ? m.provider : null,
    model: typeof m?.id === "string" ? m.id : null,
  };
}
