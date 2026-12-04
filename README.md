# Liteutils on Effect v4

A walking skeleton for a **144-tool local-first desk** with zero server uploads, built on:

- **Effect 4.2** — `Context.Service`, `Layer`, `Schema`, `Stream`, `Scope`, `TestClock`
- **`effect/ui` + `effect/ui/kit`** — Elm-style components, `FileDrop`, `VirtualGrid`, `Dialog` primitives, SSR + hydration
- **`@xstate/effect` 1.0 beta + XState v6** — explicit lifecycle statecharts on the Effect runtime
- **`@effect/tsgo`** — TypeScript 7 native typechecking and Effect diagnostics
- **Vite + `HtmlServerVite.plugin` + Workbox** — static prerendering of every route and an offline shell

The repository currently contains **15 seeded prototypes across the 12 legacy categories**. The registry, routes, prerender list, sitemap, lazy chunks, and audit script are all data-driven, so growing to 144 tools means migrating catalog entries and adding engine handlers—not rebuilding the shell.

The product target is a **144-tool desk across 12 drawers**, defined in
[`docs/NORTHSTAR.md`](docs/NORTHSTAR.md). It contains every public description,
example, and FAQ, the Digital Stationery design system, and the phased build
plan for the Desk, Stacks, Recipes, and offline proof. The current build still
contains the 15 seeded prototypes; the Northstar is the migration target, not a
claim that all 144 are live.

```text
Home ........................................ 1 page
Category pages ............................. 12 pages
Tool pages ................................ 15 pages
404 ........................................ 1 page
Total prerendered HTML ..................... 29 pages
```

## Quick start

```bash
pnpm install
pnpm dev          # Vite dev server with SSR + HMR
pnpm typecheck    # effect-tsgo tsrs (TypeScript 7)
pnpm lint         # effect-tsgo oxlint --type-aware + XState guard
pnpm test         # Vitest + @effect/vitest
pnpm build        # prerender 29 pages, generate service worker, audit dist
pnpm preview      # serve the static export
```

The build output is `apps/web/dist/`. Each clean URL has both the plugin's `route.html` file and a finalized `route/index.html`, so static hosts can resolve `/tools/json-format` either way.

## Sandboxed development

