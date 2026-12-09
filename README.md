# Liteutils on Effect v4

A local-first desk of **564 tool pages and 22 built-in recipes across 14
categories**, with zero server uploads, built on:

- **Effect 4.2** — `Context.Service`, `Layer`, `Schema`, `Stream`, `Scope`, `TestClock`
- **`effect/ui` + `effect/ui/kit`** — Elm-style components, `FileDrop`, `VirtualGrid`, `Dialog` primitives, SSR + hydration
- **`@xstate/effect` 1.0 beta + XState v6** — explicit lifecycle statecharts on the Effect runtime
- **`@effect/tsgo`** — TypeScript 7 native typechecking and Effect diagnostics
- **Vite + `HtmlServerVite.plugin` + Workbox** — static prerendering of every route and an offline shell

The catalog is shipped, not aspirational. One implementation in
`packages/tools` can serve many presets (AVIF to PNG is Image Converter with
the format locked), so 564 pages sit on 273 implementations. Every page has a
real local implementation, original copy, a concrete example, a short FAQ and
a prerendered URL. The Desk, Stacks and Recipes sit above the catalog as the
persistent workspace.

```text
Catalog pages ........................ 586 (564 tools + 22 recipes)
Sitemap entries ...................... 609
Prerendered HTML .................... every catalog, category and shell page
```

## Quick start

```bash
pnpm install
pnpm dev          # Vite dev server with SSR + HMR
pnpm typecheck    # effect-tsgo tsrs (TypeScript 7)
pnpm lint         # effect-tsgo oxlint --type-aware + XState and toolkit guards
pnpm test         # Vitest + @effect/vitest + catalog tests
pnpm check        # typecheck + lint + unit tests
pnpm catalog      # regenerate the index, registry, sitemap and redirects
pnpm build        # prerender every page, build the service worker, audit dist
pnpm preview      # serve the static export
pnpm e2e          # Playwright: shell, compute, jobs, workspaces, recipes, stacks, offline
```

The build output is `apps/web/dist/`. Each clean URL has both the plugin's
`route.html` file and a finalized `route/index.html`, so static hosts can
resolve `/tools/json-format` either way.

## The fourteen categories

| Category  | Id          | Promise                                           |
| --------- | ----------- | ------------------------------------------------- |
| Images    | `images`    | Resize, convert, crop, and clean up images        |
| PDF       | `pdf`       | Merge, split, sign, redact, and inspect PDFs      |
| Media     | `media`     | Trim clips, pull sound, and measure waveforms     |
| Developer | `developer` | Format, convert, diff, hash, and decode           |
| Data      | `data`      | Rows in, answers out                              |
| Text      | `text`      | Count, clean, sort, and reshape text              |
| Design    | `design`    | Color, type scales, and CSS export                |
| Utilities | `utilities` | Units, dates, time zones, and tiny questions      |
| Business  | `business`  | Loans, invoices, margins, and everyday money math |
| Social    | `social`    | Images and copy sized for the feed                |
| Security  | `security`  | Passwords, keys, TOTP codes, and metadata checks  |
| Files     | `files`     | Bundle, inspect, rename, and compare files        |
| Kitchen   | `kitchen`   | Scale recipes, match pans, and dial in dough      |
| Health    | `health`    | Body, pace, sleep, and training estimates         |

The taxonomy lives in `packages/domain/src/categories.ts`; the old drawer URLs
301 to it.

## What ships

| Pillar               | Where                                      | What it does                                                                                            |
| -------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| **Catalog**          | `packages/tools`, `packages/tools-catalog` | 273 implementations behind 564 presets, one lazy chunk per implementation, generated index.             |
| **Three hosts**      | `apps/web/src/hosts`                       | Compute runs in the view, jobs in a worker pool, workspaces load their own editor into the shell.       |
| **Desk**             | `/desk`                                    | IndexedDB metadata + bytes with an OPFS mirror; rename, pin, download, delete, clear; survives reloads. |
| **Stacks**           | `/stacks`, tray                            | One tool or recipe across many files, run by a global queue, persisted in OPFS + IndexedDB.             |
| **Recipes**          | `/recipes`                                 | Typed chains recorded with **Then →**, saved locally, shared by link; built-ins have public pages.      |
| **Local-only proof** | CSP + header stamps                        | `connect-src 'self'`, `LOCAL`, `0 REQUESTS`, `OFFLINE READY`, runtime external-request assertion.       |
| **Offline shell**    | Workbox service worker                     | Precache, navigation fallback, and offline tool runs after the first visit.                             |
| **Static export**    | `apps/web/dist`                            | 586 catalog pages, prerendered content, sitemap, robots, COOP/COEP isolation headers.                   |

### Privacy model

- Every tool implementation runs in the tab; there is no API, account, upload
  endpoint, telemetry call, or cloud AI.
- The production HTML carries
  `Content-Security-Policy: default-src 'self'; connect-src 'self'; ...`.
  `'self'` is limited to this site's own assets; the only runtime request is
  the same-origin PDF-security WebAssembly asset. Every third-party origin
  remains blocked.
