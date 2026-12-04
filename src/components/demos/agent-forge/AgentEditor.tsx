"use client";

import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { SourceBadge } from "@/components/SourceBadge";
import { CAPABILITIES } from "@/lib/agent-forge/capabilities";
import { forgeRunCommand, modelOf } from "@/lib/agent-forge/command";
import { validateAgentYaml, type Issue, type IssueKind, type ValidationResult } from "@/lib/agent-forge/validate";
import { CodeEditor } from "./CodeEditor";
import { CommandBlock } from "./CommandBlock";

export interface AgentExample {
  id: string;
  title: string;
  source: string;
  path: string;
  text: string;
}

const KIND_LABEL: Record<IssueKind, string> = {
  yaml: "YAML",
  schema: "schema",
  semantic: "regla",
};

const LINE_PX = 24; // leading-6 del editor

/** Editor de agent.yaml con validación en vivo (YAML + JSON Schema + reglas del proveedor). */
export function AgentEditor({
  schema,
  examples,
  initialResults = {},
}: {
  schema: object;
  examples: AgentExample[];
  /** Resultado precalculado en el servidor para cada ejemplo sin editar. */
  initialResults?: Record<string, ValidationResult>;
}) {
  const uid = useId();
  const editorId = `${uid}-yaml`;
  const statusId = `${uid}-status`;
  const textarea = useRef<HTMLTextAreaElement>(null);

  const [currentId, setCurrentId] = useState(examples[0]?.id ?? "");
  const current = examples.find((e) => e.id === currentId) ?? examples[0];
  const [text, setText] = useState(current?.text ?? "");
  const edited = current != null && text !== current.text;

  // La validación es barata, pero así escribir nunca se traba con textos largos.
  const deferred = useDeferredValue(text);
  const pre = current && deferred === current.text ? initialResults[current.id] : undefined;
  const result = useMemo(() => pre ?? validateAgentYaml(deferred, schema), [pre, deferred, schema]);
  const errorLines = useMemo(() => new Set(result.issues.map((i) => i.line)), [result]);

  const { provider, model } = modelOf(result.value);
  const caps = provider ? CAPABILITIES[provider] : undefined;
  const file = current ? current.path.split("/").pop()! : "agent.yaml";

  function pick(id: string) {
    const ex = examples.find((e) => e.id === id);
    if (!ex) return;
    setCurrentId(id);
    setText(ex.text);
  }

  function goTo(issue: Issue) {
    const ta = textarea.current;
    if (!ta) return;
    const lines = text.split("\n");
    let offset = 0;
    for (let i = 0; i < issue.line - 1 && i < lines.length; i++) offset += lines[i].length + 1;
    offset += Math.min(issue.col - 1, (lines[issue.line - 1] ?? "").length);
    ta.focus();
    ta.setSelectionRange(offset, offset);
    ta.scrollTop = Math.max(0, (issue.line - 1) * LINE_PX - ta.clientHeight / 3);
  }

  if (!current) {
    return <p className="card p-6 text-muted">No hay ejemplos de agent.yaml en el manifiesto.</p>;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ejemplos de agent.yaml">
        {examples.map((ex) => {
          const active = ex.id === current.id;
          return (
            <button
              key={ex.id}
              type="button"
              aria-pressed={active}
              onClick={() => pick(ex.id)}
              className={`max-w-full truncate rounded-lg border px-3 py-1.5 text-left text-sm transition-colors ${
                active ? "border-forge/60 bg-forge/10 text-fg" : "border-border text-muted hover:border-border-strong hover:text-fg"
              }`}
            >
              {ex.title}
            </button>
          );
        })}
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={editorId} className="font-mono text-sm text-muted">
              agents/{file}
              {edited ? <span className="ml-2 text-warn">· editado</span> : null}
            </label>
            <div className="flex items-center gap-2">
              <SourceBadge source={current.source} compact />
              <button
                type="button"
                onClick={() => setText(current.text)}
                disabled={!edited}
                className="rounded-md border border-border px-2 py-0.5 text-xs text-muted hover:border-border-strong hover:text-fg disabled:opacity-40"
              >
                Restablecer
              </button>
            </div>
          </div>
          <CodeEditor
            id={editorId}
            ref={textarea}
            value={text}
            onChange={setText}
            errorLines={errorLines}
            invalid={!result.ok}
            describedBy={statusId}
          />
          <p className="text-xs text-faint">
            Edita libremente: valida YAML, el JSON Schema de la spec (draft 2020-12) y las reglas de cada proveedor. Todo
            corre en tu navegador.
          </p>
        </div>

        <aside className="flex min-w-0 flex-col gap-3" aria-label="Resultado de la validación">
          <div
            id={statusId}
            role="status"
            aria-live="polite"
            className={`rounded-lg border px-3 py-2.5 ${
              result.ok ? "border-ok/40 bg-ok/10 text-ok" : "border-bad/40 bg-bad/10 text-bad"
            }`}
          >
            <p className="flex items-center gap-2 font-medium">
              <span aria-hidden className="font-mono text-lg leading-none">
                {result.ok ? "✓" : "✗"}
              </span>
              {result.ok
                ? "Válido"
                : `${result.issues.length} ${result.issues.length === 1 ? "problema" : "problemas"}`}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {result.ok
                ? "Cumple el schema y las capacidades del proveedor."
                : "Falla en validación, no en producción."}
            </p>
          </div>

          {result.issues.length > 0 ? (
            <ul className="flex max-h-80 flex-col gap-1.5 overflow-y-auto" aria-label="Problemas encontrados">
              {result.issues.map((issue, i) => (
                <li key={`${issue.line}-${issue.col}-${i}`}>
                  <button
                    type="button"
                    onClick={() => goTo(issue)}
                    className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-left hover:border-border-strong"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-faint">
                      <span className="text-bad">línea {issue.line}</span>
                      <span className="rounded border border-border px-1">{KIND_LABEL[issue.kind]}</span>
                      <span className="truncate">{issue.path}</span>
                    </span>
                    <span className="mt-0.5 block text-sm break-words text-fg">{issue.message}</span>
                    <span className="sr-only">. Ir a la línea {issue.line}.</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="rounded-lg border border-border px-3 py-2.5">
            <p className="eyebrow mb-1.5">Capacidades del proveedor</p>
            {caps ? (
              <>
                <p className="mb-1.5 truncate font-mono text-sm">{provider}</p>
                <dl className="grid grid-cols-3 gap-1 font-mono text-xs">
                  {(["tools", "caching", "thinking"] as const).map((k) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-faint">{k}</dt>
                      <dd className={caps[k] ? "text-ok" : "text-muted"}>{caps[k] ? "sí" : "no"}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="text-sm text-muted">Declara un model.provider válido para verlas.</p>
            )}
          </div>
        </aside>
      </div>

      <CommandBlock
        lines={[
          `forge validate ${file}`,
          forgeRunCommand({ file, provider, model, input: "Hola, ¿en qué estado está mi pedido?" }),
        ]}
      />
    </div>
  );
}
