# Architecture notes

## Why both `effect/ui` and `@xstate/effect`?

`effect/ui` is very good at **view-shaped state**: a model, a message, a pure
update, commands, subscriptions, and DOM diffing. It is deliberately not a
workflow engine.

`@xstate/effect` is very good at **explicit finite lifecycles**: mutually
exclusive phases, guarded transitions, delayed events, child actors, and
snapshot persistence. Both run on the same Effect runtime, Scope, Clock, and
service graph, so they compose without a bridge runtime.

The split we enforce:

| Behavior                                                  | Home                           |
| --------------------------------------------------------- | ------------------------------ |
| Palette open, query, hover, scroll, staged-file summaries | `effect/ui` Model              |
| Engine load, processing, cancel, timeout, retry           | `toolPipelineMachine`          |
| Idle worker eviction, crash isolation                     | `workerSlotMachine`            |
| File sniffing, selected tool, quota warning               | `workspaceOrchestratorMachine` |
| Online/offline, update prompt                             | `pwaLifecycleMachine`          |
| Worker spawn, WASM fetch, OPFS, clipboard                 | Effect services                |

If a behavior can be described as "while X is true", it can be a Subscription.
If it has a request/response shape, it can be a Command. If it has phases and
cancellable work, it belongs in a statechart.

## Actor lifetimes

- **Global actors** (workspace, worker pool, PWA) are hosted once in
  `entry-client.ts` with `makeActorLayer` from `packages/ui-bridge`.
- **Per-tool actors** are hosted in the scoped Layer that
  `Component.provide` builds for each `ToolPageFrame` instance. Closing the
  Scope interrupts the actor's mailbox, child actors, timers, and hosted
  Effects. The child is keyed by the tool slug, so navigating between tools
  replaces the actor rather than reusing the previous lifecycle.
- **Component writes** cross into the actor through a `Command.Service`
  (`ToolPipelineDispatch`), never through a raw Effect in `update`.
- **Output artifacts** use `withActorScope(workspace.registerOutputs(...))` so
  blob URLs survive task completion but are revoked when the tool actor stops.

`createEffectActor` returns `Effect<EffectActor, never, RequirementsFrom<Logic> | Scope>`,
so the application entry point is forced by the compiler to provide every
service the statechart needs.

## XState v6 differences that matter

- Transition targets are config objects, not bare strings:
  `onDone: { target: "processing" }`.
- Guarded transition arrays are gone. Use one transition function:
  `RUN: ({ context, guards }) => guards.needsWasmEngine(context.engineId) ? {...} : {...}`.
- Named guards are plain predicates called with explicit params, not injected
  `{ context }` objects.
- Context updates are shallow patches returned from transition, entry, or exit
  functions. `assign` is not exported.
- Effect actions/logic must be declared in `setupEffect({ actions, actors })`
  so `RequirementsFrom` can see their services. Inline Effect logic in
  `enq.spawn` is rejected at runtime (and by `scripts/check-xstate-patterns.mjs`).

## Prerender vs browser layers

`PrerenderStatic` and `BrowserLive` provide the same browser-capability keys
(workspace, workers, WASM loader, signals, clipboard, snapshots). The app adds
`ToolMatcher`, `ToolExecutor`, and `StageFiles` on top on both sides.
Components never branch on "am I on the server?" That means:

- the prerender is synchronous and in-memory
- no route can accidentally call `navigator`, `indexedDB`, or `Worker`
- the client hydrates the same model shape that was rendered

`HtmlServer.Static = true` is set by the plugin for prerenders, so query entries
hydrate stale and refetch at most once.

## Manifest, archetype, input mode

The eager catalog is deliberately UI-free. `ToolManifest` carries:

- `primaryCategory` and `categories` for canonical breadcrumbs plus
  multi-category page membership
- `archetype` for the UI template/lifecycle family
- `inputMode` (`files`, `text`, `files+text`, `none`) for what the workbench
  must collect
- `fields` and `exampleInput` so one generic workbench can render every
  calculator, generator, and text transform without bespoke components
- `sample` so a file tool can synthesize a runnable first example locally
- `capabilities` so a future network-opt-in tool cannot inherit the blanket
  "runs locally" badge by accident

The implementation stays in a lazy `ToolModule` chunk. A single `run` contract
covers all 144 tools because the workbench only needs to know which input
surface to show; a future canvas studio or repeatable invoice form adds a new
component template without moving `File`, `Html`, or XState types into
`packages/domain`.

`apps/web/src/Catalog.test.ts` enforces the invariants the JSON schema cannot:
exactly 144 tools, twelve per drawer, unique slugs, a primary category inside
`categories`, complete non-stub metadata, resolvable related links, a lazy
loader per tool, and a runnable implementation for every slug.

The committed target is a **144-tool, 12-drawer catalog** in `docs/NORTHSTAR.md`,
with an original description, example, and FAQ for every tool. Shipping
placeholder stubs would create indexable dead ends; the live catalog only
contains tools with a real implementation.

The Northstar also covers the product pillars that sit above the catalog: the
persistent Desk (IndexedDB + OPFS), Stacks (batch runs), Recipes (saved tool
chains), the offline/zero-request proof, and the Digital Stationery visual
system.

## Workspace persistence

- **Desk** (`/desk`) stores metadata and file blobs in IndexedDB, with an OPFS
  copy as a browser-side mirror. Its model holds ids, names, sizes, MIME types,
  and timestamps, so the UI never retains a `File` after staging. Rename, pin,
  delete, clear, and download all round-trip through the local store.
- **Stacks** (`/stacks`) stages many files through the same `FileWorkspace`,
  runs one tool per file, records per-file status, and packages successful
  outputs into a ZIP with `fflate`. A failed file does not abort the stack.
- **Recipes** (`/recipes`) stores ordered text-tool chains in localStorage.
  Starter recipes are seeded on first visit; import/export is JSON and share
  links carry the recipe in the URL fragment, never the input text.
- All three pages are server-prerendered as empty shells and hydrate from local
  storage in the browser. The static services return empty/neutral values so no
  browser API is touched during prerender.

## Offline and local-only enforcement

- The production build injects the same Content-Security-Policy into every
  HTML page and repeats it in `public/_headers` alongside COOP/COEP. The policy
  uses `connect-src 'self'`: a page may read this site's own assets, including
  the lazy PDF-security wasm, but never another origin. `script-src` adds
  `'wasm-unsafe-eval'` for WebAssembly; `'unsafe-eval'` is still absent.
- `vite-plugin-pwa` precaches the shell, assets, and fonts; Workbox uses
  `index.html` as the navigation fallback so a deep tool URL can reload offline
  and let the client router render the requested page.
- Playwright probes a cross-origin `fetch()` and asserts rejection, inspects
  `performance.getEntriesByType("resource")` for third-party requests, and runs
  `/tools/json-format` after `context.setOffline(true)`.

## Shipped catalog at 144 tools

1. **Eager metadata stays small.** The catalog JSON is decoded once and contains
   no implementation code. Twelve lazy chunks keep it that way.
2. **Group lazy chunks by drawer**, not by tool. One chunk per twelve tools
   beats 144 HTTP requests.
3. **Keep tool modules declarative.** Most tools use `defineTool`,
   `defineTextTool`, or `defineGeneratorTool` from `impl/core.ts`; shared options
   parsing and artifact creation live there.
4. **Bound prerender concurrency.** The plugin bounds requests and all
   `PrerenderStatic` services are synchronous.
5. **Measure the entry budget on every PR.** `scripts/audit-build.mjs` fails
   above the gzip budget for the entry chunk and checks all 161 HTML pages.