- `script-src` adds `'wasm-unsafe-eval'` for that wasm; `'unsafe-eval'` is
  absent. The build audit rejects either a third-party source or a relaxed
  eval policy.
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
packages/tools/src/<impl>/{meta.ts,index.ts}
packages/recipes/src/<slug>.ts
        │
        ▼
scripts/catalog/build.ts  →  packages/tools-catalog/src/generated/
        │                     index.json · search.json · details.json · registry.ts
        ▼
@effect/ui component (Model + Command + Subscription)
        │  snapshots / emitted      ▲  Command body or direct event
        ▼                           │
packages/ui-bridge  ────────────────┘
        │
        ▼
@xstate/effect actor (explicit finite states, after timers, retries)
        │  Effect.gen / Stream
        ▼
packages/flow runFlow → StepRunner → ComputeHost | JobPool worker | main
        │
        ▼
browser primitives (Web Worker, Web Crypto, OPFS, IndexedDB, Canvas, WASM)
```

- **Ephemeral UI state stays in `effect/ui`**: palette query, staged file
  summaries, hover/selection, form values, receipts.
- **Lifecycle state stays in XState**: job load, processing, cancel, timeout,
  retry, worker eviction, stack scheduling.
- **Side effects stay in Effect services**: typed errors, scoped cleanup,
  streams, cancellation.
- **The server never touches browser APIs**: `PrerenderStatic` provides the same
  service keys as no-ops.
- **The catalog stays eager and serializable**: the generated index carries
  metadata and chain ports; implementations live in per-implementation lazy
  chunks.

`apps/web/src/App.ts` owns routing and the shell. A tool page renders
`ToolHeader`, then the host chosen by `kind` — `ComputeHost`, `JobHost` or
`WorkspaceHost` — then the status line and the below-the-fold content. The flow
engine runs chains, recipes and stack items on the same planner and step
runner.

## Repository layout

```text
docs/
  NORTHSTAR.md         Product philosophy, categories, pillars and copy
  ARCHITECTURE.md      Kinds, hosts, flow engine, stack queue, CSP and budgets
  AUDITS.md            Lighthouse scores, build budget, and offline matrix
  ADDING_A_TOOL.md     End-to-end guide: implementation, preset or recipe
packages/
  domain/              Categories, sample kinds, schemas, tagged errors
  toolkit/             Fields, blocks, define* helpers, ports, testing
  tools/               One folder per implementation (273)
  tools-catalog/       Generated index/registry + lookup, search, details
  flow/                Items, planner, runFlow, recipe v2, share codec
  recipes/             Built-in recipe definitions (22)
  services/            Worker host protocol and browser services
  machines/            XState v6 statecharts, including the stack queue
  ui-bridge/           createEffectActor ↔ effect/ui adapters
apps/web/
  src/entry-server.ts  PrerenderStatic service graph
  src/entry-client.ts  Hydration + global stack, workspace and PWA actors
  src/App.ts           Shell, routing, SEO head, CSP meta
  src/hosts/           ComputeHost, JobHost, WorkspaceHost + lazy loaders
  src/blocks/          One renderer per result block
  src/flow/            Web StepRunner, chain bar, chain session
  src/stacks/          Stack store (IndexedDB + OPFS), queue host, delivery
  src/pages/           Home, category, tool, Desk, stacks, recipes, legal
scripts/
  catalog/build.ts     Meta + recipes → generated index and static files
  catalog/coverage.ts  Inventory ledger against the generated index
  generate-static.mjs  Route list for the Vite prerender
  finalize-static.mjs  Clean-URL index.html files
  audit-build.mjs      Page count, chunk budgets, CSP, local-only guard
e2e/                   Playwright shell, compute, jobs, workspaces, recipes, stacks
```

## Guardrails

- `exactOptionalPropertyTypes: true` is required by `effect/ui`.
- `@effect/language-service` diagnostics mark `any`/`unknown` error channels, leaked requirements, `Scope` in signatures, manual `AbortController`, and duplicated Effect packages as errors.
- `scripts/check-xstate-patterns.mjs` enforces the intent of `xstate-effect/no-inline-effect`. The Oxlint JS-plugin path is kept separately in `oxlint.xstate.json`; Oxlint 1.96 currently panics when loading JS plugins in this environment, so CI uses the deterministic source guard instead.
- `scripts/check-toolkit-boundaries.mjs` keeps `@liteutils/toolkit` UI- and DOM-free and limits `meta.ts` imports to toolkit, domain and relative files.
- The build audit checks every expected HTML file, the entry/catalog/page gzip budgets, the CSP on every page, and accidental `node:` imports in client chunks.
- `e2e/pages.spec.ts` checks every generated page's H1, canonical URL and description; `e2e/shell.spec.ts` automates the UI_SPEC §6 checks.
- Playwright drives the shell, compute recomputation, job runs and downloads, workspace interactions, recipe editing and sharing, stack persistence and delivery, CSP fetch rejection, and the offline matrix.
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

The preview packages move quickly. Keep all upstream imports behind `packages/ui-bridge`, `packages/machines`, and `packages/services` so an API change touches one package instead of 564 tool pages.
