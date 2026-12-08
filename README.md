# Liteutils on Effect v4

A local-first desk of **144 browser tools across 12 drawers**, with zero server
uploads, built on:

- **Effect 4.2** — `Context.Service`, `Layer`, `Schema`, `Stream`, `Scope`, `TestClock`
- **`effect/ui` + `effect/ui/kit`** — Elm-style components, `FileDrop`, `VirtualGrid`, `Dialog` primitives, SSR + hydration
- **`@xstate/effect` 1.0 beta + XState v6** — explicit lifecycle statecharts on the Effect runtime
- **`@effect/tsgo`** — TypeScript 7 native typechecking and Effect diagnostics
- **Vite + `HtmlServerVite.plugin` + Workbox** — static prerendering of every route and an offline shell

The catalog is shipped, not aspirational: every one of the 144 tools has a real
local implementation, an original description, a concrete example, a short FAQ,
runnable sample input, and a prerendered page. The Desk, Stacks, and Recipes sit
above the catalog as the persistent workspace.

```text
Home ........................................ 1 page
Drawer pages ................................ 12 pages
Workspace pages (Desk / Stacks / Recipes) .... 3 pages
Tool pages ................................ 144 pages
404 ......................................... 1 page
Total prerendered HTML ..................... 161 pages
```

## Quick start

```bash
pnpm install
pnpm dev          # Vite dev server with SSR + HMR
pnpm typecheck    # effect-tsgo tsrs (TypeScript 7)
pnpm lint         # effect-tsgo oxlint --type-aware + XState guard
pnpm test         # Vitest + @effect/vitest
pnpm check        # typecheck + lint + unit tests
pnpm build        # prerender 161 pages, generate service worker, audit dist
pnpm preview      # serve the static export
pnpm e2e          # Playwright: catalog, every tool run, files, workspace, offline
```

The build output is `apps/web/dist/`. Each clean URL has both the plugin's
`route.html` file and a finalized `route/index.html`, so static hosts can
resolve `/tools/json-format` either way.

## The twelve drawers

| Drawer         | Id          | Promise                                           |
| -------------- | ----------- | ------------------------------------------------- |
| Paperwork      | `paperwork` | Merge, split, sign, redact, and inspect PDFs      |
| Snapshots      | `snapshots` | Resize, convert, crop, and clean up images        |
| Sound & Motion | `motion`    | Trim clips, pull sound, and measure waveforms     |
| Code & Data    | `code`      | Format, convert, diff, hash, and decode           |
| Words          | `words`     | Count, clean, sort, and reshape text              |
| Studio         | `studio`    | Color, contrast, type scales, and CSS export      |
| Ledger         | `ledger`    | Loans, invoices, margins, and everyday money math |
| Desk           | `desk`      | Bundle, inspect, rename, and compare files        |
| Signal         | `signal`    | Passwords, keys, TOTP codes, and metadata checks  |
| Everyday       | `everyday`  | Units, dates, time zones, and tiny questions      |
| Kitchen        | `kitchen`   | Scale recipes, match pans, and dial in dough      |
| Body           | `body`      | Body, pace, sleep, and training estimates         |

The source of truth for names, descriptions, examples, and FAQs is
[`docs/NORTHSTAR.md`](docs/NORTHSTAR.md). The generator merges that prose with
per-drawer form configuration in `scripts/catalog-data/*.mjs` and writes
`packages/tools-catalog/src/catalog.json`.

## What ships

| Pillar               | Where                           | What it does                                                                                           |
| -------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Catalog**          | `packages/tools-catalog`        | 144 tools, 12 drawers, 12 per drawer, one lazy implementation chunk per drawer                         |
| **Tool workbench**   | `apps/web/src/ToolPageFrame.ts` | Manifest-driven fields, examples, sample staging, progress, inline result receipt, copy, downloads     |
| **Desk**             | `/desk`                         | IndexedDB metadata + bytes with an OPFS mirror; rename, pin, download, delete, clear; survives reloads |
| **Stacks**           | `/stacks`                       | One tool across many files with per-file status and a single downloadable ZIP                          |
| **Recipes**          | `/recipes`                      | Saved chains with tool, transform, and output-file steps, import/export, share links                   |
| **Local-only proof** | CSP + header stamps             | `connect-src 'self'`, `LOCAL`, `0 REQUESTS`, `OFFLINE READY`, runtime external-request assertion       |
| **Offline shell**    | Workbox service worker          | Precache, navigation fallback, and offline tool runs after the first visit                             |
| **Static export**    | `apps/web/dist`                 | 161 HTML pages, prerendered content, sitemap, robots, COOP/COEP isolation headers                      |

