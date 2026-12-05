# Progress

Execution log for [REARCHITECTURE.md](./REARCHITECTURE.md). Commands run from the
repository root. Asset hashes are content-addressed and change with the build.

## Phase 0: Baseline and spikes

### 0.1 Gate 0, clean tree and `pnpm check`

- **Gate 0:** the plan, ADRs 0001-0011 and the glossary were accepted and landed
  in `b1ab572` (`docs(plan): add accepted Gate 0 plan, ADRs and glossary`). The
  ADR front matter still says `status: proposed`; Phase 9.2 of REARCHITECTURE
  flips them to `accepted`.
- **Clean tree:** `git status --porcelain=v1` printed nothing at the start of
  Phase 0.2. HEAD was `87f79eac6c932b744a84830ab65d8bff39f12fae`.
- **Baseline repair:** commit `87f79ea` fixed the requirement channel and made
  `pnpm check` pass. Its message records that `ToolResultView` annotated its
  return value as `View.Input<Msg, unknown>`; `View.Input`'s `R` is a resource
  channel, so the `unknown` propagated to every mount site and failed with
  TS377030/TS377004. The fix uses `View.Input<Msg>` (whose `R` defaults to
  `never`) and adds a type-level regression test in
  `apps/web/src/ToolResultView.test.ts`.
- **Check history:** Phase 0.1 was cleared once `87f79ea` landed and
  `pnpm check` passed. It was run again for this record, both normally and with
  the Turbo cache forced off; the forced run is recorded in §0.2 below.

### 0.2 Baseline

Environment at recording time:

| Item       | Value                                         |
| ---------- | --------------------------------------------- |
| HEAD       | `87f79ea` (`fix(web): … requirement channel`) |
| Date       | 2026-12-06                                    |
| Node       | `v26.14.0`                                    |
| pnpm       | `12.26.0`                                     |
| Playwright | `1.65.2`                                      |
| Vite       | `8.4.1` (build output)                        |
| Lighthouse | `13.7.0` (artifact version)                   |

#### `pnpm build` audit

```sh
pnpm build
```

Audit excerpt (the build completed in 2.454 s wall clock):

```text
[liteutils] audited 41 JS chunks and 320 HTML pages for local-only resources
[liteutils] largest chunk assets/es-2R1mB6im.js at 171.3 KB gzip
[liteutils] entry assets/index-B3aZw9bv.js at 13.1 KB gzip (budget 20 KB)
[liteutils] static export audit passed
```

- Entry: `assets/index-B3aZw9bv.js`, **13.1 KB gzip** (budget 20 KB).
- Largest chunk: `assets/es-2R1mB6im.js`, **171.3 KB gzip**.
- HTML pages: **320** (41 JS chunks).

#### Eager catalog chunk gzip size

The catalog data is in the eager `modulepreload` chunk referenced by
`apps/web/dist/index.html`. The command finds that chunk by the catalog's
Paperwork tagline (a content signature unique to the chunk), then gzips it with
the same `zlib.gzipSync` the audit uses:

```sh
node --input-type=module -e '
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const dist = "apps/web/dist";
const html = readFileSync(`${dist}/index.html`, "utf8");
const preloads = [...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
const catalog = preloads.find((asset) => readFileSync(`${dist}/${asset}`, "utf8").includes("The paper trail, minus the printer."));
const bytes = readFileSync(`${dist}/${catalog}`);
console.log(`${catalog} ${bytes.byteLength} raw ${gzipSync(bytes).byteLength} gzip`);
'
```

Observed:

```text
assets/src-DS2lkPX9.js 179960 raw 36582 gzip
```

- Eager catalog chunk: `assets/src-DS2lkPX9.js`, **36,582 bytes gzip**
  (35.7 KiB), 179,960 bytes raw. This matches the ~36 KB figure in
  REARCHITECTURE §2.

#### Home `index.html` byte size

```sh
wc -c apps/web/dist/index.html
```

Observed:

```text
182460 apps/web/dist/index.html
```

- Home HTML: **182,460 bytes** (178.2 KiB). This is the pre-Phase-3 baseline;
  the Phase 3.5 budget is 120 KB.

#### Full end-to-end suite

```sh
pnpm e2e
```

`playwright.config.ts` uses one worker, no retries, and a `webServer` that builds
and serves the production output on `http://127.0.0.1:4173`.

Observed:

```text
Running 324 tests using 1 worker
  324 passed (2.9m)
e2e elapsed 172.353 s
```

- **324 passed, 0 failed, 0 skipped** (324 tests listed by
  `pnpm exec playwright test --list`), in **2.9 minutes** (172.353 s wall clock,
  including the webServer build and preview).

#### Lighthouse scores

There are five committed reports in `lighthouse/`. The command below prints
every category score present in each report plus the core metrics:

```sh
node --input-type=module -e '
import { readdirSync, readFileSync } from "node:fs";
const ids = ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "speed-index"];
for (const file of readdirSync("lighthouse").filter((f) => f.endsWith(".json")).sort()) {
  const report = JSON.parse(readFileSync(`lighthouse/${file}`, "utf8"));
  const categories = Object.entries(report.categories).map(([id, category]) => `${id}=${category.score}`).join(" ");
  const metrics = ids.map((id) => `${id}=${report.audits[id].displayValue}`).join(" ");
  console.log(`${file}\t${report.lighthouseVersion}\t${report.fetchTime}\t${categories}\t${metrics}`);
}
'
```