`scripts/box` starts an OpenCode VM for this repository. The sandbox is defined by [`microsandbox.yml`](microsandbox.yml); the VM image only ships [mise](https://mise.jdx.dev), and [`mise.toml`](mise.toml) pins Node, pnpm, and OpenCode. The first boot installs the toolchain into a named volume, so later launches reuse it.

```bash
./scripts/box              # OpenCode TUI
./scripts/box shell        # bash inside the VM
./scripts/box dev          # Vite dev server, then open http://127.0.0.1:5173
./scripts/box exec -- ...  # run one command in a fresh VM
./scripts/box down         # remove the VM; named volumes stay
```

The launcher uses `msb` from `PATH` when it is installed, and otherwise provisions `npm:microsandbox@0.8.4` through [mise](https://mise.jdx.dev). It also forwards the same host API keys you normally export for OpenCode (for example `OPENCODE_API_KEY`); only keys that are set on the host are passed into the VM. You can install the CLI yourself with either:

```bash
npm i -g microsandbox
# or
mise use -g npm:microsandbox@0.8.4
```

The VM publishes Vite dev ports `5173-5175` and preview ports `4173-4174` on host loopback. `apps/web/vite.config.ts` binds to `0.0.0.0` only when `LITEUTILS_DEV_HOST` is set, which `microsandbox.yml` does inside the VM, so host-side `pnpm dev` keeps listening on localhost.

## What is implemented

| Layer                           | Files                                              | State                                                                                                                       |
| ------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Domain schemas + tagged errors  | `packages/domain`                                  | ✅ typed catalog, artifacts, 13 tagged errors                                                                               |
| Eager catalog + lazy loader map | `packages/tools-catalog`                           | ✅ 12 categories, 15 tools, per-category chunks                                                                             |
| Browser capabilities            | `packages/services`                                | ✅ FileWorkspace, MagicSniffer, WorkerPool, SnapshotStore, Clipboard, ToolExecutor, ToolMatcher, WasmLoader, BrowserSignals |
| Statecharts                     | `packages/machines`                                | ✅ ToolPipeline, WorkerSlot, WorkspaceOrchestrator (+ snapshot codec), PWA lifecycle                                        |
| Actor ↔ UI bridge              | `packages/ui-bridge`                               | ✅ scoped actor layers, snapshot/emitted subscriptions, dispatch                                                            |
| Static shell                    | `apps/web`                                         | ✅ prerender, hydration, ⌘K palette, Universal Drop, VirtualGrid, PWA                                                       |
| Engine packages                 | `packages/engines/*`                               | ✅ adapter contracts; implementations are the next wave                                                                     |
| Tests                           | `packages/machines/test`, `apps/web/src/*.test.ts` | ✅ 14 tests including catalog invariants, TestClock eviction, cancellation, re-run, dispatch, and tool-page SSR             |
| Static host rules               | `apps/web/public`                                  | ✅ COOP/COEP, immutable assets, PWA manifest                                                                                |

## Important API corrections

The original design was written against a mix of preview APIs. This scaffold uses the packages that actually exist in the pinned versions:

| Design name                                   | Actual API in this repo                                                     |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| `@effect/ui`                                  | **`effect/ui`** — `effect@4.2.0` bundles the UI runtime                     |
| `@effect/ui-kit`                              | **`effect/ui/kit`**                                                         |
| `@effect/ui-devtools`                         | **`effect/devtools`** (no Vite plugin export today)                         |
| `HtmlServerVite.plugin({ entry, prerender })` | **`plugin({ entry })`** — the server entry exports `prerender`              |
| `Layer.scoped`                                | **`Layer.effect`** — v4 supplies a Scope to the construction effect         |
| `xstate@beta` + `@xstate/effect@latest`       | `xstate@6.0.0-beta.8` + `@xstate/effect@1.0.0-beta.4`                       |
| `createActor` from XState                     | **`createEffectActor`** from `@xstate/effect`                               |
| `assign(...)` / guarded transition arrays     | **transition functions returning context patches** — XState v6 removed both |

`@effect/tsgo@0.74.4` supports TypeScript `7.0.2`; the root `prepare` script patches it. TypeScript 7 removed `baseUrl`, so path aliases in `tsconfig.base.json` are relative to the base config.

## Architecture in one page

```text
@effect/ui component (Model + Command + Subscription)
        │  snapshots / emitted      ▲  Command body or direct event
        ▼                           │
packages/ui-bridge  ────────────────┘
        │
        ▼
@xstate/effect actor (explicit finite states, after timers, retries)
        │  Effect.gen / Stream
        ▼
packages/services (FileWorkspace, WorkerPool, ToolExecutor, …)
        │
        ▼
browser primitives (Web Worker, WASM, OPFS, IndexedDB, Web Crypto)
```

- **Ephemeral UI state stays in `effect/ui`**: palette query, staged file summaries, hover/selection, online pill.
- **Lifecycle state stays in XState**: engine load, processing, cancel, timeout, retry, worker eviction, workspace quota.
- **Side effects stay in Effect services**: typed errors, scoped cleanup, streams, cancellation.
- **The server never touches browser APIs**: `PrerenderStatic` provides the same service keys as no-ops.

`apps/web/src/App.ts` demonstrates the bridge end to end: it subscribes to the
long-lived `PwaLifecycle` actor through `subscribeSnapshots`, so the header pill
is projected statechart state rather than an ad-hoc browser listener. Each tool
page mounts its own `ToolPageFrame`, which hosts a per-instance
`toolPipelineMachine` actor, projects progress/output snapshots into the
workbench, and sends `RUN` / `CANCEL` / `RESET` through a typed dispatch
Command. Universal Drop stages the picked `File` values through the
`StageFiles` Command, so the UI Model keeps only ids, names, and sizes while the
workspace retains the bytes.

## Adding a tool

1. Add a `ToolManifest` entry to `packages/tools-catalog/src/catalog.json`.
2. Put the implementation in the appropriate `packages/tools-catalog/src/impl/*.ts` chunk (or move it to an engine package when it grows).
3. Route, sitemap, prerender paths, ⌘K search, category pages, and the Universal Drop matcher pick it up automatically.
4. Add a machine test if the tool has multi-phase work; use `TestClock` for timeouts.
5. Run `pnpm check && pnpm build`.

See `docs/ADDING_A_TOOL.md` for the longer version and `docs/DEPLOYMENT.md` for static-host requirements.

## Repository layout

```text
packages/
  domain/              Schemas, artifacts, tagged errors, tool contracts
  services/            Context.Service definitions + Browser/Static layers
  machines/            XState v6 statecharts and snapshot codec
  ui-bridge/           createEffectActor ↔ effect/ui adapters
  tools-catalog/       Eager metadata + lazy per-category chunks
  engines/             5 engine adapter packages (data/text/image/pdf/media)
apps/web/
  src/entry-server.ts  layerHttp + PrerenderStatic
  src/entry-client.ts  tool-chunk preload + hydrate
  src/App.ts           shell, ⌘K, Universal Drop, VirtualGrid, SEO head
  src/ToolPageFrame.ts per-tool workbench + pipeline actor host
  src/commands/        StageFiles (FileDrop → FileWorkspace)
  src/layers/          WebLive, PwaLifecycleActor, ToolPipelineActor
scripts/               sitemap/robots, static finalize, build audit, XState guard
```

## Guardrails

- `exactOptionalPropertyTypes: true` is required by `effect/ui`.
- `@effect/language-service` diagnostics mark `any`/`unknown` error channels, leaked requirements, `Scope` in signatures, manual `AbortController`, and duplicated Effect packages as errors.
- `scripts/check-xstate-patterns.mjs` enforces the intent of `xstate-effect/no-inline-effect`. The Oxlint JS-plugin path is kept separately in `oxlint.xstate.json`; Oxlint 1.96 currently panics when loading JS plugins in this environment, so CI uses the deterministic source guard instead.
- The build audit checks every expected HTML file, the 90 KB entry gzip budget, and accidental `node:` imports in client chunks.

## Upstream status

This is deliberately pinned, not floating:

```text
effect              4.2.0
xstate              6.0.0-beta.8
@xstate/effect      1.0.0-beta.4
@effect/tsgo        0.74.4
typescript          7.0.2
vite                8.4.1
vite-plugin-pwa     2.0.0
```

The preview packages move quickly. Keep all upstream imports behind `packages/ui-bridge`, `packages/machines`, and `packages/services` so an API change touches one package instead of 144 tools.
