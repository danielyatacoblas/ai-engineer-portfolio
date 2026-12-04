# Formato de los archivos propios de ragmark

Forma exacta que lee la plataforma (`portafolio-hub`). El `demo export` de `proyectos/portafolio-ragmark` debe escribir lo mismo en `demo/export/`. JSON en UTF-8, claves en snake_case. Tipos TypeScript: `src/lib/ragmark/types.ts`. Los fixtures de esta carpeta los genera `node src/lib/ragmark/build-fixtures.ts`.

`manifest.json` y `traces/<id>.json` siguen `CONTRATO-DEMO.md`. En el manifiesto, cada archivo propio va como item con `kind`: `corpus` (path `corpus/LICENSE.md`), `index` (`index/bm25.json`, `index/vectors.json`), `queries` (`queries.json`), `bench` (`bench.json`), `trace`. La plataforma toma el `source` de cada item para rotular índice, embeddings y corpus.

## corpus/

Documentos fuente (`*.md`) y `LICENSE.md` con la licencia del corpus y su origen. La plataforma no los parsea; se publican tal cual.

## index/bm25.json

```json
{
  "format": "ragmark-bm25/1",
  "k1": 1.2,
  "b": 0.75,
  "stopwords": ["a", "al", "..."],
  "tokenizer": "texto libre, solo informativo",
  "chunks": [
    { "id": "devoluciones.md#reembolso", "doc_id": "devoluciones.md", "title": "Política de devoluciones", "section": "Reembolso", "text": "Cuando el producto…" }
  ]
}
```

- Requeridos: `k1`, `b`, `chunks[].id`, `chunks[].doc_id`, `chunks[].title`, `chunks[].text`. `section` es opcional (ruta de encabezados).
- `text` es exactamente lo que se indexa y se embebe. El navegador reconstruye el índice BM25 desde `chunks[].text`; no lee postings.
- Tokenizador del navegador: minúsculas, NFKD, sin marcas diacríticas, palabras `\w+`, menos `stopwords`.
- `stopwords`: si la clave existe, se usa tal cual (plegada, sin tildes). `[]` las desactiva y reproduce el `tokenize` de Python (`retrieve/bm25.py`), que no quita stopwords. Si la clave falta, el navegador usa su lista española por defecto (`SPANISH_STOPWORDS` en `engine.ts`).
- Se pueden agregar los campos de `BM25Index.to_json()` (`ids`, `doc_len`, `postings`…): el navegador los ignora.
- Fórmula: idf de Lucene `ln(1 + (N - df + 0.5) / (df + 0.5))` y Okapi `idf · tf · (k1 + 1) / (tf + k1 · (1 - b + b · len / avgdl))`; un término repetido en la consulta cuenta una vez.

## index/vectors.json

```json
{
  "format": "ragmark-vectors/1",
  "embedder": "fake:256",
  "dim": 256,
  "normalized": true,
  "ids": ["devoluciones.md#plazo-y-condiciones", "..."],
  "vectors": [[0.0, -0.097849, "..."]]
}
```

- `embedder` usa el spec de `make_embedder`: `fake[:dim]`, `bge-m3`, `st:<modelo>`.
- `ids[i]` corresponde a `vectors[i]`; cada id existe en `bm25.json`. Vectores L2-normalizados; se recomienda redondear a 6 decimales.
- Solo `fake[:dim]` se calcula en el navegador (réplica exacta de `embed/fake.py` en `engine.ts`, verificada contra Python en los tests). Con otro embedder, la búsqueda libre cae a BM25 con el aviso "vector no disponible en el navegador con <embedder>; solo BM25", y las consultas grabadas usan su `query_vector`.
- La plataforma lo descarga desde el cliente (`/demos/ragmark/index/vectors.json`); no lo lee en el servidor.

## queries.json

