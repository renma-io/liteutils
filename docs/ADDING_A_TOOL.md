# Adding a tool

> The product target is defined in [`NORTHSTAR.md`](./NORTHSTAR.md): 12 drawers,
> 144 tools, and a `description` / `example` / `faq` contract for every public
> tool page. The manifest below still reflects the current schema; Phase 0
> updates it to the Northstar fields and drawer names.

The shell is catalog-driven. There is no route file or sitemap entry to edit per tool.

## 1. Add the manifest

Append to `packages/tools-catalog/src/catalog.json`:

```json
{
  "slug": "png-to-webp",
  "name": "PNG to WebP",
  "shortDescription": "Convert PNG images to WebP with a quality slider.",
  "primaryCategory": "image",
  "categories": ["image", "design"],
  "keywords": ["png", "webp", "convert"],
  "acceptMimes": ["image/png"],
  "acceptExtensions": [".png"],
  "engineId": "image",
  "archetype": "file-pipeline",
  "inputMode": "files",
  "capabilities": ["local-only"],
  "seoTitle": "Convert PNG to WebP locally — Liteutils",
  "seoDescription": "Convert PNG to WebP in your browser. Nothing is uploaded.",
  "relatedSlugs": ["image-convert"],
  "featured": false
}
```

`primaryCategory` controls breadcrumbs and the canonical card; `categories` controls every category page and search facet the tool appears in. The primary category must also appear in `categories`, and the catalog fails at module load if it does not.

`archetype` selects the workbench template/lifecycle, while `inputMode` independently describes whether the tool reads files, text, both, or neither. Keeping them separate is what lets a text transform, a no-input generator, and a file pipeline share one manifest without pretending they have the same UI.

| `archetype`            | Current workbench behavior                         |
| ---------------------- | -------------------------------------------------- |
| `file-pipeline`        | File staging, progress, cancellation, outputs      |
| `text-transform`       | Text editor, progress, cancellation, outputs       |
| `calculator-generator` | Same pipeline, labelled as a calculator/generator  |
| `document-builder`     | Same pipeline, labelled as a document builder      |
| `inspector`            | Same pipeline, reserved for read-only reports      |
| `diff-compare`         | Same pipeline, reserved for two-input comparisons  |
| `studio`               | Same pipeline, reserved for custom editors         |
| `lookup`               | Same pipeline, reserved for read-only lookup pages |

`ToolManifest` is decoded with `Schema` at module load (`CATALOG` in `packages/tools-catalog/src/index.ts`), so a typo fails typecheck/build instead of shipping a broken page. The catalog also rejects duplicate slugs.

This single entry automatically updates:

- `/tools/png-to-webp` prerender output
- sitemap and robots
- category page and home directory
- `⌘K` search index
- Universal Drop MIME matcher
- lazy loader map

## 2. Add the implementation

For a pure transform, add a `ToolModule` to the relevant chunk in `packages/tools-catalog/src/impl/`:

```ts
const pngToWebp: ToolModule = {
  slug: "png-to-webp",
  run: ({ files, options }) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const file = files[0]
        if (file === undefined) {
          return Stream.fail(
            new ToolExecutionError({ toolSlug: "png-to-webp", message: "Choose a PNG first." }),
          )
        }
        // Decode, draw to OffscreenCanvas, encode, register with the workspace.
        return Stream.make(
          { type: "PROGRESS" as const, pct: 50, stage: "Encoding WebP" },
          { type: "OUTPUTS" as const, outputs: [] },
        )
      }),
    ),
}
```

The contract is:

```ts
type ToolModule = {
  slug: string
  run: (input: ToolRunInput) => Stream.Stream<ToolStreamEvent, ToolError>
}
```

`PROGRESS` and `OUTPUTS` are relayed into `toolPipelineMachine` by
`createEffectEventStreamLogic`. The machine owns cancellation, timeout, retry,
and output lifetime; the handler only describes the work.

The manifest is the only eager definition. Do **not** put `File`, `Html`, or
XState actor types in `packages/domain`: the domain package must stay
serializable and server-safe, and the implementation stays in a lazy
`ToolModule` chunk. A tool that needs a different editor (a canvas studio, a
repeatable invoice form, a two-pane diff) gets a new archetype template in
`apps/web` later; the manifest and lazy loader contract do not change.

## 3. Move heavy work to an engine package

When a handler needs a worker, WASM, or a large third-party dependency:

1. Put the worker adapter in `packages/engines/engine-<family>`.
2. Register the worker constructor with `WorkerPool.layer({ ... })` in `apps/web/src/layers/WebLive.ts`.
3. Implement `WasmLoader.load(engineId)` with streaming fetch progress.
4. Keep the `ToolModule` thin: it should only map files/options to worker messages.
5. Wrap object URLs in `withActorScope` if the output must outlive the task:

```ts
const outputs = yield * withActorScope(workspace.registerOutputs(files))
```

## 4. Test the lifecycle, not the pixels

Use `@effect/vitest` and fake services:

```ts
it.effect("cancels a transcode", () =>
  Effect.gen(function* () {
    const actor = yield* createEffectActor(toolPipelineMachine, {
      input: { toolSlug: "png-to-webp", engineId: "image", timeoutMs: 60_000 },
    })
    yield* send(actor, { type: "RUN", inputIds: ["f1"], options: {} })
    yield* waitFor(actor, (s) => s.matches("processing"))
    yield* send(actor, { type: "CANCEL" })
    yield* waitFor(actor, (s) => s.matches("cancelled"))
  }).pipe(Effect.provide(testServices), Effect.scoped),
)
```

Use `TestClock.adjust("61 seconds")` for idle eviction, retry windows, and timeouts.

## 5. Verify

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

The post-build audit fails if the new page is missing, the entry gzip budget is exceeded, or a `node:` import leaks into a client chunk.