### Privacy model

- Every tool implementation runs in the tab; there is no API, account, upload
  endpoint, telemetry call, or cloud AI.
- The production HTML carries
  `Content-Security-Policy: default-src 'self'; connect-src 'self'; ...`.
  `'self'` is limited to this site's own assets; the only runtime request is
  the lazy PDF-security wasm. Every third-party origin remains blocked.
- `_headers` repeats the policy and the COOP/COEP isolation headers on static
  hosts.
- Playwright asserts that a cross-origin `fetch()` is rejected and that the
  page loads no third-party resources.
- The service worker lets `/tools/json-format` reload and run with the browser
  offline, using the same local code path.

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
packages/tools-catalog impl chunks + packages/services
        │
        ▼
browser primitives (Web Worker, Web Crypto, OPFS, IndexedDB, Canvas)
```

- **Ephemeral UI state stays in `effect/ui`**: palette query, staged file
  summaries, hover/selection, form values, receipts.
- **Lifecycle state stays in XState**: engine load, processing, cancel, timeout,
  retry, worker eviction, workspace quota.
- **Side effects stay in Effect services**: typed errors, scoped cleanup,
  streams, cancellation.
- **The server never touches browser APIs**: `PrerenderStatic` provides the same
  service keys as no-ops.
- **The catalog stays eager and serializable**: `ToolManifest` carries metadata,
  fields, and sample kind; implementations live in twelve lazy chunks.

`apps/web/src/App.ts` hosts the shell, drawer pages, tool pages, and workspace
routes. `ToolPageFrame` reads the manifest and renders the matching surface:
text editor, file staging, generated-example controls, live progress, and an
inline result receipt with copy/download actions.

## Repository layout

```text
docs/
  NORTHSTAR.md         Product source of truth: 12 drawers, 144 tools, content
  ARCHITECTURE.md      Lifecycle, prerender, catalog, and storage notes
  AUDITS.md            Lighthouse scores, build budget, and offline matrix
  ADDING_A_TOOL.md     End-to-end recipe for adding a tool
packages/
  domain/              Schemas, artifacts, tagged errors, tool contracts
  services/            Context.Service definitions + Browser/Static layers
  machines/            XState v6 statecharts and snapshot codec
  ui-bridge/           createEffectActor ↔ effect/ui adapters
  tools-catalog/       Eager catalog.json + 12 lazy impl/<drawer> chunks
  engines/             5 engine adapter packages (data/text/image/pdf/media)
apps/web/
  src/entry-server.ts  PrerenderStatic service graph
  src/entry-client.ts  tool-chunk preload + hydrate
  src/App.ts           shell, drawer cards, SEO head, CSP meta
  src/ToolPageFrame.ts per-tool workbench + pipeline actor host
  src/pages/           DeskPage, StackPage, RecipePage
  src/deskStore.ts     IndexedDB metadata + bytes, OPFS mirror
  src/recipeStore.ts   localStorage recipes, import/export, share links
  src/commands/        StageFiles, StageSample, Desk, Stack, Recipe
scripts/
  generate-catalog.mjs Northstar + catalog-data → catalog.json
  generate-static.mjs  sitemap/robots for 161 paths
  finalize-static.mjs  clean-URL index.html files
  audit-build.mjs      page count, chunk budget, node: import guard
e2e/                   Playwright catalog, tool-run, file, workspace/offline
```

## Guardrails

- `exactOptionalPropertyTypes: true` is required by `effect/ui`.
- `@effect/language-service` diagnostics mark `any`/`unknown` error channels, leaked requirements, `Scope` in signatures, manual `AbortController`, and duplicated Effect packages as errors.
- `scripts/check-xstate-patterns.mjs` enforces the intent of `xstate-effect/no-inline-effect`. The Oxlint JS-plugin path is kept separately in `oxlint.xstate.json`; Oxlint 1.96 currently panics when loading JS plugins in this environment, so CI uses the deterministic source guard instead.
- The build audit checks every expected HTML file, the entry gzip budget, and accidental `node:` imports in client chunks.
- `Catalog.test.ts` enforces 144 tools, twelve per drawer, unique slugs, complete
  non-stub metadata, resolvable related links, and a runnable implementation for
  every slug.
- Playwright runs every tool's bundled example, checks every public page, drives
  Desk persistence, a two-file Stack ZIP, a saved three-step Recipe, CSP fetch
  rejection, and the full Phase 1 offline matrix (24 tools plus one recipe per
  drawer in airplane mode).
- `docs/AUDITS.md` records the current Lighthouse and build-budget results.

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