```json
{
  "format": "ragmark-queries/1",
  "embedder": "fake:256",
  "method": "hybrid",
  "rrf_k": 60,
  "top_n": 20,
  "source": "synthetic",
  "queries": [
    {
      "id": "q01",
      "question": "¿Cuántos días tengo para devolver un producto?",
      "relevant_doc_ids": ["devoluciones.md"],
      "query_vector": [0.0, -0.097849, "..."],
      "retrieved": [
        { "chunk_id": "devoluciones.md#plazo-y-condiciones", "bm25": 4.1234, "bm25_rank": 1, "vector": 0.4567, "vector_rank": 1, "rrf": 0.03279, "rrf_rank": 1 }
      ],
      "answer": {
        "text": "Tienes 30 días… [1]. … [2].",
        "source": "synthetic",
        "model": null,
        "citations": [{ "marker": "[1]", "chunk_id": "devoluciones.md#plazo-y-condiciones" }],
        "trace_id": "ragmark-q01"
      }
    }
  ]
}
```

- `retrieved`: lo que entró al contexto, en orden `rrf_rank`. `bm25`/`vector` y sus ranks van en `null` si el chunk quedó fuera del top-`top_n` de ese método.
- `query_vector` (opcional): vector de la pregunta con el mismo `embedder` de `vectors.json`. Obligatorio en la práctica si el embedder no es `fake`.
- `answer.source` sigue el contrato: `synthetic`, `ollama:<modelo>` o `live:<proveedor>:<modelo>`. Nunca `live:*` sin corrida pagada aprobada.
- Cada `citations[].chunk_id` debe estar en `retrieved` (una respuesta solo cita su contexto). `marker` aparece literal en `text`.
- `answer` puede ser `null`. `trace_id` (opcional) apunta a una traza del manifiesto.

## bench.json

```json
{
  "format": "ragmark-bench/1",
  "generated_at": "2026-12-03T00:00:00Z",
  "source": "synthetic",
  "dataset": { "name": "ragmark-fixture-es", "lang": "es", "n_docs": 12, "n_chunks": 36, "n_questions": 10, "license": "CC0-1.0" },
  "notes": ["texto libre, una línea por nota"],
  "metrics": [
    { "key": "recall_at_5", "label": "Recall@5", "better": "higher", "note": "A nivel documento." },
    { "key": "mrr", "label": "MRR@10", "better": "higher" },
    { "key": "faithfulness", "label": "Faithfulness", "better": "higher" },
    { "key": "latency_p50_ms", "label": "Latencia p50", "better": "lower", "unit": "ms" },
    { "key": "usd_per_1k", "label": "USD / 1.000 consultas", "better": "lower", "unit": "USD" }
  ],
  "rows": [
    {
      "id": "C3", "config": "Híbrido RRF", "description": "…", "status": "ok", "source": "synthetic",
      "dataset": "ragmark-fixture-es (12 docs, 10 preguntas)", "n_questions": 10,
      "recall_at_5": 1, "mrr": 1, "faithfulness": null, "latency_p50_ms": 0.031, "usd_per_1k": 0,
      "null_reasons": { "faithfulness": "Requiere un juez LLM; esta corrida no genera respuestas." }
    },
    {
      "id": "V1", "config": "Vertex AI RAG Engine", "status": "pending",
      "pending_reason": "Pendiente: requiere gasto (Vertex AI).", "source": "synthetic", "dataset": "…",
      "n_questions": null, "recall_at_5": null, "mrr": null, "faithfulness": null, "latency_p50_ms": null, "usd_per_1k": null
    }
  ]
}
```

- `metrics[].key` ∈ `recall_at_5`, `mrr`, `faithfulness`, `latency_p50_ms`, `usd_per_1k`; el orden de `metrics` es el de las columnas.
- `status: "pending"` = no se corrió: todas las métricas en `null` y `pending_reason` obligatorio. La plataforma no inventa números.
- En filas `ok`, una métrica `null` se muestra "—" con el motivo de `null_reasons`.
- La plataforma marca la mejor celda por métrica entre filas `ok` (según `better`); si todas empatan, no marca ninguna.
- Con datos reales, agrega intervalos y hash de commit en `notes` hasta que la plataforma tenga columnas para ellos.
