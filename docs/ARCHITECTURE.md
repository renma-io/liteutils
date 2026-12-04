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
| File sniffing, chain state, quota warning                 | `workspaceOrchestratorMachine` |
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
- `capabilities` so a future network-opt-in tool cannot inherit the blanket
  "runs locally" badge by accident

The implementation stays in a lazy `ToolModule` chunk. A single `run` contract
still covers today's shipped set because the workbench only needs to know which
input surface to show; a future canvas studio or repeatable invoice form adds a
new component template without moving `File`, `Html`, or XState types into
`packages/domain`.

`apps/web/src/Catalog.test.ts` enforces the invariants the JSON schema cannot:
unique slugs, a primary category inside `categories`, a lazy loader per tool,
and at least one tool per category.

The committed target is a **144-tool, 12-drawer catalog** in
`docs/NORTHSTAR.md`, with an original description, example, and FAQ for every
tool. Shipping placeholder stubs would create indexable dead ends; the live
catalog only contains tools with a real implementation.

The Northstar also covers the product pillars that sit above the catalog: the
persistent Desk (OPFS workspace), Stacks (batch runs), Recipes (saved tool
chains), the offline/zero-request proof, and the Digital Stationery visual
system.

## Growing to 144 tools

1. **Eager metadata stays under ~40 KB gzipped.** The catalog JSON is decoded
   once and must contain no implementation code.
2. **Group lazy chunks by engine family**, not by tool. One chunk per 20–70
   tools is better than 144 HTTP requests.
3. **Keep tool modules declarative.** The goal is ~40–80 lines of Schema +
   Effect per tool, with `defineTransformTool` / `defineFileTool` factories
   emerging once the engine adapters stabilize.
4. **Bound prerender concurrency.** The plugin already bounds requests, but
   keep `budget` small and all server services synchronous.
5. **Measure the entry budget on every PR.** `scripts/audit-build.mjs` fails
   above 90 KB gzip for `entry-client`.