| Artifact                 | URL                  | Preset  | Performance | Accessibility | FCP   | LCP   | TBT    | CLS   | SI    |
| ------------------------ | -------------------- | ------- | ----------- | ------------- | ----- | ----- | ------ | ----- | ----- |
| `home-mobile.json`       | `/`                  | mobile  | **0.84**    | **1.00**      | 1.2 s | 1.2 s | 620 ms | 0.000 | 1.7 s |
| `tool-json-mobile.json`  | `/tools/json-format` | mobile  | **0.90**    | **1.00**      | 1.0 s | 1.0 s | 410 ms | 0.001 | 1.3 s |
| `tool-pdf-mobile.json`   | `/tools/pdf-merge`   | mobile  | **0.87**    | **1.00**      | 1.0 s | 1.0 s | 530 ms | 0.002 | 1.5 s |
| `home-desktop.json`      | `/`                  | desktop | **1.00**    | **1.00**      | 0.3 s | 0.3 s | 70 ms  | 0.006 | 0.6 s |
| `tool-json-desktop.json` | `/tools/json-format` | desktop | **0.99**    | **1.00**      | 0.3 s | 0.3 s | 120 ms | 0.003 | 0.4 s |

Report provenance: Lighthouse `13.7.0`; fetch times
`2026-12-05T12:55:13Z` through `2026-12-05T12:56:02Z`. These artifacts predate
the baseline repair commit `87f79ea` (2026-12-05T19:01:42Z) and the preceding
Tailwind rebuild `b759f3a`, so they are recorded as the committed baseline
rather than a fresh run against the current build.

#### Pre-commit check

```sh
TURBO_FORCE=true pnpm check
```

`TURBO_FORCE` bypasses the Turbo cache so the typecheck and test tasks really
run. Observed (7.187 s wall clock):

```text
Tasks:    11 successful, 11 total
Cached:    0 cached, 11 total
  Time:    1.624s

$ effect-tsgo oxlint --type-aware -c oxlint.json . && node scripts/check-xstate-patterns.mjs
[liteutils] XState/Effect inline-effect guard passed

Tasks:    12 successful, 12 total
Cached:    0 cached, 12 total
  Time:    2.656s
check elapsed 7.187 s
```

All checks pass. Oxlint reports its existing warnings (not errors), and
`scripts/check-xstate-patterns.mjs` passes.

#### Deferred

- Spikes 0.3-0.5 are separate steps and are not covered by this record.
- The Lighthouse artifacts predate `87f79ea`; rerun them after the shell and
  hydration work in Phases 3-8 changes what they measure.
- Home HTML is 182,460 bytes against the future 120 KB budget; Phase 3.5 owns
  that reduction.

### 0.3 Generator spike: native TypeScript stripping

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `44a37b1`
  (`docs(plan): record Phase 0.2 baseline`); `git status --porcelain=v1`
  printed nothing before this step created files.
- **Toolchain:** mise `2026.12.3`; `mise install node@24.22.3` installed the pin
  from `mise.toml` (`engines.node` is `>=24.22.3`). Running `node --version`
  under `mise exec` printed `v24.22.3`. The unmanaged shell Node is `v26.14.0`;
  no command below used it. pnpm `12.26.0`.

#### Fixture

- `packages/toolkit/` is a minimal `@liteutils/toolkit` workspace package:
  `package.json` with `"exports": { ".": "./src/index.ts" }`, `tsconfig.json`
  extending `tsconfig.base.json`, and `src/index.ts` exporting only
  `toolkitPlaceholder = "@liteutils/toolkit"`. The package is meant to persist
  (Phase 1.1 builds the real toolkit at this path), so only its contents are
  placeholders; no Phase 1 API was implemented.
- Root `package.json` gained `"@liteutils/toolkit": "workspace:*"` in
  `devDependencies` so pnpm links the package and a plain-Node script can
  resolve the bare specifier. `mise exec -- pnpm install` printed
  `+ @liteutils/toolkit <- packages/toolkit` and captured the importer and link
  in `pnpm-lock.yaml`.
- `scripts/catalog/spike.ts` contained:

  ```ts
  import { toolkitPlaceholder } from "@liteutils/toolkit"

  console.log(`spike loaded ${toolkitPlaceholder}`)
  ```

#### Command and output

```sh
mise exec -- node -p 'process.versions.node'
mise exec -- node -p 'process.features.typescript'
mise exec -- node scripts/catalog/spike.ts
```

Observed:

```text
24.22.3
strip
spike loaded @liteutils/toolkit
spike exit=0
```

#### Outcome

Native type stripping loads the workspace `.ts` package. Node 24.22.3 resolved
`@liteutils/toolkit` through the pnpm workspace link, stripped the TypeScript
with no `--experimental-strip-types` flag, loader or warning, and printed the
exported value. The Phase 2 generator can run as plain
`node scripts/catalog/build.ts`.

**Fallback not needed:** no `vite-node` dependency was added.

#### Verification and cleanup

- `scripts/catalog/spike.ts` was deleted after the run and the empty
  `scripts/catalog/` directory removed. The placeholder package stays for
  Phase 1.
- `TURBO_FORCE=true mise exec -- pnpm check` passed: 12/12 typecheck tasks
  (including `@liteutils/toolkit:typecheck`), lint and the XState guard passed,
  and 48 tests passed (5 machines, 43 web) with no failures; 11 s wall clock.
- Before the commit, `git status` showed only `package.json`,
  `pnpm-lock.yaml`, `packages/toolkit/` and this section.
