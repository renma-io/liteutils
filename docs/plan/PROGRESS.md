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

### 0.4 Worker host spike: module worker under dev, build and CSP

- **Date:** 2026-12-06. **Gate:** tree clean at HEAD `9f6d6a2`
  (`chore(catalog): verify native TypeScript loading for the generator`).
- **Environment:** mise Node `24.22.3`, pnpm `12.26.0`, Vite `8.4.1`,
  Playwright `1.65.2`, Playwright Chromium `1255`, Linux x64.

#### What was built

A temporary spike, deleted before the commit:

- `apps/web/src/workers/jobHost.worker.ts`: a module worker with a static map
  of ids to dynamic-import thunks (`loaders["spike-payload"] = () => import("./spikePayload.ts")`).
  It looked up the requested id, imported the module, called `makePayload` and
  posted the returned `Blob` back. An unknown id posted an error instead.
- `apps/web/src/workers/spikePayload.ts`: returned a `text/plain` Blob.
- `apps/web/src/workers/spikeClient.ts`: created the worker exactly as the
  plan requires, with
  `new Worker(new URL("./jobHost.worker.ts", import.meta.url), { type: "module" })`,
  read the Blob back with `blob.text()`, and published the result on
  `window.__workerSpike`.
- `apps/web/src/entry-client.ts` temporarily loaded the client only when the
  URL had `?worker-spike=1`. No route, prerender entry or UI was added.
- `playwright.spike.config.ts` and `e2e/worker-spike.spec.ts`: a one-test
  Playwright harness. It listened for `securitypolicyviolation`, console errors
  and failed requests, asserted the returned Blob text and type, and checked
  the CSP meta tag. All of these files were deleted after the run.

The harness did **not** weaken CSP. `vite.config.ts` kept
`connect-src 'none'`, `worker-src 'self' blob:` and
`script-src 'self' 'unsafe-inline'` unchanged.

#### Dev result

The repository already had a Vite dev server holding the project lock at
`http://localhost:5173/` (PID 133323). It was left untouched; the spike server
used `--bypass-lock` on another port:

```sh
mise exec -- pnpm --filter @liteutils/web exec vite --port 5174 --host 127.0.0.1 --bypass-lock
# VITE v8.4.1 ready in 147 ms

WORKER_SPIKE_URL='http://127.0.0.1:5174/?worker-spike=1' WORKER_SPIKE_SPLIT=1 \
  mise exec -- pnpm exec playwright test -c playwright.spike.config.ts
```

Observed:

```text
1 passed (1.0s); test 556 ms
result: status=passed text="worker spike spike-payload at 2026-12-05T19:22:49.899Z"
        blobType=text/plain elapsedMs=19.9
spikeRequests:
  /src/workers/spikeClient.ts
  /src/workers/jobHost.worker.ts?worker_file&type=module
  /src/workers/spikePayload.ts
failedRequests=[] violations=[] consoleErrors=[]
cspMeta=false
```

- Dev creates the worker through Vite's `worker_file&type=module` path and the
  dynamic import fetches `spikePayload.ts` as its own module. The Blob arrives.
- Dev has no CSP meta tag: `localOnlyCsp` deliberately skips
  `vite dev` (`context.server !== undefined`). This is existing behaviour, not
  a regression; the production check below is the CSP proof.

#### Production result with the active CSP

The default Vite worker format (IIFE) was tested first:

```sh
mise exec -- pnpm --filter @liteutils/web build
# exit 0, 2,597 ms; audit passed; 43 JS chunks, 320 HTML pages
# entry 13.2 KB gzip, largest chunk 170.8 KB gzip
# assets/jobHost.worker-LK-W4WPw.js: 900 bytes, wrapped as (function(){...})()
# the single dynamic import was inlined into that file

mise exec -- pnpm --filter @liteutils/web exec vite preview --port 4173 --host 127.0.0.1
WORKER_SPIKE_URL='http://127.0.0.1:4173/?worker-spike=1' WORKER_SPIKE_CSP=1 \
  mise exec -- pnpm exec playwright test -c playwright.spike.config.ts
```

Observed:

```text
1 passed (663 ms); test 293 ms
result: status=passed text="worker spike spike-payload at 2026-12-05T19:22:20.684Z"
        blobType=text/plain elapsedMs=9.17
spikeRequests: /assets/spikeClient-BaJuIOJ4.js,
               /assets/jobHost.worker-LK-W4WPw.js
failedRequests=[] violations=[] consoleErrors=[]
cspMeta=true (connect-src 'none', worker-src 'self' blob:)
```

Because the real host will import implementation modules lazily, the spike was
then rebuilt with `worker: { format: "es" }` in `vite.config.ts`:

```sh
mise exec -- pnpm --filter @liteutils/web build
# exit 0, 2,475 ms; audit passed; 44 JS chunks, 320 HTML pages
# assets/jobHost.worker-DdmwQh4U.js: 433 bytes, keeps
#   import(`./spikePayload-CVK1Gf5p.js`)
# assets/spikePayload-CVK1Gf5p.js: 187 bytes

# preview was still serving :4173
WORKER_SPIKE_URL='http://127.0.0.1:4173/?worker-spike=1' WORKER_SPIKE_CSP=1 \
WORKER_SPIKE_SPLIT=1 mise exec -- pnpm exec playwright test -c playwright.spike.config.ts
# 1 passed (729 ms); test 270 ms
# status=passed, blobType=text/plain, elapsedMs=10.2
# requests: spikeClient-Tv1cuncv.js, jobHost.worker-DdmwQh4U.js,
#           spikePayload-CVK1Gf5p.js
# cspMeta=true, violations=[], consoleErrors=[], failedRequests=[]
```

`vite preview` sent the existing COOP/COEP headers; the CSP was the built meta
tag. The same-origin worker script and its split chunk loaded under
`worker-src 'self' blob:` and `script-src 'self'`, with no
`securitypolicyviolation` events and no `connect-src` use.

#### Outcome and decision

- A Vite module worker created with `new Worker(new URL(...), { type: "module" })`,
  a static id map, a real dynamic import and a `Blob` reply all work in dev and
  in the production build under the active CSP. No CSP or header change was
  needed.
- **Default Vite worker format is IIFE**, even for `{ type: "module" }`: the
  build flattens and inlines the worker's dynamic imports. It still runs, but
  it cannot keep per-implementation chunks lazy.
- **`worker: { format: "es" }` preserves the split dynamic import** and also
  passes under the CSP. Phase 5 should add that one line when it builds the real
  host. It was reverted here because the spike is deleted, so it is not part of
  this commit.
- **Deleted, not kept:** the route-free `?worker-spike=1` harness, the worker,
  payload, client, protocol, Playwright config and spec were all removed. A
  dev-only harness is not needed; Phase 5's e2e will exercise real job tools.
  This follows the Phase 0.3 precedent. No full host, pool, executor routing or
  UI was prebuilt.

#### Final-state verification

After removing every spike file and reverting `entry-client.ts` and
`vite.config.ts` (the tree contained only this section):

```sh
TURBO_FORCE=true mise exec -- pnpm check
# 12/12 tasks, 0 cached, 48 tests passed (5 machines, 43 web), 11.631 s

mise exec -- pnpm --filter @liteutils/web build
# exit 0, 4,452 ms; 41 JS chunks, 320 HTML pages
# entry assets/index-B3aZw9bv.js 13.1 KB gzip (budget 20 KB)
# largest assets/es-2R1mB6im.js 170.8 KB gzip; audit passed
# no jobHost worker assets remain

mise exec -- pnpm e2e
# builds and serves :4173 itself; exit 0
# 324 passed (4.9m) in 292,330 ms; build audit identical to the line above
```

Dev and preview servers started for the spike were stopped. The pre-existing
dev server on :5173 was not touched. **Deferred:** the worker pool, executor
routing, progress/cancel events and `worker.format: "es"` belong to Phase 5.
No runtime dependency was added.

### 0.5 Stack storage spike: OPFS write paths

- **Date:** 2026-12-06. **Gate:** tree clean at HEAD `74ae351`
  (`docs(plan): record Phase 0.4 worker host spike`).
- **Environment:** mise Node `24.22.3`, pnpm `12.26.0`, Vite `8.4.1`,
  Playwright `1.65.2`, Linux x64 (Playwright used its `ubuntu24.04-x64`
  fallback build), 22 CPUs, 30 GiB RAM. Playwright Chromium build `1255`
  reported version `159.0.8154.6`; Playwright Firefox build `1572` reported
  `159.0` and was installed with
  `mise exec -- pnpm exec playwright install firefox`. The stock Firefox on the
  host is `161.0.1`, but Playwright cannot drive it. **Safari is unknown:** it
  is macOS-only and this host is Linux x64; `which safari` found nothing.
  Playwright WebKit was not substituted for Safari.

#### What the spike did

A temporary dev-only page (`apps/web/public/dev/opfs-spike.html`, served by
`vite dev` at `http://127.0.0.1:4174/dev/opfs-spike.html`) with a module worker
and helpers under `apps/web/src/dev/`. It was not in the app router,
`entry-client.ts`, the prerender list or the sitemap. The app's dev HTML
handler does not serve arbitrary root `.html` files (`/index.html` and
`/dev/opfs-spike.html` returned 404), so the page lived in `public/`.

Both paths wrote 50 real binary files, `file-00.bin` through `file-49.bin`, to
OPFS `stacks/spike/`, 4 MiB each (4,194,304 bytes; 209,715,200 bytes total).
Each file has a 16-byte header (magic, index, length, seed) and a deterministic
pseudo-random payload; readback compares every payload word, not a sample.

- **Main thread:** `getDirectoryHandle("stacks", { create: true })` then
  `getFileHandle(name, { create: true })`, `createWritable()`, `write(blob)`,
  `close()` per file — the same sequence as `deskStore.ts`.
- **Worker:** a module worker created with
  `new Worker(new URL("./opfsSpike.worker.ts", import.meta.url), { type: "module" })`;
  per file `createSyncAccessHandle()`, a looped `write(bytes, { at })`,
  `truncate`, `flush`, `close`; readback with `getSize()` and a looped `read`.
- Each path reset `stacks/spike/` before writing and deleted it afterwards.
  The page recorded written/read/verified counts, every entry name, per-file
  timings, short writes/reads, `storage.estimate()` before and after,
  main-thread `longtask` totals and a cleanup proof. The Playwright spec also
  checked requests, console/page errors, `securitypolicyviolation`, and read
  OPFS back independently after the page reported done.

#### Command and timings

```sh
mise exec -- pnpm exec playwright install firefox   # one-time tool install
OPFS_SPIKE_OUT=/tmp mise exec -- pnpm exec playwright test -c playwright.opfs-spike.config.ts
```

The temporary config started:

```sh
mise exec -- pnpm --filter @liteutils/web exec vite --port 4174 --host 127.0.0.1 --bypass-lock
```

Two complete runs were made; each passed 2/2 browsers in 9.0 s and 9.4 s.
Numbers are run 2, with run 1 in parentheses. **Write** is the sum of the 50
per-file timed sections (open handle through close); **write loop** includes
fixture and Blob preparation. **Read+verify** is the whole readback loop;
verification-only totals are noted below. **Delete** removes `stacks/spike/`.
Times are wall-clock `performance.now()` on the page (main path) and in the
worker (worker path).

| Browser                 | Write path                      | Write (ms)      | Write loop (ms)     | Read+verify (ms) | Delete (ms) | Median file write / read, run 2 (ms) |
| ----------------------- | ------------------------------- | --------------- | ------------------- | ---------------- | ----------- | ------------------------------------ |
| Chromium `159.0.8154.6` | main `createWritable`           | 956.37 (951.53) | 1,178.70 (1,196.44) | 390.38 (377.31)  | 15.9 (21.2) | 18.37 / 5.29                         |
| Chromium                | worker `createSyncAccessHandle` | 864.58 (850.18) | 973.50 (958.29)     | 456.81 (486.17)  | 30.8 (28.2) | 16.64 / 7.53                         |
| Firefox `159.0`         | main `createWritable`           | 370.52 (361.82) | 565.00 (552.42)     | 502.54 (492.28)  | 24.8 (30.9) | 6.88 / 8.12                          |
| Firefox                 | worker `createSyncAccessHandle` | 281.60 (210.40) | 368.46 (291.08)     | 284.40 (301.68)  | 31.7 (30.6) | 5.60 / 3.96                          |

Verification-only totals (run 2, main/worker): Chromium 90.73 / 75.49 ms;
Firefox 88.42 / 75.68 ms. Throughput from the write subtotal: Chromium
209–210 MiB/s main, 231–235 MiB/s worker; Firefox 540–553 MiB/s main,
710–951 MiB/s worker. Read-only throughput: Chromium 668–691 MiB/s main,
504–525 MiB/s worker; Firefox 484–503 MiB/s main, 937–961 MiB/s worker.

#### Integrity and cleanup proof

- Every run, both paths, both browsers: **50 files written, 50 read, 50
  verified**, `mismatches=[]`; `entriesAfterWrite` was exactly
  `file-00.bin`…`file-49.bin`; total bytes `209,715,200`.
- The worker's looped sync calls observed zero short writes and zero short
  reads. The async `createWritable`/`getFile` APIs do not expose a byte count,
  so their `partial*` fields are 0 by definition. The loops stay mandatory in
  `stackStore` because the sync API returns byte counts.
- `spikeExistsBeforeDelete=true`, `spikeExistsAfterDelete=false` and
  `stacksEntriesAfterDelete=[]` for each path and in the final cleanup. An
  independent `page.evaluate` after the run found the `stacks` parent present
  with **zero entries** (the empty parent remained; `stacks/spike/` and all 50
  files were gone).
- No failed requests, console errors, page errors or
  `securitypolicyviolation` events. Every request was same-origin
  (`crossOrigin=[]`). The dev server has no CSP meta by design (`localOnlyCsp`
  skips `vite dev`), so `cspMeta=null`; `vite.config.ts` was not changed and
  still has `connect-src 'none'`. Phase 0.4 already proved the module worker
  under the production CSP.
- `secureContext=true` and `crossOriginIsolated=true` in both browsers on
  `http://127.0.0.1:4174` (loopback is a trustworthy origin). OPFS requires a
  secure context: production must stay HTTPS; plain HTTP to a non-loopback
  host or `file://` will not work.
- Support flags: `navigator.storage.getDirectory` true; main
  `createWritable` true; main `createSyncAccessHandle` **false** in both
  browsers (worker-only); worker `createWritable` true and
  `createSyncAccessHandle` true in both.
- Quota: Chromium `10,737,418,240` bytes, usage 0 before and 158 bytes after.
  Firefox `1,661,290,086` bytes (~1.55 GiB), usage 0 before and 491,520 bytes
  after deletion in both paths. `estimate().usage` is approximate and did not
  return to zero in Firefox; do not use it as the only cleanup check.
  Firefox's quota was only ~1.55 GiB in this profile, so Phase 6's preflight
  must handle small quotas and offer the in-memory stack.
- Chromium exposed `longtask`: zero tasks over 50 ms during either path.
  Firefox does not support `longtask`, so that is unknown.

#### Decision for `stackStore`

Use the **worker `createSyncAccessHandle` path** for stack input and output
writes, behind a feature check, with `createWritable` as the fallback and
IndexedDB Blobs / in-memory as the last resort. It was faster for writes in
both browsers (Chromium ~10–11%, Firefox ~24–42% across the two runs) and it
keeps the storage work off the main thread; it also fits the Phase 5 worker
pool, since the job worker that owns an item can write its output directly.
The sync handle is worker-only and exclusive: open it in the worker, loop
`write`/`read` until the byte count is satisfied, `truncate`, `flush`, `close`,
and never hold one while another handle reads the same file. For delivery reads, use `getFile()` in a worker (it yields and feeds the
streaming ZIP / Blob APIs); the main-thread `getFile()` read was faster than the
worker's sync read in Chromium (289–299 ms vs 381–397 ms), while the worker's
sync read was faster than the main-thread `getFile()` read in Firefox
(208–213 ms vs 397–414 ms), so there is no single read win and the delivery API
can decide. The fallback matters because Safari is unverified;
REARCHITECTURE §10 already requires IndexedDB Blobs if neither OPFS path works.

#### Final-state verification

Deleted before the commit: the dev page, all six `apps/web/src/dev/` helpers,
`e2e/opfs-spike.spec.ts` and `playwright.opfs-spike.config.ts`. The tree then
contained only this section.

```sh
TURBO_FORCE=true mise exec -- pnpm check
# 12/12 tasks, 0 cached; 48 tests passed (5 machines, 43 web)
# lint, the XState guard and typecheck passed

mise exec -- pnpm build
# exit 0; 41 JS chunks, 320 HTML pages; audit passed
# entry assets/index-B3aZw9bv.js 13.1 KB gzip (budget 20 KB)
# largest assets/es-2R1mB6im.js 170.8 KB gzip

mise exec -- pnpm e2e
# 324 passed (4.9m), 0 failed or skipped
```

The build matches the 0.4 final state, so the spike left no bundle traces. No
runtime dependency was added; `package.json` and `pnpm-lock.yaml` are
unchanged. Playwright Firefox is a tool-cache install (`~/.cache/ms-playwright`),
not a repo dependency.

**Deferred:** Safari; a separate OPFS run under the production CSP (0.4 covers
the worker/CSP); `stackStore` and Phase 6, which were not implemented.

## Phase 1: `@liteutils/toolkit`

### 1.1 Toolkit contracts

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `1abc3f1`
  (`docs(plan): record Phase 0.5 OPFS stack storage spike`).
- **What landed:** `packages/toolkit` is now the real package instead of the
  Phase 0.3 placeholder. `package.json` exports the root and `./testing`,
  declares the workspace `@liteutils/domain` dependency (used type-only by
  `CategoryId` / `ToolSampleKind`), and keeps the existing `typecheck` script;
  `tsconfig.json` still extends `tsconfig.base.json`.
  - `fields.ts`: the §3 field specs, `F` builders and `decodeValues`. Number
    decoding reports empty/unparsable and out-of-range values; choice and CSS
    color validation, ISO date validation and nested list decoding report
    issues with per-field paths. Every returned value keeps the `ValuesOf<F>`
    shape.
  - `blocks.ts`: the §4 block union, `Result`, and constructors for every block
    kind (`B.metric` … `B.notice`).
  - `define.ts`: §5 meta, presets, ports vocabulary (`TextFormat`, tokens,
    `Produces`, accepts) and §6 `ComputeDefinition` / `JobDefinition` /
    `WorkspaceDefinition`, plus `defineMeta`, `defineCompute`, `defineJob` and
    `defineWorkspace`. Workspace/result views are opaque types so the toolkit
    has no UI import.
  - `format.ts`: `fmt.number`, `fmt.currency(value, code)`, `fmt.percent`,
    `fmt.bytes` and `fmt.duration`. `number`, `currency` and `bytes` are copies
    from the frozen `packages/tools-catalog/src/impl/core.ts`; `duration`
    matches the existing text helper in `impl/text.ts`. Neither legacy file was
    edited.
  - `toText.ts`: one plain-text rendering per block kind, with `primaryText`
    taking precedence.
  - `testing.ts`: `runPresetDefaults(def)` (field defaults → preset defaults →
    locked values, decode, compute, throw on an error notice) and
    `computeWith(def, partialValues)`; `"today"` is resolved from the injected
    `now`.
  - `icons.ts`: the UI-free `ICON_NAMES` / `IconName` vocabulary. `Icon.ts`
    keeps the SVG paths and now type-checks its icon map with
    `satisfies Record<IconName, ReadonlyArray<string>>`, so a name missing on
    either side is a compile error.
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  mise exec -- pnpm typecheck
  # 12/12 typecheck tasks successful, 10 cached / 2 executed, 1.753 s

  mise exec -- pnpm check
  # typecheck 12/12; lint 0 errors (pre-existing warnings plus two
  # type-assertion warnings in decodeValues/resolveRecordDates);
  # XState/Effect guard passed; 48 tests passed (5 machines, 43 web);
  # 13/13 tasks, 11.0 s

  mise exec -- pnpm install --frozen-lockfile
  # lockfile up to date; only the two workspace importer links changed

  mise exec -- pnpm exec prettier --check packages/toolkit/...
  # all matched files formatted
  ```

  A temporary contract-check module (deleted before commit) verified
  `ValuesOf` inference for every field type and list rows, `defineMeta` with all
  three kinds, `defineCompute` / `defineJob` / `defineWorkspace`, every `B`
  constructor, `toText`, and `fmt` under the type checker. A temporary Node
  runtime smoke checked number/choice/color/date/list issues, valid and invalid
  CSS colors, nested list issue paths, all `toText` block kinds and locked
  preset defaults; it printed `toolkit runtime smoke: ok`. No Phase 1.2 test
  files were added.

- **Runtime dependencies:** none added. `@liteutils/domain` and the new
  `apps/web` → `@liteutils/toolkit` link are workspace dependencies used only
  through `import type`, so the browser bundle and Node runtime do not load
  them. No CDN or network use.
- **Commit:** `feat(toolkit): implement the Phase 1 toolkit contracts`. This
  record is part of that commit.
- **Deferred:** none. Phase 1.2 (the unit tests) is next and was intentionally
  not started.

### 1.2 Toolkit unit tests

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `2a0f518`
  (`feat(toolkit): implement the Phase 1 toolkit contracts`); Phase 1.1 was
  complete.
- **What landed:** `packages/toolkit/test/` with four Vitest files and 85 tests.
  No `packages/toolkit/src` changes were needed: the tests exposed no contract
  bugs.
  - `fields.test.ts` (42 tests): builders for all seven field types; decoding
    of every type; explicit empty input, `NaN`, infinities, out-of-range
    numbers (both bounds and boundary values), unknown/empty choices, bad and
    non-string colors, invalid/impossible dates, list defaults, non-array
    lists, invalid rows and nested issue paths; issue fallbacks and one issue
    per bad field; `ValuesOf` inference for every type and list rows with
    `expectTypeOf`, including the return type of `decodeValues`.
  - `blocks.test.ts` (15 tests): every `B.*` constructor (`metric`, `stats`,
    `table`, `chart`, `code`, `text`, `diff`, `json`, `swatches`, `list`,
    `svg`, `html`, `file`, `notice`), including the tuple/object overloads and
    the constructor inventory.
  - `toText.test.ts` (17 tests): one or more assertions for every one of the 14
    block kinds, `primaryText` precedence, block joining, empty renderings and
    an empty result.
  - `testing.test.ts` (11 tests): `runPresetDefaults` applies field defaults,
    then preset defaults, then locked values; it passes one context per preset
    (slug, injected clock, locale, random), resolves `"today"` and
    date-and-time fields, and throws for undecodable defaults and for an error
    notice (info/warn notices pass). `computeWith` merges partial values over
    field defaults, resolves dates, uses the first preset slug, forwards test
    options and throws on invalid values.
- **Test harness:** added `"test": "vitest run"` and the catalog `vitest`
  devDependency to `packages/toolkit/package.json`, and `test/**/*.ts` to its
  `tsconfig.json` so the `expectTypeOf` assertions are checked by
  `pnpm typecheck`. No Vitest config file was needed; the default includes pick
  up `test/*.test.ts`. The lockfile gained the toolkit importer entry, and pnpm
  consolidated the existing Vitest peer variants; no dependency version
  changed.
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  mise exec -- pnpm --filter @liteutils/toolkit test
  # 4 test files, 85 tests passed (fields 42 · blocks 15 · toText 17 ·
  # testing 11), 296 ms

  mise exec -- pnpm install --frozen-lockfile
  # lockfile up to date; supply-chain policies passed

  mise exec -- pnpm check
  # typecheck 12/12; lint 0 errors (the existing warnings only, none from the
  # new tests); XState/Effect guard passed; tests 85 toolkit + 5 machines +
  # 43 web = 133 passed; 14/14 tasks, 11.2 s

  mise exec -- pnpm exec prettier --check packages/toolkit/package.json \
    packages/toolkit/tsconfig.json 'packages/toolkit/test/*.ts'
  # all matched files use Prettier code style
  ```

- **Commit:** `test(toolkit): add Phase 1.2 unit tests`. This record is part of
  that commit; the final commit hash is reported in the Phase 1.2 handoff
  because a commit cannot embed its own hash.
- **Deferred:** direct `format.ts` tests and job/workspace definition tests.
  Neither is in the Phase 1.2 checklist; the compute suite covers
  `defineMeta` / `defineCompute` indirectly, and later implementation tests
  exercise `fmt` and `defineJob` / `defineWorkspace`.

### 1.3 Toolkit boundary guard

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `fb79d4d`
  (`test(toolkit): add Phase 1.2 unit tests`); Phase 1.2 was complete.
- **What landed:** `scripts/check-toolkit-boundaries.mjs`, a dependency-free
  lexical guard wired as the last step of root `pnpm lint`:
  - Under `packages/toolkit/src`, every regular file is scanned. Comments,
    strings, template text and regular-expression bodies are skipped; the
    remaining tokens are checked for module specifiers (static imports,
    re-exports, dynamic `import()` and `require()`) equal to `effect/ui` or any
    `effect/ui/*` subpath, and for identifier tokens named `document` or
    `window`.
  - Every `packages/tools/src/<impl>/meta.ts` may import only the exact bare
    specifiers `@liteutils/toolkit` and `@liteutils/domain`, or `./...ts`
    relative files that do not traverse through `..`. This keeps the
    build-time `meta.ts` layer cheap and loader-safe (CONTRACTS §1).
  - Traversal is deterministic: directory entries are sorted by code point and
    visited depth-first. Absent `packages/toolkit/src` and
    `packages/tools/src` roots are skipped instead of throwing, so the guard
    works before Phase 2 creates `packages/tools`. Violations print
    `path:line:column: reason` and set exit code 1. No runtime or dev
    dependency was added; only Node built-ins are used.
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  mise exec -- pnpm lint
  # oxlint unchanged (existing warnings only, no warning from the new script)
  # [liteutils] XState/Effect inline-effect guard passed
  # [liteutils] toolkit boundary guard: packages/tools/src is absent; no meta.ts files to scan
  # [liteutils] toolkit boundary guard passed (8 toolkit files, 0 meta files)
  # exit 0
  ```

  A temporary `packages/toolkit/src/__boundary_violation__.ts` contained a
  static `effect/ui` import, dynamic `effect/ui/kit` and `require("effect/ui")`
  references, plus `document`/`window` uses including template interpolation.
  The direct guard failed as expected:

  ```text
  [liteutils] toolkit boundary guard: packages/tools/src is absent; no meta.ts files to scan
  [liteutils] toolkit boundary guard failed:
    - packages/toolkit/src/__boundary_violation__.ts:2:19: imports "effect/ui"; @liteutils/toolkit must stay effect/ui-free
    - packages/toolkit/src/__boundary_violation__.ts:6:32: imports "effect/ui/kit"; @liteutils/toolkit must stay effect/ui-free
    - packages/toolkit/src/__boundary_violation__.ts:7:32: imports "effect/ui"; @liteutils/toolkit must stay effect/ui-free
    - packages/toolkit/src/__boundary_violation__.ts:9:21: names "document"; @liteutils/toolkit must stay DOM-free
    - packages/toolkit/src/__boundary_violation__.ts:10:25: names "window"; @liteutils/toolkit must stay DOM-free
    - packages/toolkit/src/__boundary_violation__.ts:11:25: names "document"; @liteutils/toolkit must stay DOM-free
    - packages/toolkit/src/__boundary_violation__.ts:11:43: names "window"; @liteutils/toolkit must stay DOM-free
  Keep @liteutils/toolkit UI- and DOM-free, and keep meta.ts limited to toolkit, domain and relative .ts imports.
  exit 1
  ```

  `mise exec -- pnpm lint` with the same file exited 1 with the same boundary
  lines and `[ELIFECYCLE] Command failed with exit code 1`, proving the root
  lint script runs the guard. The temporary file was then removed.

  A second temporary `packages/tools/src/violation/meta.ts` (with a sibling
  `helper.ts`) imported allowed toolkit/domain/`./helper.ts` specifiers plus
  `node:fs/promises`, `../escape.ts` and `./helper` (no extension). The guard
  reported exactly the three disallowed imports and exited 1:

  ```text
  [liteutils] toolkit boundary guard failed:
    - packages/tools/src/violation/meta.ts:3:26: imports "node:fs/promises"; meta.ts may import only @liteutils/toolkit, @liteutils/domain or ./relative.ts files
    - packages/tools/src/violation/meta.ts:4:19: imports "../escape.ts"; meta.ts may import only @liteutils/toolkit, @liteutils/domain or ./relative.ts files
    - packages/tools/src/violation/meta.ts:5:24: imports "./helper"; meta.ts may import only @liteutils/toolkit, @liteutils/domain or ./relative.ts files
  Keep @liteutils/toolkit UI- and DOM-free, and keep meta.ts limited to toolkit, domain and relative .ts imports.
  exit 1
  ```

  An allowed probe (`meta.ts` importing only toolkit, domain and `./helper.ts`,
  plus a toolkit file mentioning the forbidden words only in comments,
  strings, template text and a regex) passed before the violation runs. After
  both temporary trees were removed, the restored check passed:

  ```sh
  mise exec -- node scripts/check-toolkit-boundaries.mjs
  # [liteutils] toolkit boundary guard: packages/tools/src is absent; no meta.ts files to scan
  # [liteutils] toolkit boundary guard passed (8 toolkit files, 0 meta files)
  # exit 0

  mise exec -- pnpm exec prettier --check package.json \
    scripts/check-toolkit-boundaries.mjs docs/plan/PROGRESS.md
  # all matched files use Prettier code style
  ```

  ```sh
  TURBO_FORCE=true mise exec -- pnpm check
  # typecheck 12/12 successful; lint 0 errors with the existing warnings only;
  # XState/Effect guard passed; toolkit boundary guard passed
  # (8 toolkit files, 0 meta files); tests 85 toolkit + 5 machines + 43 web
  # = 133 passed; 14/14 tasks, 0 cached, 5.077 s; exit 0
  ```

- **Commit:** `build(toolkit): enforce package boundaries`. This record is part
  of that commit; the final commit hash is reported in the Phase 1.3 handoff
  because a commit cannot embed its own hash.
- **Deferred:** none. The guard is intentionally lexical rather than a full
  parser so it stays dependency-free; it masks comments, strings, template
  text and regex bodies before matching identifiers and imports. Phase 2 can
  extend the same script if more `meta.ts` rules appear.

### Phase 1 sign-off

- **Date:** 2026-12-06. **Gate:** tree clean at HEAD `9bfd5d5`
  (`build(toolkit): enforce package boundaries`); Phase 1.1-1.3 complete,
  Phase 2 not started.
- **Rule applied:** REARCHITECTURE §1.4: `pnpm check` before the commit, plus
  `pnpm build` (with `scripts/audit-build.mjs`) and the full `pnpm e2e` before
  phase sign-off. Every command ran under mise's pinned toolchain:
  mise `2026.12.3`, Node `v24.22.3`, pnpm `12.26.0`, Vite `8.4.1`, Playwright
  `1.65.2`. `TURBO_FORCE=true` was used for `check` and `build` so neither came
  from the Turbo cache.

#### Uncached check

```sh
TURBO_FORCE=true mise exec -- pnpm check
```

Observed (12,022 ms wall clock, exit 0):

```text
typecheck: 12 successful, 12 total; 0 cached; 2.503 s
lint: 0 errors (the existing warnings only); XState/Effect guard passed;
      toolkit boundary guard passed (8 toolkit files, 0 meta files)
test: 14 successful, 14 total; 0 cached; 4.986 s
      85 toolkit tests (4 files), 5 machines tests (3 files), 43 web tests
      (9 files) = 133 passed, 0 failed or skipped
```

#### Build and bundle audit

```sh
TURBO_FORCE=true mise exec -- pnpm build
```

Observed (4,739 ms wall clock, exit 0):

```text
generate-static: 161 prerender paths (144 tools, 12 categories)
vite client: 764 modules, built in 808 ms; PWA 68 precache entries (2382.53 KiB)
vite ssr: 584 modules, built in 270 ms
finalize: 159 nested routes written as index.html
audit: 41 JS chunks and 320 HTML pages audited for local-only resources
audit: largest chunk assets/es-2R1mB6im.js at 170.8 KB gzip
audit: entry assets/index-B3aZw9bv.js at 13.1 KB gzip (budget 20 KB)
audit: static export audit passed
```

The entry and largest chunk names and sizes are unchanged from the Phase 0.5
final state, so the toolkit added no runtime bundle weight. The entry remains
well inside the 20 KB gzip budget and the audit found no external resources.

#### Full end-to-end suite

```sh
mise exec -- pnpm e2e
```

Playwright rebuilt the production output itself, ran its local audit, served
`http://127.0.0.1:4173` and ran the complete Chromium suite with one worker and
no retries:

```text
[WebServer] audited 41 JS chunks and 320 HTML pages ...
[WebServer] largest chunk assets/es-2R1mB6im.js at 170.8 KB gzip
[WebServer] entry assets/index-B3aZw9bv.js at 13.1 KB gzip (budget 20 KB)
[WebServer] static export audit passed
Running 324 tests using 1 worker
324 passed (4.8m)
```

Wall clock was 289,213 ms (4.8 minutes), exit 0. All 324 tests passed; none
failed or skipped. The suite covered catalog, desk, file tools, live tools,
offline, PWA, recipes, stacks, tools and workspace.

#### Outcome

- **Phase 1 sign-off passed.** No regression was found; no check was weakened
  and no source change was needed. The tree was clean before and after the runs.
- **Deferred:** Phase 2 (generated catalog) was not started. The Phase 1.2
  deferred items stand (direct `format.ts` tests and job/workspace definition
  tests); later implementation tests cover them. The pre-existing lint warnings
  remain warnings, not errors. No runtime dependency was added.
- **Commit:** `docs(plan): record Phase 1 sign-off`. This record is part of
  that commit; the final hash is reported in the Phase 1 sign-off handoff
  because a commit cannot embed its own hash.

## Phase 2: Generated catalog (single source of truth)

### 2.1 Category taxonomy (ADR 0005)

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `3f531ec`
  (`docs(plan): record Phase 1 sign-off`); Phase 1.3 was complete and Phase 2.2
  had not started.
- **What landed:** `packages/domain/src/categories.ts` now owns the ADR 0005
  taxonomy:
  - `CATEGORY_IDS` and `CategoryId` name the 14 public categories in display
    order: images, pdf, media, developer, data, text, design, utilities,
    business, social, security, files, kitchen, health.
  - `CATEGORIES` is a typed, ordered array. Every entry has `id`, `name`,
    `tagline`, `description`, `accent`, `icon`, `order` and `legacyIds`, and
    the `Category` schema validates that shape.
  - `LEGACY_DRAWER_IDS` / `LegacyDrawerId` replace the old `CATEGORY_IDS` /
    `CategoryId`. The 12 pre-ADR-0005 drawer ids are now: paperwork, snapshots,
    motion, code, words, studio, ledger, desk, signal, everyday, kitchen,
    body.
  - `LEGACY_CATEGORY_MAP` is now the old-drawer → new-category map
    (`paperwork → pdf`, `snapshots → images`, `motion → media`,
    `code → developer`, `words → text`, `studio → design`,
    `ledger → business`, `desk → files`, `signal → security`,
    `everyday → utilities`, `kitchen → kitchen`, `body → health`).
  - `CATEGORY_LABELS` covers the new ids; `LEGACY_DRAWER_LABELS` keeps the
    drawer vocabulary separate for the still-live legacy pages. Accents and
    taglines are inherited from the mapped drawers, including the shared
    `#C98262` accent of Everyday/Body → Utilities/Health. Data and Social are
    new categories with no legacy drawer ids.
- **Legacy boundary:** `ToolManifest.primaryCategory` / `categories` and the
  decoded `Catalog.categories[].id` now use `LegacyDrawerId`, so the frozen
  `catalog.json` still decodes without mixing drawers into the new taxonomy.
  `@liteutils/tools-catalog` keeps its public names (`CATEGORIES`,
  `getCategory`, `toolsByCategory`, `categoryHref`, `ALL_CATEGORY_SLUGS`) but
  types them as drawer ids for now. `loaders.ts` keys its chunks by
  `LegacyDrawerId`. The web routes still accept the 12 drawer ids so existing
  `/category/<drawer>` pages and prerender paths keep working until Phase 2.4
  re-points the catalog; `App.ts` uses `LEGACY_DRAWER_LABELS` rather than
  mixing the two label sets.
- **Tests:** `apps/web/src/Catalog.test.ts` gained two taxonomy invariants:
  the 14 categories match `CATEGORY_IDS` in `order`, are unique, and have
  non-empty copy; every legacy drawer appears exactly once across all
  `legacyIds`, `LEGACY_CATEGORY_MAP` agrees with that ownership, and each
  mapped category kept its drawer accent and tagline. The toolkit preset tests
  use the new `developer` category instead of the retired drawer id `code`.
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  TURBO_FORCE=true pnpm typecheck
  # 12/12 typecheck tasks successful, 0 cached, 2.594 s, exit 0

  TURBO_FORCE=true pnpm check
  # typecheck 12/12; lint 0 errors with the existing baseline warnings only
  # (54 warning lines, none in the changed files); XState/Effect guard passed;
  # toolkit boundary guard passed (8 toolkit files, 0 meta files)
  # tests 14/14 tasks, 0 cached, 4.65 s:
  #   85 toolkit + 5 machines + 45 web = 135 passed, 0 failed
  # web Catalog.test.ts: 10/10 passed (2 new taxonomy tests)
  # exit 0
  ```

  A focused `pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts`
  also passed 10/10 in 4.57 s. Prettier checked the changed domain,
  tools-catalog, routes and test files clean; `App.ts` retains its existing
  pre-Phase-2 formatting outside the four touched lines. `pnpm build` and
  `pnpm e2e` were not run because Phase 2.1's Done-when is the typecheck and
  the phase-level build/e2e gate belongs to the Phase 2 sign-off.

- **Deferred:** Phase 2.2 (`packages/tools`) was not started. The legacy
  `catalog.json`, generator, `loaders.ts` chunks and drawer URLs stay in place
  until Phase 2.4/Phase 9. `_redirects` still serves the old drawer redirects;
  updating them for the new category ids is Phase 2.4 work.
- **Runtime dependencies:** none added, removed or upgraded.
- **Commit:** `refactor(domain): add the ADR 0005 category taxonomy`. This
  record is part of that commit; the final hash is reported in the Phase 2.1
  handoff because a commit cannot embed its own hash.

### 2.2 `@liteutils/tools` and the compound-interest reference implementation

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `f9931be`
  (`refactor(domain): add the ADR 0005 category taxonomy`); Phase 2.1 was
  complete and Phase 2.3 had not started.
- **What landed:** the new `packages/tools` workspace package and exactly one
  real implementation, `compound-interest`, from CONTRACTS §8:
  - **Package shape:** `package.json` names `@liteutils/tools`, is private and
    ESM, and exposes only the two CONTRACTS §1 paths:
    `"./*/meta": "./src/*/meta.ts"` and `"./*": "./src/*/index.ts"`. The
    package depends on `@liteutils/toolkit` only (workspace link); its
    dev dependencies are the existing catalog versions of `@effect/tsgo`,
    `typescript` and `vitest`. `tsconfig.json` extends `tsconfig.base.json` and
    includes `src/**/*.ts` (tests included). Root `package.json` gained
    `@liteutils/tools: workspace:*` in `devDependencies` so the Phase 2.3
    generator can resolve the package from a plain Node script, exactly as the
    Phase 0.3 spike did for the toolkit.
  - **Implementation:** `src/compound-interest/meta.ts` declares kind
    `compute`, layout `form`, the §8 fields (`principal`, `rate`, `years`,
    `compounding`, `deposit`, `depositEvery`) with the contract defaults,
    bounds, steps, units, prefixes and choice options, and the single
    `compound-interest` preset. Copy is the contract's original copy: the
    description, `business` category, `utilities` also-in, five keywords,
    featured flag, example and inflation FAQ. No `legacySlugs`; this is a new
    implementation, so there are no legacy options or migration (version 1).
  - **Chain shape:** the implementation has no primary text field, so its
    input port is `none`; it returns a currency `primaryText`, so `meta.output`
    is `"text"` rather than the §8 example's omission. Under CONTRACTS §11.1
    that is what makes the calculator a chainable first step (`in: none`,
    `out: text`); leaving `output` unset would derive `out: none`.
  - **Icon:** §8 names `trending-up`, which the Phase 1 icon vocabulary did not
    yet contain. Added the `trending-up` name to
    `packages/toolkit/src/icons.ts` and its 24×24 stroke path to
    `apps/web/src/Icon.ts`; the `satisfies Record<IconName, …>` check keeps the
    two lists in lockstep.
  - **Computation:** `src/compound-interest/index.ts` uses
    `defineCompute(meta, { compute })`, the §8 period table (`yearly` 1,
    `quarterly` 4, `monthly` 12, `daily` 365) and the contract's end-of-period
    deposit formula. It returns, in order: the balance `metric` (first block /
    answer), a `stats` block (paid in, interest earned, effective annual rate),
    a stacked-bar `chart` ("Where the balance comes from") and the year-by-year
    `table` with CSV name. `primaryText` is the formatted final balance; no
    inputs are echoed as results.
  - **Tests:** `src/compound-interest/compound-interest.test.ts` has 9 cases:
    `runPresetDefaults` for the preset; the exact annual known value
    `$1,628.89`; the exact quarterly known value `$1,218.40`; the default
    monthly-deposit run `$144,572.72` with `$58,000.00` paid in and
    `$86,572.72` interest; yearly-deposit equivalence; chart/table structure
    and values; the zero boundary (0 principal, 0 rate, 0 deposit) returning
    `$0.00` with no notice; the exact contract fields/defaults; and the preset
    copy/chain assertions (description 20-120 chars, at least 3 keywords and
    one FAQ, `output: "text"`, no `chain: false`).
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  mise exec -- pnpm --filter @liteutils/tools test
  # 1 test file, 9 tests passed, 289-321 ms
  ```

  A plain-Node export smoke (type stripping, no loader) resolved both package
  subpaths and ran the reference case:

  ```sh
  mise exec -- node --input-type=module -e '…'
  # {"sameMeta":true,"id":"compound-interest","kind":"compute",
  #  "output":"text","presets":["compound-interest"]}
  # known value: $1,628.89; first block: metric
  ```

  ```sh
  TURBO_FORCE=true mise exec -- pnpm check
  # typecheck 13/13 packages successful, 0 cached
  # lint 0 errors (the existing warnings only); XState/Effect guard passed;
  # toolkit boundary guard passed (8 toolkit files, 1 meta file)
  # tests 15/15 tasks, 0 cached: 85 toolkit + 9 tools + 5 machines + 45 web
  # = 144 passed, 0 failed; 13.01 s, exit 0
  ```

  ```sh
  mise exec -- node scripts/check-toolkit-boundaries.mjs
  # toolkit boundary guard passed (8 toolkit files, 1 meta files)
  ```

  ```sh
  TURBO_FORCE=true mise exec -- pnpm build
  # exit 0; audit passed; 41 JS chunks, 320 HTML pages
  # entry assets/index-Dk8HycG5.js 13.1 KB gzip (budget 20 KB)
  # largest assets/es-2R1mB6im.js 170.8 KB gzip
  # PWA 68 precache entries; no @liteutils/tools code in the bundle
  ```

  Prettier was run on every changed JSON/TS file; the tree then contained only
  this package, the two icon files, the root dependency and the lockfile
  importer.

- **Runtime dependencies:** none added or upgraded. `@liteutils/tools` is not
  imported by `apps/web` yet; the lockfile only gains the root workspace link
  and the new package importer with the existing catalog dev versions.
- **Commit:** `feat(tools): add the compound-interest implementation`. This
  record is part of that commit; the final hash is reported in the Phase 2.2
  handoff because a commit cannot embed its own hash.
- **Deferred:** Phase 2.3 (the catalog generator, `legacy-names.ts`, generated
  `index.json`/`registry.ts`, and `pnpm catalog`/`catalog:check`) was not
  started, so there is no generated `io` to inspect, no implementation chunk
  size to audit and no catalog validation yet. Phase 2.4 (re-pointing
  `@liteutils/tools-catalog`, `LegacyHost` and the web routes) and the Phase 2
  build/e2e sign-off remain outstanding. `compound-interest` has no
  `legacyOptions` because it replaces no legacy tool; no runtime dependency was
  added.

### 2.3 Catalog generator and legacy names

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `27c5d38`
  (`feat(tools): add the compound-interest implementation`); Phase 2.2 was
  complete and Phase 2.4 had not started.
- **What landed:** the first generator over the new implementation folders,
  still reading the frozen legacy catalog as the migration source:
  - `scripts/catalog/build.ts` runs with native Node type stripping (Node
    `24.22.3`; no loader or `vite-node`). It scans
    `packages/tools/src/*/meta.ts`, imports each meta with the bare toolkit
    package resolution proven by Phase 0.3, and fails when a folder has one of
    `meta.ts` / `index.ts` without the other.
  - New presets become `IndexEntry` records with the preset's slug, name,
    description, category, `alsoIn`, keywords, icon and featured flag plus the
    implementation's `kind`, `impl` and `accepts`. `io` is the stable `null`
    placeholder until Phase 4.4 derives the flow ports, as the phase order
    assigns; `accepts` is derived now for the Phase 3.5 universal drop.
  - Every frozen `catalog.json` slug with no new preset becomes
    `kind: "legacy"`, `impl: "legacy"`. Its drawer is mapped to the ADR 0005
    category through `LEGACY_CATEGORY_MAP`, and its icon comes from that
    category. The display name comes from `scripts/catalog/legacy-names.ts`;
    descriptions, keywords, FAQ and featured flag stay from the frozen
    manifest. `accepts` is derived from the old input mode, MIME and extension
    lists (`.gif` follows the drawer: image with `image/*`, clip with
    `video/*`), with a bare wildcard on a text-only page treated as no file
    drop.
  - `scripts/catalog/legacy-names.ts` maps all 144 old slugs to the inventory
    `name` where `liteutils_slug` matches. The generator requires complete
    coverage in both directions, so a frozen-catalog change cannot silently
    drop or invent a name. Those inventory names are the plain ADR 0005 names;
    e.g. `pdf-merge` is "Merge PDF" and `age-calculator` is "Age Calculator".
  - Validation fails the build with the page slug and reason for: duplicate
    preset slugs; preset slugs colliding with any `legacySlugs`; duplicate
    preset names; unknown `category` / `alsoIn`; unknown `defaults` / `locked`
    keys; defaults that do not decode; descriptions outside 20-120 characters;
    fewer than 3 keywords; a missing FAQ; placeholder copy; a bad icon; bad
    job `accepts` / `produces`; and incomplete `legacy-names.ts` coverage.
    Legacy copy gets the same description/FAQ/placeholder checks.
  - `packages/tools-catalog/src/generated/index.json` is the slug-sorted array
    of `IndexEntry` records. `packages/tools-catalog/src/generated/registry.ts`
    exports `TOOL_REGISTRY`, one entry per implementation with
    `meta: () => import("@liteutils/tools/<impl>/meta")` and
    `load: () => import("@liteutils/tools/<impl>")`, plus
    `ImplementationId`.
  - Both outputs are rendered through Prettier with the repository options, so
    `format:check` and `catalog:check` agree on the same bytes.
    `packages/tools-catalog` now declares the lazy `@liteutils/tools`
    workspace dependency; the root declares `@liteutils/domain` for the build
    script.
  - `scripts/catalog/build.test.ts` covers the generator's pure validation and
    legacy accept mapping with 11 Vitest cases. Root `pnpm test` runs it after
    the Turbo package tests through `pnpm test:catalog`.
- **Scripts:** root `package.json` adds the plan's `catalog` and
  `catalog:check` scripts; both run `node scripts/catalog/build.ts` (the second
  with `--check`). In pnpm 12.26.0, `pnpm catalog` is pnpm's own
  catalog-management command, so the script must be invoked as
  `pnpm run catalog`; `pnpm catalog:check` is unambiguous. `catalog:check`
  regenerates into a `mkdtemp` directory and compares the committed
  `index.json` / `registry.ts`, including extra generated files.
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  mise exec -- pnpm run catalog
  # pages 144 · implementations 1 · legacy 143
  ```

  The one non-legacy entry is `compound-interest` (`kind: "compute"`,
  `impl: "compound-interest"`, category `business`, also in `utilities`); the
  old `compound-interest` page is replaced by that preset, so 143 frozen slugs
  remain legacy. The index is sorted and every legacy name matches its
  inventory row; the frozen generator, `scripts/catalog-data/` and
  `packages/tools-catalog/src/impl/` are byte-identical to HEAD.

  A second run produced no diff:

  ```sh
  sha256sum packages/tools-catalog/src/generated/index.json \
    packages/tools-catalog/src/generated/registry.ts > /tmp/catalog.sha
  mise exec -- pnpm run catalog
  sha256sum -c /tmp/catalog.sha
  # index.json: OK
  # registry.ts: OK
  ```

  With the generated files staged, a fresh `pnpm run catalog` left no unstaged
  diff:

  ```sh
  mise exec -- pnpm run catalog
  git diff --exit-code -- packages/tools-catalog/src/generated
  # exit 0
  ```

  ```sh
  mise exec -- pnpm run catalog:check
  # pages 144 · implementations 1 · legacy 143
  ```

  A manual edit (`index.json[0].name = "Tampered"`) made the check fail before
  the files were regenerated:

  ```text
  catalog: generated catalog is stale: index.json. Run `pnpm run catalog` and commit the generated files.
  exit=1
  ```

  ```sh
  mise exec -- pnpm test:catalog
  # 1 test file, 11 tests passed
  ```

  A separate throwaway Node smoke (deleted afterwards) exercised the same
  validation paths and printed `validation smoke ok`: short/long description,
  two keywords, empty FAQ, placeholder, unknown category, unknown default key,
  duplicate slug, preset/legacySlug collision, missing legacy name, and the
  legacy accept cases.

  ```sh
  TURBO_FORCE=true mise exec -- pnpm check
  # typecheck 13/13 packages successful, 0 cached
  # lint 0 errors; XState/Effect guard passed; toolkit boundary guard passed
  # tests 16/16 Turbo tasks, 0 cached: 85 toolkit + 9 tools + 5 machines
  #   + 45 web = 144 passed, then catalog: 11 passed (155 total)
  ```

  The only new lint output is warning-level (`no-unsafe-type-assertion` in the
  new script and test, and one test-helper scope note); there are no new
  errors. The pre-existing warnings remain.

  ```sh
  TURBO_FORCE=true mise exec -- pnpm build
  # exit 0; 41 JS chunks, 320 HTML pages; audit passed
  # entry assets/index-Dk8HycG5.js 13.1 KB gzip (budget 20 KB)
  # largest assets/es-2R1mB6im.js 170.8 KB gzip
  ```

  The build sizes are unchanged from Phase 2.2, so the generated registry is
  still lazy and adds no eager bundle weight.

- **Deferred:** Phase 2.4 re-points `@liteutils/tools-catalog`, `LegacyHost`,
  routes and `scripts/generate-static.mjs`. The sitemap and `_redirects` are
  therefore not written by this generator yet: category route names and the
  legacy category redirects still belong to the old routes, so flipping them
  in Phase 2.3 would 301 working drawer pages to pages that do not exist until
  2.4. Built-in recipe entries belong to Phase 6.8, `io` derivation and job
  `produces` validation to Phase 4.4. The frozen legacy generator and data
  remain untouched until Phase 9.
- **Runtime dependencies:** none added or upgraded. Only workspace links
  changed: root → `@liteutils/domain`, `@liteutils/tools-catalog` →
  `@liteutils/tools`.
- **Commit:** `feat(catalog): generate the catalog index and registry`. This
  record is part of that commit; the final hash is reported in the Phase 2.3
  handoff because a commit cannot embed its own hash.

### 2.4 Re-point the catalog, routes and static generation at the generated index

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `ca1c90c`
  (`feat(catalog): generate the catalog index and registry`); Phase 2.3 was
  complete and Phase 2.5 had not started.
- **What landed:**
  - `@liteutils/tools-catalog` now treats
    `src/generated/index.json` as the eager catalog. `TOOL_INDEX` and the
    public `TOOL_MANIFESTS` / `getTool` / `getToolBySlug` lookups return
    `IndexEntry` data with `kind` and `impl`; `CatalogTool` keeps the frozen
    `ToolManifest` fields beside those index fields so the unchanged
    `ToolPageFrame`, recipe editor and stack page continue to compile while the
    two hosts coexist.
  - `CATEGORIES`, `getCategory`, `toolsByCategory`, `searchTools`,
    `relatedTools`, `categoryHref`, `ALL_CATEGORY_SLUGS` and `ALL_TOOL_SLUGS`
    now use the ADR 0005 taxonomy and the generated entries. `toolsByCategory`
    includes `alsoIn`, and `searchTools` searches the generated keywords.
  - `getLegacyManifest(slug)` reads the frozen `catalog.json` and returns the
    complete old `ToolManifest` (fields, input mode, sample, FAQ, example and
    related slugs). `LEGACY_MANIFESTS` exposes the same set.
  - Legacy chunks stay on the untouched `loaders.ts` mapping (now sourced from
    the frozen manifests only). New definitions load through
    `generated/registry.ts`: `TOOL_REGISTRY`, `ImplementationId`,
    `loadImplementation(id)` and `loadToolDefinition(slug)` are exported; the
    registry test loads `compound-interest` and confirms a legacy slug does not
    use it.
  - `apps/web/src/routes.ts` validates `/category/:category` against
    `CATEGORY_IDS` from `@liteutils/domain`; home, category, tool, palette and
    breadcrumb copy use the new category labels and plain tool names. The
    untouched `ToolPageFrame` still renders every legacy page.
  - `scripts/catalog/build.ts` now owns `_redirects`, `sitemap.xml` and
    `robots.txt` as well as the generated catalog. `pnpm catalog:check`
    compares all three static files, not just `generated/`. The
    `scripts/generate-static.mjs` wrapper and `scripts/finalize-static.mjs` /
    `scripts/audit-build.mjs` read the generated index and the ADR 0005
    categories, so no build step reads the old catalog for routes.
- **Required generated mappings:** `_redirects` is generated from the domain
  taxonomy and two explicit compatibility maps.
  - 11 legacy drawer redirects, for example
    `/category/paperwork /category/pdf 301` and
    `/category/desk /category/files 301`. `kitchen` is both a legacy drawer
    and a current category, so it is served directly rather than redirected to
    itself.
  - 5 pre-taxonomy category aliases: `image → images`, `video → media`,
    `audio → media`, `student → text`, `crypto → security`.
  - 3 tool aliases that the frozen generator owned:
    `audio-convert → audio-converter`,
    `color-contrast → contrast-checker`, `qr-code → qr-generator`.
  - The sitemap and `robots.txt` list the 14 current category URLs and all 144
    generated tool URLs (163 prerender paths including `/`, Desk, Stacks,
    Recipes and `/404`). `sitemap.xml` and `robots.txt` remain gitignored
    generated files; `_redirects` is tracked.
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  pnpm run catalog
  # pages 144 · implementations 1 · legacy 143
  pnpm run catalog:check
  # pages 144 · implementations 1 · legacy 143
  pnpm catalog:static
  # [liteutils] wrote 3 static files for 163 prerender paths (144 tools, 14 categories)
  ```

  ```sh
  pnpm check
  # typecheck 13/13 successful; lint 0 errors (existing warnings only);
  # XState/Effect and toolkit boundary guards passed
  # tests: 85 toolkit + 9 tools + 5 machines + 47 web = 146, plus 11 catalog = 157
  ```

  ```sh
  pnpm build
  # audit passed: 41 JS chunks, 324 HTML pages
  # entry assets/index-CuINBAu_.js 13.2 KB gzip (budget 20 KB)
  # largest assets/es-2R1mB6im.js 171.3 KB gzip
  # [liteutils] finalized 161 nested route(s) as index.html
  ```

  ```sh
  pnpm e2e
  # 325 passed (4.9m), 0 failed or skipped
  ```

  The e2e category spec now reads the generated index and the ADR 0005
  category list, checks every category page against its indexed card count,
  asserts every generated tool page and canonical URL, and verifies the
  generated `_redirects` lines are 301s for every legacy drawer and alias.
  `stacks.spec.ts` now expects the plain names `Image Resizer` and
  `Image Compressor`. No spec still requests an old `/category/<drawer>` URL
  as a page.

- **Files intentionally untouched:** `ToolPageFrame.ts`, `toolResult.ts`,
  `toolUi.ts`, `toolIcons.ts`, `scripts/generate-catalog.mjs`,
  `scripts/catalog-data/`, `packages/tools-catalog/src/impl/` and the frozen
  `catalog.json`.
- **Runtime dependencies:** none added, removed or upgraded. The only new
  workspace link is `@liteutils/tools-catalog` → `@liteutils/toolkit` for
  erased `IndexEntry` types; `pnpm-lock.yaml` gains that importer link. No CDN
  or network call was introduced.
- **Deferred:** the legacy workbench still renders `compound-interest` until
  the compute host lands in Phase 4.3; the generated registry already exposes
  its definition. `LegacyHost` itself and the per-kind host split are Phase 3.2
  work. Built-in recipe index entries remain Phase 6.8, and `io` derivation is
  Phase 4.4. Phase 2.5 (property invariants and removing the remaining count
  copy) is next.
- **Commit:** `refactor(web): re-point the catalog at the generated index`.
  This record is part of that commit; the final hash is reported in the Phase
  2.4 handoff because a commit cannot embed its own hash.

### 2.5 Property invariants instead of catalog counts

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `a902e7e`
  (`refactor(web): re-point the catalog at the generated index`); Phase 2.4 was
  complete and Phase 2.6 had not started.
- **What landed:**
  - `apps/web/src/Catalog.test.ts` no longer asserts a fixed page count. The
    old `TOOL_MANIFESTS.length === 144` check is replaced by property invariants
    over the generated `TOOL_INDEX`:
    - the index is non-empty and every slug is unique;
    - every entry's primary category and every `alsoIn` category exists in the
      ADR 0005 taxonomy, and `alsoIn` repeats neither its primary category nor
      itself;
    - every kind is one of `legacy`, `compute`, `job`, `workspace` or `recipe`;
      recipes have no implementation id (per CONTRACTS §7) and declare steps,
      while every other entry has a non-empty implementation id;
    - every implementation-backed entry (`compute`, `job`, `workspace`) points
      at an id in `TOOL_REGISTRY`, and every registry entry is referenced by at
      least one page, so an orphan implementation is a test failure;
    - every registry entry loads: its default export is an object with a `meta`
      object, `meta.id` equals the registry id, `meta.kind` equals the kinds
      declared by all of that implementation's index entries, and the
      definition has the matching `compute` function, job `run`, or workspace
      `component`;
    - the legacy workbench loader test now runs only for `kind: "legacy"`
      entries, because new implementations load through the generated registry.
  - The existing complete-metadata test is kept: every page keeps a
    description, example, FAQ, SEO text, keywords, capability flags and unique
    field ids, and its copy matches none of the placeholder patterns. Test names
    now use the glossary's page/entry terms.
  - `apps/web/src/App.test.ts` asserts the prerendered home page prints
    `Search ${TOOL_INDEX.length} tools`. `App.ts` already used
    `TOOL_MANIFESTS.length` for the title, description, search label and home
    stat after Phase 2.4, so there was no layout change and no hardcoded count
    left to replace; this test locks the live index count.
  - `scripts/catalog/build.test.ts` adds a generator property test: each
    implementation id appears in the returned registry exactly once and every
    non-legacy preset points at a registered implementation.
  - `packages/tools-catalog/src/loaders.ts` describes its drawer chunks without
    the old page count ("one HTTP request per tool"). No runtime code changed.
  - **No `144` count assertion or user-facing copy remains.** The exact grep
    below still matches unrelated numeric text: the frozen `toolUi.ts` comment
    ("all 144", not UI copy), colour/maths constants in the frozen
    `packages/tools-catalog/src/impl/` files (`0.0514459929`, `0.9144`,
    `0.5144444444444445`, `1440`), and the compound-interest example/expected
    values (`$144,600`, `$144,572.72`). The frozen files were left untouched per
    the Phase 2 legacy freeze; Phase 9 deletes them.
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  mise exec -- pnpm --filter @liteutils/web exec vitest run \
    src/Catalog.test.ts src/App.test.ts
  # 2 test files, 18 tests passed (Catalog 13, App 5)

  mise exec -- pnpm test:catalog
  # 1 test file, 12 tests passed

  mise exec -- pnpm run catalog:check
  # pages 144 · implementations 1 · legacy 143 (generated files unchanged)

  grep -rn "144" apps/web/src packages --include='*.ts'
  # 11 matches: one frozen source comment plus numeric constants/results;
  # no count assertions and no UI copy

  TURBO_FORCE=true mise exec -- pnpm check
  # typecheck 13/13 packages, 0 cached
  # lint 0 errors (the existing warnings only); XState/Effect and toolkit
  #   boundary guards passed
  # tests 16/16 tasks, 0 cached: 85 toolkit + 9 tools + 5 machines + 48 web
  #   = 147, then catalog 12 = 159 passed, 0 failed
  ```

  Prettier checked the four TS files and this record clean.

- **Runtime dependencies:** none added, removed or upgraded.
- **Deferred:** Phase 2.6 (`pnpm catalog:check` in CI) was not started. The
  Phase 2 sign-off build and full e2e were not run because this step's Done-when
  is the invariant tests and the count grep; the phase-level gates remain for
  sign-off. The frozen `toolUi.ts` count comment disappears with the file in
  Phase 9.
- **Commit:** `test(catalog): replace count assertions with index invariants`.
  This record is part of that commit; the final hash is reported in the Phase
  2.5 handoff because a commit cannot embed its own hash.

### 2.6 CI checks the generated catalog

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `2bf2e77`
  (`test(catalog): replace count assertions with index invariants`); Phase 2.5
  was complete and Phase 2.6 had not started.
- **What landed:**
  - `.github/workflows/ci.yml` gains a step named
    `Catalog check (generated files up to date)` between `Format check` and
    `Typecheck`. It runs `pnpm catalog:check`, so a generated file that is
    stale, hand-edited or missing fails CI before typecheck. The format step,
    job setup, remaining steps and artifact upload are unchanged.
  - No generated file was hand-edited: `generated/index.json` was changed
    temporarily only to prove the check, then restored byte-for-byte (its
    `git status --short` entry was empty afterwards, and the rerun was green).
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  Clean baseline:

  ```sh
  mise exec -- pnpm run catalog:check
  # pages 144 · implementations 1 · legacy 143 (exit 0)
  ```

  Tamper proof, with a temporary one-token edit to the generated index's first
  name, a backup copy and an exact restore:

  ```sh
  sed -i 's/"name": "Age Calculator"/"name": "Age Calculator (tampered)"/' \
    packages/tools-catalog/src/generated/index.json
  mise exec -- pnpm run catalog:check
  # catalog: generated catalog is stale: index.json. Run `pnpm run catalog`
  # and commit the generated files.
  # [ELIFECYCLE] Command failed with exit code 1.
  # tampered exit=1
  cp "$backup" packages/tools-catalog/src/generated/index.json
  mise exec -- pnpm run catalog:check
  # pages 144 · implementations 1 · legacy 143
  # restored exit=0
  ```

  Full gate:

  ```sh
  TURBO_FORCE=true mise exec -- pnpm check
  # typecheck 13/13 packages, 0 cached
  # lint passed (existing warnings only); XState/Effect and toolkit boundary
  #   guards passed
  # tests 16/16 tasks: 85 toolkit + 9 tools + 5 machines + 48 web = 147,
  #   then catalog 12 = 159 passed, 0 failed
  # exit 0
  ```

  Workflow formatting/parsing:

  ```sh
  mise exec -- pnpm exec prettier --check .github/workflows/ci.yml
  # All matched files use Prettier code style!
  ```

  `actionlint` and `yamllint` are not installed in this workspace, and neither
  Python PyYAML nor a Node `yaml` package is available; Prettier parsed and
  formatted the workflow. `git diff --check` passed.

- **Runtime dependencies:** none added, removed or upgraded.
- **Deferred:** the Phase 2 sign-off `pnpm build` and full `pnpm e2e` remain for
  the phase gate; this step's Done-when is the CI step, the tamper proof and
  `pnpm check`. No further Phase 2 step remains after 2.6.
- **Commit:** `ci(catalog): check generated catalog in CI`. This record is part
  of that commit; the final hash is reported in the Phase 2.6 handoff because a
  commit cannot embed its own hash.

### Phase 2 sign-off

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `b06b114`
  (`ci(catalog): check generated catalog in CI`); Phase 2.1-2.6 were complete
  and Phase 3 had not started.
- **Rule applied:** REARCHITECTURE §1.4: `pnpm check` before the commit, plus
  `pnpm build` (with `scripts/audit-build.mjs`) and the full `pnpm e2e` before
  phase sign-off. All commands ran under the intended toolchain: mise
  `2026.12.3`, Node `v24.22.3` (the `mise.toml` pin), pnpm `12.26.0`, Vite
  `8.4.1`, Playwright `1.65.2`. `TURBO_FORCE=true` was used for `check` and
  `build` so neither came from the Turbo cache.

#### Step audit

- **2.1:** `packages/domain/src/categories.ts` exports the typed, ordered
  14-entry `CATEGORIES` / `CATEGORY_IDS` list and `LEGACY_DRAWER_IDS` /
  `LegacyDrawerId` for the 12 old drawers. Each drawer appears in exactly one
  `legacyIds`; `LEGACY_CATEGORY_MAP` agrees with that ownership; the mapped
  categories keep the old accent and tagline. The taxonomy tests in
  `Catalog.test.ts` pass and typecheck is 13/13 (below).
- **2.2:** `packages/tools` resolves its two CONTRACTS §1 subpaths and contains
  the `compound-interest` compute implementation, its meta and 9 tests. The
  suite passes 9/9 in the check below; no other implementation was added.
- **2.3:** the generator, `legacy-names.ts` and the root `catalog` /
  `catalog:check` scripts are present. `pnpm run catalog` prints
  `pages 144 · implementations 1 · legacy 143`; a second run changes no bytes;
  `catalog:check` passes. Details below.
- **2.4:** the web app reads the generated index through `@liteutils/tools-catalog`,
  routes and `CategoryParam` use the ADR 0005 ids, and `scripts/catalog/static.ts`
  owns `_redirects`, `sitemap.xml` and `robots.txt`. `pnpm check`, `pnpm build`
  and the full `pnpm e2e` pass; the e2e catalog spec checks every category page
  against the index, every one of the 144 generated tool pages and its canonical
  URL, and the 301 mapping for every legacy drawer plus the five pre-taxonomy
  category aliases. The `_redirects` file also carries the three frozen tool
  aliases (`audio-convert`, `color-contrast`, `qr-code`); `catalog:check`
  compares all 19 generated lines exactly.
- **2.5:** `Catalog.test.ts` asserts generated-index invariants instead of a
  page count: unique slugs, known categories, known kinds, non-legacy `impl`
  values present in `TOOL_REGISTRY`, no orphan registry entry, every registry
  entry loads with a default export of its declared kind, and no placeholder
  copy. `grep -rn "144" apps/web/src packages --include='*.ts'` still returns
  11 matches, all unrelated numeric text: the frozen `toolUi.ts` source comment,
  colour/maths constants in frozen `impl/` files, and `compound-interest`
  example/expected values. There is no count assertion and no user-facing
  count copy.
- **2.6:** `.github/workflows/ci.yml` has the step
  `Catalog check (generated files up to date)` (`run: pnpm catalog:check`)
  between `Format check` and `Typecheck`. A manual edit to
  `generated/index.json` fails the check with exit 1; restoring it returns exit 0. See the tamper proof below.

#### Catalog determinism and static generation

```sh
mise exec -- pnpm run catalog
# pages 144 · implementations 1 · legacy 143

sha256sum packages/tools-catalog/src/generated/index.json \
  packages/tools-catalog/src/generated/registry.ts \
  apps/web/public/_redirects > /tmp/phase2-catalog-before.sha

mise exec -- pnpm run catalog
# pages 144 · implementations 1 · legacy 143
sha256sum -c /tmp/phase2-catalog-before.sha
# index.json: OK
# registry.ts: OK
# _redirects: OK

git diff --exit-code -- packages/tools-catalog/src/generated \
  apps/web/public/_redirects
# exit 0; the second run left no diff

mise exec -- pnpm run catalog:check
# pages 144 · implementations 1 · legacy 143
```

- `generated/index.json` has 144 entries with unique slugs: 143 `legacy` and 1
  `compute` (`compound-interest`, business, also in utilities, implementation
  id `compound-interest`). It is 53,754 bytes; `generated/registry.ts` has one
  implementation (`compound-interest`) with lazy `meta` and `load` imports.
- `apps/web/public/_redirects` has 19 lines: 11 legacy-drawer 301s, 5
  pre-taxonomy category aliases and 3 tool aliases. `catalog:check` regenerates
  `index.json`, `registry.ts`, `_redirects`, `sitemap.xml` and `robots.txt`
  into a temporary directory and compares every generated file.
- The generator writes 3 static files for 163 prerender paths: 144 tools and
  14 categories plus `/`, Desk, Stacks, Recipes and `/404`. `pnpm build`
  finalized 161 nested routes as `index.html`.

#### Uncached check and boundary guard

```sh
TURBO_FORCE=true mise exec -- pnpm check
```

Observed (14,020 ms wall clock, exit 0):

```text
typecheck: 13/13 tasks successful, 0 cached, 2.982 s
lint: 0 errors (existing warnings only); XState/Effect guard passed;
      toolkit boundary guard passed (8 toolkit files, 1 meta file)
test: 16/16 tasks successful, 0 cached, 5.498 s
      85 toolkit (4 files) + 9 tools (1 file) + 5 machines (3 files)
      + 48 web (9 files) = 147 passed
catalog: 12 passed (1 file) in 573 ms
total: 159 passed, 0 failed or skipped
```

The boundary guard was also run directly:

```sh
mise exec -- node scripts/check-toolkit-boundaries.mjs
# [liteutils] toolkit boundary guard passed (8 toolkit files, 1 meta files)
# exit 0
```

The lint output contains the pre-existing warning baseline plus warning-only
notes in new Phase 2 files (`scripts/catalog/build.ts`,
`scripts/catalog/build.test.ts` and the raw-index assertion in
`packages/tools-catalog/src/index.ts`). None is an error and no warning was
suppressed.

#### Build and bundle audit

```sh
TURBO_FORCE=true mise exec -- pnpm build
```

Observed (5,624 ms wall clock, exit 0):

| Metric                    | Value                                                             |
| ------------------------- | ----------------------------------------------------------------- |
| Entry                     | `assets/index-CuINBAu_.js`, 13,431 B gzip (13.1 KB; budget 20 KB) |
| Largest chunk             | `assets/es-2R1mB6im.js`, 174,915 B gzip (170.8 KB)                |
| HTML pages                | 324                                                               |
| JS chunks                 | 41 (39 under `assets/`, plus `sw.js` and the Workbox runtime)     |
| Prerender paths           | 163 (144 tools, 14 categories, home, Desk, Stacks, Recipes, 404)  |
| Nested routes finalized   | 161                                                               |
| Generated pages           | 144 (143 legacy, 1 compute)                                       |
| Generated implementations | 1 (`compound-interest`)                                           |
| Eager catalog chunk       | `assets/src-COdPrBME.js`, 222,720 B raw, 44,241 B gzip (43.2 KB)  |
| Home `index.html`         | 188,188 B (183.8 KiB)                                             |
| PWA precache              | 68 entries (2427.31 KiB)                                          |

The audit reported:

```text
[liteutils] wrote 3 static files for 163 prerender paths (144 tools, 14 categories)
[liteutils] finalized 161 nested route(s) as index.html
[liteutils] audited 41 JS chunks and 324 HTML pages for local-only resources
[liteutils] largest chunk assets/es-2R1mB6im.js at 170.8 KB gzip
[liteutils] entry assets/index-CuINBAu_.js at 13.1 KB gzip (budget 20 KB)
[liteutils] static export audit passed
```

The eager catalog chunk grew from the Phase 0.2 baseline
`assets/src-DS2lkPX9.js` (179,960 B raw, 36,582 B gzip) to
`assets/src-COdPrBME.js` (222,720 B raw, 44,241 B gzip). The increase is the
generated index (53,754 B raw) living eagerly beside the still-frozen
`catalog.json`; both stay until Phase 9. It is under the future Phase 7
eager-search budget of 45 KB. The home HTML grew from 182,460 B to 188,188 B
for the same coexistence reason; Phase 3.5 owns the 120 KB home budget. Neither
is a Phase 2 Done-when violation.

#### Full end-to-end suite

```sh
mise exec -- pnpm e2e
```

Playwright rebuilt the production output itself, reran the same audit and
served `http://127.0.0.1:4173` with one worker and no retries:

```text
[WebServer] audited 41 JS chunks and 324 HTML pages ...
[WebServer] largest chunk assets/es-2R1mB6im.js at 170.8 KB gzip
[WebServer] entry assets/index-CuINBAu_.js at 13.1 KB gzip (budget 20 KB)
[WebServer] static export audit passed
Running 325 tests using 1 worker
  325 passed (4.9m)
```

Wall clock was 293,943 ms (4.9 minutes), exit 0. All 325 tests passed; none
failed or was skipped. The suite includes the generated catalog coverage
(every category and all 144 tool pages), file tools, live tools, desk,
recipes, stacks, workspace, offline and PWA checks.

#### CI check and tamper proof

`.github/workflows/ci.yml` lines 33-35:

```yaml
- name: Catalog check (generated files up to date)
  run: pnpm catalog:check
```

The tamper proof used a temporary one-token edit to the generated index:

```sh
cp packages/tools-catalog/src/generated/index.json /tmp/phase2-index-backup.json
sed -i 's/"name": "Age Calculator"/"name": "Age Calculator (tampered)"/' \
  packages/tools-catalog/src/generated/index.json
mise exec -- pnpm run catalog:check
# catalog: generated catalog is stale: index.json. Run `pnpm run catalog`
# and commit the generated files.
# [ELIFECYCLE] Command failed with exit code 1.
# tampered exit=1
cp /tmp/phase2-index-backup.json packages/tools-catalog/src/generated/index.json
sha256sum -c /tmp/phase2-catalog-before.sha
# all OK
mise exec -- pnpm run catalog:check
# pages 144 · implementations 1 · legacy 143; restored exit=0
```

The tampered file was restored byte-for-byte; `git status --porcelain=v1`
printed nothing afterwards. No generated file was hand-edited in the commit.

#### Outcome

- **Phase 2 sign-off passed.** No Phase 2 regression was found. No source file
  needed a fix, no check was weakened and the tree was clean before and after
  the runs. The only change in this sign-off commit is this record.
- **Deferred:** `io` remains the documented `null` placeholder until Phase 4.4;
  built-in recipe index entries are Phase 6.8. The frozen `catalog.json`, the
  legacy loader chunks, `ToolPageFrame` / the legacy workbench (including
  `toolUi.ts` and its "144" source comment) and the 143 legacy pages stay until
  Phase 9. `compound-interest` still renders through the legacy workbench until
  the compute host lands in Phase 4.3; the other implementations migrate in the
  Phase 8 batches. Home HTML (188,188 B) and the eager catalog chunk
  (44,241 B gzip) are above their future Phase 3.5 / Phase 7 targets but were
  not Phase 2 budgets; they are recorded as observations, not regressions.
- **Commit:** `docs(plan): record Phase 2 sign-off`. This record is part of that
  commit; the final hash is reported in the Phase 2 sign-off handoff because a
  commit cannot embed its own hash.

## Phase 3: Shell, pages and search

### 3.1 Shared UI primitives

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `3ce53a3`
  (`docs(plan): record Phase 2 sign-off`); Phase 2 was complete and Phase 3.2
  had not started.
- **What landed:** `apps/web/src/ui/` now holds the view primitives from the
  target tree (`Button` · `IconButton` · `Badge` · `Card` · `PageHeader` ·
  `EmptyState`) and a barrel, `index.ts`.
  - `Button.ts`: `buttonClassName` for buttons and button-styled anchors, plus
    a `Button` wrapper over kit `Button`. Variants `primary`, `secondary`,
    `quiet`, `danger` and `link`; sizes `sm`/`md`/`lg` (32/36/44 px); `field`
    and `compact` radii; `block`; disabled styles. The kit keeps
    `type="button"`, native disabled, `data-disabled`, focus and keyboard
    activation.
  - `IconButton.ts`: a square kit `Button`. `label` is required and becomes
    `aria-label`; an empty or whitespace-only label throws instead of shipping
    an unnamed control. Optional `title`, `disabled`, `focusableWhenDisabled`
    and `type`. The default `lg` size is the 44 px touch target.
  - `Badge.ts`: `sm` uppercase mono tool badge and `md` readable status pill,
    with `rounded`/`pill` shapes and neutral/accent/success/warning/danger
    tones. It keeps the `badge` class used by the forced-colors rule.
  - `Card.ts`: `cardClassName` and a `Card` view for default, raised, muted and
    interactive surfaces, with `none`/`sm`/`md`/`lg` padding, optional clipping
    and semantic `div`/`section`/`article`/`aside` elements.
  - `PageHeader.ts`: one `<header>` with an eyebrow, exactly one `h1`, optional
    tagline, description, meta, children and an actions area; `display`,
    `page` and `hero` sizes keep the existing title scale.
  - `EmptyState.ts`: dashed dropzone, plain panel and whole-page variants; the
    page variant defaults the title to `h1`; a decorative icon is
    `aria-hidden`; actions keep their own names.
- **Consumers:** `App.ts` is not frozen and now imports the barrel for a real
  first consumer set. `ToolCard` uses `cardClassName`; the home proof strip is
  a semantic `Card(as: "section")`; `CategoryPage` uses `PageHeader`; the tool
  page badges use `Badge`; the theme toggle uses `IconButton`; the 404 page
  uses `EmptyState` with a `buttonClassName` link; the toast uses `Button`.
  The repeated utility-nav link string moved to `utilityNavLinkClass`.
  `ToolPageFrame.ts` was left byte-identical per the legacy freeze; the new
  shell/pages in Phase 3.2 can adopt the same primitives.
- **Tests:** `apps/web/src/ui/primitives.test.ts` adds five view tests:
  server-rendered markup and accessibility attributes for all six primitives;
  an `HtmlScene` press through the wrapped `Button` and the `IconButton`
  accessible name; a `PageHeader` action area and the page-variant `EmptyState`
  `h1`; class-helper composition for variants/sizes/shapes; and a failed
  render for an unnamed icon button. `App.test.ts` and `Catalog.test.ts` still
  pass, so the `App.ts` refactor preserved the existing routes and SSR markup
  contracts.
- **Verification (mise Node 24.22.3, pnpm 12.26.0):**

  ```sh
  TURBO_FORCE=true mise exec -- pnpm check
  # typecheck 13/13 packages, 0 cached
  # lint 0 errors (existing warnings only); XState/Effect guard passed;
  # toolkit boundary guard passed (8 toolkit files, 1 meta file)
  # tests 16/16 Turbo tasks: 85 toolkit + 9 tools + 5 machines + 53 web
  #   = 152 passed, then catalog 12 = 164 passed, 0 failed
  # web suite: 10 files, including ui/primitives.test.ts (5) and App.test.ts (5)
  ```

  ```sh
  mise exec -- pnpm --filter @liteutils/web exec vitest run \
    src/ui/primitives.test.ts src/App.test.ts src/Catalog.test.ts
  # 3 test files, 23 tests passed
  ```

  A one-off Node scan of `.class(...)` arguments in `App.ts`,
  `ToolPageFrame.ts` and `ui/*.ts` reported
  `no class string >80 chars appears more than twice`; the only repeated
  long string it found (`utilityNavLinkClass`, three times) was extracted.
  The scanner accounted for trailing commas and multi-argument `.class(...)`
  calls, which the first simple regular expression missed.

  ```sh
  TURBO_FORCE=true mise exec -- pnpm build
  # exit 0; 41 JS chunks, 324 HTML pages; static export audit passed
  # entry assets/index-B4513Z0v.js 14.5 KB gzip (budget 20 KB)
  # largest assets/es-2R1mB6im.js 170.8 KB gzip
  ```

  The build was run as extra evidence beyond the step's `pnpm check`
  requirement: the new entry is 1.4 KB gzip above the Phase 2 sign-off
  (13.1 KB) and still 5.5 KB inside the budget. Prettier checked `ui/*.ts` and
  this record clean; `App.ts` keeps its pre-existing formatting outside the
  touched lines, as it did before Phase 2.

- **Runtime dependencies:** none added, removed or upgraded.
- **Deferred:** Phase 3.2 (`App.ts` split and shell) was not started, and no
  new page or host was created. The full `pnpm e2e` suite is not run for this
  step; the phase sign-off owns the build/e2e gate. `ToolPageFrame.ts` still
  contains its own button/card strings because the legacy file is frozen; it
  will be deleted in Phase 9 rather than migrated. The primitives are ready
  for the Phase 3.2+ shell and pages.
- **Commit:** `refactor(web): add shared UI primitives`. This record is part of
  that commit; the final hash is reported in the Phase 3.1 handoff because a
  commit cannot embed its own hash.

### 3.2 App split, shell and pages

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `5631b4c`
  (`refactor(web): add shared UI primitives`); Phase 3.1 was complete and
  Phase 3.2 had not started.
- **What landed:** `App.ts` is now routing, the model, lazy-route preloading and
  layout composition. The views moved into the target modules:
  - `shell/Sidebar.ts`: the persistent 256 px sidebar with the brand, search
    entry, Home/All tools, pending Favorites/Recent, Desk/Stacks/Recipes, every
    category with its live count and icon tile, the active category's featured
    tools plus "All N →", PWA install/update rows, the privacy line and theme
    toggle. `SidebarContent` is shared with the mobile drawer so counts and
    current-page state cannot drift.
  - `shell/ToolHeader.ts`: the sticky header with icon, category link, one H1,
    favorite, share, Related menu, the host action slot and the status pill.
    The pill is desktop-only; the same state remains in the status line. Header
    actions use the 44 px `lg` target on touch layouts, and below 640 px the
    action group wraps under the title instead of squeezing it.
  - `shell/StatusLine.ts`: the one-line state plus the single tool-page privacy
    statement, "Runs in this browser · nothing uploaded", linking to
    `/privacy`.
  - `shell/MobileNav.ts`: a kit `Drawer` behind the 56 px top bar; the trigger,
    close control and search action are 44 px, and every navigation closes the
    drawer.
  - `shell/PrivacyStamp.ts`: the expandable proof stamp moved out of the old
    `App.ts`. It now appears on the home proof strip and `/privacy` only.
  - `pages/HomePage.ts`: the UI_SPEC §2 hero, large palette entry, curated
    featured tools, the category-card grid (still `.drawer-card` for the
    existing catalog test) and the proof strip. It never renders every tool.
  - `pages/CategoryPage.ts`: breadcrumb, `PageHeader`, count and every matching
    tool card, including `alsoIn`.
  - `pages/ToolPage.ts`: `ToolHeader` → `hostFor(tool.kind)` → `StatusLine` →
    below-the-fold About, How to use, FAQ, Related and Recipes/offline notes.
    Every kind currently resolves to `LegacyHost`; the switch is explicit so
    Phase 4/5/7 can replace one branch at a time.
  - `hosts/LegacyHost.ts`: the only host in this phase. It lazy-mounts the
    frozen `ToolPageFrame`, preserves its preload-before-hydration behaviour
    and passes the same slug/engine/archetype/input/timeout/staged props as the
    old App.
  - `pages/AllToolsPage.ts`, `pages/PrivacyPage.ts`, `pages/NotFoundPage.ts`
    and `pages/ToolCard.ts`; `/tools` and `/privacy` were added to `AppRoute`,
    `PRERENDER_PATHS`, the sitemap and the static-host prerender list.
  - `search/ranking.ts`: exact name, name prefix, name word/word-prefix,
    keyword, description, haystack, the six UI_SPEC synonyms, then one-edit
    typo matching for tokens ≥ 4 characters; featured breaks ties. Empty
    queries return a stable featured list. `search/SearchPalette.ts` is the
    ⌘K dialog, grouped Tools then Categories, with Enter on the first result.
  - `entry-client.ts`: minimal favorite toggle (`liteutils-favorites-v1`),
    share-link clipboard copy with a live status, and the delegated theme,
    update and install handlers the new shell controls need. Full Favorites and
    Recent routes/state remain Phase 3.3.
  - `Icon.ts` / `packages/toolkit/src/icons.ts`: shared home, grid, star, clock,
    chevron, menu, close and share paths; a new `isIconName` guard lets the
    string-typed category schema select a typed icon with a folder fallback.
  - `styles.css`: the shell is a flex row on `100dvh`; the main column reserves
    `lg:pl-64` for the fixed sidebar, and the tool workspace keeps the
    viewport-fill rule. Below 1024 px the same navigation lives in the drawer.
- **Tests:** `e2e/shell.spec.ts` (6 tests) covers the workspace top at
  1440 × 900 (≤ 120 px), the single "nothing uploaded" statement on three
  representative input tools, the sidebar's 14 counts and unclipped labels,
  the active-category expansion, the 390 px job picker and text pane, the
  mobile drawer, and keyboard-only ⌘K → Enter navigation. Shell-owned buttons
  are checked for accessible names; the workbench is excluded while it is the
  frozen host. `catalog.spec.ts` and `pwa.spec.ts` were updated from the removed
  `.tool-stamp` to `data-testid="status-line"` and the visible `/privacy` CSP
  block. `search/ranking.test.ts` adds 6 unit tests for ordering, keywords,
  typos, synonyms, token AND-ing and the stable empty query.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm check
  # typecheck 13/13 packages; lint 0 errors (existing warning baseline only);
  # XState/Effect guard and toolkit boundary guard passed
  # web 11 files / 59 tests; all Turbo test tasks green; catalog 12/12
  ```

  ```sh
  pnpm build
  # exit 0; 44 JS chunks, 326 HTML pages, 161 nested routes, 165 prerender paths
  # PWA precache 71 entries (2,498.85 KiB); static export audit passed
  # entry assets/index-3xhV2u-p.js 18.3 KB gzip (budget 20 KB)
  # largest assets/es-2R1mB6im.js 171.3 KB gzip
  ```

  ```sh
  pnpm e2e
  # 331 passed, 0 failed, 0 skipped (5.3 minutes including build + preview)
  ```

  The first full e2e run found one selector that still assumed the old home
  stamp was the first `connect-src` text on `/privacy`; it now locates the
  visible `<pre>` block. The final run above is the green rerun on the final
  tree.

- **Screenshots:** `docs/plan/screens/phase-3/` holds ten viewport captures at
  1440 × 900 and 390 × 844: `home-*`, `category-pdf-*`,
  `json-format-*`, `pdf-merge-*` and `word-count-*`.
- **Runtime dependencies:** none added, removed or upgraded.
- **Deferred / known blockers in the frozen frame:**
  - `ToolPageFrame.ts` is byte-identical per the freeze. It still renders
    "Local only" and the archetype line
    ("Text transform · runs in your browser"), which UI_SPEC §1 says must be
    removed, and its no-input branch still says
    "This tool needs no input. Press Run to compute the result." The shell
    cannot delete that copy until Phase 4 replaces the host or Phase 9 deletes
    the frame. The shell spec therefore checks the forbidden strings on the
    three chosen input tools and records this as a blocker for no-input pages.
  - The UI_SPEC §6 compute check ("at 390 px the first metric or output pane
    is fully visible") is not achievable through the frozen workbench, which
    has no compute block renderer. It moves to the Phase 4 ComputeHost. The
    mobile shell checks cover a text pane and a job picker in the meantime.
  - The frozen workbench still contains unnamed icon controls. The shell spec
    names every shell-owned control and excludes the workbench subtree; the
    full-page name audit follows the host replacement.
  - The "workspace's first control within 3 Tabs after the H1" check is not
    automated: the legacy workbench injects its own focus order and the header
    intentionally exposes favorite, share and Related before the workspace.
    Revisit with the host rewrite.
  - The Lighthouse accessibility baseline (Phase 0: 1.00) was not rerun; the
    Lighthouse CLI is not a repo dependency. The committed Phase 0 reports
    predate the shell.
  - Favorites/Recent are visible but `aria-disabled` pending navigation until
    Phase 3.3, which owns their routes and localStorage lists. The current
    favorite button only persists its own pressed state; sidebar integration
    and `/favorites` follow in 3.3.
  - Home universal file drop/sniff/match (3.5), category filter chips and
    virtualization, inline search on `/tools`, and the 700-entry ranking
    benchmark (3.4) are not part of this step. The global `FileDrop` still
    stages picked files into `App` state, as before.
- **Commit:** `refactor(web): split shell and pages`. This record is part of
  that commit; the final hash is reported in the Phase 3.2 handoff because a
  commit cannot embed its own hash.

### 3.3 Favorites, Recent and the personal pages

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `6a7d72c`
  (`refactor(web): split shell and pages`); Phase 3.2 was complete and Phase
  3.4 had not started.
- **What landed:**
  - `apps/web/src/favoritesStore.ts` owns the local star list under the existing
    `liteutils-favorites-v1` key: tolerant parsing, known-slug and duplicate
    filtering, the 50-slug cap, newest-first ordering, `toggleFavorite`,
    `clearFavorites` and a `liteutils:favorites-changed` event. It replaces the
    favorite read/toggle helpers that lived in `entry-client.ts`; the entry
    still applies the stored pressed state before hydration.
  - `historyStore.ts` now emits `liteutils:history-changed` after every write
    and clear. No storage format changed; the existing tool/file caps and
    tolerant parser are untouched.
  - `App.ts` keeps `favorites` and `history` in its model. A client-only
    `Subscription` reads both stores after hydration (the stream builder never
    runs during prerender), and `onCustomEvent` listeners refresh them when a
    star or history write happens. Tool pages pass the current pressed state
    to `ToolHeader`, so the header star and sidebar cannot drift.
  - `pages/FavoritesPage.ts` and `pages/RecentPage.ts` are built from
    `PageHeader`, `EmptyState`, `IconButton`, `Card`/`cardClassName` and the
    shared `buttonClassName`, with static H1s and empty states. Favorites lists
    the starred tool pages and offers a remove star; Recent lists tool visits
    (newest first, linked back) and touched Desk files (linked to `/desk`).
    Unknown or removed slugs are skipped.
  - `/favorites` and `/recent` are in `AppRoute`, `PRERENDER_PATHS`,
    `sitemapPaths` (with the regenerated sitemap), page metadata and the
    shell's "Your tools" nav. `/privacy` already landed in Phase 3.2; its route,
    prerender entry and UI_SPEC §2 copy (proof, `connect-src 'none'`, offline
    behaviour, Desk storage) were re-checked unchanged.
  - `shell/Sidebar.ts` replaces the pending Favorites/Recent rows with real
    links plus up to four favorite/recent tool links, `aria-current` on the
    active row/tool, and "All N →" when the list is longer. The mobile drawer
    inherits the same content. Duplicate links are expected when a tool is both
    in the active category expansion and Recent/Favorites.
  - `e2e/favorites.spec.ts` (3 tests) stars JSON Formatter, checks the sidebar,
    reloads, opens `/favorites` from the sidebar, removes the star and checks
    the empty state; visits PDF Word Counter, checks the sidebar and `/recent`
    across a reload; and checks both empty-state explanations. `shell.spec.ts`
    now scopes its expansion assertion to the Categories navigation because a
    visited tool can also appear in Recent.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm check
  # typecheck 13/13; lint 0 errors (baseline warnings only); XState/Effect and
  # toolkit boundary guards passed; test tasks green:
  # 85 toolkit + 9 tools + 5 machines + 65 web (12 files) = 164 passed,
  # then catalog 12 passed; exit 0
  ```

  ```sh
  pnpm exec playwright test e2e/favorites.spec.ts
  # 3 passed (10.5s) including the Playwright build/serve on :4173

  pnpm build
  # exit 0; 167 prerender paths (144 tools, 14 categories); 44 JS chunks,
  # 328 HTML pages; PWA precache 71 entries (2,506.19 KiB)
  # entry assets/index-CUE54ThF.js 19.8 KB gzip (budget 20 KB)
  # largest assets/es-2R1mB6im.js 171.3 KB gzip; static export audit passed

  pnpm e2e
  # 334 passed, 0 failed, 0 skipped (5.3 minutes including build + preview)
  ```

  The first full run found one strict-mode collision: `shell.spec.ts` looked for
  an expanded category tool with an unscoped sidebar locator, and the same tool
  now also appeared in Recent. The assertion was scoped to the Categories
  navigation; the final full run above is green on the final tree.

- **Runtime dependencies:** none added, removed or upgraded.
- **Observation:** the entry chunk moved from 18.3 KB (Phase 3.2) to 19.8 KB
  gzip, leaving about 0.2 KB inside the 20 KB budget. The two personal pages are
  eager so `/favorites` and `/recent` have complete prerendered H1s and empty
  states. Phase 3.4/3.5 should keep this budget in view; lazy-loading these
  pages or trimming shell code is the obvious lever if the next step needs it.
- **Deferred:** the home-page Recent/Favorites sections and recent-file shortcuts
  are part of UI_SPEC §2's home page and remain Phase 3.5 work. Cross-tab
  `storage` synchronization is not implemented; same-tab updates use the two
  custom events. Recent still records visits through the frozen workbench; the
  Phase 4 compute host must record visits when it replaces it. There is no
  "clear all" control on `/recent` or `/favorites` beyond unstarring and the
  Desk's existing history clear.
- **Commit:** `feat(web): add favorites and recent pages`. This record is part of
  that commit; the final hash is reported in the Phase 3.3 handoff because a
  commit cannot embed its own hash.

### 3.4 Search ranking and synonyms

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `bef9a64`
  (`feat(web): add favorites and recent pages`); Phase 3.3 was complete and
  Phase 3.4 had not started.
- **What landed:**
  - `apps/web/src/search/ranking.ts` now exposes a pure
    `createToolSearch(entries)` factory over `SearchEntry`, the index-field
    subset (`slug`, `name`, `description`, `category`, `alsoIn`, `keywords`,
    `featured`) the ranker reads. The live
    `rankTools = createToolSearch(TOOL_INDEX)` is built once; a query only reads
    the closure's precomputed documents, never catalog globals. The benchmark
    can therefore build a synthetic 700-entry index without inventing icons,
    kind, loader or copy fields.
  - The UI_SPEC §2 tiers are explicit: exact name (10,000), name prefix
    (8,000), exact name word (7,000), name word prefix (6,000), exact keyword
    (5,000), keyword prefix (4,500), keyword part (4,000), name part (3,600),
    description (3,000), category/`alsoIn` (2,000), slug (1,500) and typo
    (1,000). Token scores add and every token must match, preserving the
    existing "json pdf" AND behaviour.
  - Keywords are split into words before matching, so multi-word index entries
    such as `compound interest` still match and typo-check each word. Typo
    tolerance is a one-pass bounded Levenshtein check for tokens of four or
    more characters; it allows one substitution or one insertion/deletion, not
    a two-edit or transposition match. The synonym table stays the six pairs
    from the spec (`shrink→compress`, `join→merge`, `combine→merge`,
    `photo→image`, `pic→image`, `mp4→video`) and is only consulted after the
    literal token misses, at 75% of the literal tier.
  - Ties are total and host-independent: featured first, then code-unit name,
    then slug. The empty query returns the same featured order, and category
    ties use name then id rather than `localeCompare`. Synonym lookup uses
    `Object.hasOwn`, so inherited keys such as `constructor` are not iterated
    as synonym lists.
  - No new UI plumbing was needed: Phase 3.2 already imports this module in
    `search/SearchPalette.ts` (12 tools plus 4 categories) and in `App.ts`
    `paletteRoute` (the first tool/category opened by Enter). Both surfaces now
    share the rebuilt ranker's order.
- **Tests:** `apps/web/src/search/ranking.test.ts` has 11 tests: the original
  real-catalog exact/prefix, keyword/description, typo, six-synonym, AND and
  stable-empty checks, plus synthetic-factory tests for the complete
  exact→prefix→word→keyword→description→typo order, one edit accepted versus
  two rejected, every synonym with a literal match ahead of its synonym, ties
  broken by featured then name/slug (repeated for determinism), empty-query
  ties, and inherited object keys. `ranking.benchmark.test.ts` adds one
  benchmark.
- **Benchmark:** `apps/web/src/search/ranking.benchmark.test.ts` builds 700
  synthetic index entries that all match the typo query `passwod`, so a sample
  includes the full scan, the typo pass and a 700-row sort. It runs 10 warmup
  batches, then 15 samples of 20 queries each, and asserts the **median**
  per-query time is under the spec's strict 5 ms (a median ignores one noisy
  scheduler sample; the median, not a relaxed threshold, is the assertion).
  The final `pnpm check` printed:

  ```text
  [search benchmark] 700 entries: median 0.297 ms, p95 0.380 ms (budget 5 ms)
  ```

- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm --filter @liteutils/web test
  # 13 files, 71 tests passed (ranking.test.ts 11, benchmark 1)
  ```

  ```sh
  pnpm check
  # typecheck 13/13 packages; lint 0 errors (existing warning baseline only);
  # XState/Effect and toolkit boundary guards passed; 16/16 Turbo test tasks;
  # web 13 files / 71 tests; catalog 12/12 passed
  ```

  ```sh
  pnpm build
  # exit 0; 44 JS chunks, 328 HTML pages, 167 prerender paths; audit passed
  # entry assets/index-BGla2RaZ.js 69,403 B raw / 20,388 B gzip
  #   = 19.9 KiB (budget 20 KiB, 92 B headroom)
  # largest assets/es-2R1mB6im.js 171.3 KB gzip
  ```

  ```sh
  pnpm exec playwright test e2e/shell.spec.ts -g "keyboard only"
  # 1 passed: ⌘K opens the searchbox, "json" ranks JSON Formatter first,
  # Enter reaches /tools/json-format
  # (Playwright rebuilt and served on :4173; entry stayed 19.9 KB gzip)
  ```

- **Runtime dependencies:** none added, removed or upgraded.
- **Observation:** the ranker remains eager and is about 1.3 KB minified, but
  it moved the entry chunk from 19.8 KB (Phase 3.3) to 19.9 KiB, leaving only
  92 B under the 20 KiB budget. The build passes, but Phase 3.5's home work
  cannot add another search-sized module without reclaiming space. Lazy-loading
  the eager Favorites/Recent pages (with prerender preloads) or trimming shell
  code is the lever Phase 3.3 already identified; do that before the next entry
  growth.
- **Deferred:** the full `pnpm e2e` suite stays with the Phase 3 sign-off per
  the plan. Inline filtering/virtualization on `/tools` and the home universal
  drop remain outside this ranking step (UI_SPEC §2, Phase 3.5).
- **Commit:** `feat(web): rank catalog search`. This record is part of that
  commit; the final hash is reported in the Phase 3.4 handoff because a commit
  cannot embed its own hash.

### 3.5 Home and universal drop

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `4d92747`
  (`feat(web): rank catalog search`); Phase 3.4 was complete and Phase 4 had
  not started.
- **What landed:**
  - The home page now follows UI_SPEC §2: H1 and search entry, the universal
    drop card, twelve featured quick actions, the local Recent and Favorites
    sections, the category grid and one privacy proof strip. The proof stamp
    moved out of the hero, so the home page has one `requests-stamp` instead of
    two.
  - Universal drop is a lazy `HomeDrop` component
    (`apps/web/src/home/HomeDrop.ts`, loaded by `home/HomeDropLazy.ts` through
    `Component.lazy`). It supports drop, a native file picker and paste on the
    focused card. On a pick it runs `StageFiles` (so the file is in the shared
    workspace) and a home-local `SuggestTools` Command that calls
    `MagicSniffer.detectMime` for each file and `ToolMatcher.suggest` with the
    detected MIME list. The card renders up to 8 suggestion buttons; choosing
    one emits the slug to the shell, which routes to the tool page. The staged
    file arrives through the existing `FilesStaged` model path, and the
    tool page's frozen workbench receives it unchanged.
  - `home/matching.ts` replaces the old `WebLive` matcher. It maps MIME to
    `AcceptToken`s and ranks `IndexEntry.accepts` first (concrete token matches
    outrank `any`), falls back to the frozen legacy manifest's MIME patterns
    for legacy rows, then to `any`. Ties break by featured, then catalog order.
    The matcher returns slugs only; it never loads tool code.
  - Favorites and Recent pages were converted to components and lazy-loaded;
    `/favorites`, `/recent` and the home drop chunk are preloaded for their
    prerendered routes in both entry points. The home page remains eager so
    its H1, search and category grid hydrate without a fallback.
  - `scripts/audit-build.mjs` now enforces the home HTML budget: the build
    fails if `dist/index.html` exceeds 120 KiB, and prints its exact size.
- **Tests:**
  - `apps/web/src/home/matching.test.ts` adds 5 tests: a PDF includes Merge
    PDF, image suggestions stay concrete, concrete `accepts` beats a legacy
    MIME fallback and a wildcard, empty input returns nothing, and tied scores
    are deterministic.
  - `e2e/home.spec.ts` drops a synthesised PDF on `home-drop` in Chromium,
    waits for the **Merge PDF** button, opens it, and finds `home-drop.pdf` in
    the tool's `.staged-list`. It records every request and asserts no external
    origin was contacted. A second test checks the choose-file trigger's
    accessible name and idle copy.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm check
  # typecheck 13/13; lint 0 errors (existing warning baseline only);
  # XState/Effect and toolkit boundary guards passed; 16/16 Turbo test tasks;
  # web 14 files / 76 tests (matching 5); catalog 12/12 passed
  ```

  ```sh
  pnpm build
  # exit 0; 51 JS chunks, 328 HTML pages, 167 prerender paths; audit passed
  # entry assets/index-CREflV_x.js 59,237 B raw / 16,630 B gzip
  #   = 16.2 KiB (budget 20 KiB, 3.8 KiB headroom)
  # home index.html 75,308 B raw / 9,098 B gzip = 73.5 KiB (budget 120 KiB)
  # HomeDrop chunk 5,537 B raw / 2,278 B gzip
  # largest chunk assets/es-2R1mB6im.js 171.3 KB gzip
  ```

  ```sh
  pnpm exec playwright test e2e/home.spec.ts
  # 2 passed: PDF drop -> Merge PDF -> /tools/pdf-merge with home-drop.pdf
  # staged; no external requests; choose-file trigger named
  ```

  ```sh
  pnpm e2e
  # 336 passed (5.4m), including the new home spec, catalog, PWA, offline,
  # favorites/recent, shell, Desk, tools, recipes and stacks suites
  ```

- **Runtime dependencies:** none added, removed or upgraded.
- **Observation:** lazy-loading Favorites, Recent and the HomeDrop/SuggestTools
  chunk moved the entry from 19.9 KiB to 16.2 KiB gzip, so Phase 4 has 3.8 KiB
  of entry headroom. Home HTML landed 46.5 KiB below its 120 KiB budget even
  with the new personal sections and drop card. The matcher chunk stays at
  0.68 KB gzip because it only reads the eager index.
- **Deferred:** Phase 3 sign-off (full suite is green, but the phase record and
  screenshots belong to the sign-off step). The home drop stages one batch at
  a time; turning a multi-file drop into a stack is Phase 8.2 work. Phase 4 was
  not started.
- **Commit:** `feat(web): add home universal drop`. This record is part of
  that commit; the final hash is reported in the Phase 3.5 handoff because a
  commit cannot embed its own hash.

### Phase 3 sign-off

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `9b8a8ba`
  (`feat(web): add home universal drop`); Phase 3.1-3.5 were complete and
  Phase 4 had not started.
- **Rule applied:** REARCHITECTURE §1.4: `pnpm check` before the commit, plus
  `pnpm build` (with `scripts/audit-build.mjs`) and the full `pnpm e2e` before
  phase sign-off. Commands ran under Node `v26.14.0` (the Node used by the
  Phase 3 steps), pnpm `12.26.0`, Vite `8.4.1`, Playwright `1.65.2`.
  `TURBO_FORCE=true` was used for `check` and `build` so neither came from the
  Turbo cache.

#### Step audit

- **3.1:** `apps/web/src/ui/` exports the six primitives
  (`Button`/`buttonClassName`, `IconButton`, `Badge`, `Card`/`cardClassName`,
  `PageHeader`, `EmptyState`) and the shell, pages, `ToolCard` and `App.ts`
  import the barrel. A repeat of the step's scanner over the 41 Phase 3 `.ts`
  files found **zero class literals longer than 80 characters**, so no such
  string can appear more than twice. `ui/primitives.test.ts` (5 tests) passes
  in the check below.
- **3.2:** `App.ts` keeps routing, the model and layout; `shell/`, `pages/`,
  `hosts/` and `search/` are present and `LegacyHost` is the only host.
  `e2e/shell.spec.ts` (6 tests) and the full suite pass: at 1440 px the
  workspace starts at y ≤ 120 px on the three tool pages, "nothing uploaded"
  appears once, `LOCAL · 0 REQUESTS` and `Press Run` are absent, the sidebar
  lists all 14 categories with live counts and unclipped labels, the 390 px
  job picker and text pane are visible, and ⌘K → Enter opens JSON Formatter.
  The UI_SPEC §6 compute-first-block check, the "first control within 3 Tabs"
  check and the axe/Lighthouse baseline remain blocked by the frozen
  workbench; 3.2 recorded them and this sign-off confirms they are unchanged,
  not regressions.
- **3.3:** `favoritesStore.ts` and `historyStore.ts` drive the sidebar and the
  `/favorites` and `/recent` pages. `e2e/favorites.spec.ts` (3 tests) proves a
  star appears in the sidebar and on `/favorites` after a reload, can be
  removed back to the empty state, and covers the recent list and both
  empty-state explanations.
- **3.4:** `search/ranking.ts` is a pure `createToolSearch` factory with the
  UI_SPEC tiers, six synonyms and one-edit typo tolerance; `ranking.test.ts`
  (11 tests) and the 700-entry benchmark pass. The final check printed a
  **median 0.320 ms, p95 0.647 ms** (budget 5 ms).
- **3.5:** the home page has the universal drop, twelve quick actions, Recent
  and Favorites sections, the category grid and one proof strip. `HomeDrop`
  runs `StageFiles`, `MagicSniffer.detectMime` and `ToolMatcher.suggest`; its
  suggestions route through the shell and the staged file reaches the tool.
  `e2e/home.spec.ts` (2 tests) drops a PDF, sees Merge PDF, opens
  `/tools/pdf-merge` and finds `home-drop.pdf` staged, with no external
  requests. `scripts/audit-build.mjs` enforces the 120 KiB home budget.

#### Uncached check

```sh
TURBO_FORCE=true pnpm check
```

Observed (14,343 ms wall clock, exit 0; 0 cached):

```text
typecheck: 13/13 tasks successful, 3.202 s
lint: 0 errors (existing warning baseline only); XState/Effect guard passed;
      toolkit boundary guard passed (8 toolkit files, 1 meta file)
test: 16/16 tasks successful, 5.025 s
      85 toolkit (4 files) + 9 tools (1 file) + 5 machines (3 files)
      + 76 web (14 files) = 175 passed
catalog: 12 passed (1 file) in 433 ms
total: 187 passed, 0 failed or skipped
```

The web run includes `Catalog.test.ts` (13), `App.test.ts` (5),
`ui/primitives.test.ts` (5), `search/ranking.test.ts` (11),
`search/ranking.benchmark.test.ts` (1) and `home/matching.test.ts` (5). The
lint output contains only the pre-existing warning baseline; nothing was
suppressed or weakened.

#### Build and bundle audit

```sh
TURBO_FORCE=true pnpm build
```

Observed (5,760 ms wall clock, exit 0; Turbo 5.511 s, 0 cached):

| Metric                  | Value                                                                           |
| ----------------------- | ------------------------------------------------------------------------------- |
| Entry                   | `assets/index-CREflV_x.js`, 59,237 B raw, 16,630 B gzip (16.2 KB; budget 20 KB) |
| Largest chunk           | `assets/es-2R1mB6im.js`, 419.34 kB raw; 171.3 KB gzip per the audit             |
| HTML pages              | 328                                                                             |
| JS chunks               | 51                                                                              |
| Prerender paths         | 167 (144 tools, 14 categories, 9 app routes)                                    |
| Nested routes finalized | 161                                                                             |
| PWA precache            | 78 entries (2,518.27 KiB)                                                       |
| Home `index.html`       | 75,308 B raw, 9,180 B gzip (73.5 KiB; budget 120 KiB)                           |
| Client / SSR modules    | 803 / 623                                                                       |
| Client / SSR build time | 828 ms / 270 ms                                                                 |

The audit reported:

```text
[liteutils] wrote 3 static files for 167 prerender paths (144 tools, 14 categories)
[liteutils] finalized 161 nested route(s) as index.html
[liteutils] audited 51 JS chunks and 328 HTML pages for local-only resources
[liteutils] largest chunk assets/es-2R1mB6im.js at 171.3 KB gzip
[liteutils] entry assets/index-CREflV_x.js at 16.2 KB gzip (budget 20 KB)
[liteutils] home index.html at 73.5 KB (budget 120 KB)
[liteutils] static export audit passed
```

The entry is byte-identical to Phase 3.5 (`index-CREflV_x.js`, 16.2 KB gzip)
and keeps 3.8 KiB of headroom; the home page is 46.5 KiB under its 120 KiB
budget. Vite's per-chunk gzip report for the largest chunk is 175.44 kB; the
audit's own `gzipSync` measure is the 171.3 KB quoted above. No external
resource was found.

#### Full end-to-end suite

```sh
pnpm e2e
```

Playwright rebuilt the production output itself, reran the same audit and
served `http://127.0.0.1:4173` with one worker and no retries:

```text
[WebServer] audited 51 JS chunks and 328 HTML pages ...
[WebServer] largest chunk assets/es-2R1mB6im.js at 171.3 KB gzip
[WebServer] entry assets/index-CREflV_x.js at 16.2 KB gzip (budget 20 KB)
[WebServer] home index.html at 73.5 KB (budget 120 KB)
[WebServer] static export audit passed
Running 336 tests using 1 worker
  336 passed (5.3m)
```

Wall clock was 318,321 ms (5.3 minutes), exit 0. All **336 passed**; none
failed, was skipped or flaked. The Phase 3 specs in the run were
`shell.spec.ts` (6), `favorites.spec.ts` (3) and `home.spec.ts` (2); the suite
also covers the generated catalog (every category and all 144 tool pages),
file tools, live tools, Desk, recipes, stacks, workspace, offline and PWA.

#### Screens

`docs/plan/screens/phase-3/` holds ten refreshed viewport captures from the
final production build, at 1440 × 900 and 390 × 844:

| Page           | 1440                    | 390                    |
| -------------- | ----------------------- | ---------------------- |
| Home           | `home-1440.png`         | `home-390.png`         |
| Category (PDF) | `category-pdf-1440.png` | `category-pdf-390.png` |
| JSON Formatter | `json-format-1440.png`  | `json-format-390.png`  |
| Merge PDF      | `pdf-merge-1440.png`    | `pdf-merge-390.png`    |
| PDF Word Count | `word-count-1440.png`   | `word-count-390.png`   |

The home captures include the universal drop card added in 3.5; the earlier
images committed with 3.2 predated it, so the sign-off commit replaces them.
The tool captures show the shell around the frozen workbench, including its
known "Local only" line and archetype copy.

#### Outcome

- **Phase 3 sign-off passed.** No Phase 3 regression was found. No source file
  needed a change, no check was weakened and the tree was clean before and
  after the runs. This commit changes only this record and the refreshed
  screenshots.
- **Phase 4 was not started:** there is no `apps/web/src/blocks/` directory and
  no `/dev/blocks` route; HEAD is still `9b8a8ba`.
- **Deferred:** the frozen `ToolPageFrame`/legacy workbench keeps its "Local
  only" line, archetype copy and unnamed controls, and the UI_SPEC §6 compute
  first-block, first-control Tab-order and axe/Lighthouse checks stay blocked
  until Phase 4 replaces the host or Phase 9 deletes the frame. Recent visits
  are still recorded by the frozen workbench until then. The committed
  Lighthouse reports still predate the shell because Lighthouse is not a repo
  dependency, so the accessibility check uses the recorded baseline. Also
  deferred from 3.3: cross-tab storage synchronization and a "clear all" control
  beyond unstarring/Desk history. A multi-file home drop becoming a stack is
  Phase 8.2. The Phase 3.5 note stands: inline filtering/virtualization on
  `/tools` is later work, not a Phase 3 Done-when.
- **Commit:** `docs(plan): record Phase 3 sign-off`. This record is part of
  that commit; the final hash is reported in the Phase 3 sign-off handoff
  because a commit cannot embed its own hash.

## Phase 4: Compute host

### 4.1 Block renderers

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `846d09d`
  (`docs(plan): record Phase 3 sign-off`); Phase 3 was signed off and Phase 4
  had not started.
- **What landed:**
  - `apps/web/src/blocks/` now has one renderer file per toolkit block kind
    from CONTRACTS §4 and UI_SPEC §3: `metric`, `stats`, `table`, `chart`,
    `code`, `text`, `diff`, `json`, `swatches`, `list`, `svg`, `html`, `file`
    and `notice`. `shared.ts` carries the card surface, download link, TSV/CSV
    serialisation, MIME and tone helpers; `CopyButton.ts` is the one copy
    action used by every block.
  - `ResultBlocks.ts` is the single renderer for a `Result`. It walks
    `result.blocks` in order, keys each block, exposes `data-result-blocks` and
    `data-block-count`, and covers every `Block` kind with an exhaustive
    switch. Its requirements are exactly the `CopyText`, `DeskSave` and
    `DownloadSvgPng` services; no block asks the host to thread a copy
    message.
  - Block behaviour follows the UI_SPEC table. Metrics are an eyebrow, a 32 px
    mono value and a caption; stats are a definition grid with per-value copy;
    tables have a sticky header, zebra rows, tabular end-aligned numerals,
    Copy TSV and CSV download when `csvName` exists; code has line numbers,
    a wrap switch, Copy and Download; text has Copy and optional Download;
    diff uses `+`/`−` markers as well as tone and counts; JSON has a
    collapsible tree and raw toggle; swatches copy their exact value; lists
    copy per row; SVG previews on a checkerboard with SVG/PNG downloads; HTML
    previews in `<iframe srcdoc sandbox="">`; files preview by MIME, download
    through a host-supplied URL and save through the existing `DeskSave`
    command; notices use icon and tone with `role="alert"` for errors.
  - The chart is hand-rolled SVG (640 × 280) with `bar`, `stacked-bar`, `line`
    and `pie`, axis ticks, category labels, a legend, focusable marks with
    native `<title>` tooltips, and a visually hidden table containing the same
    data. No chart or frontend runtime dependency was added.
  - `apps/web/src/commands/DownloadSvgPng.ts` rasterises an SVG result at its
    natural size through `Image` and `canvas.toBlob`. It is a command layer in
    `WebLive.ts`, `entry-server.ts` and `App.test.ts`; `SvgBlockView` owns the
    working/failed state and the PNG button.
  - `apps/web/src/dev/blocksFixture.ts` is one deterministic `Result` with
    **17 blocks**: all 14 block kinds plus the three additional chart types
    (four chart blocks in total), a real `Blob`, a data-URL file preview, a
    sandboxed HTML preview and a hidden table under every chart.
  - The gallery route is `AppRoute.Dev` at `/dev/blocks`. The page lives in
    `apps/web/src/pages/DevBlocksPage.ts` and is loaded through `DevRoute.ts`
    only inside `import.meta.env.DEV`; production builds have no dev chunk.
    The route is deliberately absent from `PRERENDER_PATHS`, production title,
    description and canonical fall back to the not-found copy, the production
    branch renders `NotFoundPage`, and the client only preloads it in dev.
  - `playwright.config.ts` keeps the existing production project on :4173
    (now ignoring `e2e/dev/**`) and adds a `dev` project on :4174 with a Vite
    server. The production project still builds and serves the static export,
    so the same run can assert the gallery is absent from it.
  - `e2e/dev/blocks.spec.ts` checks the gallery renders all 17 blocks and all
    14 kinds, the four chart SVGs and hidden tables, the sandbox, the image
    preview, Copy feedback, the wrap switch, the JSON Tree/Raw toggle, that no
    visible button is unnamed, and that no console or page error occurred.
    `e2e/blocks.spec.ts` checks the production preview 404s without app
    markup, that `dist/dev/blocks` is not exported, and that the sitemap does
    not mention the route. `apps/web/src/routes.test.ts` unit-tests that the
    route exists in the router but is not prerendered.
- **Verification (Node `v24.22.3`, pnpm `12.26.0`, Vite `8.4.1`, Playwright
  `1.65.2`):**

  ```sh
  TURBO_FORCE=true pnpm check
  # exit 0
  # typecheck: 13/13 tasks successful, 3.238 s
  # lint: 0 errors (existing warning baseline only); XState/Effect guard passed;
  #       toolkit boundary guard passed
  # test: 16/16 tasks successful, 4.887 s
  #       85 toolkit (4 files) + 9 tools (1 file) + 5 machines (3 files)
  #       + 80 web (16 files) = 179 passed
  # catalog: 12 passed (1 file)
  # total: 191 passed, 0 failed or skipped
  ```

  The web run includes `ResultBlocks.test.ts` (3), `routes.test.ts` (1) and
  the existing `App.test.ts` (5). `ResultBlocks.test.ts` renders the fixture
  through `HtmlServer` with the `CopyText`, `DeskSave` and `DownloadSvgPng`
  commands and asserts 17 blocks, all 14 kinds, four charts with hidden
  tables, named controls, the sandbox and the diff counts.

  ```sh
  pnpm build
  # exit 0 in 5.273 s
  # [liteutils] wrote 3 static files for 167 prerender paths (144 tools, 14 categories)
  # [liteutils] finalized 161 nested route(s) as index.html
  # [liteutils] audited 51 JS chunks and 328 HTML pages for local-only resources
  # [liteutils] largest chunk assets/es-2R1mB6im.js at 171.3 KB gzip
  # [liteutils] entry assets/index--hs6dU9h.js at 16.7 KB gzip (budget 20 KB)
  # [liteutils] home index.html at 73.5 KB (budget 120 KB)
  # [liteutils] static export audit passed
  ```

  The export has no `dev/blocks/index.html` or `dev/blocks.html`; a grep for
  `dev/blocks` in `apps/web/dist/sitemap.xml` printed `0`, and no JS or HTML
  file contains "Result block gallery". The only `dev` path in `dist` is the
  ordinary `category/developer` catalog page. The entry grew from 16.2 KB to
  16.7 KB gzip and keeps 3.3 KiB of headroom under the 20 KB budget.

  ```sh
  pnpm exec playwright test --project=dev e2e/dev/blocks.spec.ts \
    --project=chromium e2e/blocks.spec.ts
  # Running 2 tests using 1 worker
  # ✓ [chromium] the development block gallery is absent from the production export
  # ✓ [dev] the development gallery renders every block kind with no console errors
  # 2 passed (10.0 s), exit 0
  ```

  The production server rebuilt the export and reran the audit during the run;
  the output matched the build above. The dev project reused the Vite server
  on :4174. The e2e is deliberately targeted at Phase 4.1; the full suite stays
  with the Phase 4 sign-off.

- **Runtime dependencies:** none added, removed or upgraded.
- **Frozen legacy:** `apps/web/src/ToolResultView.ts` was read for the copy,
  download and preview patterns but was not edited, and `ToolPageFrame.ts` is
  unchanged. The new renderers are not mounted in the legacy workbench; Phase
  4.3's `ComputeHost` is the first production host.
- **Deferred:** the full `pnpm e2e` suite and UI_SPEC §6 sign-off checks for
  compute pages wait for Phase 4.3 and the Phase 4 sign-off. The chart value
  tooltip is the browser's native focus/hover `<title>`; the accessible copy
  is the hidden table. Image file blocks show name, type, size and caption but
  not pixel dimensions; dimensions need a host-side image decode and are not
  needed by the current tools. The gallery is dev-only and intentionally
  absent from production, so it has no production screenshots.
- **Commit:** `feat(web): add typed result block renderers`. This record is
  part of that commit; the final hash is reported in the handoff because a
  commit cannot embed its own hash.

### 4.2 Field controls

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `a7b9e75`
  (`feat(web): add typed result block renderers`); Phase 4.1 was signed off
  and Phase 4.2 had not started.
- **What landed:**
  - `apps/web/src/fields/` now renders every `FieldSpec` type from UI_SPEC
    §3 with the effect/ui kit: `number.ts` (`NumberField`, and `Slider` for
    `control: "slider"`), `text.ts` (`Input`/textarea, primary pane and a
    local `ReadTextFile` command for dropped `.txt`/`.md` files), `choice.ts`
    (`ToggleGroup` for up to four choices, segmented control and chips, plus
    a stateful kit `Select` wrapper), `toggle.ts` (`Switch`), `color.ts`
    (native swatch, hex input, alpha `Slider` and an optional `EyeDropper`
    command with an unsupported-browser notice), `date.ts` (`DateField` and,
    with `withTime`, `TimeField`) and `list.ts` (`SortableList` rows with add,
    remove and keyboard reorder). `index.ts` is the exhaustive
    `FieldControl` dispatch; `shared.ts` holds the label, hint, input and
    error classes; `types.ts` the render options.
  - `model.ts` keeps the raw-value model: numbers stay strings while they are
    half-typed, toggles are booleans, list values are arrays of raw row
    records, and `rawValues` seeds every default. List rows carry an internal
    `__liteutilsRowId` so `SortableList` keeps a stable identity; toolkit
    decoding ignores the extra key. The same file normalises dates, hex and
    alpha values and exposes `issueAt` for inline issues.
  - Every control renders its issue with `aria-invalid="true"` on the
    offending control and a `role="alert"` message, wired through the kit
    `Field` described/invalid props. Help text stays smaller than the label
    (`text-xs leading-relaxed text-ink-3` against `text-sm font-medium
text-ink`).
  - `apps/web/src/dev/fieldsFixture.ts` has a live fixture with one of every
    type (both number controls, text/multiline/primary, three choice layouts,
    toggle, alpha color, date with and without time, and an editable list) and
    an issue fixture that starts invalid for all seven types, including
    host-level messages the toolkit cannot produce for text and toggle.
  - `apps/web/src/pages/DevFieldsPage.ts` is the `/dev/fields` gallery: a
    live evidence section with the current raw values and decoded issue list,
    the issue gallery, and a reset action. `apps/web/src/dev/DevFieldsRoute.ts`
    is the lazy dev-only wrapper; `App.ts` guards it with
    `import.meta.env.DEV`, falls back to `NotFoundPage` with canonical `/404`
    in production, and `entry-client.ts` preloads it only in development.
    `routes.ts` adds `DevFields` but no `PRERENDER_PATHS` entry;
    `routes.test.ts` asserts the route is not prerendered.
  - `apps/web/src/fields/controls.test.ts` has 10 unit tests for the gallery
    and the view/event mapping: every type and issue renders, every control
    has a name, raw defaults normalise, number input preserves half-typed
    values, list add/update/remove/move keeps row identity, dates split into
    calendar parts, and color hex/alpha round-trip.
  - `e2e/dev/fields.spec.ts` drives the gallery with the keyboard only: Tab
    reaches each control, number typing, slider `End`, choice arrow and Space,
    select Enter/ArrowDown/Enter, switch Space, color text, date typing and
    Enter, list typing, add and reorder all work, and no console or page error
    occurs. `e2e/fields.spec.ts` asserts the production preview 404s without
    app markup and that the route is absent from the export.
- **Verification (Node `v24.22.3`, pnpm `12.26.0`, Vite `8.4.1`, Playwright
  `1.65.2`):**

  ```sh
  pnpm check
  # exit 0
  # typecheck: 13/13 tasks successful
  # lint: 0 errors (existing warning baseline only); XState/Effect guard passed;
  #       toolkit boundary guard passed
  # test: 16/16 tasks successful
  #       85 toolkit (4 files) + 9 tools (1 file) + 5 machines (3 files)
  #       + 90 web (17 files) = 189 passed
  # catalog: 12 passed (1 file)
  # total: 201 passed, 0 failed or skipped
  ```

  The web run includes `controls.test.ts` (10), `routes.test.ts` (1),
  `ResultBlocks.test.ts` (3) and the existing suites. The new files add no
  lint errors or warnings; `model.ts` no longer spreads a string, `withAlpha`
  uses a module-scope channel helper, and the unused message aliases are gone.

  ```sh
  pnpm build
  # exit 0 in 5.386 s
  # [liteutils] wrote 3 static files for 167 prerender paths (144 tools, 14 categories)
  # [liteutils] finalized 161 nested route(s) as index.html
  # [liteutils] audited 51 JS chunks and 328 HTML pages for local-only resources
  # [liteutils] largest chunk assets/es-2R1mB6im.js at 171.3 KB gzip
  # [liteutils] entry assets/index-C_sEsUaD.js at 16.8 KB gzip (budget 20 KB)
  # [liteutils] home index.html at 73.5 KB (budget 120 KB)
  # [liteutils] static export audit passed
  ```

  The export has no `dev/fields/index.html` or `dev/fields.html`; a grep for
  `dev/fields` in `apps/web/dist/sitemap.xml` printed `0`, and no JS or HTML
  file contains "Field gallery". The entry stays at 16.8 KB gzip and keeps
  3.2 KiB of headroom under the 20 KB budget.

  ```sh
  pnpm exec playwright test --project=dev e2e/dev/fields.spec.ts \
    --project=chromium e2e/fields.spec.ts
  # Running 2 tests using 1 worker
  # ✓ [chromium] the development field gallery is absent from the production export
  # ✓ [dev] the development field gallery shows every type and its issue state
  # 2 passed (21.7 s), exit 0
  ```

  The production server rebuilt the export and reran the audit during the run;
  the output matched the build above. The dev project reused the Vite server
  on :4174. The keyboard test also asserts at least seven `aria-invalid`
  controls and seven alerts in the issue gallery, and waits briefly before
  asserting that no console or page error was collected.

- **Runtime dependencies:** none added, removed or upgraded; any browser
  `EyeDropper` is feature-detected, and the control otherwise renders the
  native color input.
- **Frozen legacy:** `apps/web/src/ToolFields.ts` was read for field
  semantics but was not edited, and `ToolPageFrame.ts` is unchanged. The new
  controls are not mounted in the legacy workbench; Phase 4.3's `ComputeHost`
  is the first production host.
- **Deferred:** URL state, synchronous compute, stale-result handling and the
  production form layout are Phase 4.3. The full `pnpm e2e` suite and UI_SPEC
  §6 sign-off wait for the Phase 4 sign-off. The gallery has no screenshots
  because it is dev-only and intentionally absent from production. Nested list
  rows and multi-page date pickers rely on the kit components as shipped.
- **Commit:** `feat(web): add typed field controls`. This record is part of
  that commit; the final hash is reported in the handoff because a commit
  cannot embed its own hash.

### 4.3 ComputeHost

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `e1c335d`
  (`feat(web): add typed field controls`); Phase 4.2 was signed off and Phase
  4.3 had not started.
- **What landed:**
  - `apps/web/src/hosts/ComputeHost.ts` is the first production host after the
    legacy workbench. `ToolPage` routes `kind: "compute"` entries to it; every
    other kind still goes through `LegacyHost`. The host owns the workspace
    (`data-testid="tool-workspace"`) and the single `StatusLine`, so the shell
    does not wrap it twice or render a second privacy statement.
  - The model keeps `raw` inputs (numbers as half-typed strings), the last
    fully valid `stable` inputs, a `ready` hydration flag, and a memoised
    result only for nondeterministic tools. Deterministic results are computed
    in the view from `stable`, so the same call produces the default result
    during prerender and every later render. `decodeValues` runs first and
    `compute` is never called while any field has an issue (CONTRACTS §3).
  - A field change updates the raw value, keeps the last valid result while
    the new input has issues, dims that result (`opacity-60`,
    `data-stale="true"`) and puts “Fix the highlighted field” in the status
    line. Issues render inline through the Phase 4.2 controls (`aria-invalid`,
    `role="alert"`). Reset restores preset defaults and clears URL state.
  - Locked preset fields are neither rendered nor read from the URL; their
    values still reach `compute`. Fields render in `group` sections, with
    `advanced` fields under “More options”.
  - The three layouts from UI_SPEC §3 are implemented: **form** (400 px inputs
    on the left / results on the right at ≥ 1024 px, results first on mobile),
    **split-text** (primary text pane beside the result, compact options
    toolbar above) and **hero** (large result first, options below).
  - The result action row has Copy for `primaryText`, each custom `actions`
    entry (disabled while stale or invalid; the returned file block is
    downloaded), Save to Desk (file blocks, or a `${preset}-result.txt`
    fallback) and Regenerate for nondeterministic tools. A compute that throws
    renders a generic notice and logs the bug; expected bad input is still a
    tool-owned notice block.
  - `apps/web/src/hosts/computeUrl.ts` reads and writes only `number`,
    `choice`, `toggle`, `color` and `date` fields. It ignores unknown, unsafe
    and locked values, removes locked values from the query, writes only
    non-default values, preserves unrelated parameters and the hash, and
    removes the query entirely when nothing remains. `text` and `list` values
    never enter the URL.
  - URL state is read in the client-only `Mounted` subscription, then visits
    are recorded with the existing `HistoryRecordTool` so Recent tools keep
    working after the legacy host is gone. URL writes run as a Command using
    `history.replaceState`, keeping the update pure and server-safe.
  - Nondeterministic tools render a skeleton during prerender and compute
    after hydration; their result is stored in the model so Regenerate can
    replace it. `primaryText` is not put in static HTML.
  - `apps/web/src/hosts/ComputeHostLoader.ts` builds one `Component.lazy` per
    compute slug, resolves the implementation through
    `loadToolDefinition(slug)` (`generated/registry.ts`) and imports
    `ComputeHost.ts` in the same lazy chunk. `App.preloadRoute` and
    `entry-client.ts` warm that chunk and skip `preloadToolModule` for compute
    pages, so the legacy workbench is not fetched or mounted.
  - `apps/web/src/layers/pipelineAudit.ts` is a dependency-free seam:
    `toolPipelineLayer` increments `__liteutilsPipelineActivations`. The e2e
    test reads the counter and proves a compute page and its field changes
    never build the legacy pipeline actor.
  - Tests: `computeUrl.test.ts` (6 tests: safe types, toggles, colour/date, no
    text/list, locked removal, unrelated parameters, round-trip) and
    `ComputeHost.test.ts` (7 tests: default metric, locked hidden, responsive
    layouts, deterministic prerender, nondeterministic skeleton plus client
    mount compute, action row, no pipeline activation). `e2e/compute.spec.ts` covers raw HTML
    content, the 390 px first block, live edits with zero requests, direct URL
    state, Save to Desk and stale-result handling, the UI_SPEC §6 checks and
    the pipeline counter.
    `e2e/catalog.spec.ts`, `e2e/tools.spec.ts` and
    `e2e/offline-phase1.spec.ts` now distinguish the migrated compute page
    from the frozen workbench while keeping their coverage of the other 143
    pages and the offline recipe run.
- **Verification (Node `v24.22.3`, pnpm `12.26.0`, Vite `8.4.1`, Playwright
  `1.65.2`):**

  ```sh
  pnpm check
  # exit 0
  # typecheck: 13/13 tasks successful
  # lint: 0 errors (existing warning baseline only); XState/Effect guard passed;
  #       toolkit boundary guard passed
  # test: 16/16 tasks successful
  #       85 toolkit (4 files) + 9 tools (1 file) + 5 machines (3 files)
  #       + 103 web (19 files) = 202 passed
  # catalog: 12 passed (1 file)
  # total: 214 passed, 0 failed or skipped
  ```

  The new host files have no lint warnings. The only warning added by this
  phase was a test-local helper recreated on every call; it was moved to
  module scope before the final run.

  ```sh
  pnpm build
  # exit 0 in 5.663 s
  # [liteutils] wrote 3 static files for 167 prerender paths (144 tools, 14 categories)
  # [liteutils] finalized 161 nested route(s) as index.html
  # [liteutils] audited 59 JS chunks and 328 HTML pages for local-only resources
  # [liteutils] largest chunk assets/es-2R1mB6im.js at 171.3 KB gzip
  # [liteutils] entry assets/index-BxTzjRF2.js at 16.5 KB gzip (budget 20 KB)
  # [liteutils] home index.html at 73.7 KB (budget 120 KB)
  # [liteutils] static export audit passed
  ```

  ```sh
  grep -c "Balance after 20 years" apps/web/dist/tools/compound-interest/index.html
  # 1
  grep -c '\$144,572.72' apps/web/dist/tools/compound-interest/index.html
  # 1
  grep -c data-compute-skeleton apps/web/dist/tools/compound-interest/index.html
  # 0
  ```

  The `ComputeHost` and `compound-interest` implementation are separate lazy
  chunks (17.4 KB and 1.0 KB gzip); the entry stays at 16.5 KB gzip, below the
  20 KB budget.

  ```sh
  pnpm exec playwright test --project=chromium e2e/compute.spec.ts
  # 5 passed (17.9 s)
  pnpm exec playwright test --project=chromium
  # 342 passed (5.5 m)
  ```

  The full Chromium run includes the updated catalog (144 pages), tools,
  offline Phase 1 and compute suites. The offline run changes the compound
  field while the browser is offline and sees the metric update, so the new
  host keeps the zero-upload/offline promise.

- **Runtime dependencies:** none added, removed or upgraded. URL writes use
  the browser's `history.replaceState`; the host uses the existing `DeskSave`,
  `CopyText`, `DownloadSvgPng` and `HistoryRecordTool` commands.
- **Frozen legacy:** `apps/web/src/ToolPageFrame.ts`, `ToolFields.ts` and the
  legacy catalog are unchanged. The other 143 tool pages still use
  `LegacyHost`; Phase 4.4's flow work and the flow engine were not touched.
- **Deferred:** `ComputeDefinition.view` (optional custom result view) is not
  consumed yet because no implementation uses it. Split-text Swap awaits a
  reversible meta flag; there is no such contract field yet. Debouncing waits
  for a measured compute over 16 ms (compound-interest is below it). Future
  compute presets use the generic per-slug loader without shell changes.
- **Commit:** `feat(web): add compute host`. This record is part of that
  commit; the final hash is reported in the handoff because a commit cannot
  embed its own hash.

### 4.4 Flow core

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `bff0a20`
  (`feat(web): add compute host`); Phase 4.3 was signed off and Phase 4.4 had
  not started.
- **What landed:**
  - The catalog generator derives `io` for every one of the 144 index entries:
    one compute implementation and 143 legacy tools. Compute ports follow the
    primary-field rule and `meta.output`; job and workspace ports come from
    `accepts` and the now-validated `produces`; legacy ports come from the old
    manifest input mode and accept tokens, with `out: unknown` and the frozen
    one-run-with-all-files arity. `accepts.min` is carried as `acceptsMin` for
    the planner's `too-few` rule. A workspace that declares `produces` must now
    declare `accepts` too, and every job must declare `produces`.
  - `packages/flow` is a new dependency-light package containing `Item`,
    `plan`, `runFlow`, the `StepRunner` service, the recipe v2 schemas and
    `normalizeRecipe` (all seven CONTRACTS §11.5 rules), the `r2.` share codec
    with both v1 decoders, and `legacyTransforms.ts`. Flow imports the toolkit
    and domain only; it never imports the catalog or the web app.
  - `apps/web/src/flow/` provides the `StepRunner` layer. It runs compute steps
    through `loadToolDefinition`, decodes their values with the toolkit, and
    gives the primary text field the item text; legacy steps keep using
    `ToolExecutor` with the old string options. Unmapped v1 transforms run
    through a frozen copy of `applyTransform` in `frozenTransforms.ts`.
  - `commands/Recipe.ts` and `commands/Stack.ts` are now normalize/plan/runFlow
    adapters. Command names, arguments and result schemas are unchanged, so
    `RecipePage`, `StackPage` and the `ToolPageFrame` recipe panel were not
    edited. Whole-chain mode stays text-only, as before.
  - `recipeStore.ts` writes the canonical `liteutils-recipes-v2` key, reads and
    migrates the v1 key on first use, and exposes v1-shaped list/save/delete
    functions so the old pages keep working. The old page still writes `gz.`
    links; `decodeShare` accepts `r2.`, `gz.` and the original plain base64.
  - `e2e/recipes.spec.ts` and `e2e/stacks.spec.ts` were not changed.
- **Fixtures and tests:**
  - `packages/flow/src/plan.test.ts` (14 tests) covers every §11.3 port pair
    (text/text, text/files, files/text, files/files, unknown, none), open and
    mismatched formats, text-to-file and file-to-text adaptation, `needs-input`,
    first-only, not-chainable, mode selection and overrides, `too-few`, fixes
    (featured first, capped at three) and unknown tools.
  - `packages/flow/src/engine.test.ts` (4 tests) covers each/all execution, a
    failing lineage with `stop` and `skip-failed`, and a generator first step
    with no input items.
  - `packages/flow/src/recipe.test.ts` (8 tests) covers normalization rules 1-7,
    the `legacySlugs` retarget and value migration, the frozen transform
    fallback (including planning it), output-step removal and the v1 view,
    unknown slugs, and idempotence.
  - `packages/flow/src/share.test.ts` (5 tests) round-trips `r2.`, omits recipe
    identity/timestamps/origin, leaves private text values out unless asked,
    and decodes a `gz.` link and the original plain base64 link.
  - `apps/web/src/flow/fixtures.test.ts` (7 tests) normalizes every v1 starter
    (`clean-dataset`, `redact-tidy`, `title-workshop`, `json-handoff`,
    `publish-screenshot`, `redact-flatten`, `podcast-episode`) with no plan
    issues, compares the text starters with the frozen v1 runner, checks a
    replace + uppercase + output fixture byte-for-byte against the v1 transform
    runner, decodes v1 `gz.` and plain links through the web catalog, proves an
    unknown slug reports `unknown-tool`, checks idempotence for every starter,
    runs a real compute step through the web `StepRunner`, and plans 200 random
    1-5 step chains over the real `TOOL_INDEX`.
  - `apps/web/src/recipeStore.test.ts` (5 tests) keeps the v1 transform/output
    round trips and adds v1-key migration, starter seeding and v2 save/delete.
  - `scripts/catalog/build.test.ts` (17 tests) covers derived compute, job,
    workspace and legacy ports, `acceptsMin`, and `produces` validation.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`, Playwright
  `1.65.2`):**

  ```sh
  pnpm catalog:check
  # pages 144 · implementations 1 · legacy 143

  pnpm check
  # exit 0
  # typecheck: 14/14 packages successful
  # lint: exit 0; XState/Effect and toolkit boundary guards passed
  # tests: toolkit 85, machines 5, tools 9, flow 31, web 113, catalog 17
  #        = 260 passed, 0 failed or skipped
  ```

  ```sh
  pnpm build
  # exit 0 in 2.928 s
  # [liteutils] finalized 161 nested route(s) as index.html
  # [liteutils] audited 59 JS chunks and 328 HTML pages for local-only resources
  # [liteutils] largest chunk assets/es-2R1mB6im.js at 171.3 KB gzip
  # [liteutils] entry assets/index-Va-6zbmE.js at 16.5 KB gzip (budget 20 KB)
  # [liteutils] home index.html at 73.7 KB (budget 120 KB)
  # [liteutils] static export audit passed
  ```

  ```sh
  pnpm e2e
  # 344 passed (3.3m)
  ```

  The unchanged recipe and stack suites are included in the full run. No
  runtime request leaves the page: the flow runner is pure Effect code and the
  compute step uses the already-bundled implementation chunk.

- **Runtime dependencies:** none added, removed or upgraded. `@liteutils/flow`
  is a new workspace package (with `effect` and `fflate`, both already pinned
  in the workspace) and is wired into the web app's package dependencies,
  tsconfig path and Vite `noExternal` list. No network runtime was introduced.
- **Frozen legacy:** `RecipePage.ts`, `StackPage.ts`, `ToolPageFrame.ts`,
  `recipeTransforms.ts` and the legacy catalog are unchanged. The frozen
  transform copy is production code in `apps/web/src/flow/`, not an edit to
  the legacy module. The old page keeps its `gz.` share links.
- **Deferred:** Phase 4.5 maps the transform pseudo-steps to ported presets and
  removes the `applyTransform` fallback. Job and workspace steps still route
  through the legacy executor until their worker-pool host lands, and
  `normalizeRecipe` is called on run rather than eagerly on every store read;
  the old page continues to use its v1-shaped store API until Phase 6 replaces
  it. `commands/Recipe.ts` and `commands/Stack.ts` keep enough adapter code to
  preserve the frozen result schemas; they no longer contain tool logic.
- **Commit:** `feat(flow): add flow core and recipe v2 adapters`. This record
  is part of that commit; the final hash is reported in the handoff because a
  commit cannot embed its own hash.

## Phase 4.5: Text tools that replace recipe transforms

- **Gate:** clean tree at HEAD `fbaecbe` (`feat(flow): add flow core and
recipe v2 adapters`). The five inventory implementations are ported one
  commit each, in the order `case-converter`, `find-replace`,
  `remove-duplicate-lines`, `sort-lines`, `text-cleaner`.
- **`case-converter`:** replaces the legacy `Case Shift` page under its
  inventory name **Case Converter**. One preset (`case-converter`, text,
  featured) covers all eight old modes; `legacyOptions` maps `mode` and falls
  back to `title` for missing or unknown values. The frozen title, sentence,
  camel, snake, kebab and constant-case helpers are copied from
  `impl/text.ts`; output is a first-block code surface and `primaryText`.
  Unit tests cover every mode, empty input, the stats and the preset contract.
- **`find-replace`:** replaces the legacy page under its inventory name.
  Fields are `find` (mapped from the old `search`), `replace`, `mode`,
  `flags` (regex only) and `all`; `legacyOptions` uses the old option defaults
  and boolean spellings. Literal replacement, regular expressions, capture
  groups, first-only replacement, an empty search (a no-op, so the v1
  transform with an empty find stays identical) and an unreadable pattern
  (an error notice, not a throw) are covered by unit tests.
- **`remove-duplicate-lines`:** replaces the legacy page under its inventory
  name. `trim` and `ignoreCase` keep the old ids and false defaults, and
  `legacyOptions` accepts all three old boolean spellings. The dedupe loop is
  copied; output is answer-first with kept/removed line stats. Tests cover
  trimming, case folding, both together, CRLF normalisation, repeated blank
  lines, empty input and the preset contract.
- **`sort-lines`:** replaces the legacy page under its inventory name. The
  old `order`, `direction` and `ignoreCase` ids and defaults are kept, and
  `legacyOptions` falls back to alphabetical ascending for unknown values. The
  collator, numeric extraction, grapheme-length comparison and stable tie
  behaviour are copied. Tests cover mixed case, case folding, natural and
  numeric order, length order in both directions, CRLF and empty input.
- **`text-cleaner`:** replaces the legacy page under its inventory name.
  `operation` selects the full six-toggle cleaner (`clean`, the preset
  default) or one exact v1 whitespace transform (`trim`, `collapse-spaces`,
  `remove-blank-lines`); the toggle fields keep the old ids and defaults and
  are hidden for the narrow operations. `legacyOptions` pins `operation` to
  `clean` and maps every old boolean. Tests cover the default sample,
  punctuation folding, sorting/dedupe toggles, all three exact transforms
  (including CRLF in `remove-blank-lines`), empty input for every operation and
  the preset contract.
- **Transform mapping:** every v1 operation now resolves through
  `normalizeRecipe` to a non-legacy preset when the real index is installed:

  | v1 operation         | preset                   | values                                |
  | -------------------- | ------------------------ | ------------------------------------- |
  | `trim`               | `text-cleaner`           | `{ operation: "trim" }`               |
  | `uppercase`          | `case-converter`         | `{ mode: "upper" }`                   |
  | `lowercase`          | `case-converter`         | `{ mode: "lower" }`                   |
  | `collapse-spaces`    | `text-cleaner`           | `{ operation: "collapse-spaces" }`    |
  | `remove-blank-lines` | `text-cleaner`           | `{ operation: "remove-blank-lines" }` |
  | `dedupe-lines`       | `remove-duplicate-lines` | `{}`                                  |
  | `sort-lines`         | `sort-lines`             | `{}`                                  |
  | `replace`            | `find-replace`           | `{ find, replace }`                   |

  The field ids `mode`, `operation`, `find` and the old toggle ids are shared
  with the mapping, so no transitional adapter is needed. `find-replace`
  treats an empty `find` as a no-op, preserving the frozen v1 transform's
  empty-find behaviour. Text transforms that remain malformed still use the
  frozen copy until Phase 6.9 deletes it with the old pages.

- **Normalization fixtures:** `apps/web/src/flow/fixtures.test.ts` now has 9
  tests. The original replace + uppercase + output fixture asserts both steps
  normalize to `find-replace` and `case-converter` and run without the frozen
  fallback. A second fixture covers all eight v1 operations, asserts the
  mapped preset and values, plans with no issues, and compares `primaryText`
  byte-for-byte with the frozen v1 `applyTransform` runner through an executor
  that fails if any fallback or legacy tool is called. A third fixture
  normalizes a v1 tool step per old slug (one default-option case and one
  non-default case), checks the expected values, plans it, and proves a second
  normalization is identical. The existing starter checks still compare
  `starter-redact-tidy` (text-cleaner) and `starter-title-workshop`
  (case-converter) byte-for-byte with the v1 runner.
- **Presets and locked values:** each inventory row is one preset, under its
  inventory name: **Case Converter**, **Find & Replace**, **Remove Duplicate
  Lines**, **Sort Lines** and **Text Cleaner**. There is no narrower inventory
  page for these implementations, so no preset needed locked fields; the
  narrow whitespace behaviours are `operation` values on the generic Text
  Cleaner page. All five are split-text compute tools with a primary text
  field, `accepts: ["text", "markdown"]` (Text Cleaner also `"csv"`) and
  `output: "text"`. Case Converter keeps the old featured flag. Field
  defaults, preset defaults (implicit through the fields) and FAQ/how-to copy
  are covered by the per-implementation contract tests.
- **Hydration fix:** these are the first compute pages with a non-empty
  primary text default. The server writes a textarea's value as text content,
  and hydration removes that text without marking the control dirty, so the
  primary pane looked empty while the result used the defaults. A mount in
  `apps/web/src/fields/text.ts` now restores the value after commit when the
  browser lost it; text typed before hydration is left alone. The compute E2E
  case for Remove Duplicate Lines fills the Lines pane and asserts the exact
  deduped output, which fails without the fix.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm catalog:check
  # pages 144 · implementations 6 · legacy 138

  pnpm check
  # typecheck: 14/14 packages; lint and both boundary guards passed
  # tests: toolkit 85, tools 52, flow 31, machines 5, web 115, catalog 17
  #        = 305 passed, 0 failed or skipped

  pnpm exec turbo run test --force
  # the same 305 package tests with no Turbo cache; catalog tests are the 17

  pnpm build
  # 76 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 73.7 KB; static export audit passed
  # each new implementation chunk is 0.5-1.9 KB raw (budget 60 KB gzip)

  pnpm e2e
  # 344 passed (5.8m); the unchanged recipes and stacks suites are included
  ```

  The full prerender contains the first code block for all five pages.
  `e2e/compute.spec.ts` adds a first-preset/field-change case for each new
  implementation, and `e2e/live-tools.spec.ts` now exercises the Case
  Converter compute host instead of the removed legacy form. `e2e/tools.spec.ts`
  automatically stops covering these five slugs as legacy pages, so the full
  suite count is unchanged. Targeted compute, live-tool, recipe and stack runs
  passed before the full run.

- **Frozen legacy and deferred:** `packages/tools-catalog/src/impl/text.ts`,
  `apps/web/src/recipeTransforms.ts`, `RecipePage.ts`, `StackPage.ts` and
  `ToolPageFrame.ts` are untouched. The frozen transform copy remains only as
  a defensive fallback for malformed v2 steps and is deleted in Phase 6.9.
  Other text tools such as `word-count` still route through the legacy
  executor until Phase 4.6.
- **Commits (one implementation each):** `016d327` (`feat(tools): port case
converter`), `aa23b6d` (`feat(tools): port find and replace`), `6181df3`
  (`feat(tools): port remove duplicate lines`), `41a6615` (`feat(tools): port
sort lines`), `4f8e6f5` (`feat(tools): port text cleaner and map recipe
transforms`). This record and the E2E updates are in the final verification
  commit; its hash is reported in the handoff because a commit cannot embed its
  own hash.

## Phase 4.6: Batch 1 inventory ports

- **Scope:** the first 14 rows of the Phase 4.6 inventory, across 13
  implementations and 14 presets. Batch 2 was not started. Beginning from
  `1e659d8` (`pages 144 · implementations 6 · legacy 138`), the generated
  catalog now reports **`pages 144 · implementations 19 · legacy 124`**:
  20 preset pages and 124 frozen legacy pages.

  | Inventory row(s)                                       | Preset(s)                                | Old slug                     | Commit    |
  | ------------------------------------------------------ | ---------------------------------------- | ---------------------------- | --------- |
  | `color-tools`                                          | Color Picker                             | same                         | `efb0384` |
  | `palette-generator`                                    | Palette Generator                        | same                         | `2b809f2` |
  | `contrast-checker`                                     | Contrast Checker                         | same                         | `f519a87` |
  | `csv-to-json`                                          | CSV to JSON                              | same                         | `65a2bde` |
  | `json-to-csv`                                          | JSON to CSV                              | same                         | `139fca6` |
  | `json-format` / `json-formatter`                       | JSON Formatter                           | `json-format`                | `e504be4` |
  | `bmi-calculator`                                       | BMI Calculator                           | same                         | `5b2e6ed` |
  | `loan-calculator`                                      | Loan Calculator                          | same                         | `1a4a14f` |
  | `timezone-converter`                                   | Time Zone Converter                      | same                         | `e41261a` |
  | `oven-temperature-converter` / `temperature-converter` | Temperature Converter                    | `oven-temperature-converter` | `7e2f8ba` |
  | `unit-converter`                                       | Unit Converter                           | same                         | `227357f` |
  | `password-generator`, `passphrase-generator`           | Password Generator, Passphrase Generator | same                         | `f76a593` |
  | `baking-pan-converter`                                 | Pan Match                                | same                         | `fd91b31` |

- **Presets and split rationale:** each implementation exists once and every
  inventory row has one preset, except Password Generator, which owns both the
  password and passphrase presets behind a locked `mode` field.
  - `color-tools` and `palette-generator` share `_shared/color.ts` but stay
    separate implementations because their result contracts differ:
    `color-tools` is an `output: "text"`, `layout: "form"` value sheet, while
    `palette-generator` is an `output: "css"`, `layout: "hero"` harmony sheet.
  - `csv-to-json` and `json-to-csv` stay separate because their primary output
    formats are `json` and `csv`; the shared delimiter, quoting and JSON
    parsing rules live in `_shared/json.ts`.
  - `temperature-converter` stays separate from `unit-converter` because its
    oven fields (`temperature`, `unit`) and answers (gas mark, fan setting) do
    not fit the generic `category`/`fromUnit`/`toUnit` contract. The generic
    Unit Converter keeps the ten categories and legacy factors; the oven
    converter keeps the Celsius/Fahrenheit, gas-mark and fan output.
  - Password and passphrase share one nondeterministic implementation because
    both return a plain secret and differ only in mode-specific fields and
    entropy copy; `legacyOptions` selects the old field set from the old slug.
- **Legacy aliases and frozen-page compatibility:**
  - `json-format` redirects to `/tools/json-formatter` and
    `oven-temperature-converter` redirects to `/tools/temperature-converter`;
    both are generated into `apps/web/public/_redirects` from `legacySlugs`.
  - The generated index now carries each preset's `legacySlugs`. The catalog
    adapter resolves those slugs in `getTool` so the frozen `RecipePage.ts`
    and old saved steps still find fields and names, without editing that
    file. Legacy `relatedSlugs` that point at a renamed old slug are rewritten
    through the same map, so related-tool recommendations do not become dead
    links.
  - Starter recipe ids, names and step order are unchanged. The
    `json-format` tool-slug string in `recipeStore.ts` was updated to the live
    `json-formatter` slug so the old RecipePage can select its fields; the
    byte-for-byte fixture still runs the frozen `json-format` manifest (found
    through `legacySlugs`) and compares `primaryText` exactly.
- **Legacy options and edge cases:** every new implementation has
  `legacyOptions` covering its old defaults and string spellings, plus a
  normalization fixture with a default and a non-default case in
  `apps/web/src/flow/fixtures.test.ts`. Unit tests cover known values, empty
  or malformed input, parser notices, enum fallbacks, numeric clamps and the
  preset/copy contract. JSON paths are still byte-identical to the frozen
  `code.ts` output for format, minify, CSV-to-JSON and JSON-to-CSV.
- **Deferred:** Batch 2 remains untouched. The future area, length, speed,
  volume and weight converter rows are expected to become presets of
  `unit-converter`; the future PIN, random and secret rows are expected to
  become `password-generator` presets; the remaining inventory rows stay on
  the frozen legacy executor until their batch. No runtime dependency was
  added; all conversion, color, JSON/CSV and generation code is local
  TypeScript, and the randomized tools use the toolkit context's
  cryptographic source.
- **Frozen files:** `packages/tools-catalog/src/impl/text.ts`,
  `apps/web/src/recipeTransforms.ts`, `apps/web/src/pages/RecipePage.ts`,
  `apps/web/src/pages/StackPage.ts` and `apps/web/src/ToolPageFrame.ts` are
  untouched.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 19 · legacy 124

  pnpm --filter @liteutils/tools test
  # Test Files 19 passed (19), Tests 144 passed (144)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 144, flow 31, machines 5, web 115, catalog 17
  # = 397 passed, 0 failed or skipped

  pnpm build
  # 117 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 74.5 KB; static export audit passed
  # new implementation chunks: 0.48-2.08 KB gzip
  # (largest: password-generator 2.08 KB; no runtime dependency added)

  pnpm e2e
  # 351 passed (the full Playwright suite, including the unchanged recipes,
  # stacks, offline and tools suites)
  ```

  `e2e/compute.spec.ts` now covers the default answer for every Batch 1
  preset, prerender HTML for the deterministic ones, and field-change cases
  for BMI, temperature, units, CSV-to-JSON, JSON Formatter, Pan Match and
  Password Generator. `e2e/tools.spec.ts` reads the generated redirects and
  excludes old slugs that now redirect; `e2e/live-tools.spec.ts` exercises the
  BMI compute host, `e2e/shell.spec.ts` and the offline suite use the new
  compute page or a still-legacy tool where appropriate, and
  `e2e/offline-phase1.spec.ts` checks the ported Phase 1 compute pages without
  assuming the compound-interest fields.

- **Commits:** one implementation per commit as listed above. The E2E,
  compatibility-adapter and this record are in the final verification commit;
  its hash is reported in the handoff because a commit cannot embed its own
  hash.

## Phase 4.6: Batch 2 inventory ports

- **Scope:** the next 11 legacy slugs, across 10 implementations and 11
  presets. Batch 3 was not started. Beginning from `e66e1b9`
  (`pages 144 · implementations 19 · legacy 124`), the generated catalog now
  reports **`pages 144 · implementations 29 · legacy 113`**: 31 preset pages
  and 113 frozen legacy pages.

  | Inventory row(s)             | Preset(s)                | Old slug | Commit    |
  | ---------------------------- | ------------------------ | -------- | --------- |
  | `recipe-scaler`              | Recipe Scaler            | same     | `e658e24` |
  | `tdee-calculator`            | TDEE Calculator          | same     | `2d154d1` |
  | `number-base-converter`      | Number Base Converter    | same     | `c4ae55e` |
  | `px-to-rem`                  | Pixel to Rem Converter   | same     | `8a91a9a` |
  | `regex-tester`               | Regex Tester             | same     | `e0440a7` |
  | `slug-generator`             | Slug Generator           | same     | `c09d45f` |
  | `sql-formatter`              | SQL Formatter            | same     | `41be6ed` |
  | `url-encoder`, `url-decoder` | URL Encoder, URL Decoder | same     | `7e02c40` |
  | `uuid-generator`             | UUID Generator           | same     | `18c4a5b` |
  | `csv-cleaner`                | CSV Cleaner              | same     | `c06412f` |

- **Grouping decisions:** the inventory's `proposed_impl` was followed where
  the result contract matched and re-checked where it did not:
  - `url-encoder` and `url-decoder` share one implementation behind a locked
    `direction` field. Each old slug keeps its own preset, defaults and copy;
    only the toggle id differs (`spaceAsPlus` for encoding, `plusAsSpace` for
    decoding), so old options map without a lookup table.
  - `csv-cleaner` is a **compute** implementation, not the proposed
    `csv-studio` workspace. The future workspace needs sheet interaction and a
    different result contract; the port stays a text-to-text cleaner and
    reuses `_shared/json.ts` for the CSV parser, so the two do not conflict
    when the workspace arrives.
  - `number-base-converter` is its own implementation rather than the proposed
    `number-tools` umbrella. The unported rows in that group (number to words,
    amount in words, Roman numerals) need different fields and answer blocks;
    splitting now keeps this page focused and leaves those rows for their own
    port. Only the existing `number-base-converter` row is in Batch 2.
  - `regex-tester`, `sql-formatter` and `uuid-generator` are single-preset
    implementations. The new `regex-library`, `sql-minifier` and
    `nanoid-generator` inventory rows are not part of Phase 4.6 and stay
    deferred.
  - The featured pages are Recipe Scaler and TDEE Calculator. Their plain
    names replace the brand names "Recipe Multiplier" and "Daily Burn".
- **Legacy behaviour kept:**
  - Recipe Scaler copies the legacy number-scanning regex and quantity
    formatting, including comma decimals, blank lines and CRLF normalisation.
    It returns the scaled ingredient list as `primaryText`; the answer metric
    and scale-factor stats carry the receipt information.
  - TDEE Calculator keeps Mifflin-St Jeor, the five activity multipliers and
    the legacy validation ranges. The 30-year, 80 kg, 180 cm male at moderate
    activity still gives 2,759 kcal/day.
  - Number Base Converter keeps BigInt parsing, `0x`/`0b`/`0o` prefixes,
    signs, spaces, underscores and case-insensitive digits, plus the four
    common-base rows. A custom target base is appended to the table.
  - Pixel to Rem keeps the px/rem/em math, the 1–256 root and parent clamps,
    the legacy number trimming and the single-value CSS block. It adds points
    and percent for the converter page.
  - Regex Tester keeps JavaScript RegExp semantics: flags are deduplicated and
    always made global for matching, unknown flags and invalid patterns become
    notices, zero-length matches advance safely, capture groups are listed and
    an empty replacement leaves the text untouched.
  - Slug Generator copies the legacy ASCII fold (including ß, ligatures and
    thorn), lowercases, turns `&` into "and", removes apostrophes and collapses
    punctuation into the chosen separator.
  - SQL Formatter copies the frozen tokenizer and writer, including quoted
    strings and identifiers, comments, clause breaks, subquery indentation and
    keyword casing. The default output is byte-identical to the legacy page.
  - URL Encoder/Decoder keep `encodeURI`/`encodeURIComponent`, the full-URL
    decoder, plus-as-space handling, broken escapes left unchanged, and the
    query parameter table. Lone-surrogate encoding returns a notice.
  - UUID Generator keeps v4 and v7 layout, version/variant bits and the 12-bit
    monotonic v7 sequence. It uses the compute context clock and random source,
    so the page is marked `nondeterministic`; the browser host still supplies
    cryptographic randomness.
  - CSV Cleaner reuses the frozen CSV parser and quoting, then applies the old
    trim, drop-empty, dedupe, rename and split-column rules in the same order.
    It adds input/output row, duplicate and empty-row stats; unclosed quotes are
    notices rather than throws.
- **Presets, fields and copy:** each preset keeps its old inventory slug and
  has `legacySlugs: []`; there are no aliases or redirects for this batch. All
  11 presets have original 20–120 character descriptions, at least three
  keywords, FAQ copy and three how-to steps. Field ids and defaults match the
  old manifests; every implementation has `legacyOptions`. URL Encoder and
  Decoder lock `direction`, so the irrelevant toggle is hidden. Outputs are
  `text` except SQL Formatter (`sql`) and CSV Cleaner (`csv`); every preset is
  chainable and its generated `io` declares the right format.
- **Normalization fixtures:** each of the 11 old slugs has a default-options
  and non-default fixture in `apps/web/src/flow/fixtures.test.ts`. The URL
  decoder fixture expects the shared `url-encoder` implementation. All
  fixtures plan without issues and normalize twice identically.
- **Tests:** each implementation has tests for preset defaults, at least two
  known-value cases, an empty/zero/huge edge case, `legacyOptions` and the
  preset/copy contract. SQL Formatter checks the exact frozen output for the
  default query, a subquery and comments; CSV Cleaner checks the exact cleaned
  output; Regex Tester checks captures, flags and replacement references;
  UUID Generator checks v4/v7 shape, timestamp prefix and count clamps.
- **Frozen files:** `packages/tools-catalog/src/impl/text.ts`,
  `packages/tools-catalog/src/impl/code.ts`,
  `packages/tools-catalog/src/impl/kitchen.ts`,
  `packages/tools-catalog/src/impl/body.ts`,
  `packages/tools-catalog/src/impl/everyday.ts`,
  `packages/tools-catalog/src/impl/studio.ts`,
  `packages/tools-catalog/src/impl/signal.ts`,
  `apps/web/src/recipeTransforms.ts`, `apps/web/src/pages/RecipePage.ts`,
  `apps/web/src/pages/StackPage.ts` and `apps/web/src/ToolPageFrame.ts` are
  untouched. No runtime dependency was added.
- **Deferred:** Batch 3 and the remaining inventory rows are untouched. The
  future workspace `csv-studio`, plus the new `regex-library`, `sql-minifier`
  and `nanoid-generator` rows, stay in their later phases. The downloadable
  CSVs in this batch remain compute results, not workspace state.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 29 · legacy 113

  pnpm --filter @liteutils/tools test
  # Test Files 29 passed (29), Tests 209 passed (209)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 209, flow 31, machines 5, web 115, catalog 17
  # = 462 passed, 0 failed or skipped

  pnpm build
  # 147 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 74.8 KB; static export audit passed
  # new implementation chunks: 0.66-2.67 KB gzip
  # (largest: sql-formatter 2.67 KB; no runtime dependency added)

  pnpm exec playwright test e2e/compute.spec.ts
  # 52 passed (50.2s)

  pnpm exec playwright test e2e/offline-phase1.spec.ts \
    e2e/recipes.spec.ts e2e/stacks.spec.ts e2e/tools.spec.ts
  # 73 passed (1.7m)

  pnpm e2e
  # 361 passed (5.9m); every suite, including offline, recipes, stacks
  # and the remaining legacy tools
  ```

  `e2e/compute.spec.ts` now adds a prerendered first-preset answer for all 10
  deterministic pages (11 presets), a mounted default answer for UUID
  Generator, and a field-change case for all 10 implementations. The unchanged
  offline suite exercises the new Recipe Scaler recipe step and the
  Number Base Converter and TDEE Calculator compute pages without assuming the
  legacy forms.

- **Commits:** one implementation per commit as listed above. The E2E cases and
  this record are in the final verification commit; its hash is reported in
  the handoff because a commit cannot embed its own hash.

## Phase 4.6: Batch 3 inventory ports

- **Scope:** the next 11 legacy rows, with 11 implementations and 11 presets.
  Batch 4 was not started. Beginning from `90001c0`
  (`pages 144 · implementations 29 · legacy 113`), the generated catalog now
  reports **`pages 144 · implementations 40 · legacy 102`**: 42 preset pages
  and 102 frozen legacy pages.

  | Inventory row(s)                      | Preset(s)          | Old slug | Commit    |
  | ------------------------------------- | ------------------ | -------- | --------- |
  | `text-diff` (proposed `diff-checker`) | Text Diff          | same     | `1879be2` |
  | `flashcards`                          | Study Cards        | same     | `923e450` |
  | `lorem-ipsum`                         | Lorem Ipsum        | same     | `dfdb6bd` |
  | `markdown-preview`                    | Markdown Preview   | same     | `3f3d1bf` |
  | `markdown-to-html`                    | Markdown to HTML   | same     | `15e62ee` |
  | `reading-time`                        | Reading Time       | same     | `7e5323b` |
  | `text-redactor`                       | Text Redactor      | same     | `d14d299` |
  | `border-radius`                       | Border Radius      | same     | `06c1b12` |
  | `css-shadow`                          | Shadow Generator   | same     | `f1bfe9f` |
  | `gradient-generator`                  | Gradient Generator | same     | `c091748` |
  | `type-scale`                          | Type Scale         | same     | `df00520` |

- **Grouping and split decisions:** the audit proposed ten implementations for
  eleven rows. The batch re-checked every proposed group and ships eleven:
  - `text-diff` is the only preset of the **`diff-checker`** implementation.
    Keeping the proposed implementation id now leaves room for the future
    `diff-checker`, `json-diff` and `markdown-diff` presets without moving an
    existing page. The public preset and URL stay `text-diff`.
  - `markdown-preview` and `markdown-to-html` stay separate instead of the
    proposed `markdown-editor` and `markdown-tools` umbrellas. The preview
    returns a sanitised HTML fragment as its first `html` block; the converter
    returns a complete document with a title and a `code:html` answer. Their
    fields and block contracts differ, so a shared interface would have hidden
    the distinction.
  - `reading-time` stays a standalone implementation. The proposed
    `text-analyzer` grouping is recorded here for a later batch; that future
    analyser can reuse the same word scanner without changing this page's
    reading/speaking fields.
  - `border-radius` and `css-shadow` were proposed under one `css-shadow`
    implementation but **split**. Border Radius is a per-corner numeric form
    with an organic slash-radius mode; Shadow Generator parses freeform
    box-shadow layers and has an inset toggle. They share a CSS output format,
    not a field or answer contract.
  - `flashcards`, `lorem-ipsum`, `text-redactor`, `gradient-generator` and
    `type-scale` remain single-preset implementations.
- **Legacy behaviour kept:**
  - Text Diff copies the frozen LCS line diff, context merging, hunk headers,
    unified-diff wording and the 4,000,000-cell guard. Its first block is a
    `diff`; the joined unified diff remains `primaryText`.
  - Study Cards keeps the first-separator split, blank-question skip, empty
    answer dash, skipped-line note and exact deck-preview receipt. The first
    block is a question/answer table.
  - Lorem Ipsum is **deterministic**: the frozen page cycles a fixed sentence
    list, so this port deliberately does not use `ctx.random`. The default
    3 × 4 paragraphs, the 1–50 / 1–20 clamps and the sentence offsets are
    byte-identical.
  - Markdown Preview and Markdown to HTML share the frozen renderer in
    `packages/tools/src/_shared/markdown.ts`: escaped raw HTML, headings,
    paragraphs, emphasis, inline code, fences, lists, quotes, rules,
    GitHub-style tables and http/https/anchor links only. Both declare
    `output: "html"`; the preview's first block is `html`, the converter's is
    `code:html`.
  - Reading Time keeps the legacy word regex, `formatDuration` rounding, the
    200 / 130 wpm defaults and the three-line receipt. Its first block is a
    `metric` for the reading estimate.
  - Text Redactor keeps the frozen email, card, phone and name patterns,
    replacement order, title handling, stopword list, date/IP exceptions and
    receipt. It is the first step of the **Redact and tidy** starter, so the
    starter byte-for-byte fixture passes without changing the starter order.
  - Border Radius keeps the 0–500 field clamps, two-decimal trimming, px/% mode
    and the organic `x / y` slash formula (vertical radii clamped 10–90).
  - Shadow Generator keeps top-level comma/newline/semicolon splitting,
    whitespace collapsing, the existing `inset` check and the special `none`
    layer. Gradient Generator keeps stop positions (bare numbers become `%`),
    HEX/RGB/HSL/HSV/OKLCH/name parsing, CSS alpha formatting, and the frozen
    linear/radial/conic templates. Type Scale keeps the fixed `rem = px / 16`
    conversion, 1–256 base, 1.01–4 ratio, 1–24 steps and CSS variable/class
    output. All three declare `output: "css"`.
- **Presets, fields and copy:** all 11 presets keep their old inventory slug,
  have `legacySlugs: []`, and carry original descriptions, at least three
  keywords, FAQ copy, three how-to steps and `legacyOptions`. Field ids and
  defaults match the old manifests, with tested aliases for the studio and
  reading fields. Every preset is chainable; outputs are `text`, `html` or
  `css` as appropriate. No runtime dependency or network call was added.
- **Normalization fixtures:** every old slug has a default-options and
  non-default fixture in `apps/web/src/flow/fixtures.test.ts`. The
  `text-diff` fixture expects the `diff-checker` implementation; the rest map
  to their own slug. All fixtures plan without issues and normalize twice
  identically.
- **Tests:** each implementation covers the preset defaults, at least two
  known-value cases, empty or malformed input, `legacyOptions`, the
  preset/copy contract, and the block contract (diff, table, HTML, metric,
  swatches or CSS). The Redact and tidy and Title workshop starter fixtures
  still match the frozen v1 runner; the old `text-redactor` receipt is
  unchanged.
- **Frozen files:** `packages/tools-catalog/src/impl/text.ts`,
  `packages/tools-catalog/src/impl/code.ts`,
  `packages/tools-catalog/src/impl/studio.ts`,
  `packages/tools-catalog/src/impl/signal.ts`,
  `apps/web/src/recipeTransforms.ts`, `apps/web/src/pages/RecipePage.ts`,
  `apps/web/src/pages/StackPage.ts` and `apps/web/src/ToolPageFrame.ts` are
  untouched.
- **Deferred:** Batch 4 and the remaining inventory rows are untouched. The
  future `diff-checker`, `json-diff`, `markdown-diff`, `text-analyzer`,
  `markdown-editor` and other markdown-tool rows, plus the new CSS dashboard
  rows, stay in their later batches. The proposed `text-analyzer` grouping for
  Reading Time is recorded above for that work.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 40 · legacy 102

  pnpm --filter @liteutils/tools test
  # Test Files 40 passed (40), Tests 287 passed (287)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 287, flow 31, machines 5, web 115, catalog 17
  # = 540 passed, 0 failed or skipped

  pnpm build
  # 181 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 75.0 KB; static export audit passed
  # new implementation chunks: 0.41-1.49 KB gzip
  # (largest: diff-checker 1.49 KB; no runtime dependency added)

  pnpm exec playwright test e2e/compute.spec.ts
  # 74 passed (31.9s)

  pnpm exec playwright test e2e/recipes.spec.ts e2e/stacks.spec.ts
  # 12 passed (18.1s)

  pnpm e2e
  # 372 passed (3.4m); every suite, including offline, recipes, stacks
  # and the remaining legacy tools
  ```

  `e2e/compute.spec.ts` now adds a prerendered first-preset answer for all 11
  deterministic Batch 3 pages and a field-change case for every implementation.
  The unchanged recipes and stacks suites exercise the starter that begins with
  Text Redactor and the remaining legacy tools.

- **Commits:** one implementation per commit as listed above. The E2E cases,
  the `diff-checker` implementation id alignment and this record are in the
  final verification commit; its hash is reported in the handoff because a
  commit cannot embed its own hash.

## Phase 4.6: Batch 4 inventory ports

- **Scope:** the next 10 legacy rows, with 10 implementations and 10 presets.
  Batch 5 was not started. Beginning from `0bffc1c`
  (`pages 144 · implementations 40 · legacy 102`), the generated catalog now
  reports **`pages 144 · implementations 50 · legacy 92`**: 52 preset pages
  and 92 frozen legacy pages.

  | Inventory row(s)          | Preset(s)               | Old slug           | Commit    |
  | ------------------------- | ----------------------- | ------------------ | --------- |
  | `age-calculator`          | Age Calculator          | same               | `f36c57a` |
  | `date-difference`         | Date Difference         | same               | `2e0a411` |
  | `fuel-economy-converter`  | Fuel Economy Converter  | same               | `a457242` |
  | `pace-calculator`         | Pace Calculator         | same               | `175e1d1` |
  | `percentage-calculator`   | Percentage Calculator   | same               | `d97b393` |
  | `random-picker`           | Random Picker           | same               | `8852e60` |
  | `roi-calculator`          | ROI Calculator          | same               | `1ab7d0a` |
  | `roman-numeral-converter` | Roman Numeral Converter | same               | `7a9c2b0` |
  | `salary-calculator`       | Salary Calculator       | `salary-converter` | `69513bd` |
  | `savings-goal`            | Savings Goal Calculator | same               | `cdf7307` |

- **Grouping and split decisions:** the batch ships the ten rows without adding
  the proposed `add-days`, `percentage-change` or `roman-numerals` pages yet.
  - `date-difference` and `percentage-calculator` keep their current ids as the
    home for the future `add-days` and `percentage-change` presets, but adding
    those presets now would duplicate a field set and a result contract that
    already answer the old page. The same applies to a future `number-tools`
    umbrella for `roman-numeral-converter`: the converter stays standalone, and
    the `roman-numerals` inventory row remains deferred.
  - `random-picker` is its own implementation instead of the proposed
    `random-generator` mode. The picker owns the entry-list, winner-count and
    full-shuffle fields; future dice or number modes can be added as presets
    without moving this page or its URL.
  - `salary-calculator` is the current slug. `salary-converter` is declared in
    `legacySlugs`, so the old page becomes a generated 301 redirect and old
    options keep normalising through the same implementation.
  - Plain names replace the inventory's brand names: Fuel Economy Converter
    (Fuel Sheet), Pace Calculator (Running Pace Calculator), Roman Numeral
    Converter (Roman Sheet) and Salary Calculator (Pay Converter).
- **Legacy behaviour kept:**
  - Age Calculator copies the frozen year/month/day difference, short-month
    clamp, 29 February fallback and next-birthday countdown. A blank As of uses
    the browser's today; `YYYY-MM-DD` text fields preserve the legacy
    non-padded parsing instead of the newer date field.
  - Date Difference keeps the positive difference, reversed-range caption and
    note, calendar breakdown and optional weekday-only business count. Public
    holidays remain unknown to the browser.
  - Fuel Economy Converter keeps `235.214583`, `282.480936`, the US/UK gallon
    constants and the miles conversion. Negative legacy distance and price are
    clamped to zero; the field itself rejects them with `min: 0`.
  - Pace Calculator keeps the finish-time and target-pace directions, the
    kilometre/mile pace unit, speed in both units and even splits for 5K, 10K,
    half marathon and marathon. The even-effort notice is unchanged.
  - Percentage Calculator keeps the four legacy questions, the absolute
    starting value in percent change, and the zero-denominator notices.
  - Random Picker uses the compute context's cryptographic source for a
    Fisher-Yates shuffle, with 32-bit rejection sampling to remove modulo bias.
    It is the only Batch 4 page with `nondeterministic: true`, so it alone has
    no prerendered answer and gets a Regenerate action. Comma-separated and
    newline input are both accepted.
  - ROI Calculator keeps total ROI and compound annualized ROI, the gain/loss
    tone and the holding-period label. The notice explains that inflation,
    fees and taxes are excluded.
  - Roman Numeral Converter covers 1–3999, reads case-insensitively and accepts
    only the standard subtractive form. Non-canonical strings such as `IIII`
    return a notice naming the canonical spelling.
  - Salary Calculator keeps the hourly/annual directions, paid hours per week,
    paid weeks per year and weekly/monthly/annual amounts. The old
    `salary-converter` defaults and field ids are unchanged; all figures are
    gross pay before deductions.
  - Savings Goal Calculator keeps monthly compounding, end-of-month
    contributions, the zero-rate division path and a zero contribution when
    the target is already covered. The interest split between the starting
    balance and contributions is preserved.
  - The shared frozen date math lives in `packages/tools/src/_shared/date.ts`;
    no legacy implementation file was copied into the new package.
- **Presets, fields and copy:** all 10 presets have original descriptions, at
  least three keywords, FAQ copy, three how-to steps, `legacyOptions` and
  chainable text output. Field ids and defaults match the old manifests, with
  tested aliases for blank dates, invalid choices and missing legacy values.
  Age, date, fuel, pace, percentage, random and roman sit in `utilities`; pace
  also appears under `health`; salary, ROI and savings also appear under
  `business`.
- **Normalization fixtures:** every old slug has a default-options and
  non-default fixture in `apps/web/src/flow/fixtures.test.ts`. The
  `salary-converter` fixture maps to the `salary-calculator` implementation and
  still plans without issues; all new fixtures normalize twice identically.
- **Tests:** each implementation covers its preset defaults, at least two
  known-value cases, malformed or zero inputs, `legacyOptions`, the
  preset/copy contract and its block contract. The age/date tests pin the
  shared date rules, the random test injects a deterministic `random` source,
  and the salary test covers both field directions and the renamed slug.
- **Frozen files:** `packages/tools-catalog/src/impl/everyday.ts`,
  `ledger.ts`, `body.ts`, `scripts/catalog/legacy-names.ts`,
  `apps/web/src/recipeTransforms.ts`, `apps/web/src/pages/RecipePage.ts`,
  `apps/web/src/pages/StackPage.ts` and `apps/web/src/ToolPageFrame.ts` are
  untouched. Only the generated catalog, the generated `_redirects` and the
  new implementation folders changed.
- **Deferred:** Batch 5 and the remaining inventory rows are untouched. The
  proposed `add-days`, `percentage-change`, `roman-numerals`, `number-tools`
  and richer `random-generator` modes stay for later batches.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 50 · legacy 92

  pnpm --filter @liteutils/tools test
  # Test Files 50 passed (50), Tests 355 passed (355)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 355, flow 31, machines 5, web 115, catalog 17
  # = 608 passed, 0 failed or skipped

  pnpm build
  # 212 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 75.0 KB; static export audit passed

  pnpm e2e
  # 382 passed (3.4m); every suite, including offline, catalog, recipes,
  # stacks and the remaining legacy tools
  ```

  `e2e/compute.spec.ts` adds a default-answer case and a field-change case for
  every Batch 4 page. Nine pages are checked in the prerendered HTML; Random
  Picker is the only nondeterministic page, and Age Calculator's as-of-today
  default is checked through its fixed birth-date caption. The offline suite
  now visits `/tools/salary-calculator` and resolves its frozen manifest
  through the generated `legacySlugs` alias.

- **Commits:** one implementation per commit as listed above. The E2E cases,
  the offline salary lookup and this record are in the final verification
  commit; its hash is reported in the handoff because a commit cannot embed its
  own hash.

## Phase 4.6: Batch 5 inventory ports

- **Scope:** the final 10 legacy rows, with 10 implementations and 10 presets.
  Batch 6 was not started and is not needed. Beginning from `5c83586`
  (`pages 144 · implementations 50 · legacy 92`), the generated catalog now
  reports **`pages 144 · implementations 60 · legacy 82`**: 62 preset pages
  and 82 frozen legacy pages. Phase 4.6 compute ports are complete.

  | Inventory row          | Preset                           | Old slug | Commit    |
  | ---------------------- | -------------------------------- | -------- | --------- |
  | `typography-converter` | Typography Converter             | same     | `582cf8b` |
  | `unit-price`           | Unit Price Comparison            | same     | `71f8db4` |
  | `vat-calculator`       | VAT / GST / Sales Tax Calculator | same     | `1ecac12` |
  | `profit-margin`        | Profit Margin Calculator         | same     | `88f6d5e` |
  | `tip-split`            | Bill Split                       | same     | `ecb57d9` |
  | `brine-calculator`     | Brine Calculator                 | same     | `8350ae7` |
  | `butter-converter`     | Butter Converter                 | same     | `0618b0a` |
  | `coffee-ratio`         | Coffee Ratio Calculator          | same     | `0ceb83f` |
  | `cooking-time`         | Cooking Time Calculator          | same     | `1e829b7` |
  | `grocery-scaler`       | Grocery Scaler                   | same     | `9e8c191` |

- **Grouping and classification:** every inventory row maps to its own
  implementation and preset. Nothing is merged, split or reclassified, and no
  row keeps a second preset. All ten public slugs are unchanged, so there are
  no `legacySlugs` aliases and no redirect changes. `typography-converter`
  stays in `utilities` (old `everyday`). `unit-price` and `vat-calculator` are
  in `business` with `utilities` as a second category, matching their old
  `ledger` drawer and the inventory's utilities column. `profit-margin` and
  `tip-split` are `business`; the five kitchen rows are `kitchen`.
- **Legacy behaviour kept:**
  - Typography Converter keeps the five units (`px`, `rem`, `em`, `pt`,
    `percent`), the root and parent references, the 96/72 point ratio, the
    legacy `max(0.01)` reference clamp and the frozen six-decimal display. It
    declares `output: "text"` rather than CSS: the first block is the metric and
    the primary text is the unit equation, while the full unit grid is a table.
  - Unit Price Comparison keeps the positive-price/size checks, the mass,
    volume and piece groups, gram/kilogram and millilitre/litre normalisation,
    the four-decimal per-base price, the per-100 and per-kilo/litre comparisons,
    the winner/saving wording and the tax exclusion. Pieces compare per piece.
  - VAT / GST / Sales Tax Calculator keeps the add and remove directions.
    Adding multiplies the net by `1 + rate`; removing divides the gross by the
    same factor. Amounts and rates may be zero, negative values return a notice,
    and the field keeps the legacy 0–100 rate control without clamping the
    calculation.
  - Profit Margin Calculator keeps profit = price − cost, margin = profit ÷
    price, markup = profit ÷ cost, the `n/a (no cost)` markup and the loss tone.
    Both percentages stay at two decimals.
  - Bill Split keeps the tip on the bill before tax, the tax added to the total,
    the rounded people count, the 100% cap on tip and tax, and the per-person
    and tip-per-person amounts.
  - Brine Calculator keeps wet salt = water litres × 1,000 × percentage and dry
    salt = food weight × percentage. A dry brine without food returns a notice;
    a wet brine shows the food weight only when supplied.
  - Butter Converter keeps the US stick at 113 g, the cup at 227 g, the
    tablespoon at 14.2 g and the non-negative amount clamp. Every unit is shown
    at once.
  - Coffee Ratio Calculator keeps the `coffee:water` parser, the 1:16 fallback
    for malformed or non-positive ratios, the optional water override and the
    water-as-millilitres note.
  - Cooking Time Calculator keeps the frozen per-kilogram ranges and safe
    internal temperatures for chicken, beef, lamb, pork, turkey and salmon, the
    0.1 kg floor and the 200 °C default. Oven temperature is reported but does
    not multiply the time, matching the old page.
  - Grocery Scaler keeps the per-line number scaling, comma decimals, two-digit
    trimming, blank-line and CRLF handling, the `0.01` factor floor and the
    line-count receipt.
  - All ten are synchronous compute tools; none uses a random source, worker or
    network request.
- **Presets, fields and copy:** all ten keep the old field ids and defaults,
  with original descriptions, at least three keywords, FAQ copy, three how-to
  steps and chainable text output. The grocery list uses the `split-text`
  layout and accepts text and markdown files. `legacyOptions` maps every old
  option and falls back on malformed numbers, unknown choices and missing
  values.
- **Normalization fixtures:** every old slug has a default-options and a
  non-default fixture in `apps/web/src/flow/fixtures.test.ts`; all normalize to
  their own implementation, plan without issues and normalize twice
  identically.
- **Tests:** each implementation covers its preset defaults, at least two
  known-value cases, an empty/zero/large edge case, `legacyOptions`, the
  preset/copy contract and its first block. Tests pin the legacy clamps,
  fallbacks, zero-cost markup, dry-brine notice, unit compatibility and the
  grocery list's text handling.
- **Frozen files:** `packages/tools-catalog/src/impl/everyday.ts`,
  `ledger.ts`, `kitchen.ts`, `scripts/catalog/legacy-names.ts`,
  `apps/web/src/recipeTransforms.ts`, `apps/web/src/pages/RecipePage.ts`,
  `apps/web/src/pages/StackPage.ts` and `apps/web/src/ToolPageFrame.ts` are
  untouched. Only the generated catalog, the generated registry and the ten
  new implementation folders changed.
- **Deferred:** nothing in Phase 4.6. Batch 6 was not started. The remaining 82
  legacy entries are job or workspace tools for the later phases; the proposed
  add-days, percentage-change, roman-numerals and richer random-generator
  presets remain future work outside this batch.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 60 · legacy 82

  pnpm --filter @liteutils/tools test
  # Test Files 60 passed (60), Tests 415 passed (415)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 415, flow 31, machines 5, web 115, catalog 17
  # = 668 passed, 0 failed or skipped

  pnpm build
  # 242 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 75.0 KB; static export audit passed
  # new implementation chunks: 0.59-1.19 KB gzip
  # (largest: unit-price 1.19 KB; all well under the 60 KB limit)

  pnpm e2e
  # 392 passed (3.4m); every suite, including offline, catalog, recipes,
  # stacks and the remaining legacy tools
  ```

  `e2e/compute.spec.ts` adds a default-answer case and a field-change case for
  every Batch 5 page. All ten are deterministic, so each default answer is also
  checked in the prerendered HTML. Porting the ten rows removes their old
  `tools.spec.ts` cases and adds twenty compute cases, so the full suite grows
  from 382 to 392 tests.

- **Commits:** one implementation per commit as listed above. The E2E cases and
  this record are in the final verification commit; its hash is reported in the
  handoff because a commit cannot embed its own hash.

## Phase 4.6: Batch 6 inventory ports

- **Scope:** the ten remaining kitchen and health rows in the assigned batch.
  No Batch 7 was started. Beginning from `b5a76f5`
  (`pages 144 · implementations 60 · legacy 82`), the generated catalog now
  reports **`pages 144 · implementations 70 · legacy 72`**: 72 preset pages and
  72 frozen legacy pages. This supersedes the Batch 5 sentence that called the
  compute ports complete; these ten rows were still on the frozen executor.
  The audit's earlier target of 66 implementations is not forced here because
  the split-count differs; 70 is the generated total.

  | Inventory row          | Preset                         | Old slug | Commit    |
  | ---------------------- | ------------------------------ | -------- | --------- |
  | `ingredient-converter` | Ingredient Converter           | same     | `88044cf` |
  | `pizza-dough`          | Pizza Dough Calculator         | same     | `4529e31` |
  | `serving-planner`      | Serving Planner                | same     | `6dea741` |
  | `sourdough-hydration`  | Sourdough Hydration Calculator | same     | `faca4ad` |
  | `body-fat-calculator`  | Body Fat Calculator            | same     | `fb97b60` |
  | `heart-rate-zones`     | Heart Rate Zones               | same     | `22e58d9` |
  | `macro-calculator`     | Macro Calculator               | same     | `ae55173` |
  | `one-rep-max`          | One Rep Max Calculator         | same     | `f0b030c` |
  | `pregnancy-due-date`   | Pregnancy Due Date Calculator  | same     | `bf33116` |
  | `sleep-calculator`     | Sleep Calculator               | same     | `c88491c` |

- **Grouping and classification:** every row maps to its own implementation and
  preset. Nothing is merged or split, and no row keeps a second preset. All ten
  public slugs are unchanged, so there are no `legacySlugs` aliases and no
  redirect changes. The four kitchen rows are in `kitchen`; the six body rows
  are in `health` with `utilities` as a second category. Plain names replace the
  inventory's brand names: Ingredient Converter (Cup to Gram), Pizza Dough
  Calculator (Dough Math), Sourdough Hydration Calculator (Starter Math),
  Body Fat Calculator (Body Fat), Heart Rate Zones (Heart Zones), Macro
  Calculator (Macro Split), One Rep Max Calculator (Lift Max), Pregnancy Due
  Date Calculator (Due Date) and Sleep Calculator (Sleep Cycles).
- **Legacy behaviour kept:**
  - Ingredient Converter keeps the six densities, the 240 ml cup, 15 ml
    tablespoon and 5 ml teaspoon, the non-negative amount clamp and the legacy
    first line. An unknown cast ingredient falls back to flour density and an
    unknown unit is treated as millilitres.
  - Pizza Dough Calculator keeps the 1-ball and 50 g floors and the flour-first
    formula where water, salt and yeast are percentages of the flour weight.
    The total dough weight stays exactly balls × weight per ball.
  - Serving Planner keeps the 1-guest floor, zero-side handling, ceiling after
    the buffer, per-person protein/starch/vegetable/side/bread estimates and
    sauce in millilitres.
  - Sourdough Hydration Calculator keeps starter flour and water in the total,
    salt measured against total flour, the 1 g flour floor and zero starter
    handling. Its formatter now prints `0` rather than an empty string when a
    tiny salt amount rounds to zero.
  - Body Fat Calculator keeps the US Navy tape equations, the male waist > neck
    check, the female hip and waist + hip > neck checks, the 0–75% validity
    guard and the ACE-style bands. Fat and lean mass use the entered weight.
  - Heart Rate Zones keeps the 220 − age and entered-max methods, the 100–230
    bpm max range, the resting < max check and the five Karvonen zone bands. A
    blank resting rate stays 0 and is not invented.
  - Macro Calculator keeps the 4/4/9 kcal-per-gram conversion, whole-gram
    rounding, the 0–100% field bounds and the 100% split tolerance.
  - One Rep Max Calculator keeps Epley, Brzycki and Lombardi averaged, the
    1–30 whole-rep range, the positive-weight check and the 95–70% training
    loads.
  - Pregnancy Due Date Calculator keeps the Naegele 280-day rule, the
    conception − 14-day conversion, the 37–42 week full-term window and the
    1900–2100 real-calendar-date check. The public field is now a real `date`
    field with the same `2026-01-01` default; legacy text options still
    normalise through `legacyOptions`.
  - Sleep Calculator keeps the HH:MM and 12-hour parser, the 15-minute
    fall-asleep buffer, 90-minute cycles, the 1–12 cycle range and the sorted
    unique 4/5/6/target table. Bedtime mode still wraps across midnight.
  - All ten are synchronous compute tools; none uses a random source, worker or
    network request.
- **Presets, fields and copy:** all ten keep the old field ids and defaults,
  with original descriptions, at least three keywords, FAQ copy, three how-to
  steps and chainable text output. `legacyOptions` maps every old option and
  falls back on malformed numbers, unknown choices and missing values.
- **Normalization fixtures:** every old slug has a default-options and a
  non-default fixture in `apps/web/src/flow/fixtures.test.ts`; all normalize to
  their own implementation, plan without issues and normalize twice
  identically.
- **Tests:** each implementation covers its preset defaults, at least two
  known-value cases, a zero/negative or malformed edge case, `legacyOptions`,
  the preset/copy contract and its first block. Tests pin the formula outputs,
  the clamps, the notice copy, the date conversion, the 12-hour parser and the
  zero-rounding formatter.
- **Frozen files:** `packages/tools-catalog/src/impl/kitchen.ts`,
  `body.ts`, `scripts/catalog/legacy-names.ts`,
  `apps/web/src/recipeTransforms.ts`, `apps/web/src/pages/RecipePage.ts`,
  `apps/web/src/pages/StackPage.ts` and `apps/web/src/ToolPageFrame.ts` are
  untouched. Only the generated catalog, the generated registry, the ten new
  implementation folders and the fixture file changed.
- **Deferred:** no Batch 7. The remaining 72 frozen legacy pages stay on the
  old executor for later phases. They include job and workspace tools plus the
  body compute rows `water-intake`, `step-stride` and `waist-to-height`, which
  were not part of this batch.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 70 · legacy 72

  pnpm --filter @liteutils/tools test
  # Test Files 70 passed (70), Tests 477 passed (477)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 477, flow 31, machines 5, web 115, catalog 17
  # = 730 passed, 0 failed or skipped

  pnpm build
  # 272 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 75.0 KB; static export audit passed
  # new implementation chunks: 0.62-1.05 KB gzip
  # (largest: pregnancy-due-date 1.05 KB; no runtime dependency added)

  pnpm exec playwright test e2e/compute.spec.ts
  # 134 passed (51.2s)

  pnpm e2e
  # 402 passed (3.5m); every suite, including offline, catalog, recipes,
  # stacks and the remaining legacy tools
  ```

  `e2e/compute.spec.ts` adds a default-answer case and a field-change case for
  every Batch 6 page. All ten are deterministic, so each default answer is also
  checked in the prerendered HTML. Porting the ten rows removes their old
  `tools.spec.ts` cases and adds twenty compute cases, so the full suite grows
  from 392 to 402 tests.

- **Commits:** one implementation per commit as listed above. The E2E cases,
  formatting and this record are in the final verification commit; its hash is
  reported in the handoff because a commit cannot embed its own hash.

## Phase 4.6: Batch 7a inventory ports

- **Scope:** the three remaining synchronous body rows: `step-stride`,
  `waist-to-height` and `water-intake`. Only these compute ports were started;
  the crypto/PDF foundation, job and workspace ports, workers and Batch 7b were
  not touched. Beginning from `56e0814`
  (`pages 144 · implementations 70 · legacy 72`), the generated catalog now
  reports **`pages 144 · implementations 73 · legacy 69`**: 73 preset pages and
  69 frozen legacy pages. The count is the generated total, not a forced 144/73
  target.

  | Inventory row     | Preset      | Old slug | Commit    |
  | ----------------- | ----------- | -------- | --------- |
  | `step-stride`     | Step Stride | same     | `4b9a1e1` |
  | `waist-to-height` | Waist Ratio | same     | `65046ab` |
  | `water-intake`    | Water Goal  | same     | `55e5693` |

- **Grouping and classification:** each inventory row maps to its own
  implementation and preset. Nothing is merged or split, no row keeps a second
  preset, and no public slug changed, so there are no `legacySlugs` aliases and
  no redirect changes. All three are in `health` with `utilities` as a second
  category, matching their old `body` drawer. The preset names are the current
  inventory names (Step Stride, Waist Ratio, Water Goal); all three were
  already plain, so no brand rename was needed. Icons keep the legacy mapping:
  `pulse` for Step Stride, `ruler` for Waist Ratio and `droplet` for Water Goal.
- **Legacy behaviour kept:**
  - Step Stride keeps the 10,000-step and 0.75 m defaults, the 1–200,000 step,
    0–3 stride and 0–250 cm height bounds, the whole-step check, the 3 m stride
    ceiling and the height estimate `height × 0.00415` m (shown as
    `height × 0.415` in cm). Centimetres divide by 100. Distance is
    `steps × stride / 1000` km, miles divide by `1.609344`, and both the
    distance and stride keep the frozen two decimals. A zero stride with a zero
    height returns the old notice instead of dividing by a guess.
  - Waist Ratio keeps `waist / height`, the strict `< 0.4`, `< 0.5` and `< 0.6`
    band edges, the Under/Healthy/Increased/High wording, the two-decimal
    ratio, the `height × 0.4` to `height × 0.49` healthy waist range and the
    `height × 0.5` target. Waist and height are shown with the old
    maximum-one-decimal formatting, not forced trailing zeros.
  - Water Goal keeps the positive-weight check, the negative-exercise clamp to
    zero, the 35 ml/kg base, the 350 ml/hour exercise addition, the hot/humid
    `×1.1` factor, the temperate and cold `×1` factor, the 240 ml cup divide and
    the `0.0295735295625` litres-to-US-fluid-ounces divisor. Litres keep one
    decimal, base, exercise and factor keep two, and millilitres use the old
    rounded whole number.
  - All three are synchronous compute tools. None uses a random source, worker,
    network request or dependency.
- **Presets, fields and copy:** all three keep the old field ids and defaults,
  with original descriptions, at least three keywords, FAQ copy, three how-to
  steps and chainable text output. `legacyOptions` maps every old option and
  falls back on malformed numbers, unknown choices and missing values. The
  generated `io` is `in: none`, `out: text` for each, as the first block is the
  answer and there is no primary input field.
- **Normalization fixtures:** every old slug has a default-options and a
  non-default fixture in `apps/web/src/flow/fixtures.test.ts`; all normalize to
  their own implementation, plan without issues and normalize twice
  identically. The Step Stride fixture pins the old centimetre option path, the
  Waist Ratio fixture changes both measurements and the Water Goal fixture
  combines a different weight and exercise time with the hot climate.
- **Tests:** each implementation covers its preset defaults, at least two
  known-value cases, a zero/negative/malformed edge case, `legacyOptions`, the
  preset/copy contract and its first block. Tests pin the distance conversions
  and height estimate, the four waist bands and their boundaries, and the water
  base, exercise, climate, cup, ounce and millilitre rows. The three files add
  19 tests (7 + 6 + 6).
- **Frozen files:** `packages/tools-catalog/src/impl/body.ts`,
  `scripts/catalog-data/body.mjs`, `docs/NORTHSTAR.md`,
  `apps/web/src/toolUi.ts`, `apps/web/src/toolIcons.ts`,
  `scripts/catalog/legacy-names.ts`, `apps/web/src/recipeTransforms.ts`,
  `apps/web/src/pages/RecipePage.ts`, `apps/web/src/pages/StackPage.ts` and
  `apps/web/src/ToolPageFrame.ts` are untouched. Only the generated catalog,
  the generated registry, the three new implementation folders, the fixture
  file, the compute e2e suite and this record changed.
- **Deferred:** no Batch 7b and no job or workspace port was started. The
  remaining 69 frozen legacy entries stay on the old executor for later phases.
  The audit-confirmed synchronous compute path and ADR 0002 are unchanged; no
  crypto or PDF foundation was begun. No dependency was added.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 73 · legacy 69

  pnpm --filter @liteutils/tools test
  # Test Files 73 passed (73), Tests 496 passed (496)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 496, flow 31, machines 5, web 115, catalog 17
  # = 749 passed, 0 failed or skipped

  pnpm build
  # 281 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 75.0 KB; static export audit passed
  # new implementation chunks: step-stride 0.93, waist-to-height 0.81,
  # water-intake 0.80 KB gzip (all well under the 60 KB limit)

  pnpm exec playwright test e2e/compute.spec.ts
  # 140 passed (53.1s)

  pnpm e2e
  # 405 passed (3.4m); every suite, including offline, catalog, recipes,
  # stacks and the remaining legacy tools
  ```

  `e2e/compute.spec.ts` adds a default-answer case and a field-change case for
  every Batch 7a page. All three are deterministic, so each default answer is
  also checked in the prerendered HTML. Porting the three rows removes their
  old `tools.spec.ts` cases (three) and adds six compute cases, so the full
  suite moves from 402 to 405 tests.

- **Commits:** one implementation per commit as listed above, each after a
  passing `pnpm check` and a regenerated catalog. The E2E cases, formatting and
  this record are in the final verification commit; its hash is reported in the
  handoff because a commit cannot embed its own hash.

## Phase 4.6: Batch 7b foundation

- **Scope:** the shared foundation only for the encryption, QR, base64 and
  document rows: byte encoding, synchronous cryptography, invoice/receipt
  parsing and rendering, QR SVG rendering, MIME lookup and their focused tests.
  No implementation page was ported, no preset or catalog entry was added, and
  no job, workspace or worker was started. The generated catalog stays at
  **`pages 144 · implementations 73 · legacy 69`**. ADR 0002 is untouched:
  `meta.ts` and the three-kind contract are unchanged, so the later crypto
  compute pages and encryption jobs can be added without a contract migration.
- **Dependencies:** the versions already used elsewhere in the repository keep
  their existing ranges; the two new libraries are pinned because their byte
  output is part of the compatibility promise.

  | Package          | Version  | Kind     | Why                                                                                     |
  | ---------------- | -------- | -------- | --------------------------------------------------------------------------------------- |
  | `@noble/hashes`  | `2.4.0`  | runtime  | Synchronous PBKDF2-HMAC-SHA-256 and HMAC/digest helpers for SHA-1/256/384/512.          |
  | `@noble/ciphers` | `2.4.0`  | runtime  | Synchronous AES-256-GCM whose ciphertext and 16-byte tag match WebCrypto byte for byte. |
  | `pdf-lib`        | `1.17.1` | runtime  | Document PDF rendering; imported only inside the async `render` call.                   |
  | `qrcode`         | `1.5.4`  | runtime  | QR module matrix via the synchronous `create`; SVG markup is rendered locally.          |
  | `@types/qrcode`  | `1.5.6`  | dev only | Types for the synchronous `qrcode` import.                                              |

  `pdf-lib` and `qrcode` were already locked by `apps/web` and
  `tools-catalog`; adding them to `packages/tools` only links the resolved
  1.17.1/1.5.4 versions. The lockfile adds the two noble package definitions and
  the `@liteutils/tools` importer links for all five entries; no other package
  version changes. No package is loaded by a meta file.

- **Helpers:** all live under `packages/tools/src/_shared` and are UI-free,
  DOM-free and SSR-safe.
  - `bytes.ts` — pure-JS Base64/Base64URL and hex encode/decode, UTF-8,
    concatenation and `ArrayBuffer` copying. No `Buffer`, `btoa`/`atob` or DOM.
  - `crypto.ts` — the frozen format constants (`enc1:`, `LUTSIG1`, 16-byte salt,
    12-byte IV, 16-byte tag, 100,000 PBKDF2 rounds), AES-256-GCM, PBKDF2,
    `encryptText`/`decryptText`, `sealFile`/`openFile`, and HMAC/digest helpers
    for SHA-1/256/384/512. Errors keep the legacy copy. Random salts and IVs
    come from the platform CSPRNG, never `Math.random`.
  - `document.ts` — `description | qty | unit price` parsing with the frozen
    row errors, discount-before-tax totals, currency/percent formatting, a
    fully escaped printable HTML document and a deterministic PDF layout.
    `pdf-lib` is a dynamic import inside the async `render`; the PDF is created
    with `updateMetadata: false`, so no page reads the clock.
  - `qr.ts` — synchronous SVG renderer: `qrcode.create` builds the matrix, the
    helper writes the path and attributes. It validates hex colors, escapes the
    accessible title and supports margin, width, error correction, mask pattern
    and transparent backgrounds. No `Math.random`, `Date` or DOM.
  - `mime.ts` — case-insensitive extension/MIME lookup for the file tools, with
    `application/octet-stream` as the unknown fallback.
  - No `meta.ts` imports `_shared`; the boundary guard still passes with 73
    meta files.
- **Tests:** five focused files add 20 tests. They pin:
  - the frozen `enc1:` fixture decrypts to the exact legacy plaintext, including
    decryption of the same fixture through WebCrypto;
  - fixed salt/IV derivation and AES-GCM ciphertext match `crypto.subtle` byte
    for byte, and WebCrypto payloads decrypt through the helper;
  - the file magic, file/text round trips and the legacy bad-payload and
    wrong-passphrase errors;
  - SHA-1/256/384/512 digests and HMACs match WebCrypto, including
    constant-time verification;
  - QR output is identical across renders with `Math.random` trapped, its module
    path matches the `qrcode` renderer, and sizes, colors and transparent
    backgrounds are deterministic; the generated SVG was also rasterized with
    `rsvg-convert` and decoded back with `jsQR` during verification, kept as a
    manual check so the package does not need an SVG renderer;
  - line-item parsing, tax/discount totals, HTML escaping (including script-like
    descriptions) and a PDF smoke test that loads one page with no creation or
    modification date and identical bytes across two renders.
- **Bundle measurements:** measured from a temporary Vite 8.4.1 production
  build (out-of-tree, not committed) with `gzip -c`, minified JavaScript only.

  | Entry                   | Standalone gzip | Notes                                                         |
  | ----------------------- | --------------- | ------------------------------------------------------------- |
  | `_shared/bytes.ts`      | 1,025 B         | Pure encoding helpers.                                        |
  | `_shared/crypto.ts`     | 10,152 B        | Plus the 1,025 B bytes chunk when kept separate.              |
  | `_shared/document.ts`   | 4,432 B         | `pdf-lib` is a separate dynamic chunk.                        |
  | `_shared/qr.ts`         | 9,561 B         | Includes the synchronous `qrcode` matrix code.                |
  | `pdf-lib` dynamic chunk | 175,107 B       | Existing shared async vendor chunk, not part of a page chunk. |

  The 60 KB budget applies to the later implementation/page chunk: the crypto
  helper plus bytes is about 11.2 KB gzip, the QR helper about 9.9 KB including
  its runtime, and the document helper about 4.4 KB. The document page reuses
  the already-present async `pdf-lib` vendor chunk instead of adding it to the
  page. Because no page imports the helpers yet, the full build is unchanged at
  281 JS chunks and 328 HTML pages; the entry is 16.5 KB gzip and the largest
  chunk is 171.3 KB gzip, all as in Batch 7a.

- **`debounceMs`:** deliberately not added. It would be an additive `meta`
  contract change across the schema, catalog, host and all meta tests, while
  Batch 7b is a foundation-only change. One 100,000-round PBKDF2 derivation
  measured 84.9–94.0 ms on this Node 26 host (decrypt includes another
  derivation, 176.2–190.0 ms for the test round trip), so if a crypto compute
  page feels slow once it exists, the measurement is ready for a separately
  scoped `debounceMs` change. It is deferred, not rejected, and no current tool
  changes behaviour.
- **Frozen files:** the legacy sources (`impl/signal.ts`, `impl/ledger.ts`,
  `impl/everyday.ts`, `impl/pdf.ts`, `impl/core.ts`), `apps/web/src/toolUi.ts`,
  `toolIcons.ts`, the generated catalog/registry, fixtures and every `meta.ts`
  are untouched. Only `packages/tools/package.json`, the lockfile, the new
  `_shared` files and this record changed.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm catalog:check
  # pages 144 · implementations 73 · legacy 69

  pnpm --filter @liteutils/tools test
  # Test Files 78 passed (78), Tests 516 passed (516)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 516, flow 31, machines 5, web 115, catalog 17
  # = 769 passed, 0 failed or skipped

  pnpm build
  # 281 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 75.0 KB; static export audit passed
  ```

  E2E was not rerun because no HTML page, catalog entry, route or tool
  behaviour changed; the page-level suites remain the Batch 7a baseline.

- **Deferred:** no Batch 7c, no page port, no catalog entry, no job/workspace
  port and no `debounceMs` contract change. The remaining frozen legacy rows
  stay on the old executor. The helpers are ready for the 7b pages only after a
  separate implementation batch.
- **Commit:** one foundation commit after a passing `pnpm check`; its hash is
  reported in the handoff because a commit cannot embed its own hash.

## Phase 4.6: Batch 7c part A compute ports

- **Scope:** the four synchronous crypto/QR implementations and their six
  inventory rows. Only these compute ports were started; the file encryption
  jobs, `vcard-qr`/`wifi-qr` presets and the invoice, quote and receipt ports
  were not touched. Beginning from `3d4e4ed` (`pages 144 · implementations 73 ·
legacy 69`), the generated catalog now reports **`pages 144 · implementations
77 · legacy 63`**: 77 preset pages and 63 frozen legacy pages.

  | Inventory row(s) | Preset(s)                 | Old slug(s) | Commit    |
  | ---------------- | ------------------------- | ----------- | --------- |
  | `encrypt-text`   | Encrypt Text              | same        | `ba2fc84` |
  | `decrypt-text`   | Decrypt Text              | same        | `ba2fc84` |
  | `jwt-decoder`    | JWT Decoder               | same        | `4a5b63d` |
  | `jwt-inspect`    | Token Inspector           | same        | `4a5b63d` |
  | `totp-generator` | 2FA Code Generator (TOTP) | same        | `191dea3` |
  | `qr-generator`   | QR Code Generator         | same        | `255b822` |

- **Grouping and classification:** the six rows map to four implementations.
  `encryptor` owns both text directions and selects one with the preset slug,
  matching the old `dir` option without adding a field. `jwt-decoder` owns the
  decode and inspect receipts, again selecting by preset slug. TOTP and QR stay
  standalone. No public slug changed, so there are no aliases or redirects. The
  primary category keeps the old drawer mapping (`signal → security`,
  `code → developer`, `everyday → utilities`), with the inventory's secondary
  categories added: `text` for both encryptor presets, `security` for JWT
  Decoder, `developer` for TOTP and `business`/`social` for QR. Icons keep the
  old mapping: `lock`, `terminal`, `compass`.
- **Architecture-audit decisions:**
  - All four are synchronous `compute` definitions. No async contract, worker,
    action or job was added; the compute signature and ADR 0002 are unchanged.
  - `encryptor`, `jwt-decoder` and `totp-generator` set
    `nondeterministic: true`, so none prerenders an answer. The encryptor draws
    its 16-byte salt and 12-byte nonce from `ctx.random`; JWT expiry and TOTP
    windows read `ctx.now`. Tests inject both, so the same source produces the
    same fixture.
  - Cryptography uses the Batch 7b shared helpers: AES-256-GCM and PBKDF2 come
    from `@noble/*`, JWT HS256/384/512 checks use the shared constant-time HMAC
    verifier, and TOTP uses the shared SHA-1 HMAC. QR uses the shared
    synchronous `qrcode` matrix plus local SVG writer; the async callback and
    PNG/Canvas paths are not imported.
  - Every preset declares `output: "text"` and derives its `io` from
    `meta.ts`. The encryptor and JWT implementations have a primary text field,
    so their generated input port is text; TOTP and QR have no primary field,
    so their input port is `none`.
  - QR does not declare actions. The first result block is a typed SVG with
    `fileName: "qr-code.svg"`, so its built-in Download SVG and Download PNG
    controls are the only downloads. `primaryText` is the encoded payload, and
    the QR result is deterministic and prerendered.
- **Legacy behaviour kept:**
  - Encryptor keeps the frozen `enc1:` layout
    (`Base64(salt[16] || iv[12] || AES-GCM(text || tag[16]))`), AES-256-GCM,
    PBKDF2-HMAC-SHA-256 with 100,000 iterations and the exact old notices for a
    missing text, missing passphrase, wrong prefix, bad Base64, short payload
    and wrong passphrase. Decryption trims the message and ignores whitespace
    inside the Base64 payload, as before. Field ids remain `text` and
    `passphrase`; the field defaults stay empty and the presets seed the old
    examples.
  - JWT Decoder keeps the Bearer-prefix strip, all-whitespace strip, three-part
    check, fatal UTF-8 decode, JSON-object check, `exp`/`iat`/`nbf` claim lines,
    old signature wording for missing/HMAC/non-HMAC secrets and the exact
    Token Peek receipt. The HMAC path verifies HS256, HS384 and HS512 with the
    shared `@noble` helpers instead of WebCrypto. Token Inspector keeps the old
    JSON receipt field order, `status`, `validNow`, `expired`, `notYetValid`,
    ISO timestamps, `secondsRemaining`, `checkedAt`, and the three signature
    states (checked, not checked for a missing secret, not checked for a
    non-HMAC algorithm). Field ids remain `text` and `secret`.
  - TOTP keeps the exact Base32 decode (case folding, whitespace, hyphens and
    trailing padding), the old secret/otpauth errors, the label and issuer
    fields, and the RFC 6238 profile: 30-second window, SHA-1, six digits and
    dynamic truncation. The current code, next code and remaining seconds use
    the same formulas as the frozen page.
  - QR keeps the old field ids, order, defaults, text/URL trimming, Wi-Fi
    `WIFI:T:…;S:…;P:…;H:…;;` payload and escaping, `WPA`/`WEP`/`nopass`
    mapping, hidden flag, 128–2048 px clamp with rounding, and L/M/Q/H error
    correction. The rendered SVG keeps the old 4-module quiet zone, 512 px
    default, `#211D17` modules and white background; only the renderer changed
    from the asynchronous library string to the deterministic local writer.
- **Presets, fields and copy:** both encryptor and both JWT presets keep the
  old field ids and presets' example values, with original descriptions,
  keywords, FAQs and three how-to steps. TOTP keeps the old default
  `JBSWY3DPEHPK3PXP` secret. QR keeps every old default and option label.
  `legacyOptions` maps every old value, including empty text and secret strings,
  unknown QR modes and security values, malformed sizes and error-correction
  spellings. The generated `io` is text output for all six pages.
- **Normalization fixtures:** all six old slugs have a default and a non-default
  fixture in `apps/web/src/flow/fixtures.test.ts`. Encryptor fixtures cover both
  directions and the non-empty `enc1:` payload; JWT fixtures cover both
  receipts and a wrong secret; TOTP changes to the RFC secret; QR combines
  Wi-Fi mode, escaping characters, WEP, hidden and a 256 px size. Every fixture
  plans without issues and normalizes twice identically.
- **Tests:** 32 new implementation tests (encryptor 6, JWT 11, TOTP 8, QR 7).
  They pin the frozen `enc1:` ciphertext for a fixed salt/nonce and decrypt the
  old fixture, the exact HS256/HS384/HS512 signatures and the Token Inspect
  receipt, the six RFC 6238 vectors (`287082`, `081804`, `050471`, `005924`,
  `279037`, `353130`), the exact Wi-Fi payload, the shared QR SVG path, and
  every legacy error notice. `runPresetDefaults` runs for all six presets;
  QR also traps `Math.random` and proves two renders are identical. The JWT
  tests cover HS384/HS512 tokens, non-HMAC algorithms, missing secrets, bad
  Base64URL, bad JSON and non-object payloads. The QR tests cover clamping,
  all four recovery levels, escaping and every `legacyOptions` fallback.
- **E2E:** `e2e/compute.spec.ts` adds 15 cases: a default-answer and a
  field-change case for each of the six pages, a prerender check for QR, a
  dedicated no-leak test for the five nondeterministic pages (skeleton present,
  `data-compute-result` absent, no ciphertext/plaintext/claim/code marker), a
  URL-secrecy test that fills the private text, passphrase, JWT, HMAC secret,
  TOTP secret and QR URL fields and checks the query string never contains
  them, and a QR download test that checks the block's `Download SVG` link and
  PNG button while the compute action row has no Download button. Porting the
  six rows removes their six `tools.spec.ts` cases, so the full suite moves
  from 405 to 414 tests.
- **Frozen files:** `packages/tools-catalog/src/impl/signal.ts`,
  `impl/code.ts`, `impl/everyday.ts`, `scripts/catalog-data/*.mjs`,
  `docs/NORTHSTAR.md`, `apps/web/src/toolUi.ts`, `toolIcons.ts`,
  `scripts/catalog/legacy-names.ts`, `apps/web/src/recipeTransforms.ts`,
  `RecipePage.ts`, `StackPage.ts` and `ToolPageFrame.ts` are untouched. Only
  the generated catalog/registry, the four new implementation folders, the
  fixture file, `e2e/compute.spec.ts` and this record changed. No dependency
  was added, removed or upgraded.
- **Deferred:** Batch 7c part B and the file encryption jobs were not started.
  The invoice, quote and receipt ports are deliberately left for Batch 7d; all
  three remain frozen legacy pages. `vcard-qr`, `wifi-qr`, `qr-scanner` and the
  remaining 63 legacy rows stay on the old executor. `debounceMs` remains
  deferred after the measured PBKDF2 cost; this batch did not change the
  contract.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm catalog:check
  # pages 144 · implementations 77 · legacy 63

  pnpm --filter @liteutils/tools test
  # Test Files 82 passed (82), Tests 548 passed (548)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 548, flow 31, machines 5, web 115, catalog 17
  # = 801 passed, 0 failed or skipped

  pnpm build
  # 295 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 75.3 KB; static export audit passed
  # page chunks: encryptor 0.88, jwt-decoder 2.25, totp-generator 1.33,
  # qr-generator 1.82 KB gzip; shared crypto chunk 10.54 KB gzip
  # (all well under the 60 KB page limit)

  pnpm exec playwright test e2e/compute.spec.ts
  # 155 passed

  pnpm e2e
  # 414 passed (3.5m); every suite, including offline, catalog, recipes,
  # stacks, tools and dev galleries
  ```

- **Commits:** one implementation per commit as listed above, each after a
  regenerated catalog and a passing `pnpm check`. The E2E coverage, the final
  input-check ordering and QR guard fixes, the `preserve-caught-error` cleanup
  and this record are in the final verification commit; its hash is reported in
  the handoff because a commit cannot embed its own hash.

## Phase 4.6: Batch 7d document ports

- **Scope:** the three remaining `compute` inventory rows: `invoice-generator`,
  `quote-generator` and `receipt-generator`. These are the last compute ports,
  so Phase 4.6 is complete. No Phase 5 job/worker work, no workspace port and
  no dependency change was started. Beginning from `4eb0856`
  (`pages 144 · implementations 77 · legacy 63`), the generated catalog now
  reports **`pages 144 · implementations 80 · legacy 60`**: three new
  implementations and presets, with the same three old slugs moved off the
  legacy executor.

  | Inventory row       | Preset                     | Old slug | Commit    |
  | ------------------- | -------------------------- | -------- | --------- |
  | `invoice-generator` | Invoice Generator          | same     | `1e6b860` |
  | `quote-generator`   | Quote / Estimate Generator | same     | `25615d7` |
  | `receipt-generator` | Receipt Generator          | same     | `20505bc` |

- **Grouping and classification:** each row maps to its own implementation,
  preset and folder. No slugs changed, so there are no `legacySlugs` aliases or
  redirects. All three keep the `business` category from the old `ledger`
  drawer, the `receipt` icon and the inventory's plain names. The generated
  `io` is `in: none`, `out: text` for every page. The PDF is an explicit async
  action, never a chained file port: the recipe receives the text receipt and
  the action button renders the document only when pressed.
- **Architecture:** each implementation is a synchronous, SSR-safe compute
  definition. `compute` builds the totals, typed blocks and escaped HTML
  preview without importing `pdf-lib`; `actions.pdf` dynamically imports the
  shared document renderer, renders the PDF and returns a `B.file` block.
  `nondeterministic` stays false because no calculation reads `ctx.now` or
  `ctx.random`. The old pages' fixed dates are field defaults, not clock reads.
  No file block is returned by `compute`, so prerender contains the complete
  live paper preview and no PDF bytes.
- **Legacy behaviour kept:**
  - Invoice keeps the old client, number, date, line-item, tax, discount and
    note defaults; discount comes off the subtotal before tax; currency is
    USD; the default 3 rows total `$1,515.00`, 20% tax makes `$1,818.00`, and
    10% discount plus 20% tax makes `$1,636.20`. The PDF keeps the old
    `INVOICE` layout, `Bill to`, `INV-104` reference, notes block and footer.
  - Quote keeps the old 30-day validity default and UTC day arithmetic, so the
    default date `2026-12-04` is valid until `Jan 3, 2027`. The default rows
    total `$6,300.00`; 10% discount plus 8.25% tax displays `$6,137.78`. The
    PDF keeps the `QUOTE` layout, `Prepared for`, quote number and three meta
    rows including `Valid until`.
  - Receipt keeps the old payer, `$250.00` amount, date, card method and note
    defaults; the reference is `RCT-YYYYMMDD` (`RCT-20261204` here) and the
    file is `receipt-2026-12-04.pdf`. The method labels
    keep the old Card/Cash/Bank transfer/Check/Other wording, with an unknown
    method falling back to its text. The PDF keeps the `RECEIPT` layout,
    `Received from`, payment-method detail and amount-paid total.
  - Dates keep the frozen strict `YYYY-MM-DD` parse at 12:00 UTC, the
    `MMM D, YYYY` display format and the old messages for a missing or
    impossible date. Amounts, quantities and unit prices keep the frozen row
    errors and two-decimal amount rounding.
- **Fields and legacy options:** every old field id and default is preserved.
  The old `lineItems` textarea becomes `F.list` rows with `description`,
  `quantity` and `unitPrice`. `legacyOptions` parses the old
  `description | qty | unit price` text, skips unusable rows and falls back to
  the preset rows when none survive; it also maps the old number, method, date
  and note strings, including malformed values. Original descriptions and
  FAQs are kept, with the receipt's logo answer corrected to say that the
  export has no logo control yet. Each preset has original how-to copy and the
  NORTHSTAR example.
- **HTML safety:** the shared `renderHtml` escapes the client/payer, line-item
  descriptions, notes, reference and meta values. The result is rendered in
  the existing sandboxed HTML block; no user string is interpolated as markup.
- **Normalization fixtures:** all three old slugs have a default-options and a
  non-default fixture in `apps/web/src/flow/fixtures.test.ts`. The invoice
  fixture changes the number, date, two line rows, tax and discount; the quote
  fixture changes validity and the same money fields; the receipt fixture
  switches payer, amount, date and bank transfer. Every fixture normalizes to
  its own implementation, plans with no issues and normalizes twice
  identically.
- **Tests:** 24 new Vitest tests: invoice 7, quote 7, receipt 7 and 3 shared
  document-helper cases. They pin the exact default/discount/tax totals and
  primary text, every row error, the bad-date and blank-party notices, HTML
  escaping, every `legacyOptions` fallback, the action filename/MIME and a
  loadable metadata-free PDF with `%PDF-` magic. The shared helper tests also
  cover old-line parsing, date add/format and reference slugging.
- **E2E:** `e2e/compute.spec.ts` adds four cases. Each document page checks its
  prerendered default answer and preview, changes a field and sees the new
  result, verifies there is no file block before the action, clicks
  `Download PDF` and checks the suggested filename and `%PDF-` bytes. A fourth
  case saves all three pages to the Desk and asserts the files are the text
  summaries (`invoice-generator-result.txt`, `quote-generator-result.txt`,
  `receipt-generator-result.txt`), documenting the current Desk file gap.
- **E2E organisation:** the old `e2e/tools.spec.ts` is replaced by
  `e2e/compute.spec.ts` for compute coverage. Its seven remaining generic
  cases are the non-compute frozen rows (six jobs including the renamed PDF
  word counter, and the voice-recorder workspace); they move unchanged to
  `e2e/legacy-tools.spec.ts` until Phases 5 and 8 give them kind-specific
  suites. No job or workspace coverage was dropped.
- **Final coverage audit:** the generated legacy set has zero
  `proposed_kind = compute` rows. The exact inventory join for the remaining
  60 legacy pages is 50 job/exists, 8 workspace/exists, 1 job/liteutils-only
  (`hash-generate`) and 1 job/exists-renamed (`word-count` / PDF Word
  Counter). The 60 old slugs are:

  ```text
  audio-converter, audio-trimmer, audio-waveform, base64, batch-images,
  batch-rename, color-blindness-simulator, css-pattern-generator, decrypt-file,
  duplicate-files, encrypt-file, exif-remover, exif-viewer, extract-audio,
  favicon-generator, file-compare, file-hash, file-inspector,
  file-type-detector, folder-inspector, gif-frames, hash-generate, hex-viewer,
  image-compare, image-compress, image-convert, image-crop, image-palette,
  image-resize, image-rotate, image-to-base64, image-watermark, images-to-pdf,
  mute-video, normalize-audio, pdf-compare, pdf-compress, pdf-flatten,
  pdf-merge, pdf-organizer, pdf-page-numbers, pdf-redact, pdf-sign, pdf-split,
  pdf-to-images, pdf-watermark, qr-scanner, remove-background,
  screenshot-studio, svg-optimizer, svg-to-png, video-converter, video-resize,
  video-to-gif, video-trim, voice-recorder, word-count, zip-browser,
  zip-create, zip-tool
  ```

- **Frozen files:** `packages/tools-catalog/src/impl/ledger.ts` and the other
  legacy implementations, `scripts/catalog-data/*.mjs`,
  `docs/NORTHSTAR.md`, `apps/web/src/toolUi.ts`, `toolIcons.ts`,
  `scripts/catalog/legacy-names.ts`, `apps/web/src/recipeTransforms.ts`,
  `RecipePage.ts`, `StackPage.ts` and `ToolPageFrame.ts` are untouched. Only
  the three implementation folders, the shared document helpers and tests,
  the generated catalog/registry, the fixture file, the compute/legacy e2e
  suites and this record changed. No dependency was added, removed or
  upgraded.
- **Deferred:** Phase 5 is not started. All 60 remaining legacy rows stay on
  the old executor; they are jobs or workspaces, not compute tools. Save to
  Desk still stores text summaries for document compute tools because the Desk
  only accepts computed file blocks; the PDF download action is the current
  document export. `debounceMs` remains deferred.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm catalog:check
  # pages 144 · implementations 80 · legacy 60

  pnpm --filter @liteutils/tools test
  # Test Files 85 passed (85), Tests 572 passed (572)

  pnpm check
  # typecheck and lint/boundary guards passed
  # toolkit 85, tools 572, flow 31, machines 5, web 115, catalog 17
  # = 825 passed, 0 failed or skipped

  pnpm build
  # 305 JS chunks, 328 HTML pages, largest chunk 171.3 KB gzip
  # entry 16.5 KB gzip, home 75.3 KB; static export audit passed
  # page chunks: invoice 1.56, quote 1.69, receipt 1.07 KB gzip;
  # shared document chunk 3.69 KB gzip (all under the 60 KB page limit)

  pnpm exec playwright test e2e/compute.spec.ts
  # 159 passed

  pnpm e2e
  # 415 passed (5.0m); every suite, including legacy-tools, offline, catalog,
  # recipes, stacks, file tools, workspace and dev galleries
  ```

- **Commits:** one implementation per commit, each after a regenerated
  catalog and a passing `pnpm check`. The e2e organisation, final test cases
  and this record are in the final integration commit; its hash is reported in
  the handoff because a commit cannot embed its own hash.

## Phase 4 sign-off

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `d3898c5`
  (`chore(phase-4.6): verify batch 7d document ports`); Batch 7d and Phase 4.6
  were complete, every Phase 4.1-4.6 record was present, and Phase 5 had not
  started.
- **Scope:** a full-tree audit of the Phase 4 Done-whens in REARCHITECTURE
  §4.1-§4.6 against the generated catalog, the prerendered export, the flow
  fixtures, the renderers/controls/host and the E2E organisation. No Phase 5
  job, worker or workspace work, no new implementation and no dependency change
  was started.
- **Rule applied:** REARCHITECTURE §1.4: `pnpm check` before the commit, plus
  `pnpm build` (with `scripts/audit-build.mjs`) and the full `pnpm e2e` before
  phase sign-off. `TURBO_FORCE=true` was used for `check` and `build` so neither
  came from the Turbo cache. Commands ran under Node `v26.14.0`, pnpm
  `12.26.0`, Vite `8.4.1` and Playwright `1.65.2`.

### Step audit

- **4.1 Block renderers:** `apps/web/src/blocks/` has one renderer per toolkit
  block kind and `ResultBlocks.ts` covers every `Block` kind with an exhaustive
  switch. The dev fixture renders **17 blocks across all 14 kinds**, including
  four chart types with hidden data tables, a sandboxed HTML preview and a file
  preview. `e2e/dev/blocks.spec.ts` passes with no console or page errors and
  checks named controls, Copy feedback, the wrap switch and the JSON
  Tree/Raw toggle. The production export has no `dist/dev` directory, the
  sitemap contains **0** `dev/blocks` or `dev/fields` URLs, and
  `routes.test.ts` proves both routes exist in the router but are absent from
  `PRERENDER_PATHS`.
- **4.2 Field controls:** `/dev/fields` renders all seven `FieldSpec` types in a
  live section and an issue gallery with at least seven `aria-invalid` controls
  and seven alerts. `e2e/dev/fields.spec.ts` drives the page keyboard-only
  through Tab, typing, slider, choice, select, switch, color, date and list
  reorder. The same dev-route exclusion evidence as 4.1 applies.
- **4.3 ComputeHost:** `/tools/compound-interest` is prerendered from the
  defaults: the built HTML contains `Balance after 20 years` **1** time,
  `$144,572.72` **1** time and `data-compute-skeleton` **0** times. The compute
  E2E proves the 1440 px workspace starts at the top, the 390 px first block is
  fully visible, a field change recomputes with **zero requests**, the URL
  carries only safe fields, stale results dim with an inline issue, Save to Desk
  works, and the legacy pipeline counter stays **0**. The full `compute.spec.ts`
  passes **159** cases across every compute implementation.
- **4.4 Flow core:** the unchanged `e2e/recipes.spec.ts` and
  `e2e/stacks.spec.ts` pass (6 + 6 cases). `packages/flow` has 14 planner tests
  covering every §11.3 port pair (text/text, text/files, files/text,
  files/files, unknown and none), open/mismatched formats, adaptation,
  `needs-input`, first-only, not-chainable, each/all, overrides, `too-few`,
  fixes and unknown tools; 4 engine tests; 8 recipe-normalization tests for
  rules 1-7; and 5 share-codec tests for `r2.`, `gz.` and the original plain
  base64 link. `apps/web/src/flow/fixtures.test.ts` has 9 tests: every v1
  starter plans with no issues, text starters match the v1 runner
  byte-for-byte, a transform + output fixture maps to ported presets, every
  transform operation matches the frozen runner with a runner that fails on any
  fallback, all ported slugs normalize with defaults and non-default options,
  v1 `gz.`/plain links decode, a compute step runs through the web
  `StepRunner`, an unknown slug reports `unknown-tool`, normalizing twice is
  identical, and **200 random 1-5 step chains** over the real `TOOL_INDEX` plan
  without throwing.
- **4.5 Transform mappings:** `LEGACY_TRANSFORM_TARGETS` has exactly the eight
  `TRANSFORM_OPERATIONS` keys: `trim` and `collapse-spaces` and
  `remove-blank-lines` → `text-cleaner`; `uppercase` and `lowercase` →
  `case-converter`; `dedupe-lines` → `remove-duplicate-lines`; `sort-lines` →
  `sort-lines`; `replace` → `find-replace`. Every target is a non-legacy
  compute entry. The fixture runs all eight through the real catalog and
  compares `primaryText` with the frozen `applyTransform` runner; its executor
  fails if any fallback or legacy tool is called. The empty-find `replace` case
  is included, so the old no-op behaviour is preserved.
- **4.6 Compute ports:** the generated catalog reports **144 pages, 80
  implementations and 60 legacy**: **84 compute pages** (80 implementations,
  with the shared encryptor/JWT/password/URL presets) and **60 legacy pages**.
  An explicit join of `docs/plan/tool-inventory.csv` by `slug`/`liteutils_slug`
  against `generated/index.json` gives **0 compute-kind legacy rows**. The 60
  remaining legacy pages are exactly the 50 `job/exists`, 8 `workspace/exists`,
  1 `job/liteutils-only` (`hash-generate`) and 1 `job/exists-renamed`
  (`word-count` / PDF Word Counter) rows. All **84 inventory compute
  candidates** map to a non-legacy page. The normalization table has one
  default/non-default entry for each of the **83 ported legacy compute slugs**
  (including `json-format`, `oven-temperature-converter` and
  `salary-converter`); `compound-interest` is the non-legacy reference
  implementation and is covered by the separate web `StepRunner` fixture.
  `e2e/tools.spec.ts` is gone: compute coverage lives in
  `e2e/compute.spec.ts` (159 cases) and the last seven non-compute frozen rows
  live in `e2e/legacy-tools.spec.ts` (6 jobs + the voice-recorder workspace).
  The v1 starter output fixtures still pass byte-for-byte.

### Commands and counts

```sh
pnpm catalog:check
# pages 144 · implementations 80 · legacy 60
# exit 0

pnpm run catalog
# pages 144 · implementations 80 · legacy 60
# exit 0; git status --short was empty, then catalog:check passed again
```

The explicit inventory join was run against the generated index and the CSV:

```text
legacy pages: 60
  job/exists              50
  workspace/exists         8
  job/liteutils-only       1   hash-generate
  job/exists-renamed       1   word-count / PDF Word Counter
  compute/...              0
inventory compute candidates (exists, exists-renamed, liteutils-only): 84
unmapped candidates: 0
```

```sh
TURBO_FORCE=true pnpm check
# exit 0; 0 cached; 14 s wall clock
# typecheck: 14/14 tasks successful in 2.628 s
# lint: 0 errors, 266 warnings; XState/Effect guard passed;
#       toolkit boundary guard passed (9 toolkit files, 80 meta files)
# test: 18/18 tasks successful in 5.432 s
#       toolkit 85 (4 files) + tools 572 (85 files) + flow 31 (4 files)
#       + machines 5 (3 files) + web 115 (20 files) = 808
# catalog: 17 (1 file)
# total: 825 passed, 0 failed or skipped
```

The web run includes `ResultBlocks.test.ts` (3), `controls.test.ts` (10),
`ComputeHost.test.ts` (7), `computeUrl.test.ts` (6), `routes.test.ts` (1) and
`fixtures.test.ts` (9). The 266 warnings are non-failing rule hits (mostly test
type assertions and frozen legacy code); there are no lint errors.

```sh
TURBO_FORCE=true pnpm build
# exit 0; 0 cached; Turbo 3.835 s (4 s wall clock)
# [liteutils] wrote 3 static files for 167 prerender paths
#             (144 tools, 14 categories)
# [liteutils] finalized 161 nested route(s) as index.html
# [liteutils] audited 305 JS chunks and 328 HTML pages for local-only resources
# [liteutils] largest chunk assets/es-2R1mB6im.js at 171.3 KB gzip
# [liteutils] entry assets/index-BynyVWmo.js at 16.5 KB gzip (budget 20 KB)
# [liteutils] home index.html at 75.3 KB (budget 120 KB)
# [liteutils] static export audit passed

pnpm audit:build
# audited 305 JS chunks and 328 HTML pages; static export audit passed; exit 0
```

The prerender and dev-route spot checks printed:

```text
sitemap URLs: 167
dev/blocks or dev/fields in sitemap: 0
apps/web/dist/dev: absent
Result block gallery / Field gallery strings in dist JS or HTML: 0 files
Balance after 20 years in dist/tools/compound-interest/index.html: 1
$144,572.72 in dist/tools/compound-interest/index.html: 1
data-compute-skeleton in dist/tools/compound-interest/index.html: 0
```

```sh
pnpm e2e
# 415 passed (6.2m); 0 failed or skipped; 373 s wall clock
# compute 159, catalog 149, file-tools 54, workspace 7, legacy-tools 7,
# stacks/recipes/shell/desk 6 each, pwa/favorites 3 each, live/home 2 each,
# offline/fields/blocks/dev-blocks/dev-fields 1 each
# both Playwright projects ran: chromium (413) and dev (2)
```

### Bundle and budget metrics

| Measurement                  | Value                                                                      |
| ---------------------------- | -------------------------------------------------------------------------- |
| Implementation/page chunks   | 80, **0.41-2.61 KB gzip**, 0 over the 60 KB limit                          |
| Largest implementation chunk | `sql-formatter` 2.61 KB gzip                                               |
| Batch 7d documents           | invoice 1.53, quote 1.65, receipt 1.05 KB gzip                             |
| Shared document helper       | 3.69 KB gzip                                                               |
| Batch 7c crypto/QR           | crypto 10.30, jwt-decoder 2.21, qr 1.84, totp 1.30, encryptor 0.87 KB gzip |
| Generated registry chunk     | 53.70 KB gzip (shared, 6.3 KB under 60 KB)                                 |
| Entry chunk                  | 16.5 KB gzip (budget 20 KB, 3.5 KB headroom)                               |
| Home HTML                    | 75.3 KB (budget 120 KB)                                                    |
| Largest JS chunk             | existing `es` vendor chunk 171.3 KB gzip                                   |

The flow core is lazy: `Recipe` is a 10.09 KB gzip chunk and `StackPage` is
7.69 KB gzip; no flow engine was added to the eager entry. The PDF action's
`pdf-lib` vendor chunk (130.5 KB gzip) remains an async download-only chunk, as
recorded in Batch 7b.

### Known gaps and deferred items

- **UI_SPEC §6 first-control clause:** a manual Playwright probe of the built
  preview focused the H1 and pressed Tab: Favorite, Copy link, Related and then
  Reset inputs; the workspace's first control is the fourth Tab, not within
  three. Phase 3.2 already recorded this
  as a deliberate shell-header consequence and deferred it; Phase 4's host
  rewrite did not change the header. It is not a new Phase 4 regression, but it
  is the one §6 clause that does not pass on a compute page.
- **UI_SPEC §6 axe/Lighthouse clause:** Lighthouse is not a repo dependency and
  the Phase 0 accessibility baseline (1.00) was not rerun after the host
  replacement. The committed Lighthouse reports still predate the shell; this
  remains the same recorded baseline gap as Phase 3.
- **Per-tool HTML raw budget:** REARCHITECTURE §7 lists a 60 KB raw
  `index.html` limit, but `scripts/audit-build.mjs` enforces only the entry,
  home and local-resource checks. The current export has 12 pages over 60 KB
  raw: `unit-converter` 126.0, `compound-interest` 83.3, `quote-generator`
  81.7, `invoice-generator` 80.3, `loan-calculator` 76.2,
  `markdown-to-html` 65.9, `typography-converter` 64.2, `unit-price` 63.6,
  `qr-generator` 62.7, `palette-generator` 62.0, `csv-cleaner` 60.5 and the
  frozen legacy `pdf-page-numbers` 61.3 KB. They are 9.0-13.2 KB gzip, and no
  Phase 4 Done-when depends on the raw per-tool limit. Defer the enforcement
  and any markup reduction to the §8.3 budget pass rather than changing the
  Phase 4 host during sign-off.
- **Document Desk gap:** Save to Desk stores the text summary for the document
  compute tools; the PDF is produced by the explicit Download PDF action. The
  Desk only accepts computed file blocks, so a document file is not stored.
  This is the Batch 7d known gap, unchanged.
- **`debounceMs`:** still deferred after the Batch 7b PBKDF2 measurement
  (84.9-94.0 ms per 100,000-round derivation). No current tool needs it.
- **Registry growth:** the generated registry chunk is 53.70 KB gzip. It is a
  shared chunk, not an implementation chunk, and remains under 60 KB, but later
  implementation batches should watch its 6.3 KB headroom.
- **Phase 5 is not started:** all 60 remaining legacy pages are job or
  workspace tools. `hash-generate` is `job/liteutils-only` and `word-count` is
  `job/exists-renamed`; the rest are `job/exists` or `workspace/exists`.

### Outcome

- **Phase 4 sign-off passed with the two documented UI_SPEC §6 gaps above.**
  The 4.1, 4.2, 4.4, 4.5 and 4.6 Done-whens hold in full. The 4.3 compute
  Done-when holds for every automatable check; the first-control and
  axe/Lighthouse clauses are the pre-existing Phase 3.2 gaps, not new
  regressions. No source, test or config file needed a change for this
  sign-off, and no check was weakened.
- **The tree was clean before and after the runs.** Only this record changes in
  the sign-off commit. No Phase 5 work, no workspace port and no new dependency
  was started.
- **Commit:** `docs(plan): record Phase 4 sign-off`. This record cannot embed
  its own hash; the final hash is reported in the handoff because a commit
  cannot embed its own hash.

## Phase 5.1: Worker job host and pooled executor

- **Date:** 2026-12-06. **Starting point:** HEAD `f53ab90`
  (`docs(plan): record Phase 4 sign-off`). This batch is the generic job
  transport only: it adds no job ports, no JobHost UI and no dependency. The
  frozen legacy route stays in place, so the remaining job/workspace pages
  still open through `LegacyHost`.
- **Scope:** a `JobWorkerHost` service, a pooled worker layer built on
  `workerSlotMachine`, worker and main-thread runners for catalog jobs, and
  executor routing in `WebLive`. The only legacy page moved onto the new
  transport is `pdf-merge`, used as the long-task proof; Phase 5.4 replaces
  that bridge with a ported job.
- **Pool shape:** `poolSizeFor` implements
  `max(1, min(4, hardwareConcurrency - 1))`, with `undefined` treated as one
  core. With two or more slots, slot 0 is reserved for foreground/tool-page
  runs and slots 1..N-1 serve the background/stack lane. With one slot both
  lanes share it, and the scheduler drains waiters by lane rank before arrival
  order, so a page run goes before the next background item. `JobPool.run`
  takes an optional lane (default `foreground`) and exposes `activeCount`.
- **Slot lifecycle:** each slot is one `workerSlotMachine` actor. It starts
  cold, runs one job at a time, keeps the physical worker open in `ready`,
  evicts it after the configurable 60 s idle TTL, and returns to `cold` after
  cancel. A crash moves only that slot to `crashed`; `RETRY` clears it and the
  next run opens a fresh worker. A successful or failed job leaves the slot
  reusable with the same worker. Cancellation asks the worker to abort and
  then terminates it; a legacy run has no cooperative signal, so termination
  is the guarantee.
- **Worker transport:** `SlotHost` lazily constructs
  `new Worker(new URL("./jobHost.worker.ts", import.meta.url))` with
  `{ type: "module" }` per slot and caches it. `vite.config.ts` sets
  `worker.format: "es"`. Messages carry `jobId` plus `type: "job" | "legacy"`;
  catalog requests are exactly `{ implId, files, values, presetSlug }` with
  the correlation id. The worker answers with `progress`, one final `result`,
  or a typed failure. Crash, message-decode failure and termination fail the
  channel with `WorkerCrashedError`; cancellation uses `CancelledError`.
- **Catalog implementation loading:** the worker calls
  `loadRegistered` from the new `@liteutils/tools-catalog/registry` subpath,
  which resolves against the static generated `TOOL_REGISTRY`. The worker then
  validates the definition, merges preset defaults and locked values, decodes
  raw field values, runs the job with an `AbortSignal` and streams its
  progress and `Result`. The same merge/decode helpers are shared with the
  main-thread route.
- **Main-thread route:** `runJobOnMain` emits the same progress/result events
  for `runsIn: "main"` jobs. It uses the stream scope's `AbortSignal`, so
  stopping the stream early aborts the job, and it validates the returned
  `Result` before emitting it.
- **Pipeline result:** `ToolOutputsEvent` gains an optional `result` for the
  legacy/streaming boundary; the tool pipeline's `OUTPUTS` event now requires
  `result: unknown | null`, stores it in context, and keeps
  `resultText = event.text`. Catalog job outputs set
  `text = toText(result)`, so History and the existing result UI keep their
  current text path.
- **Legacy bridge:** `pdf-merge` is the only entry in the temporary
  `LEGACY_WORKER_SAFE` set. The worker runs the frozen legacy module,
  rehydrates its artifact files with `artifactOf`, and returns the old
  files/text pair; the page receives the same `OUTPUTS` events. Every other
  legacy tool still runs on the main thread. The legacy main route synthesizes
  a minimal `Result` so the pipeline contract is uniform.
- **Tests:**
  - `packages/machines/test/workerSlot.test.ts` now has six cases: progress
    plus success, channel reuse for a second job, a failed job returning the
    slot to `ready`, cancel aborting and terminating, a crash restricted to
    one slot followed by `RETRY`, and 60 s idle eviction followed by a lazy
    restart.
  - `apps/web/src/workers/JobPool.test.ts` has four cases: size clamps,
    foreground slot 0 versus background slot 1, single-slot foreground
    priority, and crash isolation across a three-slot pool (the healthy slot
    finishes, the crashed slot restarts on the next run).
  - `apps/web/src/workers/jobRunner.test.ts` has three cases: preset
    merge/decode with progress and result, a thrown job error becoming a
    typed failure, and early stream stop aborting the job signal.
  - The existing machine pipeline test and the executor actor test were
    updated for the new `result` field.
- **E2E proof:** `e2e/jobs.spec.ts` stages two sample PDFs on
  `/tools/pdf-merge`, starts a `PerformanceObserver` for `longtask`, runs the
  merge and asserts the observed main-thread long-task total is under 200 ms.
  It also asserts `globalThis.__liteutilsJobWorkerStarts > 0`, proving the
  merge used a pooled worker rather than the main thread. The test passed.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm check
  # typecheck, lint and both boundary guards passed
  # toolkit 85, flow 31, machines 10, tools 572, web 122, catalog 17
  # = 837 passed, 0 failed or skipped

  pnpm build
  # 496 JS chunks and 328 HTML pages audited; static export audit passed
  # entry 19.5 KB gzip (budget 20 KB), home 75.5 KB, largest 171.8 KB gzip
  # jobHost.worker is a 374.07 kB raw ES worker chunk

  pnpm e2e --grep "pdf merge runs in a pooled worker"
  # 1 passed (1.2s test, 14.2s including the build/preview startup)

  pnpm e2e
  # 416 passed (8.3m), including legacy-tools, offline, recipes, stacks,
  # file tools, workspace, shell and the dev galleries
  ```

- **Budget note:** the eager entry grew from 16.5 KB to 19.5 KB gzip because
  the host, pool and slot machine are imported by `WebLive`. It still passes
  the 20 KB audit, leaving 0.5 KB. If Phase 5.2+ adds eagerly loaded job code,
  split `JobPool`/`jobWorkerHostLayer` behind a lazy layer before adding more.
- **Deferred to later phases:** no catalog job implementation is ported yet;
  the `runsIn: "worker"` path is exercised through the legacy PDF bridge.
  Phase 5.2 supplies the JobHost UI, 5.3 routes flow steps through the pool,
  and 5.4 removes `LEGACY_WORKER_SAFE` when `pdf-merge` becomes a job port.
- **Commit:** `feat(workers/web/machines)`. The tree was clean before the
  change; this record and the implementation are committed together.

## Phase 5.2: Job host and dev fixture

- **Date:** 2026-12-06. **Starting point:** HEAD `51a6a4a`
  (`feat(workers/web/machines): add pooled job worker host`). No catalog job
  is ported yet, so this batch builds the real host for future `kind: "job"`
  entries and exercises every state through a dev-only `/dev/job` fixture.
  `LegacyHost` and the temporary `pdf-merge` worker bridge are unchanged.
- **Host loading:** `apps/web/src/hosts/JobHost.ts` builds one component from
  a loaded `JobDefinition`; `JobHostLoader.ts` keeps one `Component.lazy` per
  slug and loads the definition and host chunk together. `ToolPage` branches
  on `kind === "job" && impl !== "legacy"` before its own header and status
  line, so the host owns the header primary action and the one status line.
  Legacy entries still render `LegacyHost`. `App.preloadRoute` and
  `entry-client.ts` warm the job host for a job route.
- **Empty:** the workspace is one dropzone card. Its heading and accepted
  types are generated from `accepts` (`Drop PDFs to merge`), **Choose files**
  is a `FileDrop` trigger, **Try a sample** appears when `sample` is set,
  paste uses the same message, and matching Desk entries can be staged from
  the card.
- **Shell drops:** `jobEvents.ts` adds a validated `CustomEvent` bridge. On a
  job route `App` forwards the actual `File[]` to the mounted host instead of
  staging them into its route model, so the host owns remove, reorder and
  start over and can inspect the files directly. Other routes keep the old
  staging path and the shell toast.
- **Staged:** file cards show a preview (image, PDF iframe or icon), name,
  size, up to three `inspect` facts and **Remove**. `SortableList` reorders
  them when `accepts.multiple`; **Add more** is hidden at the single-file or
  maximum-file limit. The options panel is a 288 px right column at
  ≥ 1024 px and a bottom sheet behind a sticky bar below it; the primary
  action is in the header and again at the end of the panel. Preset-locked
  fields are omitted and raw defaults merge preset defaults with locks.
- **Running, done and failed:** the progress card shows stage, percentage and
  **Cancel**, and the status line mirrors it. Completed runs render
  `ResultBlocks` with host-owned object URLs, **Download all (ZIP)** when
  there is more than one file, **Save to Desk** and **Start over** (which
  keeps the options). The ZIP uses fflate's streaming `Zip`/`ZipDeflate`,
  unique entry names and a name derived from the first output. Failed runs
  keep the files and show the reason plus **Retry**; cancelled runs keep the
  files and offer **Run again**.
- **Live jobs:** when `meta.live` is set and the input is at most 25 MB, a
  valid field change schedules a re-run after 300 ms. Changing a field during
  a run cancels it first and runs again once the pipeline settles. The dev
  fixture is live so the debounce, cancellation and output refresh are
  exercised.
- **Inspection:** `commands/JobFiles.ts` resolves staged ids through
  `FileWorkspace`, calls `definition.inspect` on the main thread and mints
  image/PDF preview URLs. Removed cards, replaced inspections, start over and
  old results release their URLs. The fixture uses real pdf-lib merges,
  page-count facts, a slow mode, a one-shot failure and two output files.
- **Tests:**
  - `apps/web/src/hosts/jobHostModel.test.ts` has 15 cases for accept copy,
    file matching, byte/page summaries, run labels, the live cap, output
    counts and ZIP naming.
  - `e2e/dev/job.spec.ts` has six tests: empty → sample → run → ZIP (checked
    by `PK` magic bytes) → Save to Desk → Start over; drop → inspect →
    reorder → remove; live re-run after a field change; cancel; failure with
    Retry; and the 390×844 choose-files and bottom-sheet layout.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm check
  # typecheck, lint and both boundary guards passed
  # toolkit 85, flow 31, machines 10, tools 572, web 137, catalog 17
  # = 852 passed, 0 failed or skipped

  pnpm build
  # 500 JS chunks and 328 HTML pages audited; static export audit passed
  # entry 18.8 KB gzip (budget 20 KB), home 75.6 KB, largest 171.8 KB gzip

  pnpm e2e --project=dev e2e/dev/job.spec.ts
  # 6 passed

  pnpm e2e
  # 422 passed (including the six dev job tests)
  ```

- **Budget note:** lazily loading `JobHost.ts` and the definition kept the
  eager entry at 18.8 KB gzip, so the Phase 5.1 suggestion to split `JobPool`
  behind a lazy layer was not needed in this batch. The production bundle has
  no fixture implementation and `/dev/job` returns 404.
- **Deferred:** the many-files-on-a-one-file-job stack and the header's
  "Run on each file separately" action belong to the stack queue (Phase 6).
  No job implementation has been ported yet, so 5.4 replaces the dev fixture
  with real job pages.
- **Commit:** `feat(web/hosts)`. The tree was clean before the change; this
  record and the implementation are committed together.

## Phase 5.3: Job step runner and the one-step job flow

- **Date:** 2026-12-06. **Starting point:** HEAD `6b0f476`
  (`feat(tools): port image resizer job`). The tree was clean and Phase 5.2
  was signed off. `image-resize` is the first real job port, committed on its
  own before this flow wiring so the catalog and the engine can be verified
  separately.
- **First job port (`6b0f476`):**
  - `packages/tools/src/image-resize` replaces the frozen Snapshot Resize
    page. The preset keeps the old slug, accepts every legacy image extension
    (including SVG), produces image files with `arity: "many"` and exposes the
    same `mode`, `width`, `height`, `percent` and `lockAspect` fields.
  - `legacyOptions` converts the frozen string options, including
    `"true"`/`"false"` aspect locks and invalid numbers. The catalog generator
    now reports 144 pages, 81 implementations and 59 legacy entries.
  - The implementation resizes every staged file (the old tool only read the
    first), appends `-<width>x<height>` to the stem, preserves the source
    format (PNG, JPEG, WebP or AVIF fallback) and reports progress per file.
  - It runs on the main thread because SVG is decoded through an `<img>`
    element; Chromium workers cannot decode SVG through `createImageBitmap`.
    The canvas guard (`12,000 px` per side and `48,000,000` pixels) and the
    old error copy are kept.
  - `e2e/file-tools.spec.ts` skips new-host file entries, and the Desk staging
    test moved to the still-legacy `image-compress` page so the legacy bridge
    stays covered while the first job page changes hosts.
- **Flow engine:**
  - `runFlow` is now a live, scoped event stream instead of an event array
    collected after the run. A forked producer feeds an unbounded queue, and
    closing the consumer interrupts the producer. That makes `StepStarted`,
    `StepProgress`, `StepDone`, `StepFailed` and `FlowDone` arrive while a job
    runs, and cancelling the consumer cancels the main-thread job signal or
    releases/cancels the worker slot.
  - `text-to-file` names the generated file after the text item's stem with
    the format's extension; `file-to-text` turns text-like files into a text
    item whose path ends in `.txt`.
  - A failure still ends only that item's lineage; `stop` settles with the
    survivors and `skip-failed` continues. The delayed-collection comment is
    gone because the stream is now push-based.
- **Web StepRunner:**
  - `makeStepRunner(executor, jobs)` now routes by kind: compute on the main
    thread, job definitions through `JobPool` (`runsIn: "worker"`) or
    `runJobOnMain` (`runsIn: "main"`), and legacy steps through
    `ToolExecutor` unchanged.
  - Job values are the raw recipe values; the existing decoder merges preset
    defaults and locked values on either route. Progress is forwarded to the
    flow's `ctx.progress`, failures become `StepFailure`, and the returned
    `Result` becomes items through the same `itemsFromResult` rule as compute:
    file blocks become file items, `primaryText` becomes one text item, and
    the naming hint keeps a text input's path or derives `<stem>.<format>`.
  - `JobStepOptions` injects the optional pool, definition loader and job id
    generator. `RecipeRun` and `StackRun` resolve `JobPool` with
    `Effect.serviceOption`, so the browser gets the real pool while SSR keeps
    the same command layers without workers.
  - The one-step `makeJobStepRunner` powers a job page. `WebLive` no longer
    calls `loadJobDefinition`/`runJobOnMain`/`pool.run` directly for catalog
    jobs: `runCatalogJob` builds a one-step `Plan`, runs it through `runFlow`
    with the job runner, and maps flow events back to the pipeline's
    `PROGRESS`/`OUTPUTS` events. Legacy job pages still use `LegacyHost` and
    the frozen executor.
- **Tests:**
  - `packages/flow/src/engine.test.ts` adds a split → each → merge case with a
    fake runner: one seed item becomes two files, each branch appends its own
    result, and the `all` merge sees both items. Two adapter cases assert that
    text becomes a named `File` before a step and a text-like file becomes a
    decoded text item.
  - `apps/web/src/flow/stepRunner.test.ts` (6 tests) covers a worker job
    routed through a fake pool with its request/lane/progress/result-items, a
    main-thread job with decoded values, text naming, failure mapping, a
    missing worker pool and the legacy fallback.
  - `e2e/jobs.spec.ts` adds the real `image-resize` page: sample → run →
    resized result. The Publish-ready screenshot starter is now a ported job
    (`image-resize`) followed by two legacy jobs, so it proves the mixed run
    end to end: `e2e/recipes.spec.ts` asserts both step names in the run log
    and `e2e/stacks.spec.ts` asserts both in the stack's recipe list.
  - `e2e/catalog.spec.ts` accepts a ported job page (the JobHost empty state
    and picker) alongside compute pages when it walks the catalog, so the
    newly ported page is not expected to show the frozen workbench.
- **Verification:** `pnpm check` passed: 18 Turbo tasks, with tools 578,
  toolkit 85, machines 10, flow 34 and web 143 unit tests plus 17 catalog
  generator tests. Full `pnpm e2e` passed 422/422 on the Chromium and dev
  projects (7.0m), including the new resizer page, the mixed
  recipe/stack starter, the catalog walk over all 144 pages and the dev job
  gallery (cancel, failure/retry, live re-run).
- **Deferred:** workspace `batch` steps and background-lane scheduling belong
  to Phase 6; image-resize stays on the main thread until a worker-safe SVG
  decoder exists. Phase 5.4 ports the remaining job implementations.
- **Commit:** `feat(flow/web): route job steps through the flow runner`. This
  record and the implementation are committed together.

## Phase 5.4: PDF job batch (batch 1)

- **Date:** 2026-12-06. **Starting point:** HEAD `677f54d`
  (`feat(flow/web): route job steps through the flow runner`). The tree was
  clean and Phase 5.3 was signed off. This batch ports the seven legacy PDF
  jobs named by the phase plan, one implementation per commit, before the
  remaining image, media and archive job batches.
- **Ports (old slug → implementation, commit):**

  | Preset slug        | Name             | Commit    |
  | ------------------ | ---------------- | --------- |
  | `pdf-merge`        | Merge PDF        | `2803dd5` |
  | `pdf-split`        | Split PDF        | `fd3e340` |
  | `pdf-compress`     | Compress PDF     | `ae34263` |
  | `pdf-flatten`      | Flatten PDF Form | `140c715` |
  | `pdf-page-numbers` | Add Page Numbers | `b8ddb6c` |
  | `pdf-watermark`    | Add Watermark    | `ce8c6c4` |
  | `images-to-pdf`    | Images to PDF    | `42b8a35` |

- **Shared helpers:** `packages/tools/src/_shared/pdf.ts` carries the copied
  pdf-lib load/save, document-info clearing, output naming, range parsing,
  page labels/slugs, hex colour parsing, byte formatting, page inspection and
  the `PdfInputError`/`catchPdfInput` notice path. Expected bad input (missing
  or empty files, non-PDFs, protected/corrupt PDFs, bad ranges, start pages
  outside the document, empty watermark text, unreadable images) returns a
  `notice` block and never throws out of a job. `_shared/pdfFixtures.ts`
  builds PDFs, forms, PNG/JPEG files and a `JobContext` in Node for the tests.
- **Legacy bridge removal:** the Phase 5.1 temporary bridge is gone, not just
  its `LEGACY_WORKER_SAFE` flag. `WebLive` no longer has a legacy worker run
  path, `jobHost.worker.ts` accepts only catalog jobs, and the services
  package dropped `LegacyWorkerRequest`; `WorkerJobRequest` is now an alias
  for the catalog `JobWorkerRequest`. Tests that used `pdf-merge` as a legacy
  page moved to the still-legacy `pdf-redact`, and the home drop test now
  checks the real JobHost file card.
- **Option fidelity:** every old option id, default, range and fallback is
  preserved. Split keeps `ranges`, `each`, `chunks`, the `1-2, 3` range
  default, chunk size `2` (1–500) and the 200-file cap. Compress keeps the
  balanced/smallest document-info rule and `compressed.pdf`. Flatten keeps
  `updateAppearances` and `removeMetadata` with boolean string conversion.
  Page numbers keep the `{page}`/`{pages}` grammar, six positions, start
  page/number, font size 6–36, margin 0–120, `#211D17` and
  `numbered.pdf`. Watermark keeps `DRAFT`, angle ±90, opacity 1–100, size
  8–300, `#B23A2E` and the frozen fitting loop. Images to PDF keeps
  A4/Letter/fit, auto/portrait/landscape, contain/cover, margin 0–120,
  `#FFFFFF` and `images.pdf`, including the multi-file naming suffix and the
  12,000 px / 40,000,000 px render guard.
- **Worker routing:** merge, split, compress, flatten, page numbers and
  watermark are pure pdf-lib jobs and run in the pooled worker. Images to PDF
  runs on the main thread because SVG and some older containers decode through
  `<img>` plus a 2D canvas; PNG/JPEG still embed directly, so the common case
  never rasterizes.
- **Tests:** each implementation folder adds a Vitest suite (5–6 tests) with
  known-value outputs, edge cases and bad-input notices using pdf-lib-generated
  Node files. `fixtures.test.ts` gained a default and non-default
  normalization fixture for every old slug. `e2e/jobs.spec.ts` now runs all
  seven pages through sample → action → result block → download, checks
  `%PDF-`, asserts a pooled worker start for the six worker jobs, keeps the
  merge long-task budget under 200 ms, and covers Images to PDF on the main
  thread. `pnpm check` passes: toolkit 85, flow 34, machines 10, tools 618 and
  web 143 tests, plus 17 catalog generator tests (907 total).
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 88 · legacy 52

  pnpm check
  # 18/18 Turbo tasks successful
  # toolkit 85, flow 34, machines 10, tools 618, web 143, catalog 17
  # = 907 passed, 0 failed or skipped

  pnpm build
  # 525 JS chunks and 328 HTML pages audited; static export audit passed
  # entry 17.3 KB gzip (budget 20 KB), home 75.7 KB, largest 171.8 KB gzip

  pnpm e2e --project=chromium e2e/jobs.spec.ts
  # 8 passed (the resizer and all seven PDF jobs)

  pnpm e2e
  # 421 passed (6.9m), Chromium and dev projects
  ```

- **Bundle note:** the seven implementation chunks are 0.80–2.37 KB gzip
  (`pdf-compress` 0.80, `pdf-merge` 0.88, `pdf-split` 1.14, `pdf-flatten`
  1.26, `pdf-page-numbers` 1.28, `pdf-watermark` 1.29, `images-to-pdf` 2.37).
  The shared `pdf` vendor chunk is 133.62 KB gzip and is excluded from the
  per-implementation budget. The frozen
  `packages/tools-catalog/src/impl/pdf.ts` and
  `scripts/catalog-data/paperwork.mjs` were not edited; only the generated
  catalog index/registry changed.
- **Deferred:** this batch completes seven of the phase's job tools. The
  remaining legacy job tools (for example `pdf-redact`, `pdf-to-images`,
  `image-convert`, media and archive jobs) stay in `e2e/file-tools.spec.ts`
  until their own Phase 5.4 batches, so the phase-level zero-legacy-jobs
  target is not claimed yet. File-tools still generates 45 legacy file-tool
  sample tests.
- **Commit:** the seven implementation commits above, then this record.

## Phase 5.4: Image job batch (batch 2)

- **Date:** 2026-12-06. **Starting point:** HEAD `fe1f561`
  (`docs(plan): record phase 5.4 PDF job batch`). The tree was clean. This
  batch ports the ten legacy image jobs named by the phase plan, one
  implementation per commit, and leaves the remaining media, archive and
  document jobs for later batches.
- **Shared foundation:** `0693711` adds `packages/tools/src/_shared/image.ts`,
  `_shared/zip.ts` and 11 Vitest cases. The image helper carries the copied
  canvas decode/encode loop, format and extension mapping, hex parsing,
  luminance ink choice, flood-fill distance, `ImageInputError`/`catchImageInput`
  notice path, `Size` inspection, rounding, drawing and ICO helpers. The ZIP
  helper is a dependency-free writer built on the platform
  `CompressionStream("deflate-raw")` with the frozen
  `sanitizeFileName`/`ensureZipName`/`uniqueZipPath` rules.
- **Ports (old slug → implementation, commit):**

  | Preset slug         | Name                    | Commit    |
  | ------------------- | ----------------------- | --------- |
  | `image-convert`     | Image Converter         | `9ec12ba` |
  | `image-compress`    | Image Compressor        | `7d30f5d` |
  | `image-rotate`      | Image Rotator           | `0fdc17d` |
  | `image-watermark`   | Image Watermark         | `b3047e2` |
  | `batch-images`      | Batch Image Processor   | `12fc586` |
  | `image-compare`     | Image Compare           | `eddfad9` |
  | `image-palette`     | Palette from Image      | `f586783` |
  | `remove-background` | Remove Solid Background | `fd9fb8f` |
  | `favicon-generator` | Favicon Generator       | `4d9bf2a` |
  | `image-to-base64`   | Image to Base64         | `0a944d4` |

- **Proposed conflict resolutions:** `image-rotate` stays a standalone job,
  not a mode of the future `photo-editor`; `image-to-base64` stays a separate
  job from the compute `base64` tool because it requires an image file and
  emits a data URI; `batch-images` produces an accurate ZIP with per-file
  dimensions and before/after byte counts rather than the old summary copy.
- **Option fidelity:** every old option id, default and range survives.
  Convert keeps WebP/JPEG/PNG/AVIF at quality 90 (1–100); compress keeps
  WebP/JPEG/PNG at quality 75 (10–100); rotate keeps `angle` ±360 and both
  booleans; watermark keeps `© Liteutils`, opacity 40 (5–100), bottom-right
  and text size 5 (2–15); batch keeps `batch-images.zip`, WebP, 1600 px
  (16–10,000) and quality 80 (1–100); compare keeps side-by-side, gap 16
  (0–64) and one-image self-comparison; palette keeps 6 colors (2–6);
  background keeps tolerance 24 (0–100); favicon keeps `L`, `#E4572E` and
  rounded. Each job's `legacyOptions` parses the old string form, clamps the
  range, normalizes formats/colors and falls back on bad values.
- **Thread routing:** every canvas, font and flood-fill job runs on the main
  thread. `image-to-base64` only reads bytes and runs in the pooled worker,
  proven by a worker-start assertion. Expected bad input returns a `notice`
  block through `catchImageInput`; aborts still cancel as `AbortError`.
- **Desk fix:** `e3282c5` adds the missing `Mounted` subscription to
  `JobHost`. Job pages now load Desk entries, inspect initially staged files
  and record history like the compute host; the updated
  `e2e/workspace.spec.ts` stages a Desk SVG into `image-compress` and saves the
  result back. `acbf019` widens the home-drop privacy check to ignore local
  `blob:`/`chrome-extension:` viewer requests introduced by the job preview.
- **Tests:** each implementation folder adds a Vitest suite (3–6 tests) with
  known-value helpers, edge cases and legacy-option normalization.
  `fixtures.test.ts` gained a default and non-default fixture for all ten old
  slugs. `e2e/jobs.spec.ts` gained eleven browser cases: sample → action →
  first result block → download for every job, the letter-only favicon
  fallback, PNG/ICO/ZIP content checks, batch ZIP entry names, the
  side-by-side dimensions, the CSS palette output, a transparent PNG and a
  worker start for `image-to-base64`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 98 · legacy 42

  pnpm check
  # 18/18 Turbo tasks successful
  # toolkit 85, tools 675, flow 34, machines 10, web 143, catalog 17
  # = 964 passed, 0 failed or skipped (+57 over batch 1)

  pnpm build
  # 581 JS chunks and 328 HTML pages audited; static export audit passed
  # entry 17.3 KB gzip (budget 20 KB), home 75.7 KB, largest 171.8 KB gzip

  pnpm e2e
  # 422 passed (7.3m), Chromium and dev projects
  ```

- **Bundle note:** the ten implementation chunks are 0.69–1.76 KB gzip
  (`image-to-base64` 0.69, `image-convert` 0.76, `image-compress` 0.90,
  `image-rotate` 1.11, `favicon-generator` 1.22, `image-palette` 1.23,
  `remove-background` 1.27, `image-watermark` 1.41, `image-compare` 1.65,
  `batch-images` 1.76). The shared `image` helper is 7.73 KB gzip and the
  shared `zip` helper is 1.19 KB gzip; both are split out of the per-job
  chunks. The frozen `packages/tools-catalog/src/impl/image.ts`,
  `impl/desk.ts` and every `scripts/catalog-data/*` file were not edited; a
  `git diff` over the frozen impl and catalog-data folders is empty, and only
  the generated catalog index and registry changed.
- **Deferred:** this batch completes ten of the phase's image jobs, leaving
  42 legacy implementations (media, archive, remaining files and document
  jobs) for later batches. The phase-level zero-legacy-jobs target is not
  claimed yet.
- **Commit:** the shared helper commit, ten port commits and two verification
  fixes above, then this record.

## Phase 5.4: Desk file and archive job batch (batch 3)

- **Date:** 2026-12-06. **Starting point:** HEAD `65ce515`
  (`docs(plan): record phase 5.4 image job batch`), clean tree. This batch ports
  nine Desk implementations covering ten legacy rows: the three archive jobs,
  batch rename, duplicate finder, compare, checksum, hex viewer and the shared
  inspector behind both File Peek and Type Sniff. `folder-inspector` is
  deliberately left in the legacy drawer: its folder path picker needs the
  blocked folder-input path, so it moves to a later batch with the remaining
  file jobs. No media work was done.
- **Shared foundation:** `2825f9a` adds `_shared/input.ts`,
  `_shared/files.ts`, extends `_shared/zip.ts` and `_shared/fileFixtures.ts`,
  and adds eight Vitest cases. The file helper carries Web Crypto hashing, head
  and whole-file reads, relative paths, hex formatting, signature/MIME
  detection and the expected-MIME table. The ZIP helper now reads the central
  directory and decompresses selected entries, validates advertised sizes
  before expansion (defaults: 4,096 entries, 128 MiB per entry, 256 MiB in
  total), sanitizes entry paths and writes with a real level. A ZIP-bomb test
  builds a small archive advertising an oversized entry and proves the reader
  refuses it before allocating. `fflate@^0.8.3` is added to
  `packages/tools/package.json` and the lockfile so `level` is honoured and
  the shared writer/reader stay dependency-light; the batch-2 image ZIP helper
  keeps its deterministic `zipBytes` path unchanged.
- **Ports (old slug → preset, commit):** one implementation per commit.

  | Old slug             | New preset            | Commit    |
  | -------------------- | --------------------- | --------- |
  | `zip-create`         | ZIP Creator           | `8f8a57d` |
  | `zip-tool`           | ZIP Extractor         | `9a6e752` |
  | `zip-browser`        | Archive Browser       | `d9d0485` |
  | `batch-rename`       | Batch Rename          | `24e3ae0` |
  | `duplicate-files`    | Duplicate File Finder | `dc83558` |
  | `file-compare`       | File Compare          | `a5c7245` |
  | `file-hash`          | File Hash             | `2e2ad7f` |
  | `hex-viewer`         | Hex Viewer            | `5320a17` |
  | `file-inspector`     | File Inspector        | `1ab2170` |
  | `file-type-detector` | File Type Detector    | `1ab2170` |

  `file-inspector` and `file-type-detector` share one implementation with a
  locked `mode` field (`inspect` / `types`); the type detector accepts several
  files, while the single-file preset ignores extras with a notice.

- **Option fidelity:** every old id, default and range survives through
  `legacyOptions`. `zip-create` keeps `archiveName` and `level` 0–9 (default
  6); `zip-tool` keeps the `entries` grammar (bare paths, `[x]`/`[ ]`
  checkboxes, `+`/`-`, `*`/`?` wildcards, `all`); `zip-browser` keeps
  `maxEntries` 10–2,000 (default 200); `batch-rename` keeps the
  `{name}`/`{index}`/`{ext}` pattern, `start` ≥ 1, width 1–8 and
  `archiveName`; duplicate keeps SHA-256/SHA-512/SHA-1; checksum keeps
  SHA-1/256/384/512, the uppercase toggle and SHA-256 default; hex keeps
  `search` and a 16–4,096 byte window (default 256) with the 4 KB read cap;
  both inspectors had no options. Bad or out-of-range legacy strings clamp to
  the documented range.
- **Thread routing and caps:** `zip-create` and `batch-rename` run on `main`
  because `File.webkitRelativePath` is lost through worker structured cloning;
  both accept at most 500 files so one main-thread batch stays bounded. The
  other seven implementations run in the pooled worker. `zip-tool`
  decompresses only the selected entries after the central-directory size
  check; `zip-browser` reads directory metadata and at most ten nested `.zip`
  entries one level deep; `file-hash`, duplicate and compare use Web Crypto;
  hex reads only the first 4 KB; the inspectors read at most 64 bytes per
  file.
- **Tests:** each implementation folder adds a Vitest suite (5–6 tests) with
  known digests, selection-grammar, collision, mismatch and edge cases plus
  legacy-option normalization. `apps/web/src/flow/fixtures.test.ts` gained a
  default and non-default fixture for all ten old slugs, including the shared
  `impl` for `file-type-detector`. `e2e/jobs.spec.ts` gained ten cases:
  sample → run → result/download for the archive trio, folder-path preservation
  for `zip-create`, main-thread and zero-worker assertions for batch rename,
  two identical dropped files for duplicate/compare, SHA-256 output for
  checksum, the sample hex dump and both inspector presets. The legacy
  auto-generated tests shrink as each slug moves to the new host.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 107 · legacy 32

  pnpm check
  # 18/18 Turbo tasks successful
  # toolkit 85, tools 734, flow 34, machines 10, web 143, catalog 17
  # = 1,023 passed, 0 failed or skipped (+59 over batch 2)

  pnpm build
  # 631 JS chunks and 328 HTML pages audited; static export audit passed
  # entry 17.3 KB gzip (budget 20 KB), home 75.7 KB, largest 171.8 KB gzip

  pnpm e2e
  # 422 passed (7.2m), Chromium and dev projects
  ```

- **Bundle note:** the nine implementation chunks are 0.89–1.93 KB gzip
  (`file-hash` 0.89, `zip-create` 1.02, `batch-rename` 1.19, `file-compare`
  1.28, `duplicate-files` 1.29, `file-inspector` 1.47, `hex-viewer` 1.59,
  `zip-browser` 1.65, `zip-tool` 1.93). The shared `zip` helper is 2.11 KB
  gzip, `files` 1.28 KB and `input` 0.30 KB; they are split out of the per-job
  chunks. `fflate` adds about 0.9 KB gzip over the batch-2 ZIP helper while
  covering reads, central-directory inspection and level-aware writes.
- **Deferred:** 32 legacy implementations remain (media, remaining file jobs
  including `folder-inspector`, and documents). The phase-level
  zero-legacy-jobs target is not claimed.
- **Commits:** `2825f9a` helpers, nine port commits in the table,
  `9962889` corrects the hex E2E assertion to the small sample's
  "Whole file shown." branch, `1298ced` applies the repo Prettier style to the
  batch, then this record.

## Phase 5.4: Media job batch (batch 4)

- **Date:** 2026-12-06. **Starting point:** HEAD `a2daad4`
  (`docs(plan): note the batch 3 formatting commit`), clean tree, archive batch
  at 107 implementations / 32 legacy. The read-only media audit recommended
  porting the nine standalone media rows rather than grouping them: each has
  its own single-file pipeline and old option ids, and grouping would have
  changed saved recipes. No Batch 5 work was started.
- **Shared foundation:** `2140b7a` adds four `_shared` modules and 16 Vitest
  cases. `media.ts` carries the frozen extension sets, media/GIF predicates,
  range rules (`end = 0` means the rest), timecode/channel labels, canvas and
  PNG helpers, and the `MediaInputError`/`catchMediaInput` notice path.
  `audio.ts` carries source sample-rate detection (WAV/MP3/FLAC/Ogg/M4A/Opus),
  Web Audio decode, resampling, slicing, peak/normalize loops, the exact 16-bit
  WAV writer and the legacy audio receipt. `video.ts` carries `<video>` load,
  duration discovery, seeking, canvas capture, `MediaRecorder` recording,
  GIF encode/decode and the PNG-frames ZIP. Every wait accepts an
  `AbortSignal`; every finally block stops the recorder and tracks, closes the
  audio context and revokes the source URL.
- **Dependencies:** `gifenc` joins `packages/tools` as a runtime dependency.
  It is imported lazily by `_shared/video.ts`; the package publishes no
  declarations, so the module surface is typed at the call site instead of
  shipping an ambient shim that other packages' typecheck projects would not
  see. The bundled `gifenc` chunk is **3.95 KB gzip** and is shared only by
  the GIF-producing jobs. `fflate` was already a dependency and still writes
  the frame ZIP.

  | Package  | Version | Kind    | Why                                                                             |
  | -------- | ------- | ------- | ------------------------------------------------------------------------------- |
  | `gifenc` | `1.0.3` | runtime | Palette quantization and GIF framing for video-to-GIF; lazy 3.95 KB gzip chunk. |

- **Ports (old slug → preset, commit):** every row keeps its old slug, fields,
  defaults, ranges, output names and media accept surface.

  | Old slug          | New preset          | Commit    |
  | ----------------- | ------------------- | --------- |
  | `audio-converter` | Audio Converter     | `35b1a5d` |
  | `normalize-audio` | Audio Normalizer    | `9746a40` |
  | `extract-audio`   | Audio Extractor     | `7f47f5b` |
  | `audio-waveform`  | Waveform Image      | `c979732` |
  | `gif-frames`      | GIF Frame Extractor | `d38cd44` |
  | `video-to-gif`    | Video to GIF        | `ec76b00` |
  | `mute-video`      | Video Muter         | `67f5d22` |
  | `video-converter` | Video Converter     | `42a2a9f` |
  | `video-resize`    | Video Resizer       | `c8f04be` |

- **Option fidelity:** `audio-converter` keeps `keep/22050/44100/48000`
  with `keep` as the default. `normalize-audio` keeps target peak -1 dB and
  -60–0 dB. `extract-audio` keeps start/end 0 and 0.1-second steps.
  `audio-waveform` keeps 1200 × 320, `#211D17`, `#F4F0E8` and transparency on.
  `gif-frames` keeps a 120-frame cap (1–600) and 2 fps for videos (1–15).
  `video-to-gif` keeps 0–1.5 s, 10 fps, 320 px, looping on and the 300-frame
  cap. `mute-video` keeps quality/30 fps; `video-converter` keeps
  WebM/medium/30 fps; `video-resize` keeps 320 × 180, 24 fps and medium.
  Every `legacyOptions` clamps out-of-range saved strings to the documented
  range and preserves old booleans (`true/on/1`).
- **Outputs and chaining:** all nine declare the exact legacy accept mimes
  (`audio/*`, `video/*`), the nine extensions and a single file. Audio jobs
  produce one WAV (`audio`), the waveform one PNG (`image`), GIF conversion
  one GIF (`image`), and the three video jobs one WebM/MP4 (`video`).
  `gif-frames` advertises one ZIP (`zip`) because that is the normal output;
  a one-frame GIF, including the first-frame fallback, returns that single PNG
  directly and the preset FAQ documents the exception.
- **Thread routing and resource cleanup:** every row is `runsIn: "main"`;
  Web Audio, canvas, `<video>` and `MediaRecorder` are not available in the
  pooled worker. Progress is cooperative: decode/channel copy, resample,
  normalize, WAV write, waveform columns, GIF frames, video seeks and
  real-time playback all check the signal and report stages. Expected bad
  input or unsupported browser features return a `notice`; an abort throws
  `AbortError` and the recording teardown still runs.
- **Feature detection:** `gif-frames` keeps the `ImageDecoder` check and the
  first-frame fallback notice. A secure localhost exposes `ImageDecoder`, so
  the E2E case hides it explicitly to prove the fallback branch and still
  checks the normal video → frames ZIP path first.
- **Audio-bearing fixture:** the app's global video sample is intentionally
  silent, so `extract-audio`'s E2E case generates a short WebM with an
  oscillator track in the test browser, drops it, and asserts the extracted
  WAV contains non-zero PCM. No app sample or shipped binary fixture changed.
- **Tests:** each implementation folder adds five Vitest cases (meta,
  `legacyOptions`, missing/wrong-file notices, decoded values), 45 in total.
  `_shared` adds 16 pure helper cases, including WAV header/round-trip,
  resample/slice/normalize arithmetic, container detection, GIF output and
  gifenc loading. `fixtures.test.ts` gained a default and non-default fixture
  for all nine old slugs. `e2e/jobs.spec.ts` gained nine cases: sample → run →
  result → download signature for WAV, PNG, ZIP, GIF and WebM, the GIF
  fallback, and the oscillator-soundtrack extraction. The legacy file-tools
  loop automatically drops the nine moved rows.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 144 · implementations 116 · legacy 23

  pnpm check
  # 18/18 Turbo tasks successful
  # toolkit 85, tools 795, flow 34, machines 10, web 143, catalog 17
  # = 1,084 passed, 0 failed or skipped (+61 over batch 3)

  pnpm build
  # 683 JS chunks and 328 HTML pages audited; static export audit passed
  # entry 17.3 KB gzip (budget 20 KB), home 75.7 KB, largest 171.8 KB gzip

  pnpm e2e --project=chromium e2e/jobs.spec.ts
  # 38 passed (1.5m), including all nine media pages

  pnpm e2e --project=chromium e2e/offline-phase1.spec.ts
  # 1 passed (48.3s)

  pnpm e2e
  # 422 passed (8.6m), Chromium and dev projects
  ```

- **Bundle note:** the nine implementation chunks are 0.67–1.46 KB gzip
  (`mute-video` 0.67, `video-resize` 0.68, `video-converter` 0.68,
  `audio-converter` 0.77, `extract-audio` 0.82, `normalize-audio` 0.86,
  `audio-waveform` 1.15, `video-to-gif` 1.33, `gif-frames` 1.46). The shared
  `media` helper is 1.43 KB gzip, `audio` 2.47 KB, `video` 4.43 KB and the
  lazy `gifenc` vendor 3.95 KB. The frozen
  `packages/tools-catalog/src/impl/media.ts` and
  `scripts/catalog-data/motion.mjs` were not edited; only the generated
  catalog index/registry changed.
- **Deferred:** 23 legacy implementations remain (the audio trimmer, voice
  recorder, video trimmer and the remaining file/document rows). The
  phase-level zero-legacy-jobs target is not claimed. No Batch 5 row was
  started.
- **Commits:** `2140b7a` helpers, the nine port commits above, `1249e00`
  types `gifenc` at the shared boundary, `9b4e337` adds the GIF fallback E2E
  path, `b67c8f5` applies the repo Prettier style, then this record.

## Phase 5.4: Final job, text and document batch (batch 5)

- **Date:** 2026-12-06. **Starting point:** HEAD `402d6c9`
  (`docs(plan): record phase 5.4 media batch`), clean tree, 144 pages /
  116 implementations / 23 legacy. The 23 rows were exactly eight workspaces
  and fifteen candidates. The audit reclassified four pure-text rows
  (`base64`, `color-blindness-simulator`, `css-pattern-generator`,
  `svg-optimizer`) as compute, and kept `word-count` as compute so v1 text
  recipes survive. No workspace port was started.
- **Shared foundation:** `17f8ee3` adds `_shared/svg.ts` (the frozen minifier,
  intrinsic-size reader and rasteriser), `_shared/exif.ts` (the JPEG APP1/PNG
  metadata reader and strip pass) and `_shared/pdfRender.ts` (pdf.js open,
  render and text extraction plus the shared pdf-lib report layout), with
  eleven Vitest cases. `5734fde` adds `_shared/encryptedFiles.ts` (the
  `LUTSIG1` output/MIME rules) with three cases, and `7707d2c` adds
  `_shared/textStats.ts` (the frozen word, character, sentence, paragraph and
  reading-time receipt) whose cases live in the `word-count` suite.
- **Dependencies:** `jsqr` and `pdfjs-dist` join `packages/tools` as runtime
  dependencies. Both are loaded lazily, so their chunks stay out of every page
  that does not scan a QR image or read a PDF.

  | Package      | Version   | Kind    | Why                                                            |
  | ------------ | --------- | ------- | -------------------------------------------------------------- |
  | `jsqr`       | `1.4.0`   | runtime | Decodes the QR pixels drawn by the main-thread scanner.        |
  | `pdfjs-dist` | `6.5.438` | runtime | Reads text layers and rasterises pages for the three PDF jobs. |

- **Ports (old slug → preset, kind, commit):** every old slug keeps its URL,
  fields, defaults, ranges, output names and accept surface.

  | Old slug                    | New preset                | Kind    | Commit    |
  | --------------------------- | ------------------------- | ------- | --------- |
  | `base64`                    | Base64 Encoder            | compute | `3d6df28` |
  | `css-pattern-generator`     | CSS Pattern Generator     | compute | `3b557bf` |
  | `color-blindness-simulator` | Color Blindness Simulator | compute | `0f2766c` |
  | `svg-optimizer`             | SVG Optimizer             | compute | `f49c536` |
  | `word-count`                | Word Counter              | compute | `0a2ae9f` |
  | `hash-generate`             | Hash Generator            | job     | `54c0ad8` |
  | `encrypt-file`              | Encrypt File              | job     | `5734fde` |
  | `decrypt-file`              | Decrypt File              | job     | `2282103` |
  | `exif-viewer`               | EXIF Viewer               | job     | `794d58e` |
  | `exif-remover`              | EXIF Remover              | job     | `11e0160` |
  | `qr-scanner`                | QR Code Scanner           | job     | `b04364c` |
  | `svg-to-png`                | SVG to PNG                | job     | `d6d1cfe` |
  | `folder-inspector`          | Folder Overview           | job     | `fdee3d5` |
  | `pdf-to-images`             | PDF to Images             | job     | `233446f` |
  | `pdf-compare`               | Compare PDFs              | job     | `cb25837` |
  | — (new page)                | PDF Word Counter          | job     | `7707d2c` |

- **Option fidelity:** `base64` keeps `mode=encode`, `urlSafe=false` and
  `dataUrl=false`. `css-pattern-generator` keeps dots, 12 px (2–200) and
  `#111111` on `#F4F0E8`; bare 3/6-digit colours are normalised. The colour
  simulator keeps the all-types view and the four named deficiencies.
  `svg-optimizer` keeps `stripMetadata=true` and also reads the old
  `removeMetadata` id. `word-count` keeps `wpm=200` (50–1000).
  `hash-generate` keeps `source=auto`, `SHA-256` (the `SHA1`-style aliases are
  accepted), the optional HMAC secret and the text/file choice. Encrypt and
  decrypt keep the passphrase and the `LUTSIG1` container. `qr-scanner` keeps
  the test-payload field and a 2048 px scan cap. `svg-to-png` keeps 512 × 512,
  height `0` as the aspect-ratio fallback, transparency on and `#FFFFFF`.
  `folder-inspector` keeps `sortBy=count` (`count`/`size`/`name`).
  `pdf-to-images` keeps PNG, 150 DPI (36–600), `all` pages, quality 90
  (10–100) and the `page` prefix. `pdf-compare` keeps `summary`, 96 DPI
  (48–200), `includeUnchanged=false` and `comparison.pdf`.
  `pdf-word-counter` uses the same 200 wpm (50–1000) rule. Every
  `legacyOptions` clamps out-of-range strings to the documented ranges and
  preserves the old `true/on/1` booleans.
- **Outputs and chaining:** the five compute pages keep their text, CSS and
  SVG outputs. The job outputs are one text receipt for hash, QR, folder map
  and PDF word count; one file of the staged type for encrypt/decrypt; a JSON
  text block for the EXIF viewer and a cleaned image for the remover; one PNG
  for SVG-to-PNG; many images for PDF-to-Images; and one PDF for PDF-Compare.
  `hash-generate` declares `accepts.min: 0` so text alone is runnable, and a
  staged file wins in `auto` mode. `qr-scanner` and `svg-to-png` also accept
  zero files: the payload field generates a test QR, and the pasted SVG field
  is the default source. `pdf-compare` accepts one or more PDFs and compares a
  lone file with itself so the report can be previewed.
- **Host and inspection fixes:** `a0305ea` lets a zero-file job with fields
  show its options panel in the empty state, so the hash text, QR test payload
  and pasted SVG are editable before any file is staged. `1f216e7` gives the
  three PDF jobs the shared page inspector, so a staged PDF reports its page
  count instead of only its byte size.
- **Thread routing and cleanup:** hash, encrypt, decrypt and both EXIF jobs run
  in the pooled worker. `qr-scanner` stays on the main thread for a real
  canvas and jsQR; `svg-to-png` stays on the main thread for image decoding and
  canvas encoding; `folder-inspector` stays on the main thread because
  `webkitRelativePath` is lost through worker structured cloning, so it reads
  `relativePathOf(file)` before any work is delegated. The three PDF jobs run
  on the main thread through lazily imported pdf.js. Every PDF loading task is
  destroyed in a `finally`, SVG object URLs are revoked, and progress/abort
  checks cover page rendering and text extraction.
- **`word-count` compatibility:** the old `/word-count` URL stays a compute
  page with its text fields, six-line receipt and `wpm` option. Both starter
  recipes that end in `word-count` (`starter-redact-tidy` and
  `starter-title-workshop`) and saved v1 text recipes therefore keep working.
  `pdf-word-counter` is a separate job page with no `legacySlugs`; nothing
  redirects `/word-count` to it. The receipt rules moved to
  `_shared/textStats.ts` so the text and PDF counters cannot drift.
- **The 145th page:** the old catalog had 144 URLs, and all fifteen candidates
  kept theirs. The inventory maps its `pdf-word-counter` job row to the
  existing `word-count` slug (`exists-renamed`), but a redirect would either
  turn the text counter into a PDF job and break the two starter recipes and
  saved text recipes, or leave the PDF job row without a page. An explicit
  extra compatibility page `pdf-word-counter` is therefore required; the
  resulting 145 pages is deliberate, not an alias leak.
- **Known compatibility limits:** a `hash-generate` job cannot take upstream
  flow text (it reads its own text field or a staged file); no starter recipe
  chains into it. `svg-to-png` also no longer receives upstream flow text
  directly because it is a job with a pasted-SVG field and optional `.svg`
  staging; no starter recipe chains into it. `folder-inspector` requires the
  folder drop that supplies relative paths, exactly as the legacy page did.
- **Tests:** the sixteen implementation folders add 76 Vitest cases (3–7 each)
  and the shared helpers add 14, for 90 new cases in `@liteutils/tools`.
  `fixtures.test.ts` gained a default and non-default normalisation fixture for
  all fifteen old slugs; `pdf-word-counter` has none because it is a new page.
  `e2e/jobs.spec.ts` gained nine cases covering the PDF trio, hash, the
  encrypt/decrypt round-trip, both EXIF pages, QR, SVG-to-PNG and the
  two-folder-path inspector drop. The legacy file-tool loop automatically
  dropped the nine moved file rows, `legacy-tools.spec.ts` now covers only the
  voice-recorder workspace, and the moved QR and word-count cases were pointed
  at their new hosts.
- **Inventory join:** `docs/plan/tool-inventory.csv` has 563 rows; the join
  uses `liteutils_slug` and falls back to `slug`. Of its 205 `job` rows, zero
  resolve to a legacy page. Its 20 `workspace` rows resolve to
  eight distinct legacy targets: `audio-trimmer`, `image-crop`,
  `pdf-organizer`, `pdf-redact`, `pdf-sign`, `screenshot-studio`, `video-trim`
  and `voice-recorder`. Those eight are the only remaining legacy pages.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm run catalog:check
  # pages 145 · implementations 132 · legacy 8

  pnpm check
  # 18/18 Turbo tasks successful
  # toolkit 85, tools 885, flow 34, machines 10, web 143, catalog 17
  # = 1,174 passed, 0 failed or skipped (+90 over batch 4)

  pnpm build
  # 776 JS chunks and 330 HTML pages audited; static export audit passed
  # entry 17.3 KB gzip (budget 20 KB), home 76.1 KB, largest 171.8 KB gzip

  pnpm e2e
  # 417 passed (8.4m), Chromium and dev projects
  ```

- **Bundle note:** the sixteen implementation chunks are 0.47–1.61 KB gzip
  (`word-count` 0.47, `svg-optimizer` 0.70, `decrypt-file` 0.72,
  `hash-generate` 0.80, `encrypt-file` 0.82, `exif-remover` 0.83,
  `css-pattern-generator` 0.88, `pdf-word-counter` 0.89, `svg-to-png` 0.92,
  `exif-viewer` 0.99, `pdf-to-images` 1.06, `base64` 1.12,
  `color-blindness-simulator` 1.13, `pdf-compare` 1.50, `qr-scanner` 1.51,
  `folder-inspector` 1.61). The shared helpers are `svg` 1.32, `exif` 3.41,
  `pdfRender` 3.15, `encryptedFiles` 0.37 and `textStats` 0.64 KB gzip; the
  lazy `jsQR` vendor is 45.24 KB and the pdf.js vendor 129.28 KB gzip. The
  largest chunk is still the 171.8 KB Effect vendor.
- **Deferred:** zero legacy job rows remain, so no Phase 5.4 job batch follows.
  The eight workspace rows above stay frozen until Phase 8; no workspace port
  was started. The `hash-generate` flow-text and `svg-to-png` flow-text limits
  are recorded above rather than hidden behind alias pages.
- **Commits:** `17f8ee3` helpers, the sixteen port commits above, `a0305ea`
  shows options for zero-file jobs before staging, `1f216e7` inspects PDF page
  counts for the three document jobs, `64991cd` adds the Batch 5 E2E coverage,
  `5146615` updates the moved QR and word-count E2E selectors, then this
  record.

## Phase 5 sign-off

- **Date:** 2026-12-06. **Gate:** the tree was clean at HEAD `7394d10`
  (`docs(plan): record phase 5.4 batch 5`); Phase 5.1-5.4 and every Batch 5 port
  were complete, and Phase 6 had not started.
- **Scope:** a full-tree audit of the Phase 5 Done-whens in REARCHITECTURE
  §5.1-§5.4 against the worker machines, pool and host tests, the JobHost state
  machine and E2E coverage, the flow split/each/merge test, the generated
  catalog, the inventory join, the prerendered export and the complete E2E
  suite. No source, test or config change was needed; only this record changes
  in the sign-off commit.
- **Rule applied:** REARCHITECTURE §1.4: `pnpm check` before the commit, plus
  `pnpm build` (with `scripts/audit-build.mjs`) and the full `pnpm e2e` before
  phase sign-off. `TURBO_FORCE=true` was used for `check` and `build`, so
  neither came from the Turbo cache. Commands ran under Node `v26.14.0`, pnpm
  `12.26.0`, Vite `8.4.1` and Playwright `1.65.2`.

### Step audit

- **5.1 Worker host and pool:** the Done-when holds.
  `packages/machines/test/workerSlot.test.ts` has **6** cases: progress plus a
  stored result; channel reuse for a second job; a failed job returning the
  slot to `ready`; cancel aborting then terminating; a crash that only moves
  that slot to `crashed` and recovers after `RETRY`; and 60-second idle
  eviction followed by a lazy restart. `apps/web/src/workers/JobPool.test.ts`
  has **4** cases: the `max(1, min(4, hardwareConcurrency - 1))` clamp,
  foreground slot 0 versus background slot 1, single-slot foreground priority,
  and crash isolation across a three-slot pool. `jobRunner.test.ts` has **3**
  cases: preset merge/decode with progress and result, a typed failure, and an
  early stream stop aborting the job signal. The pool keeps one slot for the
  page, evicts idle workers after 60 s, and restarts only the crashed slot. The
  PDF merge proof below confirms the worker path in Chromium.
- **5.2 JobHost:** the Done-when holds for the automatable UI_SPEC §6 clauses,
  with the same two pre-existing shell gaps recorded at the end of this
  section. `apps/web/src/hosts/jobHostModel.test.ts` has **15** cases covering
  accept copy, matching, byte/page summaries, run labels, the live cap, output
  counts and ZIP naming. `e2e/dev/job.spec.ts` has **6** cases: empty → sample
  → run → ZIP download → Save to Desk → Start over; drop → inspect → reorder →
  remove; a live re-run after a field change; cancel; a failure followed by
  Retry; and the 390×844 choose-files/options layout. `e2e/jobs.spec.ts` runs
  the real host on every job page, and `e2e/shell.spec.ts` applies UI_SPEC §6 to
  the ported `/tools/pdf-merge` page: the workspace starts within 120 px, the
  privacy proof appears once, the legacy workbench is absent, and the 390 px
  Choose files button is visible without scrolling. The ZIP, Desk, Start over,
  cancel and Retry states are host-level behaviour shared by every job page.
- **5.3 Job step runner and one-step flow:** the Done-when holds.
  `packages/flow/src/engine.test.ts` has **7** cases, including the explicit
  split → each → merge case: one seed file becomes `alpha.txt` and `beta.txt`,
  `each` runs once per branch, and the `all` merge sees both results. The two
  adapter cases prove text becomes a named `File` before a step and a
  text-like file becomes a decoded text item. `apps/web/src/flow/stepRunner.test.ts`
  has **6** cases: a worker job through a fake pool (request, lane, progress
  and result items), a main-thread job with decoded values, text naming, a
  failure mapped to `StepFailure`, a missing pool and the legacy fallback.
  `/tools/image-resize` is the real one-step proof in `e2e/jobs.spec.ts`:
  sample → run → resized result → download. At the 5.3 commit the
  Publish-ready screenshot starter mixed ported `image-resize` with the
  then-legacy `image-convert` and `image-compress`; Batch 5 ported those, so
  the current tree has no legacy job left to mix. The stronger end state is
  every job step on the new runner, and `e2e/recipes.spec.ts` and
  `e2e/stacks.spec.ts` still pass with the three-step starter.
- **5.4 Every legacy job port:** the Done-when holds. The generated catalog
  reports **145 pages, 132 implementations and 8 legacy pages**. The **48** job
  pages cover all **52** existing job inventory rows: **47** rows resolve to a
  job page (the 48th job page is the extra `pdf-word-counter` companion) and the
  five rows the audit reclassified to compute (`base64`,
  `color-blindness-simulator`, `css-pattern-generator`, `pdf-word-counter` →
  `word-count`, `svg-optimizer`) resolve to compute pages. No existing job row
  resolves to a legacy page. `e2e/jobs.spec.ts` has **47** cases, references all
  48 job pages, and checks the result/download signatures plus the
  worker/main-thread routing assertions. The job portion of
  `e2e/file-tools.spec.ts` is replaced by `e2e/jobs.spec.ts`; the file now
  generates only the seven remaining file-bearing workspace rows and keeps one
  redundant QR smoke test until Phase 8 gives the workspaces their own suite.
  `e2e/catalog.spec.ts` walks all 145 pages and passes.

### Inventory join

The explicit join reads `docs/plan/tool-inventory.csv` (563 rows), uses
`liteutils_slug` when present and falls back to `slug`, then resolves the
generated entry through `apps/web/public/_redirects` when the row is
`exists-renamed`. Rows with status `new` are future tools and are excluded from
the candidate check. The 144 candidate rows produce:

```text
inventory rows: 563
  proposed_kind: 205 job, 338 compute, 20 workspace
candidate rows (exists / exists-renamed / liteutils-only): 144
  compute: 84 resolved, 0 legacy, 84 compute-page targets
  job:     52 resolved, 0 legacy, 47 job pages + 5 additional compute pages
  workspace: 8 resolved, 8 legacy
unresolved candidates: 0
candidate rows resolving to a legacy page: 8
  workspace/exists: audio-trimmer, image-crop, pdf-organizer, pdf-redact,
                    pdf-sign, screenshot-studio, video-trim, voice-recorder
non-workspace candidate rows resolving to a legacy page: 0
legacy pages not represented by a workspace/exists row: 0
```

All **205** inventory `job` rows (including the 153 future `new` rows) have
zero legacy targets. The 84 compute-row targets plus the five job rows
reclassified to compute give the **89** compute pages in the generated index;
the 47 job-row targets plus the extra `pdf-word-counter` page give the **48**
job pages. The three renamed compute rows resolve through generated redirects:
`json-formatter` → `/tools/json-format` → `json-formatter`,
`salary-calculator` → `/tools/salary-converter` → `salary-calculator`, and
`temperature-converter` → `/tools/oven-temperature-converter` →
`temperature-converter`. The remaining eight legacy pages are exactly the eight
`workspace/exists` rows, so the phase's "zero legacy job rows" target is
complete without claiming any workspace port.

### Page count and word-count continuity

- **145 pages reconciled:** the 144 candidate rows resolve one-to-one to 144
  generated pages (no row duplicates another row's target). The only generated
  page with no candidate row is the deliberate extra `pdf-word-counter` job
  page, so 144 + 1 = **145**. The index has 145 unique slugs: **89 compute, 48
  job, 0 workspace and 8 legacy**. There are no duplicate slugs, redirect
  sources or sitemap URLs; the export has 145 `dist/tools/*` directories and
  the sitemap has 168 URLs (145 tools, 14 categories and 9 app routes).
  `package.json` still describes the original **144 tools**; the 145th page is
  the compatibility page, not a new catalog tool.
- **`word-count` stays compute:** the old `/word-count` URL keeps the text
  counter, its six-line receipt and the `wpm` option. `pdf-word-counter` is a
  separate job page with no `legacySlugs`; neither slug redirects to the other.
  The two starter recipes that end in `word-count`
  (`starter-redact-tidy` and `starter-title-workshop`) still normalize, plan
  and produce byte-for-byte the v1 runner's text. The normalization fixture
  covers `wpm=200` and the clamped non-default `350`, and
  `_shared/textStats.ts` is shared by the text and PDF counters so their rules
  cannot drift. The inventory row `pdf-word-counter` still maps to `word-count`
  as `exists-renamed` for saved-recipe compatibility; the extra job page is
  keyed separately and is not an alias.
- **No hidden duplicate alias:** `word-count` and `pdf-word-counter` have
  distinct names, implementations, kinds and H1s. `_redirects` contains
  `/category/words → /category/text`, three pre-catalog tool aliases and the
  three `exists-renamed` tool redirects, but no `/tools/word-count` or
  `/tools/pdf-word-counter` entry. The generator's duplicate-slug,
  duplicate-name and `legacySlugs` collision rules are covered by the 17
  generator tests, which passed.

### Commands and counts

```sh
pnpm run catalog:check
# pages 145 · implementations 132 · legacy 8
# exit 0

pnpm run catalog:check
# same output; exit 0; git status --porcelain=v1 empty

sha256sum packages/tools-catalog/src/generated/index.json \
  packages/tools-catalog/src/generated/registry.ts \
  packages/tools-catalog/src/catalog.json
# f190ccd3… index.json
# 27777fd3… registry.ts
# 87d58e4c… catalog.json
```

```sh
TURBO_FORCE=true pnpm check
# typecheck: 14/14 successful, 0 cached
# lint: 0 errors (warnings only); XState and toolkit boundary guards passed
# tests: 18/18 Turbo tasks successful, 0 cached
#   toolkit 85, machines 10, flow 34, tools 885, web 143, catalog 17
#   1,174 passed, 0 failed or skipped
```

```sh
TURBO_FORCE=true pnpm build
# 145 tools, 14 categories, 168 prerender paths
# 776 JS chunks and 330 HTML pages audited for local-only resources
# entry assets/index-B8MY1kUn.js 17.3 KB gzip (budget 20 KB)
# home index.html 76.1 KB (budget 120 KB)
# largest chunk assets/es-DrkbAfv4.js 171.8 KB gzip
# static export audit passed

pnpm audit:build
# same audit output; exit 0
```

The implementation budget was checked against the source maps and the emitted
chunks, not just the whole-bundle headline:

```text
all 132 implementations have an index.ts chunk
largest implementation chunk: sql-formatter 2.65 KiB gzip
implementation range: 0.47-2.65 KiB gzip
over 60 KB: 0
Batch 5's 16 implementations: 0.47-1.66 KiB gzip
  (word-count 0.47, svg-optimizer 0.72, decrypt-file 0.74, hash-generate 0.79,
   encrypt-file 0.82, exif-remover 0.83, css-pattern-generator 0.89,
   pdf-word-counter 0.90, svg-to-png 0.94, exif-viewer 1.00, pdf-to-images 1.07,
   base64 1.15, color-blindness-simulator 1.16, qr-scanner 1.62,
   pdf-compare 1.62, folder-inspector 1.66)
```

```sh
pnpm e2e --project=chromium e2e/jobs.spec.ts
# 47 passed (1.5m)

pnpm e2e --project=chromium e2e/jobs.spec.ts \
  --grep "pdf merge runs in a pooled worker without main-thread long tasks"
# 1 passed (3.1s)

pnpm e2e
# 417 passed (8.1m), Chromium and dev projects
```

The targeted PDF proof records **1 worker start** and an independent passive
`PerformanceObserver` probe measured **no longtask entries** during the merge
(`totalMs: 0`), well under the 200 ms Done-when. The full suite includes the 47
job cases, the six dev JobHost cases, the 145-page catalog walk, the recipes,
stacks, workspace, offline and PWA suites.

Focused phase-5 unit runs were also executed:

```sh
pnpm --filter @liteutils/machines exec vitest run test/workerSlot.test.ts
# 6 passed

pnpm --filter @liteutils/web exec vitest run src/workers/JobPool.test.ts \
  src/workers/jobRunner.test.ts src/flow/stepRunner.test.ts \
  src/hosts/jobHostModel.test.ts
# 4 files, 28 passed

pnpm --filter @liteutils/flow exec vitest run src/engine.test.ts
# 7 passed

pnpm --filter @liteutils/web exec vitest run src/flow/fixtures.test.ts
# 9 passed
```

### Budgets and limitations

| Measurement                  | Value                                                    |
| ---------------------------- | -------------------------------------------------------- |
| Entry chunk                  | 17.3 KB gzip (20 KB budget)                              |
| Home HTML                    | 76.1 KB (120 KB budget)                                  |
| Implementation chunks        | 132, **0.47-2.65 KiB gzip**, 0 over 60 KB                |
| Largest implementation chunk | `sql-formatter` 2.65 KiB gzip                            |
| Batch 5 implementations      | 16, 0.47-1.66 KiB gzip                                   |
| Largest JS chunk             | existing Effect vendor, 171.8 KB gzip                    |
| Shared generated registry    | 61.08 kB by Vite's gzip display (60,742 bytes, 59.3 KiB) |

- **Shared registry watch:** the generated registry chunk is eager and grew
  from the Phase 4 sign-off's 53.70 kB to 61.08 kB by Vite's decimal display
  (59.3 KiB). It is a shared chunk, not an implementation chunk, so the 60 KB
  implementation budget still holds for all 132 implementations; this is the
  same watch item Phase 4 recorded for the next implementation batches, not a
  Phase 5 job regression.
- **UI_SPEC §6 first control:** the same pre-existing shell gap remains. A Tab
  probe on `/tools/pdf-merge` starts with the shell/sidebar controls, so the
  workspace's first control is not within three Tabs after the H1. Phase 3.2
  and the Phase 4 sign-off already recorded this; the JobHost did not introduce
  it.
- **UI_SPEC §6 axe/Lighthouse:** Lighthouse is not a repo dependency and the
  Phase 0 accessibility baseline was not rerun after the shell and job-host
  changes. This remains the same recorded baseline gap as Phases 3 and 4.
- **`e2e/file-tools.spec.ts`:** the job loop is gone; the remaining generated
  cases are the seven legacy file-bearing workspaces (plus one redundant QR
  smoke). Their kind-specific suite is Phase 8, so the file stays as the
  workspace bridge rather than being deleted before those ports.
- **Flow-text limits:** `hash-generate` cannot take upstream flow text (it
  reads its own text field or a staged file) and `svg-to-png` no longer
  receives upstream text directly because it is a job with a pasted-SVG field.
  No current starter recipe chains into either; these limits were recorded in
  Batch 5 rather than hidden behind alias pages.
- **Thread routing:** `image-resize`, `images-to-pdf`, the image/canvas/media
  jobs, `qr-scanner`, `svg-to-png`, `folder-inspector` and the three document
  jobs stay on the main thread for browser capabilities; the pure PDF, archive,
  file, crypto and media-worker-safe jobs use the pool. The PDF merge long-task
  proof covers the pooled path; the main-thread jobs are covered by their E2E
  result checks and the download signatures.

### Outcome

- **Phase 5 sign-off passed.** The 5.1, 5.2, 5.3 and 5.4 Done-whens hold. The
  worker pool, JobHost, one-step flow runner, split/each/merge engine,
  inventory migration and job suite are all covered by passing tests; the page
  count is reconciled as 144 inventory pages plus the deliberate
  `pdf-word-counter` compatibility page; and the eight remaining legacy pages
  are exactly the eight workspace rows.
- **No source, test or config file needed a change for this sign-off, and no
  check was weakened.** The tree was clean before and after the runs; only this
  record changes in the sign-off commit.
- **No Phase 6 work was started.** Workspaces remain frozen for Phase 8.
- **Commit:** `docs(plan): record Phase 5 sign-off`. This record cannot embed
  its own hash; the final hash is reported in the handoff because a commit
  cannot embed its own hash.

## Phase 6.1: Persistent stack store and background queue

- **Date:** 2026-12-06. **Starting point:** HEAD `0e900cc`
  (`docs(plan): record Phase 5 sign-off`). This batch is storage and
  scheduling only: it adds no tray, inbox, detail page, stack entry point or
  delivery UI, and no recipe work.
- **Shared schemas:** `packages/machines/src/stackTypes.ts` now owns the
  canonical `StackRecord`, `StackItem`, `StackSource`, `StackOutput` and
  `RunUnit` schemas, the pure `planStack` split at the first `all` step, and
  the patch/retry helpers. The web store and the queue import the same shapes,
  so a persisted record cannot drift from the actor's context.
- **Store (`apps/web/src/stacks/stackStore.ts`):** IndexedDB database
  `liteutils-stacks` with a `stacks` record store and a `files` Blob store.
  Metadata saves are batched to one write per stack at most every 500 ms;
  `save` only updates memory and schedules the write, so a progress tick never
  stalls the queue. `load`, `list`, `get`, `remove`, `flush`, `preflight`,
  `createStack`, `readInput`, `readOutput`, `writeOutputs`, `pruneInputs` and
  `cleanup` are exposed; `makeStackStore` injects the IndexedDB factory, file
  adapter, estimate/persist calls, clock and save delay for tests.
- **File paths (spike 0.5):** OPFS `stacks/<stackId>/in/<itemId>` and
  `stacks/<stackId>/out/<itemId>/<output path>`. A dedicated module worker
  writes with `createSyncAccessHandle` in looped `write`/`truncate`/`flush`
  calls; a per-operation failure falls back to the main thread's
  `createWritable`, then to IndexedDB Blobs, then to memory. If IndexedDB is
  unavailable the record is memory-only even when OPFS exists, because there
  would be no metadata record to find the files again.
- **Lifecycle:** creating a stack checks `navigator.storage.estimate()` for
  inputs plus an estimated output (1× input), calls `storage.persist()` when
  the files path is used, and returns a quota result before writing anything
  when the estimate does not fit. The caller can create the same stack with
  `storage: "memory"` ("run without keeping files"); it is not written to
  IndexedDB and is lost on reload. Failed/interrupted item inputs are kept for
  Retry, all other inputs are pruned when the stack settles, and a settled
  stack's record plus outputs are removed seven days after `settledAt`.
- **Queue (`packages/machines/src/stackQueueMachine.ts`):** four fixed
  parallel lane states with the input concurrency clamped to three, because
  the maximum pool leaves one worker slot for the tool page. Scheduling is
  FIFO across stacks, charges input bytes against
  `min(512 MB, deviceMemory GB × 128 MB)`, and lets one item larger than the
  limit run alone. Work starts only for `running` stacks that are not
  `blocked`. Commands are `CREATE`, `PAUSE`, `RESUME`, `CANCEL`, `REMOVE`,
  `RETRY_ITEM`, `RETRY_FAILED`, `CONTINUE_WITHOUT_FAILED` and `CLEANUP`;
  progress is throttled to four updates per second per item.
- **Fan-in:** the first `all` step is the boundary. A recipe runs its prefix
  per item and its remaining steps once over survivors. With `fanIn: "stop"`,
  settled failures block the tail until Retry failed or Continue without them;
  `fanIn: "skip-failed"` marks failures skipped and fans in immediately.
  Cancelling aborts the running stream, marks queued items cancelled and
  leaves the stack cancelled.
- **Restart:** the load actor flushes dirty records, cleans expired stacks,
  turns `running` items and a running combined row into `interrupted`, pauses
  a stack that was running, and leaves interrupted work for explicit Retry.
- **Host:** `StackQueueHost` is merged beside `WebLive` in `entry-client.ts`
  so the app and the queue share one `JobPool` build and one worker pool. The
  host layer dynamically imports the machine and store, so the machine does
  not grow the entry chunk. `makeStepRunner` now takes a `lane`; the host
  passes `background` and the queue limits itself to `pool.size - 1`
  background runs (one when the pool has a single slot).
- **Tests:**
  - `packages/machines/test/stackQueue.test.ts` has 12 cases with a fake
    `StepRunner`, an in-memory `StackStore`, `TestClock` and a harness that
    can hold/release runs: FIFO, the concurrency cap, the memory guard,
    single-oversize-item isolation, pause/resume, cancel, per-item retry,
    blocked fan-in with both choices, skip-failed, restart interruption with
    retained input for the interrupted item, and seven-day cleanup.
  - `apps/web/src/stacks/stackStore.test.ts` has 10 cases with
    `fake-indexeddb` and an in-memory file adapter: input writes and reload,
    batched saves, input name/MIME reconstruction, nested outputs, selective
    pruning, retention cleanup, quota refusal, memory-only stacks, and the
    IndexedDB Blob fallback.
  - Existing `packages/flow` and machine suites stay green; the coverage
    total is 1,196 tests (toolkit 85, flow 34, machines 22, tools 885, web
    153, catalog 17).
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  TURBO_FORCE=true pnpm check
  # 18/18 tasks, 0 cached; typecheck, lint, XState guard, toolkit boundary
  # guard and all 1,196 tests passed

  pnpm build
  # 780 JS chunks and 330 HTML pages audited; static export audit passed
  # entry assets/index-CnyFI55_.js 17.7 KB gzip (budget 20 KB)
  # home 76.2 KB; largest chunk 171.3 KB gzip
  # stack store chunk 3.6 KB gzip; lazy machine/host chunk 13.0 KB gzip
  ```

  Node 24.22.3 runs everything except the pre-existing
  `pdf-word-counter` test: `pdfjs-dist@6.5.438` calls
  `Uint8Array.toHex`, which Node 26 provides. The Phase 5 sign-off used Node
  26.14.0, so this batch's check was run there too.

- **Dev dependency:** `fake-indexeddb@6.2.9` is test-only; it adds no runtime
  bytes (gzip N/A). No other dependency was added.
- **Deferred:** no UI/tray does not exist yet, so the actor is hosted but not
  exposed; Phase 6.2 adds the store subscription and commands. Entry points,
  delivery, recipes and the remains of Phase 6 are untouched.
- **Commit:** `feat(stacks): persist and schedule background runs`. The tree
  was clean before the change; this record and the implementation are
  committed together.

## Phase 6.3: Stack entry points

- **Date:** 2026-12-07. **Starting point:** HEAD `a50e006`
  (`feat(stacks): add the tray, inbox and detail pages`), clean tree. This
  batch is the §8.2 entry points only; delivery, recipes and the chain bar are
  untouched.
- **One command:** `apps/web/src/commands/StackCreate.ts` is the only creation
  path for the job page, the Desk and the home card. It resolves a mix of
  workspace ids and picker `File` values, keeps each item path, snapshots the
  tool step, caps one batch at 500 files, and hands the persisted record to
  the queue's existing `CREATE` event. Quota, missing-file and unexpected
  failures come back as a friendly result for the page's notice slot.
- **Shared rules:** `stacks/entry.ts` owns path normalization, the
  "Tool · N files" name, step snapshotting, the default delivery and the
  action-style suggestion label ("Compress 12 images"; multi-word actions keep
  a separator, such as "Count words · 3 PDFs"). `files/FolderPick.ts` is a
  native `webkitdirectory` label, so a folder keeps its root in every item
  path instead of flattening same-named files.
- **Job page (§8.2):** one-file jobs now stage several files, up to the
  declared maximum or the shared 500-file ceiling. The primary action reads
  "Compress 2 images" and creates an each-item stack with the current option
  values, while an in-page prompt and button both say **Run on many files**.
  Multi-file jobs keep their all-at-once primary action; every job page's
  header overflow offers **Run on many files…** / **Run on each file
  separately…** with the same snapshot. The overflow validates the options
  first, keeps **Add more** available, and adds a folder picker beside
  **Choose files**. Two sibling `FileDrop`s now carry keys, which the dev
  renderer requires and which `/dev/job` caught.
- **Desk (§8.2):** cards gain checkboxes and a selection bar. **Run a tool…**
  opens a palette filtered to tools with a file `io` that accept every
  selected file (and meet `acceptsMin`). Choosing one stages the Desk bytes
  through the new `DeskStageMany` command, then creates the same stack.
- **Home (§8.2):** the universal drop accepts several files, and suggestions
  are filtered to tools that accept all of them, so a mixed selection cannot
  start a stack that only handles half its inputs. Multi-file suggestions read
  as actions, create the stack directly and navigate to it instead of opening
  a tool page. A folder picker sits beside the picker, now labelled
  **Choose files**.
- **Catalog:** `IndexEntry.primaryAction`, generated from job meta, lets the
  home and Desk labels read as verbs without loading tool code.
- **Tests:** new unit cases in `stacks/entry.test.ts` (5), `stacks/toolFit.ts`
  (2), `home/matching.test.ts` (1), plus the `runManyLabel` expectations in
  `jobHostModel.test.ts`. `e2e/stacks.spec.ts` adds five cases: a one-file job
  fed a folder (relative paths reach the detail rows), a multi-file drag-drop
  on a one-file job, the header overflow picker, Desk multi-select, and the
  home multi-drop; each stack reaches `done`. The dev job spec also passed
  after the `FileDrop` key fix.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  TURBO_FORCE=true pnpm check
  # 18/18 tasks, 0 cached; typecheck, lint, XState guard, toolkit boundary
  # guard and all 1,204 tests passed
  # toolkit 85, flow 34, machines 22, tools 885, web 161, catalog 17

  TURBO_FORCE=true pnpm build
  # 791 JS chunks and 330 HTML pages audited; static export audit passed
  # entry assets/index-BbDk0A0J.js 18.5 KB gzip (budget 20 KB)
  # home 77.4 KB; largest chunk 172.8 KB gzip
  # 818 precache entries (5,098.47 KiB)

  pnpm e2e
  # 426 passed (8.9m), Chromium and dev projects
  ```

- **Deferred:** Phase 6.4 delivery (ZIP, separate files, Save to Desk, folder)
  is not started. Recipe run/editor entry points and the chain bar remain
  later phases. Desk and home stacks use the tool's preset defaults because
  those pages have no option form; §8.2 snapshots only the values available
  at that entry point. No dependency was added.
- **Commit:** `feat(stacks): add stack entry points`. The tree was clean
  before the change; this record and the implementation are committed
  together.

## Phase 6.4: Stack delivery

- **Date:** 2026-12-07. **Starting point:** HEAD `7561233`
  (`feat(stacks): add stack entry points`), clean tree. This batch is
  CONTRACTS §11.7 delivery only; the recipe editor, chain bar and the rest of
  Phase 6.5+ are untouched.
- **Delivery module:** `apps/web/src/stacks/deliver.ts` plans the relative
  output paths, fills the recipe naming template, and owns the four delivery
  modes. `fflate` is imported inside the streaming writer, so the module and
  the ZIP library stay in lazy chunks; the production entry stays at 18.5 KB
  gzip.
- **Paths and names:** every output keeps the folder of the input item that
  produced it (`photos/day-one/one.png` → `photos/day-one/one-compressed.webp`
  even when the worker only returned the basename). Combined fan-in outputs
  sit at the archive root. The naming template applies to the output's own
  last segment with `{name}`, `{ext}`, `{index}` and `{date}`; a template
  cannot add or escape a folder. Repeats in one folder get ` (2)`, ` (3)` and
  so on, and separate-file/Desk downloads get the same suffixes.
- **ZIP:** `Zip` streams one entry at a time from the stored output Blob.
  JPEG, PNG, WebP, PDF, MP4, MP3 and ZIP entries use `ZipPassThrough`; every
  other output uses `ZipDeflate` at level 6. When `showSaveFilePicker` exists,
  the bytes go straight into its writable; otherwise the chunks become a Blob
  and one download. A picker that is present but refuses falls back to the
  Blob; a visitor's cancel is reported as cancelled.
- **Other modes:** **separate files** downloads each output with a flat,
  collision-safe name; **Save to Desk** reads the outputs and calls the
  existing `saveDeskFiles` quota/lock path; **Save to folder** uses
  `showDirectoryPicker` and recreates the relative folders, and falls back to
  the ZIP when the API is absent. A cancelled folder picker changes nothing.
- **Detail page (§8.3):** **Download all** is now a kit `Popover` trigger with
  four actions: Download ZIP, Download separate files, Save to Desk and Save
  to folder. The `StackDeliver` command dynamically imports the delivery
  module and reports a single notice with the saved/downloaded count or the
  readable failure.
- **Persistence correction:** a result that contains both file blocks and a
  primary text (a job summary, for example) now stores only the files as its
  outputs. The text still flows to a later step; it no longer appears as a
  sibling `.txt` in the item rows or the ZIP.
- **Tests:** `apps/web/src/stacks/deliver.test.ts` has five cases: 200
  synthetic outputs across `alpha/`, `beta/` and `gamma/` are zipped and the
  archive lists the exact 200 paths; naming tokens and same-folder
  collisions; combined output at the root; `ZipPassThrough` for a PNG versus
  `ZipDeflate` for text; and the date token and collision suffix.
  `e2e/stacks.spec.ts` now opens the delivery menu, forces the Blob path
  (Playwright cannot drive the native picker), downloads a six-image stack
  ZIP and checks its entries, and does the same for a folder-picked stack
  (`photos/day-one/...`, `photos/day-two/...`). The restart check uses the
  deterministic interrupted seed; `e2e/workspace.spec.ts` follows the new
  menu. The full run also exposed a pre-existing race in `e2e/dev/job.spec.ts`:
  the server-rendered dev page exists before hydration, so a synthetic drop
  could fire before any listener was attached. That spec now waits for the
  delegated drop listener through CDP; ten repeat runs of the test passed.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  TURBO_FORCE=true pnpm check
  # 18/18 tasks, 0 cached; typecheck, lint, XState guard, toolkit boundary
  # guard and all 1,209 tests passed
  # toolkit 85, flow 34, machines 22, tools 885, web 166, catalog 17

  TURBO_FORCE=true pnpm build
  # 793 JS chunks and 330 HTML pages audited; static export audit passed
  # entry assets/index-B5epAia8.js 18.5 KB gzip (budget 20 KB)
  # home 77.4 KB; largest chunk 172.8 KB gzip
  # 820 precache entries (5,095.34 KiB)

  pnpm e2e
  # 426 passed (8.9m), Chromium and dev projects
  ```

- **Deferred:** Phase 6.5 recipes and the chain bar are not started. No
  dependency was added; the delivery module, `fflate` and the Desk adapter
  load only when a delivery action runs. The production build has no editor
  chunk to split yet, and the ZIP writer is already outside the entry chunk.
- **Commit:** `feat(stacks): deliver outputs`. The tree was clean before the
  change; this record and the implementation are committed together.

## Phase 6.5: Chain bar and chain session

- **Date:** 2026-12-07. **Starting point:** HEAD `c49a9a2`
  (`feat(stacks): deliver outputs`), clean tree. This step is UI_SPEC §7.1,
  CONTRACTS §11.1-6 and the §8.4 chain check. The recipe editor (§7.2) is not
  part of it.
- **Session:** `apps/web/src/flow/chainStorage.ts` keeps one chain per tab in
  `sessionStorage` under `liteutils-chain-session-v1`. A step records the tool,
  name, impl, kind, definition version and the typed values the host decoded,
  so a reload can restore the exact options rather than defaults. A one-shot
  `staged` value carries the handoff into a newly opened step, and `files`
  keeps only workspace ids, names, sizes, MIME types and timestamps; file bytes
  never enter storage. A session holds at most 12 steps and is removed when its
  last step is dropped. Every write dispatches `liteutils:chain-changed`;
  legacy file staging uses `liteutils:chain-files`. Both are dispatched on
  `document`, because `HtmlSubscription.onCustomEvent` listens there; the
  first attempt used `window` and the breadcrumb stayed empty after navigation.
- **Suggestions:** `chainSession.ts` asks the flow planner, not the catalog
  description, whether a candidate accepts the previous `io.out` port. Text
  output fits tools whose input accepts text, files fit matching file tokens,
  and an unknown legacy port fits anything that is not first-only. The row
  shows four suggestions plus **More…**, ordered by built-in follow count
  (empty until Phase 6.8), featured, same category, compute before legacy, then
  name. `ChainBar.ts` is the shared "Then →" row with **Save as recipe**.
- **Handoff:** a text target receives the previous result's primary text
  (falling back to `toText`) as staged text. A file target receives the result
  files, or the primary text written as `result.<format extension>` when the
  planner's `text-to-file` edge requires it. Files go through the existing
  `StageFiles` command so the target resolves them from the workspace.
- **ComputeHost:** mount seeds defaults from the session, applies staged or
  remembered text to the primary field, decodes, adopts the values and
  consumes the one-shot input. Field edits and Reset record the new typed
  values, but only while the page is the session's last step, so ordinary tool
  use never creates a chain. The bar sits under a fresh result and is hidden
  while the result is stale. A handoff re-plans against the current result;
  save records the current page first when it is not already in a session.
- **JobHost:** mount restores options and the workspace-file metadata carried
  by a compute handoff, then adopts and consumes the staged input. Option edits
  record typed values. The bar appears after a completed run and carries the
  result files or its summary text; `Save as recipe` keeps the job's options.
- **Legacy host:** `ToolPageFrame.ts` stays frozen. `LegacyChainBar.ts` is a
  lazy sibling that reads the rendered result and labelled option controls from
  the DOM, applies restored text to `#tool-text-input`, and stages files
  through `StageFiles` plus the shell event. `LegacyHost` preloads the frame
  and this bar together before hydration; preloading only the frame produced
  `no instance adopted the server's nodes under this path`, because the server
  tree already contained both.
- **Breadcrumb:** the App model holds the tab's crumbs. `ToolHeader` renders
  them only when the chain's last step is the current tool: earlier names are
  links, the current name is `aria-current`. `entry-client.ts` intercepts a
  crumb click, truncates the session after that step and lets the router follow
  the link, so going back keeps the earlier result and drops the rest.
- **Save as recipe:** the chain becomes a schema-v2 user recipe with a fresh
  `crypto.randomUUID()`, a unique name (the second save appends ` 2`), the
  chain's typed values and `DEFAULT_OUTPUT`. A plan issue blocks the save with
  its message. This uses the existing recipe store only; no editor is added.
- **Tests:** `flow/chainSession.test.ts` has five cases: text and file fit,
  unknown legacy ports, planner ordering and unique recipe names/save. The
  compute host tests now provide `StageFiles` and memory routing because the
  host composes them. `e2e/recipes.spec.ts` adds the §8.4 chain: JSON Formatter
  formats an object, **Then → JSON to CSV** carries the formatted text, the
  breadcrumb shows both names, **Save as recipe** stores it, and the saved
  recipe runs from `/recipes` to `name,age` / `Ada,36`. A second case reloads
  the tab and finds the breadcrumb and restored JSON, then opens a new tab and
  finds no chain.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  TURBO_FORCE=true pnpm check
  # 18/18 tasks, 0 cached; typecheck, lint, XState guard, toolkit boundary
  # guard and all 1,214 tests passed
  # toolkit 85, flow 34, machines 22, tools 885, web 171, catalog 17

  TURBO_FORCE=true pnpm build
  # 799 JS chunks and 330 HTML pages audited; static export audit passed
  # entry assets/index-CJo_t2gi.js 19.0 KB gzip (budget 20 KB)
  # home 77.6 KB; largest chunk 172.8 KB gzip

  pnpm e2e
  # 428 passed (9.1m), Chromium and dev projects
  ```

- **Deferred:** built-in recipe follow counts wait for Phase 6.8; a
  `setChainFollowCounts` seam is in place. There is no recipe editor yet
  (6.6). Because only file metadata is stored, a reload restores the chain and
  its text, but a staged file still depends on the tab's in-memory workspace;
  no file bytes are persisted. No dependency was added.
- **Commit:** `feat(recipes): chain tools from a result`. The tree was clean
  before the change; this record and the implementation are committed together.

## Phase 6.6: Recipe editor

- **Routes:** the v2 editor is a lazy page at `/recipes/new`,
  `/recipes/edit/:id` and `/recipes/mine/:id/edit`; the old `/recipes`
  builder is untouched and reads the same v2 store. All three editor paths
  highlight Recipes in the sidebar. `/recipes/new` is prerendered; the two
  edit aliases reuse its static shell.
- **Loading:** `loadEditorRecipe` reads the v2 store first (whose existing v1
  migration runs once), normalizes every step, then warms the editor's field
  cache. A `#recipe=` share link is decoded in either codec, normalized, and
  opened as an unsaved shared copy. The loader returns `stored: false` for new
  and shared recipes so the dirty badge and before-unload guard start honest;
  saving writes the normalized v2 recipe and updates `createdAt`/`updatedAt`.
- **Step cards:** each card uses `FieldControl`, so field visibility, locked
  values, defaults, inline issues, sliders, choices and list editors match the
  tool page. Primary text fields stay in the Input card, advanced fields close
  under **More options**, and every visible field gets an **Ask on run**
  checkbox. The header has a mode chip only for many-file inputs, a mobile
  expand control, and an overflow menu for Duplicate, Disable, Move up/down,
  Replace and Remove. `SortableList` supplies drag and keyboard reordering;
  the drag handle stays beside the card, not the planner row.
- **Planner:** every connection above a card shows either a quiet check and
  what flows (`3 images`) or the planner's issue row with its bridge fixes.
  A fix inserts at the target step's index, so Images to PDF lands between
  Image Resizer and Merge PDF. **Replace step** opens the same palette, and
  **Remove** drops the step. The palette starts with chain-fitting
  suggestions, then searches every chainable tool so an incompatible step can
  be added and fixed.
- **Previews and runs:** leading compute steps re-run synchronously as the
  text or field values change and show their first block under the card. A
  job card's **Run to here** executes the prefix on the first staged file
  only; the full Run button stays disabled while the planner reports an issue
  or the recipe is empty. Results appear on the card and in the final output;
  file results use the shared result blocks instead of an empty text pane.
- **Output, save and share:** the output card edits the naming template and
  delivery, with a live flow verdict. Share uses the `r2.` codec and leaves
  text/list values out by default; the **Include text values** checkbox opts
  in. Copy uses the existing `CopyText` command. Mobile gets the sticky
  Run/Save/Share bar and bottom padding so it does not cover the last card.
  Unsaved changes install a `beforeunload` guard.
- **Privacy fix:** `privateFieldsFor` now omits every text or list value that
  is present, instead of only keys that happened to be in a preset's
  defaults. Native steps read the field types from implementation meta; legacy
  steps fall back to the frozen manifest's `text`/`textarea` fields; unknown
  tools omit all values.
- **Static shells:** `finalize-static.mjs` copies `recipes/new.html` to
  `recipes/new/index.html` and appends `200` rewrites for both edit aliases
  after the generated `301` table. `vite preview` rewrites the same paths
  before serving; the dev server is unchanged. This keeps the catalog test's
  generated `_redirects` file all-`301`.
- **Tests:** `flow/editor.test.ts` covers a synchronous compute preview, a
  normalized v1 transform/output recipe, and the text/list share omission.
  `e2e/recipes.spec.ts` adds four §8.4 cases: Image Resizer → Merge PDF shows
  the issue and inserts **Images to PDF**; a v1 recipe opens with the same
  `THE DOG SAT.` preview and run output; a default share round-trips with the
  text left out while the opt-in share carries it; and a keyboard-only build
  adds JSON Formatter then JSON to CSV. All existing recipes tests still pass.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm check
  # 18/18 tasks; typecheck, lint, XState guard, toolkit boundary guard and
  # all 1,217 tests passed
  # toolkit 85, flow 34, machines 22, tools 885, web 174, catalog 17

  pnpm build
  # 804 JS chunks and 332 HTML pages audited; static export audit passed
  # entry assets/index-UVRXCK82.js 19.4 KB gzip (budget 20 KB)
  # home 77.8 KB; largest chunk 172.8 KB gzip

  pnpm e2e
  # 432 passed (9.3m), Chromium and dev projects
  ```

- **Deferred:** built-in recipes stay read-only with **Customize** until Phase
  6.8 creates them; the recipe run page and library are Phase 6.7. The editor
  runs on one text/sample input or the files staged in the tab; the stack
  entry point stays on the existing tool pages. No dependency was added.
- **Commit:** `feat(recipes): add the recipe editor`. The tree was clean
  before the change; this record and the implementation are committed together.

## Phase 6.7: Recipe run page and library

- **Library (`/recipes`):** cards carry the recipe name, step icons and names,
  a device-local last-run label, favorite, Edit and Run. Filters cover name,
  description, step names, category and favorites; Import accepts a share link
  or a recipe JSON file. Built-ins have their own section and come from
  `TOOL_INDEX`; until Phase 6.8 defines any, the page says so and keeps the
  import path visible.
- **Run page (`/recipes/mine/:id`):** the input is derived from the first
  active step's `io` — a text pane, a multi-file dropzone, or no input at all.
  Ask-on-run fields render with `FieldControl` and validate before Run. One
  input runs inline with per-step live progress and the final `ResultBlocks`;
  several files on an `each` first step go through `CreateStack` and follow the
  stack inline. The below-fold sections list the steps, how-to, FAQ and related
  recipes. Favorite, share, edit and the primary Run action are in the header.
- **Store and state:** recipes stay in `liteutils-recipes-v2`; favorites and
  last-run times use separate local keys. `persistV2` dispatches
  `RECIPES_CHANGED_EVENT`, so the shell refreshes its rows after a save or
  import. Recipes are device-local and never enter the SSR payload.
- **Search:** the App loads user and built-in rows lazily after hydration and
  keeps them in its model. ⌘K ranks tools first, then saved recipes under a
  "Recipes" group, then categories; Enter follows the same App route as a
  click. Tool pages render "Recipes using this tool" from those rows after
  hydration; the list itself is a lazy chunk.
- **Routes and static shells:** `/recipes/new`, `/recipes/edit/:id` and
  `/recipes/mine/:id/edit` stay on the editor; `/recipes/mine/:id` is the run
  page and `/recipes/:slug` is reserved for built-ins in 6.8. `finalize-static`
  serves the library shell for `/recipes/mine/:id` and adds the same rewrite to
  `_redirects`; the client router reads the id from the path.
- **Entry budget:** the palette and the tool-page recipe list moved into lazy
  chunks, and the palette reports query/close/submit back to the App as
  document events so the shell keeps the authoritative route choice.
  `preloadSearchPalette` and `preloadRecipeSearch` warm both chunks at startup.
  The entry is 18.4 KB gzip (18,856 bytes, budget 20 KB).
- **Tests:** `e2e/recipes.spec.ts` covers the library filters, an inline run
  with an ask-on-run replacement, a two-file stack with per-item status,
  ⌘K search and the tool-page recipe link, plus the existing editor, chain, v1,
  share and keyboard cases. `workspace.spec.ts` and `offline-phase1.spec.ts`
  now build and run recipes through the library and run page instead of the old
  builder, and `catalog.spec.ts` expects the library heading at `/recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm check
  # 18/18 tasks; typecheck, lint, XState guard, toolkit boundary guard and
  # all 1,219 tests passed
  # toolkit 85, flow 34, machines 22, tools 885, web 176, catalog 17

  pnpm build
  # 811 JS chunks and 332 HTML pages audited; static export audit passed
  # entry assets/index-BBYBLimJ.js 18.4 KB gzip (18,856 bytes; budget 20 KB)
  # home 77.1 KB; largest chunk 175.2 KB gzip

  pnpm e2e
  # 428 passed (9.6m), Chromium and dev projects
  ```

- **Deferred:** built-in definitions, the `/recipes/<slug>` prerender and
  category grouping inside the built-in section arrive with Phase 6.8. The old
  `pages/RecipePage.ts` remains on disk but is no longer imported; Phase 6.9
  deletes it. No dependency was added.
- **Commit:** `feat(recipes): add the recipe library and run page`. The tree
  was clean before the change; this record and the implementation are committed
  together.

## Phase 6.8: Built-in recipes as public pages

- **Package and contract:** `packages/recipes` holds one `defineRecipe` file
  per public recipe and exports `BUILTIN_RECIPES`, `getBuiltinRecipe` and
  `BUILTIN_RECIPE_SLUGS`. `defineRecipe` lives in `@liteutils/toolkit` and
  imports only toolkit-safe types, so the package stays UI-free. The catalog
  generator loads the definitions, validates every field/value, `ask` id,
  port, output placeholder and copy rule, then appends `kind: "recipe"`
  entries. A broken built-in fixture fails `pnpm test:catalog`.
- **The twelve public recipes:** `/recipes/clean-dataset` (Clean Up a
  Dataset), `/recipes/redact-and-tidy` (Redact and Tidy Text),
  `/recipes/title-workshop` (Title Workshop), `/recipes/json-handoff` (JSON
  Handoff), `/recipes/publish-ready-screenshot` (Publish-Ready Screenshot),
  `/recipes/redact-and-flatten` (Redact and Flatten a PDF),
  `/recipes/podcast-episode` (Podcast Episode Prep),
  `/recipes/web-ready-images` (Make Images Web-Ready),
  `/recipes/pdf-to-social-images` (PDF Pages to Shareable Images),
  `/recipes/private-photo-pack` (Private Photo Pack),
  `/recipes/photo-album-pdf` (Photo Album PDF) and
  `/recipes/watermarked-pdf` (Watermarked Share Copy). The first seven carry
  the same intent as the frozen v1 starters; the other five are new.
- **Legacy exception:** `redact-and-flatten` is the only recipe with a legacy
  step. Its `pdf-redact` step sets `allowLegacy: true` and supplies all seven
  frozen manifest fields as strings (`search`, `matchCase`, `wholeWord`,
  `pages`, `dpi`, `padding`, `outputName`); the generator validates each one
  against the frozen manifest before planning the step. Native steps cannot
  set `allowLegacy`, and ordinary saved recipes cannot reach it. `pdf-redact`
  itself was not ported.
- **Audio migration:** a normalizer-only map,
  `LEGACY_RECIPE_TOOL_TARGETS = { "audio-trimmer": "extract-audio" }`, moves a
  saved `audio-trimmer` recipe step to the live `extract-audio` preset and
  applies its `legacyOptions`. It is deliberately not a `legacySlugs` entry,
  so `/tools/audio-trimmer` still belongs to the frozen page.
- **Public pages:** `/recipes/<slug>` is in `PRERENDER_PATHS` and the sitemap,
  and `entry-server` preloads `RecipeRunPage` before prerendering. The
  synchronous initial model reads the authored definition, so H1, canonical,
  description meta, the intro paragraph, steps, how-to and FAQ are in the
  static HTML. Hydration materializes preset defaults and locked values for
  the run controls.
- **Customize, library and search:** built-in cards and run pages offer
  **Customize**, which normalizes and saves an editable user copy under a new
  id; the public recipe stays read-only and is never written to storage. The
  library and ⌘K read the definitions/index and show built-ins beside saved
  recipes. Recipe entries are excluded from `TOOL_INDEX`, tool lookup, counts,
  category pages, ranking and the planner through `RECIPE_INDEX`, `getRecipe`
  and `recipeHref`.
- **Store and routes:** starters are no longer seeded; a fresh device starts
  with an empty personal library while built-ins come from the catalog. An
  exact v2 starter copy saved by an earlier device remains visible until the
  visitor removes it. `finalize-static` copies each `recipes/<slug>.html` to
  `recipes/<slug>/index.html`, and the build audit checks those pages
  separately from `/tools/<slug>`.
- **Deferred:** a scanned-PDF-to-searchable-text recipe is not included
  because this phase has no OCR or PDF-to-text implementation, and public copy
  does not claim one. The social-image addition is represented by the
  single-size `pdf-to-social-images` recipe, not a multi-size fan-out. No
  network call or runtime dependency was added.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm catalog:check
  # pages 157 · implementations 132 · legacy 8 · recipes 12

  pnpm check
  # 15/15 typecheck tasks and 20/20 test tasks; lint, XState guard,
  # toolkit boundary guard and all tests passed
  # toolkit 85, recipes 2, flow 35, machines 22, tools 885, web 180,
  # catalog 23

  pnpm build
  # 811 JS chunks and 356 HTML pages audited; static export audit passed
  # entry assets/index-pZY1IflK.js 18.4 KB gzip (budget 20 KB)
  # home 77.1 KB; largest chunk 175.2 KB gzip

  pnpm e2e
  # 587 passed (9.2m), Chromium and dev projects
  ```

- **Commit:** `feat(recipes): add public built-in recipe pages` follows the
  foundation commit `feat(recipes): add the built-in recipe package`. The tree
  was clean before Phase 6.8; both records and the implementation are
  committed together.

## Phase 6.9: Remove the old recipe and stack pages

- **Date:** 2026-12-07. **Gate:** the tree was clean at HEAD `144cab6`
  (`feat(recipes): add public built-in recipe pages`); Phase 6.8 was complete.
- **Old pages:** deleted `apps/web/src/pages/RecipePage.ts` and
  `apps/web/src/pages/StackPage.ts` with their local `Model` and tagged
  `Message` enums. `/recipes` and `/stacks` already resolve only to the new
  pages (`RecipesLibrary`, `RecipeRunPage`, `StacksInbox`, `StackDetail`);
  `App.ts`, `entry-client.ts` and `routes.ts` were checked and needed no route
  change. The shared library/run-page chunk barrel `RecipePages.ts` became
  `pages/Recipes.ts`, so no `RecipePage` substring remains in `apps/` or
  `packages/`.
- **Transforms:** deleted `apps/web/src/recipeTransforms.ts` and its test, and
  deleted the frozen fallback copy `apps/web/src/flow/frozenTransforms.ts`.
  `makeStepRunner` no longer executes `legacy-transform` steps and the editor
  preview no longer applies one. `LEGACY_TRANSFORM_TARGETS` stays in
  `packages/flow/src/legacyTransforms.ts`; all eight v1 operations (`trim`,
  `uppercase`, `lowercase`, `collapse-spaces`, `remove-blank-lines`,
  `dedupe-lines`, `sort-lines`, `replace`) retarget in `normalizeRecipe` to
  `text-cleaner`, `case-converter`, `remove-duplicate-lines`, `sort-lines` or
  `find-replace`. The planner's synthetic `legacy-transform` entry is gone, so
  an operation with no mapping stays transitional and reports `unknown-tool`.
  The frozen recipe panel's v1 step labels moved to
  `apps/web/src/flow/legacy.ts` (display only).
- **Tests:** `apps/web/src/flow/fixtures.test.ts` now asserts all eight
  mappings with explicit expected output, and
  `packages/flow/src/recipe.test.ts` asserts an unmapped or malformed
  transform becomes `unknown-tool`. The old `applyTransform` unit test was
  deleted with its module.
- **Commands:** `commands/Recipe.ts` and `commands/Stack.ts` remain as the
  Phase 6.x thin adapters for the frozen `ToolPageFrame` recipe panel and the
  App/SSR layers. `commands/Recipe.ts` now reuses `legacyStepName` instead of a
  second transform-label copy.
- **Machine:** `workspaceOrchestratorMachine` no longer carries a `chain`:
  context uses `selectedTool`, `APPEND_STEP` became `RETAIN`, the
  `routingSuggestions → active` states and the quota warning/evict path keep
  working without a step list. `docs/ARCHITECTURE.md` describes the
  chain-free responsibility.
- **Docs:** CONTRACTS §11.5 rule 5 now states there is no transform execution
  fallback.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm check
  # 15/15 typecheck tasks, 20/20 test tasks, 0 cached; lint, XState guard,
  # toolkit boundary guard passed
  # toolkit 85, recipes 2, flow 35, machines 22, tools 885, web 172,
  # catalog 23 = 1,224 tests passed

  pnpm build
  # 811 JS chunks and 356 HTML pages audited; 175 nested routes finalized
  # entry assets/index-hxjfwP0I.js 18.4 KB gzip (budget 20 KB)
  # home 77.1 KB (budget 120 KB); largest chunk 175.2 KB gzip
  # the Recipes lazy chunk is 19.15 KB gzip; no old page chunks remain

  pnpm e2e
  # 587 passed (9.5m), Chromium and dev projects, exit 0

  pnpm catalog:check
  # pages 157 · implementations 132 · legacy 8 · recipes 12

  grep -rn "RecipePage\|StackPage\|applyTransform" apps packages \
    --exclude-dir=node_modules --exclude-dir=dist --exclude='*.map'
  # no matches (exit 1)

  grep -rn "chain" packages/machines/src/workspaceOrchestratorMachine.ts \
    packages/machines/test/workspaceOrchestrator.test.ts
  # no matches (exit 1)
  ```

- **Runtime dependencies:** none added, removed or upgraded.
- **Commit:** `refactor(web): remove the legacy recipe and stack pages`. This
  record is part of that commit; the final hash is reported in the handoff
  because a commit cannot embed its own hash.

### Phase 6 sign-off

- **Date:** 2026-12-07. **Gate:** the tree was clean at HEAD `5048273`
  (`refactor(web): remove the legacy recipe and stack pages`); Phase 6.9 was
  complete and Phase 7 had not started.
- **Rule applied:** REARCHITECTURE §1.4: `pnpm check` before the commit, plus
  `pnpm build` (with `scripts/audit-build.mjs`), the catalog check and the full
  `pnpm e2e` before phase sign-off. Commands ran under Node `v26.14.0`, pnpm
  `12.26.0`, Vite `8.4.1` and Playwright `1.65.2`. `TURBO_FORCE=true` was used
  for `check` and `build`, so neither came from the Turbo cache.
- **Step-record review:** 6.1 and 6.3-6.9 have their own records. **6.2 has no
  standalone PROGRESS entry** even though commit `a50e006`
  (`feat(stacks): add the tray, inbox and detail pages`) contains it; its
  Done-when was verified here from the committed e2e suite. This is a
  documentation gap, not an implementation gap.

#### Step audit (Done-whens)

- **6.1:** `packages/machines/test/stackQueue.test.ts` has 12 cases with a fake
  `StepRunner`, an in-memory store and a fake clock: FIFO across stacks, the
  concurrency cap, the memory guard, one oversize item alone, pause/resume,
  cancel, per-item retry, blocked fan-in with both choices, skip-failed,
  restart interruption and seven-day retention. `stackStore.test.ts` has 10
  cases for persisted input/output, reload, batched saves, pruning, quota,
  memory-only stacks and the IndexedDB fallback. Lint, the XState guard and the
  toolkit boundary guard pass.
- **6.2:** commit `a50e006` added `StackTray`, `/stacks` (`StacksInbox`) and
  `/stacks/:id` (`StackDetail`) and their routes; only the `/stacks` shell is
  prerendered. `e2e/stacks.spec.ts` has 15 cases and covers navigation while a
  stack runs, reload after completion (all six outputs survive), reload during
  a run (`interrupted` then Retry), corrupt-file isolation and only-that-item
  retry, Pause/Resume/Cancel, blocked fan-in, and a 20-image long-task run.
- **6.3:** the five entry-point cases pass: a one-file job fed a folder with
  relative paths, a multi-file drop on a one-file job, the header overflow
  picker, Desk multi-select, and the home multi-file drop. Each creates a
  stack that reaches `done`.
- **6.4:** `deliver.test.ts` plans and zips **200 synthetic outputs across
  `alpha/`, `beta/` and `gamma/`** and checks the archive paths, naming tokens,
  collisions, combined root output and compression choice. The browser case
  downloads a six-image ZIP, checks every entry, and repeats with folder-picked
  `photos/day-one` and `photos/day-two` paths.
- **6.5:** `chainSession.test.ts` (5 cases) covers fit, typed-value staging,
  reload readback, breadcrumb truncation, save and unique names. The committed
  e2e case covers JSON Formatter → JSON to CSV and proves the session survives
  reload but not a new tab. The save-and-rerun half was checked separately
  below because the committed e2e file no longer contains it.
- **6.6:** `editor.test.ts` (3 cases) covers a synchronous compute preview, v1
  normalization and share omission. The four browser cases pass: incompatible
  Image Resizer → Merge PDF plus the Images to PDF bridge, a v1 recipe opening
  with its text output, share round-trip with text omitted by default, and a
  keyboard-only two-step build.
- **6.7:** nine recipe browser cases pass: library filtering and an inline run
  with ask-on-run, a built-in page plus Customize, several files on an `each`
  recipe becoming a background stack, ⌘K search and tool-page recipe links.
  `workspace.spec.ts` also runs a saved recipe, reloads it and runs it offline.
- **6.8:** `pnpm test:catalog` has 23 tests, including the broken built-in
  fixtures. `e2e/pages.spec.ts` generates one contract per index entry (157) and
  `e2e/catalog.spec.ts` walks every built-in public page. The catalog reports
  **12 recipes**; all 12 are in the sitemap, have their own page, H1, canonical
  URL, description, run-ready control, how-to and FAQ. The five later-added
  recipes and the single legacy `pdf-redact` exception are present as recorded
  in 6.8.
- **6.9:** `pnpm check`, `pnpm build` and `pnpm e2e` pass. The old identifiers
  and modules are gone, the transform fallback is gone and
  `workspaceOrchestratorMachine` no longer carries a chain (commands below).

#### Uncached check

```sh
TURBO_FORCE=true pnpm check
```

Observed (exit 0, **35 s** wall clock):

```text
typecheck: 15 successful, 15 total; 0 cached; 2.5 s
lint: 0 errors (the existing warning baseline only); XState/Effect guard passed;
      toolkit boundary guard passed (9 toolkit files, 132 meta files)
test: 20 successful, 20 total; 0 cached; 13.4 s
      toolkit 85 (4 files) + recipes 2 (1 file) + flow 35 (4 files)
      + machines 22 (4 files) + tools 885 (147 files) + web 172 (30 files)
      + catalog 23 (1 file) = 1,224 passed, 0 failed or skipped
```

#### Build and static export audit

```sh
TURBO_FORCE=true pnpm build
pnpm audit:build
```

Observed (build exit 0, **11 s**; audit exit 0, **1 s**):

```text
[liteutils] wrote 3 static files for 180 prerender paths
            (145 tools, 12 recipes, 14 categories)
[liteutils] finalized 175 nested route(s) as index.html
[liteutils] audited 811 JS chunks and 356 HTML pages for local-only resources
[liteutils] largest chunk assets/vendor-effect-CrJR_DDD.js at 175.2 KB gzip
[liteutils] entry assets/index-hxjfwP0I.js at 18.4 KB gzip (budget 20 KB)
[liteutils] home index.html at 77.1 KB (budget 120 KB)
[liteutils] static export audit passed
```

#### Catalog

```sh
pnpm catalog:check
# pages 157 · implementations 132 · legacy 8 · recipes 12

pnpm test:catalog
# 1 file, 23 tests passed (0.6 s)
```

#### Full end-to-end suite

```sh
pnpm e2e
```

Observed (exit 0, **594 s / 9.9 m**, one worker, no retries):

```text
Running 587 tests using 1 worker
  587 passed (9.9m)
```

The suite included both projects. Key per-file counts: compute 159, pages 157,
catalog 151, jobs 47, stacks 15, recipes 9, file-tools 8, workspace 7, shell 6,
dev/job 6, desk 6, PWA 3, favorites 3, live-tools 2, home 2, offline-phase1 1,
legacy-tools 1, fields 1, dev/fields 1, dev/blocks 1, blocks 1.

#### Stack, recipe and page suites

```sh
pnpm --filter @liteutils/web exec vitest run \
  src/stacks/stackStore.test.ts src/stacks/entry.test.ts \
  src/stacks/toolFit.test.ts src/stacks/deliver.test.ts \
  src/flow/chainSession.test.ts src/flow/editor.test.ts \
  src/flow/fixtures.test.ts src/recipes/builtins.test.ts \
  src/recipeStore.test.ts
# 9 files, 47 tests passed (2.7 s)

pnpm --filter @liteutils/machines exec vitest run test/stackQueue.test.ts
# 1 file, 12 tests passed (1.0 s)

pnpm exec playwright test e2e/stacks.spec.ts e2e/recipes.spec.ts \
  e2e/pages.spec.ts --project=chromium
# 181 passed (1.1 m): 15 stacks + 9 recipes + 157 prerendered pages
```

#### Chain save-and-rerun proof

The committed chain e2e covers navigation, reload and a new tab, but it does
not click **Save as recipe** and rerun the saved recipe. A temporary Playwright
spec did exactly the §8.4 check once and was then deleted:

```sh
pnpm exec playwright test e2e/zz-signoff-chain.spec.ts --project=chromium
# 1 passed (22.2 s)
```

It filled JSON Formatter with `{"name":"Ada","age":36}`, followed **Then → JSON
to CSV**, clicked **Save as recipe**, saw
`Saved “JSON Formatter → JSON to CSV” to Recipes.`, opened the saved recipe
from `/recipes`, pasted the same JSON and ran it to `name,age` / `Ada,36`.
`e2e/zz-signoff-chain.spec.ts` was removed before the commit; the committed
suite is unchanged.

#### Grep and fallback checks

```sh
grep -rn "RecipePage\|StackPage\|applyTransform" apps packages \
  --exclude-dir=node_modules --exclude-dir=dist --exclude='*.map'
# no matches (exit 1)

grep -rn "chain" packages/machines/src/workspaceOrchestratorMachine.ts \
  packages/machines/test/workspaceOrchestrator.test.ts
# no matches (exit 1)

find apps packages -path '*/node_modules' -prune -o \
  \( -name recipeTransforms.ts -o -name frozenTransforms.ts \
     -o -name RecipePage.ts -o -name StackPage.ts \) -print
# no files
```

`legacy-transform` still appears only as the transitional flow type, a display
label and tests; `makeStepRunner` and the editor preview have no branch that
executes it, and all eight v1 operations retarget in `normalizeRecipe`. No
`RecipePage`, `StackPage`, `recipeTransforms` or `frozenTransforms` chunk is in
`apps/web/dist/assets`.

#### Artifacts and budgets

| Measurement                     | Result                                                               |
| ------------------------------- | -------------------------------------------------------------------- |
| Entry chunk                     | `assets/index-hxjfwP0I.js`, 18,884 B gzip (18.44 KiB; budget 20 KB)  |
| Home `index.html`               | 78,986 B raw / 77.1 KB (budget 120 KB)                               |
| JS chunks / HTML pages          | 811 / 356                                                            |
| Prerender paths / nested routes | 180 (145 tools, 12 recipes, 14 categories) / 175                     |
| Catalog                         | 157 pages, 132 implementations, 8 legacy, 12 recipes                 |
| Recipe pages and sitemap        | 12 public pages + `/recipes/new` shell; 180 sitemap URLs, 12 recipes |
| Implementation chunks           | 132, **0.43-2.65 KiB gzip**, 0 over 60 KB                            |
| Largest implementation          | `sql-formatter` 2.65 KiB gzip                                        |
| Lazy recipe chunks              | `Recipes` 18.71, editor 11.27, `StackDetail` 5.67 KiB gzip           |
| Eager flow chunk                | 5.59 KiB gzip; `StackTray` is a separate 2.66 KiB lazy chunk         |
| Largest JS chunk                | existing `vendor-effect` 175.2 KB gzip                               |

The 12 sitemap recipes are `clean-dataset`, `json-handoff`,
`pdf-to-social-images`, `photo-album-pdf`, `podcast-episode`,
`private-photo-pack`, `publish-ready-screenshot`, `redact-and-flatten`,
`redact-and-tidy`, `title-workshop`, `watermarked-pdf` and
`web-ready-images`. A script checked all 12 pages for H1, canonical,
description, run-ready markup, how-to and FAQ and found **0 failures**.

#### Known gaps and deferred items

- **6.2 record:** no standalone PROGRESS section exists for the tray/inbox/detail
  commit `a50e006`. The implementation and its e2e checks are present; the
  record should be backfilled when the plan is next edited.
- **6.5 committed coverage:** the save-and-rerun chain check is not in
  `e2e/recipes.spec.ts`; it passed in the temporary spec above. Add it as a
  permanent e2e case in a later testing pass.
- **Per-tool raw HTML budget:** REARCHITECTURE §7 lists a 60 KB raw
  `index.html` target, but `scripts/audit-build.mjs` enforces only the entry,
  home and local-resource checks. **88 of 145 tool pages exceed it**, led by
  `unit-converter` at 143.0 KB raw (recipe pages stay at 42.2 KB or less).
  This is the same unenforced gap Phase 4 recorded (it had 12 pages over); its
  enforcement and any markup reduction remain deferred to the §8.3 budget pass.
- **Eager generated catalog:** `assets/src-Blirgd5D.js` holds the eager catalog
  at 293,337 B raw / **62,657 B gzip (61.19 KiB)**, above the §7 45 KB
  eager-search target. It is a shared chunk, not an implementation chunk, and
  no Phase 6 Done-when depends on it; the Phase 4/5 registry watch continues.
- **UI_SPEC §6:** the first-control-within-three-Tabs clause and the
  axe/Lighthouse baseline were not rerun; both are the pre-existing Phase 3.2
  gaps and were not changed by Phase 6.
- **Safari OPFS:** the stack store still relies on the spike 0.5 Chromium and
  Firefox evidence; Safari remains unverified and the IndexedDB/memory
  fallbacks are the production guard.
- **6.8 content deferrals:** no scanned-PDF-to-searchable-text recipe (no OCR or
  PDF-to-text implementation) and the social-image recipe is single-size, as
  recorded in 6.8.
- **Phase 7 was not started.** No workspace host, studio page or new dependency
  was added.

#### Outcome

- **Phase 6 sign-off passed with the gaps above.** All 6.1-6.9 Done-whens hold
  against the committed implementation; 6.2's missing record and 6.5's missing
  permanent save-and-rerun case are documentation/coverage gaps, not product
  failures. No check was weakened and no source, test or config file changed
  for this sign-off.
- The tree was clean before and after the runs. Only this record changes in the
  sign-off commit; the dist output, Playwright reports and test results are
  ignored build artifacts.
- **Commit:** `docs(plan): record Phase 6 sign-off`. This record cannot embed its
  own hash; the final hash is reported in the handoff because a commit cannot
  embed its own hash.

## Phase 7.1: Workspace host and the page organizer

- **Date:** 2026-12-07. **Starting point:** clean HEAD `54a58a1`
  (`docs(plan): record Phase 6 sign-off`). The foundation is commit `2503e7b`
  (`feat(workspace): add the workspace host and batch contract`); the reference
  port is the implementation commit named below. This batch ports only
  `pdf-organizer`; no other workspace, studio or preset is added.
- **Component contract:** `packages/toolkit/src/workspace.ts` now owns the
  plain values shared by the host and an implementation:
  `WorkspaceStagedFile` (id, name, size, mime and the exact `File` bytes),
  `WorkspaceAction`, `WorkspaceStatus`, `WorkspaceInvocation`,
  `WorkspaceComponentProps`, `WorkspaceComponentEvents` and the tagged
  `WorkspaceComponentEvent`. The toolkit stays UI-free; `packages/tools` may
  import `effect`/`effect/ui` in `Workspace.ts` (CONTRACTS §6).
- **Batch lane:** `WorkspaceDefinition.batch` is now
  `WorkspaceBatch<F> { runsIn: "worker" | "main"; run }`, matching a job's
  `runsIn` and signature. `asRunnableDefinition`, `jobRunner`, the job worker,
  and `flow/stepRunner` route a workspace batch through the same pooled main or
  worker path as a job. The organizer uses `runsIn: "worker"` for recipes and
  stacks; its editor Export runs the same pdf-lib helper on the main thread.
- **Host:** `WorkspaceHost` and `WorkspaceHostLoader` load the implementation
  and component lazily, one cached host per page slug. `LoadWorkspaceFiles`
  resolves the shell's staged ids to exact `File` bytes through
  `FileWorkspace`; a missing id is skipped. The host renders the shared
  `ToolHeader`, the component's header actions, its one status line, and
  `ResultBlocks` for `OutputsReady` (Download and Save to Desk). It owns object
  URLs for file blocks, the empty dropzone/sample/paste state, notices, the
  new-file/empty reset and the output area. `ToolPage` branches to
  `workspaceHostFor(slug)` for a generated workspace entry. The host text is
  generic (`Add PDFs to start`, `Reading the file`, `Output`) so the next
  workspace inherits it unchanged.
- **Organizer definition:** `packages/tools/src/pdf-organizer/meta.ts` keeps
  the legacy slug and option ids, `order` and `outputName`, their defaults
  `1, 3, 2` and `organized.pdf`, the legacy page description and FAQ, and
  `legacyOptions`; it declares no `legacySlugs`. It accepts one PDF, produces
  one PDF, uses the global PDF sample, category `pdf`, icon `list`, three new
  how-to steps and five search keywords.
- **Shared logic:** `organize.ts` exposes `parsePageOrder` (numbers, ranges,
  `odd`, `even`, `all`, duplicates, bounds errors) and
  `organizeLoadedPdf`/`organizePdfFile`. The copy loop is pdf-lib only and
  keeps the frozen receipt wording: `Reordered N pages into M pages: …`,
  removed pages, the duplicate-page note, and `Saved name (size).` The batch
  and the editor call the same function.
- **Editor:** `Workspace.ts` is an `effect/ui` `Html.component` with the host
  prop/event schemas. It renders up to 80 pdfjs page thumbnails at 36 DPI,
  then a `SortableList` grid with a drag handle, keyboard reorder, Delete,
  Reset order and an output-name field. The host sends `invoke` with a nonce
  when the header Export action is clicked; the component reacts once and
  emits `ActionsChanged`, `StatusChanged` and `OutputsReady`. Test ids:
  `workspace-pdf-organizer`, `workspace-page-grid`, `workspace-page`,
  `workspace-output-name`, `workspace-reset-order`, `workspace-remove-page`.
- **Catalog and copy:** the generator now reports **157 pages · 133
  implementations · 7 legacy · 12 recipes**. The existing `pdf-organizer` slug
  moved from `legacy` to `workspace`; the generated entry has `impl:
"pdf-organizer"`, one-PDF in/out, `icon: "list"`, the new keywords and the
  legacy description. `legacyOptions` keeps old recipe steps opening.
- **Tests:**
  - `packages/tools/src/pdf-organizer/pdf-organizer.test.ts` has 7 cases:
    definition/defaults/accepts/produces/FAQ/how-to, `legacyOptions` defaults
    and values, number/range/odd/even/duplicate parsing, empty/out-of-range
    errors, a four-page reorder with deletion and naming, the duplicate-page
    receipt, and invalid file/text input. The exported bytes are reopened with
    pdfjs and the page text proves the new order.
  - `apps/web/src/flow/stepRunner.test.ts` adds the workspace batch case: a
    `runsIn: "worker"` workspace is sent to the pool, not executed on the main
    thread.
  - `e2e/workspace.spec.ts` adds the scripted reference flow: sample PDF →
    three page cards → keyboard reorder page 2 above page 1 → delete page 3 →
    Export → `Reordered 3 pages into 2 pages: 2, 1.` → status line → Save to
    Desk is offered → Download is `organized.pdf`.
  - `e2e/shell.spec.ts` covers `pdf-organizer` in the 1440 px top-of-workspace
    check and the 390 px Choose-file check. `e2e/catalog.spec.ts` now expects
    the workspace host (not the frozen workbench) for a ported workspace.
  - The pre-existing `svg-to-png` job e2e now waits for the hydrated SVG
    default before pressing Rasterize; the full suite had exposed that race.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm check
  # 20/20 test tasks and 15/15 typecheck tasks passed; typecheck, lint,
  # XState guard and toolkit boundary guard passed.
  # toolkit 85 (4 files), flow 35 (4), machines 22 (4), tools 892 (148),
  # web 176 (31), recipes 2 (1), catalog 23 (1) = 1,235 tests passed.

  pnpm catalog:check
  # pages 157 · implementations 133 · legacy 7 · recipes 12
  pnpm test:catalog
  # 23 passed

  TURBO_FORCE=true pnpm build
  # 180 prerender paths (145 tools, 12 recipes, 14 categories);
  # 175 nested routes, 824 JS chunks, 356 HTML pages audited;
  # entry assets/index-Cm4VqQkC.js 18.8 KB gzip (budget 20 KB);
  # home index.html 77.2 KB (budget 120 KB);
  # largest chunk `vendor-effect` at 175.2 KB gzip;
  # static export audit passed.

  pnpm e2e
  # 588 passed (9.6m), one worker, no retries
  ```

- **Implementation size:** the page-loaded organizer definition is 0.93 KB raw
  / 0.55 KB gzip; the lazy editor chunk is 9,805 B raw / 3,650 B gzip
  (3.56 KiB). Both are well inside the 60 KB implementation budget. The worker
  build also emits its own 206.59 KB raw / 67,969 B gzip copy of `effect/ui`
  for the unexecuted lazy component import; pages do not request it, but the
  PWA precache currently includes it. This is the same worker-graph split that
  Phase 7.2 should remove when the batch loader is separated from the editor
  loader.
- **Known gaps:** the UI_SPEC §6 keyboard-first-control and axe/Lighthouse
  baseline are the pre-existing Phase 3.2 gaps recorded in the Phase 6
  sign-off; the new top-of-workspace, 390 px and named-shell-control checks
  pass. Only the first workspace is ported, as planned; no other studio or
  preset is touched.
- **Outcome:** Phase 7.1 holds. A lazy workspace host receives exact staged
  bytes, a header Export action returns a Result, and the reference page
  reorders, deletes and exports locally with worker/main batch parity. The
  tree was clean before the work; the foundation and implementation commits
  are separate, and this record is committed after them. The implementation
  commit is `eacd0c4` (`feat(tools): port pdf-organizer as the reference
workspace`); this record cannot embed its own hash.

## Phase 7.2: The remaining frozen workspaces

- **Date:** 2026-12-07. **Starting point:** clean HEAD `104b62d`
  (`docs(plan): record Phase 7.1`), with the workspace host and reference
  organizer from `2503e7b` and `eacd0c4`. This batch ports the seven remaining
  frozen workspace slugs, one implementation commit each:
  `954a212` image-crop, `58660b8` voice-recorder, `93bd5b2` video-trim,
  `e400b2e` audio-trimmer, `3245f03` screenshot-studio, `15f236d` pdf-sign and
  `92bc9b6` pdf-redact. No Phase 8 inventory implementation is added.
- **Catalog progression:** the generator reported **157 pages · 134
  implementations · 6 legacy · 12 recipes** after image-crop, then 135/5,
  136/4, 137/3, 138/2, 139/1 and finally **157 pages · 140 implementations ·
  0 legacy · 12 recipes** after pdf-redact. Every port kept its old slug as
  the preset slug and moved that slug from `legacy` to `workspace`.
- **Shared contract:** every port is a `defineWorkspace(meta, { component,
batch })` with a lazy `Workspace.ts`, the host prop/event schemas, and a batch
  that calls the same exported helper as the editor. Canvas, Web Audio and
  pdf.js work stays on the main thread; pdf-sign's pure pdf-lib stamping uses
  the worker pool. The host still owns staged bytes, actions, status, object
  URLs, `OutputsReady` and Download/Save to Desk; no new host was created.
- **image-crop:** the ratio choices (`1:1`, `4:3`, `3:2`, `16:9`, `9:16`,
  `4:5`, `3:4`, `2:3`), `offsetX`/`offsetY` ids, 0–100 range and 50% defaults
  are unchanged. The editor previews the crop box and the export uses the
  frozen receipt and `-crop-<ratio>.png` name. `runsIn: "main"`. The e2e
  selects 16:9, sets the horizontal offset to 0 and downloads
  `sample-crop-16x9.png` after checking the 640×420 → 640×360 receipt.
- **voice-recorder:** the duration and quality ids keep their defaults, but
  the definition deliberately has no `accepts`, `sample`, `produces` or
  `batch`: the microphone is the source, so it cannot be a recipe step, stack
  input or file drop. `WorkspaceHost` now mounts a no-input component instead
  of the empty choose-files state. A unit test in `apps/web` asserts
  `asRunnableDefinition` rejects it, and the e2e records one second from the
  fake microphone, checks `Recorded 1.0 s from the microphone.` and downloads
  the `memo.webm|m4a|ogg` take.
- **video-trim:** start, end, quality and frame-rate ids stay live; the
  editor loads metadata, previews the clip and draws a timeline. `runsIn:
"main"` and the batch uses the shared `recordClip` path, with end `0`
  meaning the end of the file. The e2e sets the end to one second, exports
  `sample-trim.webm` and checks `Kept 0:00.0 → 0:01.0 (1.0 s).` plus the
  download name.
- **audio-trimmer:** the waveform editor keeps `start`/`end` (0.1-second
  steps, end 0 keeps the rest) and writes the selected PCM as a 16-bit WAV at
  the source sample rate. `runsIn: "main"`. The transitional
  `LEGACY_RECIPE_TOOL_TARGETS["audio-trimmer"]` retarget to `extract-audio`
  was removed; saved audio-trimmer recipe steps now normalize to the native
  workspace, and `packages/flow/src/recipe.test.ts` covers that retarget. The
  e2e trims 0.5–1.5 s and downloads `sample-trim.wav`.
- **screenshot-studio:** padding, background, caption, shadow and radius keep
  their ids, defaults and ranges. The new live frame preview shares
  `frameMetrics` with the exporter, which still writes a PNG with the frozen
  receipt and `-framed.png` name. `runsIn: "main"`. The e2e adds the caption
  “Hello”, checks the exact 688×543 framed receipt and downloads
  `sample-framed.png`.
- **pdf-sign:** signature, page, position, size, style, signature line, date,
  ink colour and output name are unchanged, including negative page numbers
  (-1 is the last page). The editor renders the selected page and overlays the
  typed signature; the batch is `runsIn: "worker"` and uses pdf-lib standard
  fonts only. Unit tests reopen the export and prove the signature text is on
  page 2 and not on pages 1 or 3; the e2e signs page 2 at bottom-left and
  downloads `signed.pdf`.
- **pdf-redact:** search, match case, whole words, pages, DPI, padding and
  output name keep their ids and defaults. The preview burns the black boxes
  into the first matched page; Export repeats the search on every selected
  page, rasterises matched pages at the chosen DPI and copies the rest, so the
  removed words are no longer selectable text. `runsIn: "main"`. The shared
  `_shared/pdfRender.ts` now exports `pageTextItems`, `pdfTextBoxOf`,
  `findPdfTextBoxes` and `pdfCanvasBoxOf`, copied from the frozen job. The
  `allowLegacy` flag was removed from the `redact-and-flatten` recipe and
  `packages/recipes/test/builtins.test.ts` now expects no legacy steps; a
  pdf-redact unit test decodes the saved string values
  (`matchCase: "false"`, `dpi: "150"`, …) through the native fields, so old
  recipes still open. The e2e searches the sample, finds one match on page 1,
  exports `redacted.pdf` and checks the flattening receipt.
- **Host and catalog tests:** `apps/web/src/App.test.ts` now smoke-tests a
  ported workspace page instead of the deleted legacy workbench case;
  `apps/web/src/Catalog.test.ts` asserts the frozen manifest is still readable
  behind the native entry, loads pdf-redact as a workspace, and asserts no
  generated entry has `kind: "legacy"`. `e2e/legacy-tools.spec.ts` was reduced
  to one integrity test: all 144 frozen manifests resolve to a native host or
  an explicit redirect, and the generated index has zero legacy entries.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  TURBO_FORCE=true pnpm check
  # 20/20 tasks, 0 cached. Tests: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 929, web 183, catalog 23 = 1,279 passed.

  pnpm catalog:check
  # pages 157 · implementations 140 · legacy 0 · recipes 12
  pnpm test:catalog
  # 23 passed

  TURBO_FORCE=true pnpm build
  # 180 prerender paths (145 tools, 12 recipes, 14 categories);
  # 175 nested routes, 880 JS chunks, 356 HTML pages audited;
  # entry assets/index-BVCi6QF7.js 18.7 KB gzip (budget 20 KB);
  # home index.html 77.2 KB (budget 120 KB);
  # largest chunk vendor-effect at 175.2 KB gzip;
  # static export audit passed.
  pnpm audit:build
  # same audit: 880 chunks, 356 pages, local-only static export passed.

  pnpm e2e
  # 589 passed (9.7m), one worker, no retries. The seven new workspace cases
  # and the legacy-tools integrity case are in that run.

  pnpm --filter @liteutils/tools exec vitest run src/image-crop \
    src/voice-recorder src/video-trim src/audio-trimmer src/screenshot-studio \
    src/pdf-sign src/pdf-redact
  # 7 files, 37 tests passed.
  pnpm --filter @liteutils/flow exec vitest run src/recipe.test.ts
  # 9 passed.
  pnpm --filter @liteutils/web exec vitest run src/flow/workspaceBatches.test.ts
  # 7 passed.
  pnpm --filter @liteutils/recipes exec vitest run
  # 2 passed.
  ```

- **Legacy evidence:** a generated-index probe printed `legacy entries: 0` and
  `kind=workspace impl=<slug>` for all seven slugs
  (`image-crop`, `voice-recorder`, `video-trim`, `audio-trimmer`,
  `screenshot-studio`, `pdf-sign`, `pdf-redact`). A grep across
  `apps/web/src/hosts`, `apps/web/src/flow`, `packages/flow/src`,
  `packages/tools-catalog/src/loaders.ts` and the generated registry found no
  remaining per-slug legacy branch; the only hits are the generated native
  imports. The frozen compatibility maps
  (`toolIcons.ts`, `toolUi.ts`, `scripts/catalog-data/`,
  `packages/tools-catalog/src/impl/`) remain until Phase 9 by design.
- **Deferred gaps:** the Phase 8 inventory implementations that were never
  live pages (`photo-editor`, `video-editor`, `recorder`, `meme-generator`, a
  combined `pdf-editor`/studio, and the rest of the ~420 proposed pages) are
  not part of this batch; their presets land in Phase 8. The generic legacy
  branch, old `catalog.json` and frozen compatibility maps are still present
  because Phase 9 removes them after this zero-legacy checkpoint. The
  UI_SPEC §6 axe/Lighthouse baseline remains the pre-existing Phase 3.2 gap
  recorded in Phase 6/7.1; the keyboard-first workspace checks and the full
  e2e suite pass.
- **Outcome:** Phase 7.2 holds. Every frozen workspace slug now has a native
  lazy workspace, all seven exports are covered end to end, and the generated
  catalog is **157 pages · 140 implementations · 0 legacy · 12 recipes**. The
  repository was clean before and after the runs; only this record and the
  reduced `e2e/legacy-tools.spec.ts` change in the sign-off commit.

## Phase 8.1: Inventory coverage report

- **Date:** 2026-12-07. **Starting point:** clean HEAD `8cb5d66`
  (`docs(plan): record Phase 7.2 sign-off`), with the generated catalog at
  **157 pages · 140 implementations · 0 legacy · 12 recipes**. No Phase 8.2
  implementation was started, no generated file was hand-edited, and the
  157-page catalog is unchanged.
- **Scope:** `scripts/catalog/coverage.ts`, wired as `pnpm catalog:coverage`
  (with `--summary` and `--check`), plus `scripts/catalog/coverage.test.ts`.
  The tool reads `docs/plan/tool-inventory.csv` and the committed
  `packages/tools-catalog/src/generated/index.json`, validates both, joins each
  inventory row by `slug`, then by a generated `legacySlugs` redirect, then by
  the row's `liteutils_slug`, and classifies it exactly once:
  - `preset`: live at its own inventory slug.
  - `compatibility`: an `exists-renamed` page (or one reached through an old
    slug/redirect) is live.
  - `host`: not live, but the inventory's `proposed_impl` already has a native
    page, so the missing rows can be added as presets without a new host.
  - `new`: not live, the CSV status is `new`, and no host exists yet.
  - `missing`: not live, the CSV row already existed, and no host exists.
- **Accounting:** every inventory row is one preset, and the per-category
  totals use the CSV's primary `category`; generated category drift is counted
  separately rather than silently re-bucketing pages. The summary prints the
  exact ledgers: `inventory = live + uncovered` and
  `catalog pages = tool pages + recipe pages`. It also reports inventory and
  catalog implementation overlap, live rows whose generated
  implementation/category/kind differs from the inventory heuristic, and live
  tool pages with no inventory row.
- **Coverage result (563 inventory rows):**
  - live **144** · uncovered **419**;
    `preset 140 · compatibility 4 · host 55 · new 364 · missing 0`.
  - Implementations: inventory **262**, catalog **140**, shared **100**,
    catalog-only **40**, inventory-only **162**. Uncovered proposed
    implementations: **181**.
  - Per category, inventory/live/uncovered: Images 99/19/80, PDF 58/11/47,
    Media 35/11/24, Developer 99/16/83, Data 38/4/34, Text 51/14/37,
    Design 21/6/15, Utilities 84/21/63, Business 21/5/16, Social 16/0/16,
    Security 8/5/3, Files 12/11/1, Kitchen 11/11/0, Health 10/10/0.
  - The catalog's extra tool page is `word-count` (the deliberate companion to
    the inventory's `pdf-word-counter` row); the 12 built-in recipe pages are
    outside inventory coverage. The 4 compatibility rows are
    `json-formatter`, `pdf-word-counter`, `salary-calculator` and
    `temperature-converter`.
  - Heuristic drift among the 144 live rows: implementation **39**, category
    **26**, kind **4**. The top uncovered groups are `image-effects` 20/20,
    `encoding-converter` 11/11, `image-convert` 10/11 (existing host),
    `social-image-maker` 10/10 and `fancy-text` 9/9.
- **Determinism:** two full runs produced byte-identical output (672 lines,
  SHA-256 `4102bfa5…39f64dc`); unit coverage also classifies a reversed
  inventory/index and formats the same report.
- **Tests:** `coverage.test.ts` has **14** cases: CSV quoting/BOM/CRLF and
  error handling, generated-index validation, all five statuses, old-slug and
  redirect resolution, group ordering and counts, category order, deterministic
  formatting, ledger tamper detection, the report/summary contract, and a real
  committed-inventory ledger read. `pnpm test:catalog` is now **37** cases
  (23 generator + 14 coverage).
- **CI:** `.github/workflows/ci.yml` runs `pnpm catalog:coverage --check` after
  `catalog:check`; `--check` validates the ledger and prints the summary without
  failing on the expected 419 uncovered pages.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`):**

  ```sh
  pnpm catalog:coverage --check
  # inventory 563 pages · 262 implementations · 14 categories
  # catalog 157 pages · 145 tools · 140 implementations · 0 legacy · 12 recipes
  # coverage 144 live · 419 uncovered
  # status preset 140 · compatibility 4 · host 55 · new 364 · missing 0
  # coverage: ledger balanced

  pnpm catalog:check
  # pages 157 · implementations 140 · legacy 0 · recipes 12

  pnpm test:catalog
  # 2 files, 37 passed (23 generator + 14 coverage)

  TURBO_FORCE=true pnpm check
  # 15/15 typecheck tasks; lint and both guards passed (0 errors);
  # 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 929, web 183, catalog 37 = 1,293 passed.
  ```

- **Outcome:** Phase 8.1 holds. The report runs from the real CSV and generated
  index, its catalogue and category ledgers match the CSV (563 = 144 live + 419
  uncovered), missing slugs are grouped by `proposed_impl` and sorted by
  missing count then preset count with deterministic tie-breaks, and the output
  distinguishes existing hosts from new implementations. The uncommitted tree
  contained only the coverage tool, its tests, the command/CI wiring and this
  record.

## Phase 8.2: Image effects (first group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `2a434eb`
  (`feat(catalog): add inventory coverage report`), catalog at **157 pages
  · 140 implementations · 0 legacy · 12 recipes**. This commit adds one native
  implementation and the first 20 inventory presets. No second group, recipe,
  or phase sign-off is included.
- **Implementation:** `packages/tools/src/image-effects` is one `job` with
  `runsIn: "main"`: one image in, one PNG out, no new dependency. The 20
  presets are the inventory rows, in slug order, with the exact inventory
  names, `category: "images"`, no `alsoIn`, and only `locked.effect` set:
  `blur-image` (`blur`), `colorize-image` (`colorize`), `duotone-generator`
  (`duotone`), `edge-detection` (`edges`), `emboss-image` (`emboss`),
  `film-grain` (`grain`), `gamma-correction` (`gamma`), `grayscale-image`
  (`grayscale`), `halftone-generator` (`halftone`), `hue-shift`
  (`hue-saturation`), `invert-image` (`invert`), `photo-to-sketch` (`sketch`),
  `pixel-art-maker` (`pixelate`), `posterize-image` (`posterize`),
  `sepia-filter` (`sepia`), `sharpen-image` (`sharpen`), `solarize-image`
  (`solarize`), `threshold-image` (`threshold`) and `vignette-effect`
  (`vignette`). `image-effects` locks nothing, so the effect selector is live.
- **Controls:** one shared field set (`effect`, strength, blur radius, gamma,
  hue, saturation, levels, threshold, block size, dot spacing, screen angle,
  tint, shadow colour, highlight colour). `visibleWhen` shows only the controls
  an effect reads, so each narrow preset is a one- or two-control page. The
  effect-specific defaults are preset defaults, not extra locks.
- **Pixels:** all effects are deterministic in-place RGBA transforms in
  `effects.ts`: separable box blur, tinted grayscale, duotone map, Sobel
  edges, zero-sum emboss, positional film grain, gamma lookup, Rec. 709
  grayscale, rotated halftone screen, HSL hue/saturation, invert, colour-dodge
  pencil sketch, block averaging, posterize, sepia matrix, unsharp mask,
  solarize, luminance threshold and smoothstep vignette. Film Grain uses the
  fixed seed `0x9e3779b9`; the same image and strength always produce the same
  grain. Alpha is preserved except where blur and block averaging deliberately
  blur or average it. Output names are `-blur`, `-colorize`, `-duotone`,
  `-edges`, `-emboss`, `-grain`, `-gamma`, `-grayscale`, `-halftone`, `-hue`,
  `-invert`, `-sketch`, `-pixelate`, `-posterize`, `-sepia`, `-sharpen`,
  `-solarize`, `-threshold` and `-vignette` before `.png`.
- **Tests:** `image-effects.test.ts` has **48** cases: exact metadata, slug and
  lock inventory, copy contract (description 20–120, ≥3 keywords, 2–5 how-to
  steps, ≥1 FAQ, unique names), a default-path pixel check for every one of the
  20 presets, a known-value or behavioural case for each effect, and edge
  cases for empty/short frames, 1 × 1 frames and every field extreme. It also
  checks grain repeatability and the fixed seed, default determinism across two
  runs, and output naming.
- **E2E:** `e2e/pages.spec.ts` now covers all **177** generated pages,
  including the 20 new tool pages. `e2e/jobs.spec.ts` adds one representative
  run: the Sepia Filter sample applies the shared effect, reports
  `Applied Sepia to sample.png and saved sample-sepia.png.`, and downloads a
  PNG. The catalog contract test was run for `sepia-filter`; the other 19
  pages are covered by the generated catalog and the full page contract.
  `apps/web/src/Catalog.test.ts` moves its exact generated tool count from 145
  to 165; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **177 pages · 165 tools ·
  141 implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check`
  printed the same. `pnpm run catalog:coverage --summary` now reports
  `164 live · 399 uncovered`, `preset 160 · compatibility 4 · host 55 · new
344 · missing 0`, ledger `563 = 164 + 399` and `177 = 165 tools + 12
recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/image-effects
  # 1 file, 48 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 177 passed (23.3s)

  pnpm e2e e2e/catalog.spec.ts e2e/jobs.spec.ts -g sepia
  # 2 passed (24.6s)

  pnpm run catalog:check
  # pages 177 · implementations 141 · legacy 0 · recipes 12
  pnpm test:catalog
  # 2 files, 37 passed

  TURBO_FORCE=true pnpm build
  # 200 prerender paths (165 tools, 12 recipes, 14 categories);
  # 885 JS chunks and 396 HTML pages audited; entry 18.8 KB gzip (budget
  # 20 KB); home 77.2 KB (budget 120 KB); image-effects chunk 9.47 kB raw /
  # 3.68 kB gzip (budget 60 KB); static export audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 977, web 183, catalog 37 = 1,341 passed.
  ```

- **Deferred:** the remaining Phase 8.2 groups, full batch sign-off, bundle
  audit after 100 new pages, and any new chain recipe are untouched. The
  `pnpm check` total is recorded above; the working tree was clean before this
  group and is clean after the commit.

## Phase 8.2: Encoding converters (second group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `f23909f`
  (`feat(tools): add image-effects presets for Phase 8.2`), catalog at
  **177 pages · 165 tools · 141 implementations · 0 legacy · 12 recipes**.
  This commit adds one native implementation and the second group of 11
  inventory presets. No other group, recipe or batch sign-off is included.
- **Implementation:** `packages/tools/src/encoding-converter` is one
  `compute` with `layout: "split-text"`, `output: "text"`, `accepts: ["text"]`
  and no new dependency. It uses the existing `_shared/bytes.ts` helpers for
  UTF-8, hexadecimal and byte work; every codec is implemented locally and
  strictly.
- **Presets:** the exact 11 inventory slugs, names, category and `alsoIn`
  values: `ascii-converter` (Text ⇄ ASCII Codes), `base32-encoder` (Base32
  Encode / Decode), `binary-converter` (Text ⇄ Binary),
  `code-point-converter` (Text ⇄ Unicode Code Points), `hex-decoder` (Hex
  Decoder), `hex-encoder` (Hex Encoder), `morse-code` (Morse Code
  Translator), `octal-converter` (Text ⇄ Octal), `rot13` (ROT13),
  `unicode-converter` (Unicode Escape Converter) and `unicode-inspector`
  (Unicode Character Inspector, also in Text). Every preset is in Developer;
  the inspector is the only one with `alsoIn`.
- **Fields and locks:** one shared field set: primary `text`, `mode`
  (`convert`/`inspect`), `codec` (the nine conversion codecs) and `dir`
  (`encode`/`decode`). `codec` and `dir` are visible only in convert mode.
  Locks are exactly the inventory hints: `codec` + `dir` on the ten converters
  and `mode: "inspect"` on the inspector. Locked fields are hidden; every page
  shows one text pane and its answer.
- **Codecs:** ASCII decimal codes (0–127 only); RFC 4648 Base32 with optional
  padding; UTF-8 bytes as binary, octal and hexadecimal; decimal Unicode code
  points; JavaScript-style Unicode escapes; Morse letters, digits and common
  punctuation; and ROT13. Decoders accept the separators people paste:
  spaces, commas and newlines, `0x`/`0b`/`0o`/`\x` prefixes, case-insensitive
  Base32, and Morse word breaks written as `/`, `|`, a run of three spaces or
  a newline. The inspector lists one row per code point with the character,
  code point, decimal value, UTF-8 bytes, escape and UTF-16 units.
- **Strictness:** ASCII rejects code points above 127; byte codecs reject
  odd nibbles, impossible lengths, non-canonical Base32 trailers and octal
  values above 377; codepoints reject values above U+10FFFF and surrogate
  code points; Unicode escapes reject unknown, truncated, lone-surrogate and
  out-of-range sequences; Morse rejects unsupported characters and codes.
  Every encode path rejects lone surrogates before `TextEncoder` can replace
  them with U+FFFD, and every decode path rejects bytes that are not valid
  UTF-8. Expected bad input returns a notice; inspection marks a lone
  surrogate's UTF-8 as invalid and adds a warning instead of throwing.
- **Tests:** `encoding-converter.test.ts` has **30** cases: exact metadata,
  fields, locks, names, categories, `alsoIn` and copy contract; a default-run
  check for all 11 presets; known Base32 RFC 4648 vectors; round trips for
  every reversible codec; astral and lone-surrogate cases; separator and
  prefix decoding; Morse slash/pipe/run/newline separators; empty notices;
  invalid input through compute; deterministic twice-run output; and inspect
  rows for astral characters, whitespace and lone surrogates.
- **E2E:** `e2e/pages.spec.ts` now covers all **188** generated pages,
  including the 11 new tool pages. `e2e/compute.spec.ts` adds one
  representative run: the ROT13 page prerenders `Uryyb, jbeyq!`, updates to
  `Jul?` when the text pane changes, and never activates the pipeline.
  `apps/web/src/Catalog.test.ts` moves its exact generated tool count from 165
  to 176; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **188 pages · 176 tools
  · 142 implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check`
  printed the same. `pnpm run catalog:coverage --summary` now reports
  `175 live · 388 uncovered`, `preset 171 · compatibility 4 · host 55 · new
333 · missing 0`, ledger `563 = 175 + 388` and `188 = 176 tools + 12
recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/encoding-converter
  # 1 file, 30 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 188 passed (23.0s)

  pnpm e2e e2e/compute.spec.ts -g ROT13
  # 1 passed (22.5s)

  pnpm run catalog:check
  # pages 188 · implementations 142 · legacy 0 · recipes 12
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  TURBO_FORCE=true pnpm build
  # 211 prerender paths (176 tools, 12 recipes, 14 categories); 890 JS
  # chunks and 418 HTML pages audited; entry 18.7 KB gzip (budget 20 KB);
  # home 77.2 KB (budget 120 KB); encoding-converter chunk 13.12 kB raw /
  # 4.91 kB gzip (budget 60 KB); static export audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 1,007, web 183, catalog 37 = 1,371 passed.
  ```

- **Deferred:** the remaining Phase 8.2 groups, full batch sign-off, the
  bundle audit after 100 new pages and any new chain recipe are untouched.
  The working tree was clean before this group and is clean after the commit.

## Phase 8.2: Image converter presets (third group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `f003526`
  (`feat(tools): add encoding-converter presets for Phase 8.2`), catalog at
  **188 pages · 176 tools · 142 implementations · 0 legacy · 12 recipes**.
  This commit extends the existing native `image-convert` host with the ten
  inventory conversion pages. No new implementation, dependency, recipe or
  batch sign-off is included.
- **Presets:** the exact inventory slugs, names, category and empty `alsoIn`:
  `avif-to-jpg` (AVIF to JPG), `avif-to-png` (AVIF to PNG),
  `bmp-to-png` (BMP to PNG), `gif-to-png` (GIF to PNG),
  `jpg-to-png` (JPG to PNG), `jpg-to-webp` (JPG to WebP),
  `png-to-jpg` (PNG to JPG), `png-to-webp` (PNG to WebP),
  `webp-to-jpg` (WebP to JPG) and `webp-to-png` (WebP to PNG). Every page is
  in Images with original keywords, how-to steps and FAQs.
- **Locks:** only the `format` field is locked, through the existing versioned
  preset schema: `jpeg` for the AVIF/JPG/PNG/WebP-to-JPG pages, `png` for the
  AVIF-to-PNG, BMP/GIF/JPG/WebP-to-PNG pages, and `webp` for the
  JPG/PNG-to-WebP pages. The original `image-convert` preset and the shared
  `format`/`quality` fields, defaults and `legacyOptions` are unchanged; the
  host stays `runsIn: "main"` and single-image.
- **Behavior:** `conversionPlan` fixes the output name, MIME type, quality
  fraction and background per format. PNG and WebP keep transparency; every
  JPEG output fills the canvas white first, so a transparent PNG or a GIF
  frame composites onto white. `bmp` joins the accepted extensions. A GIF
  conversion uses the first frame only, and its copy says so. AVIF decoding is
  a browser capability, so a failed AVIF decode returns an explicit notice
  naming the browser limit instead of a generic unreadable-file error. The
  CSV `multiple_files` hint is intentionally not adopted: copy on every new
  page states that one image is converted per run.
- **Tests:** `image-convert.test.ts` has **12** cases: the legacy fields,
  defaults, port, quality/naming maths and legacy option mapping; all ten
  inventory names, categories, locks and default values; conflicting raw
  format values losing to every lock; copy/description/keyword/FAQ/how-to
  contracts plus the white, first-frame and browser-support wording; PNG, JPG
  and WebP plans; and representative PNG-to-JPG, JPG-to-PNG and PNG-to-WebP
  runs with a fake canvas, including the white fill and encode MIME/quality.
  A fourth pipeline case stubs a failed AVIF decode and asserts the
  user-facing notice.
- **E2E:** `e2e/pages.spec.ts` now covers all **198** generated pages,
  including the ten new tool pages. `e2e/jobs.spec.ts` adds one representative
  preset run: `/tools/png-to-jpg` converts the PNG sample, reports
  `Converted sample.png (19.6 KB) to JPG (12.6 KB).`, downloads `sample.jpg`
  and the bytes start with `ffd8ff`. `apps/web/src/Catalog.test.ts` moves its
  exact generated tool count from 176 to 186.
- **Catalog progression:** `pnpm run catalog` printed **198 pages · 186 tools
  · 142 implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check`
  printed the same. `pnpm run catalog:coverage --summary` now reports
  `185 live · 378 uncovered`, status `preset 181 · compatibility 4 · host 45
· new 333 · missing 0`, ledger `563 = 185 + 378` and
  `198 = 186 tools + 12 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/image-convert
  # 1 file, 12 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 198 passed (24.2s)

  pnpm e2e e2e/jobs.spec.ts -g "PNG to JPG"
  # 1 passed (22.9s)

  pnpm run catalog:check
  # pages 198 · implementations 142 · legacy 0 · recipes 12
  pnpm run catalog:coverage --check
  # 185 live · 378 uncovered; ledger balanced
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  # The e2e build audited 221 prerender paths (186 tools, 12 recipes,
  # 14 categories), 891 JS chunks and 440 HTML pages; entry 18.9 KB gzip
  # (budget 20 KB); home 77.2 KB (budget 120 KB); image-convert chunk
  # 1.64 kB raw / 0.99 kB gzip (budget 60 KB); static export audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 1,015, web 183, catalog 37 = 1,379 passed.
  ```

- **Deferred:** the remaining Phase 8.2 groups, full batch sign-off, the
  bundle audit after 100 new pages and any new chain recipe are untouched.
  The working tree was clean before this group and is clean after the commit.

## Phase 8.2: Social image maker (fourth group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `117254d`
  (`feat(tools): add image-convert presets for Phase 8.2`), catalog at
  **198 pages · 186 tools · 142 implementations · 0 legacy · 12 recipes**.
  This commit adds one native implementation and the fourth group of ten
  inventory presets. No other group, recipe or batch sign-off is included.
- **Implementation:** `packages/tools/src/social-image-maker` is one `job`
  with `runsIn: "main"` and one PNG out. The background photo is optional
  (`accepts.min: 0`, `multiple: false`, `max: 1`), so the page renders a
  complete image with no file staged. It uses the shared `_shared/image.ts`
  canvas, colour and text primitives and the existing `system-ui` fallback
  stack; no dependency, font request or network call was added.
- **Presets:** the exact ten inventory slugs, names and categories, in order:
  `instagram-post-image` (Instagram Post (1080×1080)), `instagram-story-image`
  (Instagram Story (1080×1920)), `linkedin-banner-image` (LinkedIn Banner
  (1584×396)), `linkedin-post-image` (LinkedIn Post (1200×627)), `og-image-maker`
  (Open Graph Image (1200×630), Developer), `social-image-maker` (Social Image
  Maker), `x-header-image` (X / Twitter Header (1500×500)), `x-post-image`
  (X / Twitter Post Image (1600×900)), `youtube-banner-image` (YouTube Banner
  (2560×1440)) and `youtube-thumbnail-image` (YouTube Thumbnail (1280×720)).
  Every other preset is in Social. No row has `alsoIn`.
- **Locks:** the nine platform presets lock only `width` and `height` to the
  exact inventory dimensions. The mixed `social-image-maker` preset locks
  nothing, so both dimensions stay editable; its defaults are 1200 × 630.
  Every other control remains visible on every page.
- **Layout:** one shared field set covers canvas size, headline and supporting
  line, text colour, gradient or solid background, gradient angle, photo fit,
  photo overlay, alignment, vertical position, text scale and padding. The
  gradient is a CSS-style linear angle; solid mode paints one colour. A photo
  is placed with Cover (fill and crop) or Contain (letterbox onto the chosen
  background) and can carry an optional dark overlay for legibility. Text is
  measured, word-wrapped with a character fallback for over-long words, and
  positioned inside the padding.
- **Copy and naming:** every preset has original descriptions, keywords,
  examples, how-to steps and FAQs. Output is always a PNG; the file is named
  after the preset, or after the source stem plus the preset when a background
  photo is supplied.
- **Tests:** `social-image-maker.test.ts` has **15** cases: the job contract,
  exactly ten inventory names/categories/copy, all ten exact dimensions and
  locks, editable generic dimensions, shared defaults, output naming, Cover
  and Contain placement, word/line/over-long-word wrapping, gradient geometry,
  type metrics, solid and gradient painting, empty-input generation, a photo
  run with overlay and cleanup, long-headline wrapping and a solid background
  with no text layers.
- **E2E:** `e2e/pages.spec.ts` now covers all **208** generated pages,
  including the ten new tool pages. `e2e/jobs.spec.ts` adds one representative
  run: `/tools/instagram-post-image` generates a 1080 × 1080 PNG with no file
  staged and downloads `instagram-post-image.png` with a valid PNG signature.
  `apps/web/src/Catalog.test.ts` moves its exact generated tool count from
  186 to 196.
- **Catalog progression:** `pnpm run catalog` printed **208 pages · 143
  implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check` printed
  the same. `pnpm run catalog:coverage --check` now reports `195 live · 368
uncovered`, status `preset 191 · compatibility 4 · host 45 · new 323 ·
missing 0`, ledger `563 = 195 + 368` and `208 = 196 tools + 12 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/social-image-maker
  # 1 file, 15 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 208 passed (27.8s)

  pnpm e2e e2e/jobs.spec.ts -g "social image maker"
  # 1 passed (26.1s)

  pnpm run catalog:check
  # pages 208 · implementations 143 · legacy 0 · recipes 12
  pnpm run catalog:coverage --check
  # 195 live · 368 uncovered; ledger balanced
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  # The e2e build audited 231 prerender paths (196 tools, 12 recipes,
  # 14 categories), 896 JS chunks and 460 HTML pages; entry 18.9 KB gzip
  # (budget 20 KB); home 78.2 KB (budget 120 KB); social-image-maker chunk
  # 4.34 kB raw / 2.04 kB gzip (budget 60 KB); static export audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 1,030, web 183, catalog 37 = 1,394 passed.
  ```

- **Deferred:** the remaining Phase 8.2 groups, full batch sign-off, the bundle
  audit after all new pages, `fancy-text` and any new chain recipe are untouched.
  The working tree was clean before this group and is clean after the commit.

## Phase 8.2: Fancy text (fifth group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `98155de`
  (`feat(tools): add social image maker presets for Phase 8.2`), catalog at
  **208 pages · 196 tools · 143 implementations · 0 legacy · 12 recipes**.
  This commit adds one native implementation and the fifth group of nine
  inventory presets. No other group, recipe or batch sign-off is included.
- **Implementation:** `packages/tools/src/fancy-text` is one `compute` with
  `layout: "split-text"`, `output: "text"`, `accepts: ["text"]` and no new
  dependency. `styles.ts` holds deterministic local Unicode maps; the page
  never requests a font, uploads text or starts a job.
- **Presets:** the exact nine inventory slugs and names, in order:
  `bold-text-generator` (Bold Text Generator), `bubble-text` (Bubble Text),
  `cursive-text-generator` (Cursive Text Generator), `fancy-text-generator`
  (Fancy Text Generator), `fancy-to-plain-text` (Fancy Text to Plain Text),
  `italic-text-generator` (Italic Text Generator), `small-caps-text`
  (Small Caps Text), `strikethrough-text` (Strikethrough Text) and
  `upside-down-text` (Upside Down Text). Every preset is in Text; the eight
  inventory rows with a Social extra carry `alsoIn: ["social"]`, and the plain
  cleanup page has no extra category.
- **Fields and locks:** one shared text pane, a `style` selector and a
  `dir` selector (`fancy` / `plain`); the style selector is hidden in plain
  direction. The seven narrow style pages lock exactly one style: `bold`,
  `circled`, `script`, `italic`, `small-caps`, `strikethrough` and
  `upside-down`. Fancy Text to Plain Text locks only `dir: "plain"`.
  Fancy Text Generator locks nothing, so style and direction both stay
  editable.
- **Maps:** Unicode mathematical bold, italic, bold italic, script and bold
  script alphabets, including the standard letterlike holes (script
  `B E F H I L M R`, script `e g o` and italic `h`); circled letters and
  digits; a small-caps table that maps both cases to the same glyph; and the
  usual mirrored upside-down alphabet. Strikethrough appends U+0336 to each
  grapheme, leaving line breaks alone. Upside-down flips each line separately,
  so a paragraph keeps its reading order. Punctuation, emoji, astral letters
  and other scripts pass through unchanged.
- **Plain mode:** one reverse walk over every map, removal of U+0336, and an
  upside-down detector that only reverses when a mirrored non-ASCII marker is
  present. It intentionally has no repeat-until-stable loop: mirrored pairs
  such as p/d, b/q and n/u would cycle. Plain mode is idempotent, converts
  mixed styles in one pass, and leaves ordinary text alone.
- **Tests:** `fancy-text.test.ts` has **23** cases: exact metadata, fields,
  names, categories, `alsoIn`, defaults and locks; the copy contract; every
  alphabet including the script and italic holes, circled digits and small
  caps; per-grapheme strikethrough; line-by-line upside-down flips; round
  trips for all nine presets; mixed-style cleanup; upside-down detection and
  idempotence; emoji, astral letters and lone surrogates; empty-input
  notices; deterministic repeat runs; and both compute directions.
- **E2E:** `e2e/pages.spec.ts` now covers all **217** generated pages,
  including the nine new tool pages. `e2e/compute.spec.ts` adds one
  representative run: `/tools/bold-text-generator` prerenders
  `𝐇𝐞𝐥𝐥𝐨, 𝐰𝐨𝐫𝐥𝐝!`, updates to `𝐇𝐢` from the text pane, then restores
  `Hi` after choosing Plain, with no pipeline activation.
  `apps/web/src/Catalog.test.ts` moves its exact generated tool count from
  196 to 205; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **217 pages · 205 tools
  · 144 implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check`
  printed the same. `pnpm run catalog:coverage --check` now reports
  `204 live · 359 uncovered`, status `preset 200 · compatibility 4 · host 45
· new 314 · missing 0`, ledger `563 = 204 + 359` and `217 = 205 tools + 12
recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/fancy-text
  # 1 file, 23 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 217 passed (29.6s)

  pnpm e2e e2e/compute.spec.ts -g "Bold Text Generator"
  # 1 passed (25.4s)

  pnpm run catalog:check
  # pages 217 · implementations 144 · legacy 0 · recipes 12
  pnpm run catalog:coverage --check
  # 204 live · 359 uncovered; ledger balanced
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  # The e2e build audited 240 prerender paths (205 tools, 12 recipes,
  # 14 categories), 901 JS chunks and 478 HTML pages; entry 18.9 KB gzip
  # (budget 20 KB); home 78.2 KB (budget 120 KB); fancy-text chunk 0.90 kB
  # raw / 0.55 kB gzip (budget 60 KB); static export audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 1,053, web 183, catalog 37 = 1,417 passed.
  ```

- **Deferred:** the remaining Phase 8.2 groups, full batch sign-off, the bundle
  audit after all new pages and any new chain recipe are untouched. The working
  tree was clean before this group and is clean after the commit.

## Phase 8.2: CSV Studio (sixth group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `1976ec2`
  (`feat(tools): add fancy text presets for Phase 8.2`), catalog at
  **217 pages · 205 tools · 144 implementations · 0 legacy · 12 recipes**.
  This commit adds one native implementation and the sixth group of eight
  inventory presets. No other group, recipe or batch sign-off is included.
- **Implementation:** `packages/tools/src/csv-studio` is one `compute` with
  `layout: "split-text"`, `output: "csv"`, `accepts: ["csv", "text"]`, and no
  new dependency. It reuses `_shared/json.ts` for parsing, header
  de-duplication and CSV serialisation. The page is still a text-to-text
  transform: no sheet state, worker, upload, network call or remote chart
  library is involved.
- **Reclassification:** the inventory proposed `csv-studio` as a workspace.
  Every locked operation is a pure CSV transform, so the row and its seven
  siblings ship as presets of one **compute** host. This is the expected
  kind drift for the row (drift kind moves from 4 to 5); the general studio
  selector is a field, not workspace state.
- **Preserved host:** `csv-cleaner` stays the live compute implementation and
  page at its own slug. It is not absorbed into `csv-studio`, its tests and
  output contract are unchanged, and the new pages do not claim its slug.
- **Presets:** the exact eight inventory slugs and names, in order:
  `csv-analyzer` (CSV Analyzer), `csv-chart` (CSV Charts), `csv-duplicates`
  (Duplicate Row Finder), `csv-merge-columns` (Column Merger), `csv-missing`
  (Missing Value Analyzer), `csv-sort-filter` (Sort & Filter Data),
  `csv-split-column` (Column Splitter) and `csv-studio` (CSV Studio). Every
  preset is in Data with no extra category, so `alsoIn` is absent rather than
  repeated or duplicated. The seven operation pages lock only `operation`;
  CSV Studio locks nothing and keeps the selector editable.
- **Fields:** one 28-field implementation. Shared controls are `text`,
  `delimiter` (comma, semicolon or tab), `operation` and `trim`. Dedupe adds
  `keyColumns`, `keepRow` and `matchCase`; merge adds `mergeColumns`,
  `mergeHeader`, `mergeSeparator`, `mergeKeepSources` and `mergeSkipEmpty`;
  missing adds `missingColumns`, `missingAction` and `fillValue`; chart adds
  `chartColumn`, `chartLabel`, `chartType` and `chartAggregate`; sort adds
  `sortColumn`, `sortDirection`, `sortNumeric`, `filterColumn`, `filterMode`,
  `filterValue` and `filterCaseSensitive`; split adds `splitColumn` and
  `splitOn`. Operation-specific controls use `visibleWhen`, and each preset
  supplies its own starting table and values.
- **Analyze:** profiles every column with filled, missing and unique counts
  plus one example. A column is `boolean` when every filled cell is
  true/false, `number` when every filled cell is finite and numeric, `date`
  when every filled cell is a valid `YYYY-MM-DD` date, `empty` when nothing is
  filled and `text` otherwise. Stats report rows, columns, complete rows and
  missing cells; the profile is a table and a CSV answer.
- **Chart:** chooses the named numeric and label columns, or the first numeric
  and first text column when names are blank. Repeated labels aggregate by
  sum, average or count; blank and non-numeric values are skipped and counted.
  The result is a local typed chart block, a chart-data table, stats and a
  plain-text summary; pie charts reject negative values. No chart library or
  remote request is used.
- **Dedupe:** compares only the chosen key columns, or every cell when the key
  is blank. First/last occurrence is stable, case folding is optional, and the
  duplicates table keeps original row numbers and copy numbers.
- **Merge:** joins two or more chosen columns in listed order with a custom
  separator, an optional new header and optional empty-part skipping. Source
  columns are removed by default and kept on request; headers stay unique.
- **Missing values:** blank or whitespace-only cells in the chosen columns are
  counted with filled, missing and percentage columns. Report mode lists the
  affected rows; fill mode replaces gaps with one value, including Unicode or
  a separator that needs CSV quoting.
- **Sort and filter:** filtering runs before sorting. Numeric sort keeps blank
  or non-numeric rows at the end in both directions; text sort is
  case-insensitive; filters support contains, equals, not-equals, empty and
  not-empty with optional case matching.
- **Split:** splits one named column on an exact separator, uses the widest
  cell to create numbered headers, pads short rows and replaces the source
  column. Quoted commas, Unicode, duplicate headers, BOM, CRLF and malformed
  quotes are covered.
- **Shared parser:** `_shared/json.ts` now tracks whether a field has started.
  This preserves a trailing empty quoted field (`a,""`) and a one-cell empty
  row (`""`) that the previous length check dropped. Every valid input keeps
  its old bytes, `CsvParseError` is unchanged, and csv-cleaner still uses the
  same parser.
- **Copy:** eight original descriptions, examples, three-step how-to lists and
  two FAQs each cover privacy, type inference, duplicates, merge gaps, missing
  whitespace, numeric sorting, split padding and studio operation switching.
- **Tests:** `csv-studio.test.ts` has **40** cases: exact metadata, names,
  categories, `alsoIn`, field defaults, preset defaults and locks; all eight
  preset runs; quoted delimiters, CRLF, BOM, empty quoted cells, Unicode and
  duplicate headers; malformed and empty input; analyzer types; chart
  aggregation, skipping, auto columns, count and negative pie; dedupe keying,
  keep-last and clean tables; merge source handling and empty parts; missing
  reporting, subset filling and clean input; sort/filter modes and blank
  ordering; split width and quoted Unicode; every studio operation and
  deterministic repeat runs.
- **E2E:** `e2e/pages.spec.ts` now covers all **225** generated pages,
  including the eight new tool pages. `e2e/compute.spec.ts` adds one
  representative run: `/tools/csv-chart` prerenders `Revenue by month` and a
  chart block, then redraws from `May,50` and `June,70` without a pipeline
  activation. `apps/web/src/Catalog.test.ts` moves its exact generated tool
  count from 205 to 213; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **225 pages · 213 tools
  · 145 implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check`
  printed the same. `pnpm run catalog:coverage --check` now reports
  `212 live · 351 uncovered`, status `preset 208 · compatibility 4 · host 45
· new 306 · missing 0`, ledger `563 = 212 + 351` and `225 = 213 tools + 12
recipes`; implementation drift is `shared 105 · catalog-only 40 ·
inventory-only 157`, kind drift 5.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/csv-studio
  # 1 file, 40 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 225 passed (28.7s)

  pnpm e2e e2e/compute.spec.ts -g "CSV Charts"
  # 1 passed (27.3s)

  pnpm run catalog:check
  # pages 225 · implementations 145 · legacy 0 · recipes 12
  pnpm run catalog:coverage --check
  # 212 live · 351 uncovered; ledger balanced
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  # The e2e build audited 244 nested routes, 906 JS chunks and 494 HTML
  # pages; entry 18.9 KB gzip (budget 20 KB); home 78.2 KB (budget 120 KB);
  # csv-studio chunk 12 KB raw / 4.28 KB gzip (budget 60 KB); static export
  # audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 1,093, web 183, catalog 37 = 1,457 passed.
  ```

- **Deferred:** the `json-transform`/batch recipe was not started, as
  requested. The remaining Phase 8.2 groups, full batch sign-off and the
  bundle audit after all new pages and any new chain recipe are untouched.
  The working tree was clean before this group and is clean after the commit.

## Phase 8.2: JSON transforms (seventh group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `0c150e4`
  (`feat(tools): add csv studio presets for Phase 8.2`), catalog at
  **225 pages · 213 tools · 145 implementations · 0 legacy · 12 recipes**.
  This commit adds one native implementation and the seventh group of eight
  inventory presets. No other group, recipe or batch sign-off is included.
- **Implementation:** `packages/tools/src/json-transform` is one `compute` with
  `layout: "split-text"`, `output: "json"`, `accepts: ["json", "text"]`, and no
  new dependency. It reuses `_shared/json.ts` for JSON parsing and record
  detection. Every operation is a pure text-to-text transform: no worker,
  upload, network call, file writer or `eval` is involved.
- **Host:** the implementation id is `json-transform`; it has no page of its
  own. Exactly the eight inventory slugs are presets, so the implementation is
  implemented without inventing a ninth page or changing an existing JSON tool.
- **Presets:** the exact eight inventory slugs and names, in order:
  `json-escape` (JSON Escape), `json-flatten` (JSON Flatten),
  `json-minifier` (JSON Minifier), `json-path` (JSONPath Tester),
  `json-sort-keys` (JSON Sort Keys), `json-to-typescript` (JSON to TypeScript),
  `json-unescape` (JSON Unescape) and `json-unflatten` (JSON Unflatten). Every
  preset locks only `operation`, with `escape`, `flatten`, `minify`, `path`,
  `sort`, `typescript`, `unescape` and `unflatten` respectively.
- **Categories:** the inventory rows list Data as both the primary category and
  the extra category. The catalog rejects a repeated category, so the presets
  keep Data and use Developer as the non-repeating extra, matching the other
  JSON pages such as `json-formatter` and `json-to-csv`.
- **Fields:** one six-field implementation. `text` is the primary multiline
  JSON/text pane; `operation` selects one of the eight transforms; `indent`
  controls JSON answers; `path` holds the JSONPath query; `typeName` names the
  TypeScript root; `escapeQuoted` keeps or drops the outer string quotes.
  Operation-specific controls use `visibleWhen`, and each preset supplies its
  own sample and locked operation.
- **Escape and unescape:** escaping always produces a valid JSON string literal
  through `JSON.stringify`, optionally without its outer quotes. Unescaping
  accepts a quoted JSON string or bare escaped content, decodes every JSON
  escape including `\uXXXX` surrogate pairs, and rejects unknown escapes,
  incomplete Unicode escapes, trailing backslashes and raw control characters
  with a character position instead of guessing.
- **Minify and sort:** minifying reparses the input and reports the input and
  output character counts plus the saved percentage. Sorting is recursive and
  locale-independent: every object is rebuilt with code-unit key order, arrays
  keep their order, and values are never changed. Results use `Object.fromEntries`
  so keys such as `__proto__` stay data.
- **Flatten:** object keys become dot segments when safe and quoted brackets
  otherwise, so `a.b` and a literal `"a.b"` stay distinct; arrays use `[0]`
  indexes. Empty objects and arrays remain explicit `{}` and `[]` leaves,
  root arrays use `[0]` keys, and root scalars stay scalars. Paths and depth are
  reported without inventing values.
- **Unflatten:** rebuilds objects and arrays from dot, bracket, quoted-key and
  escaped-dot paths, accepts single or double quotes and out-of-order indexes,
  and restores explicit empty containers. Scalar/child collisions, object/array
  collisions, duplicate destinations and array gaps are rejected with a notice
  that names the conflicting path; array indexes are capped at one million so a
  pasted path cannot force an unbounded allocation.
- **JSONPath:** the documented subset is `$` for the root, `.name` for object
  keys, `["name"]` or `['name']` for any literal key and `[0]` for non-negative
  array indexes. Wildcards, recursive descent, filters, slices, unions, negative
  indexes and script expressions are rejected with a notice that lists the
  supported syntax. Evaluation is a key/index walk over parsed values using
  `Object.hasOwn`; no input becomes code, and inherited names such as
  `constructor` are never read. A valid query with no match returns a warning,
  not an error.
- **TypeScript:** infers interfaces for root objects and type aliases for root
  arrays or scalars, merges objects in arrays with optional fields, unions
  differing primitive types, keeps `null`, uses `unknown[]` for empty arrays
  and `Record<string, never>` for empty objects, and quotes non-identifier
  property names. Root names are made safe (spaces, punctuation, leading digits
  and reserved words) with a warning when they change; a blank name falls back
  to `Root`.
- **Tests:** `json-transform.test.ts` (23), `paths.test.ts` (22),
  `strings.test.ts` (8) and `typescript.test.ts` (10) = **63** scoped cases.
  They cover exact metadata, names, categories, `alsoIn`, field defaults,
  preset defaults and locks; all eight preset runs; escape/unescape round-trips
  and malformed escapes; minify and recursive sort; flatten/unflatten arrays,
  empty containers, dotted/bracketed/quoted/empty/backslash/newline keys and
  prototype safety; root arrays and scalars; conflicting paths, gaps and
  malformed path syntax; invalid JSON for every parsing operation; TypeScript
  inference, optional fields, unions, empty values, quoting and safe names; and
  the JSONPath subset, no-match warnings, unsupported syntax and inherited-key
  safety.
- **E2E:** `e2e/pages.spec.ts` now covers all **233** generated pages, including
  the eight new tool pages. `e2e/compute.spec.ts` adds one representative run:
  `/tools/json-path` prerenders `"compilers"`, resolves `$.team[0].name` to
  `"Ada"`, then shows the no-match warning for `$.team[9]` without a pipeline
  activation. `apps/web/src/Catalog.test.ts` moves its exact generated tool
  count from 213 to 221; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **233 pages · 221 tools
  · 146 implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check`
  printed the same. `pnpm run catalog:coverage --check` now reports
  `220 live · 343 uncovered`, status `preset 216 · compatibility 4 · host 45
· new 298 · missing 0`, ledger `563 = 220 + 343` and `233 = 221 tools + 12
recipes`; implementation drift is `shared 106 · catalog-only 40 ·
inventory-only 156`, kind drift 5.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/json-transform
  # 4 files, 63 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 233 passed (29.1s)

  pnpm e2e e2e/compute.spec.ts -g "JSONPath Tester"
  # 1 passed (28.7s)

  pnpm run catalog:check
  # pages 233 · implementations 146 · legacy 0 · recipes 12
  pnpm run catalog:coverage --check
  # 220 live · 343 uncovered; ledger balanced
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  # The e2e build audited 252 nested routes, 911 JS chunks and 510 HTML
  # pages; entry 18.9 KB gzip (budget 20 KB); home 78.2 KB (budget 120 KB);
  # json-transform chunk 16.46 KB raw / 5.57 KB gzip (budget 60 KB); static
  # export audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 1,156, web 183, catalog 37 = 1,520 passed.
  ```

- **Deferred:** the `css-generator`/batch group and full batch sign-off were
  not started, as requested. The remaining Phase 8.2 groups and the bundle
  audit after all new pages and any new chain recipe are untouched. The
  working tree was clean before this group and is clean after the commit.

## Phase 8.2: CSS generators (eighth group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `2cb8413`
  (`feat(tools): add json transform presets for Phase 8.2`), catalog at
  **233 pages · 221 tools · 146 implementations · 0 legacy · 12 recipes** and
  coverage at **220 live · 343 uncovered**. This commit adds one native
  implementation and the eighth group of seven inventory presets. No other
  group, recipe, image-transform work or batch sign-off is included.
- **Implementation:** `packages/tools/src/css-generator` is one `compute` with
  `layout: "form"`, `output: "css"` and no new dependency. It reuses
  `_shared/color.ts` for HEX, RGB, HSL, HSV, OKLCH, named and alpha colors,
  `formatHex`, `formatRgb`, `mixColors` and `colorOf`, and follows the
  `css-shadow` and `gradient-generator` declaration style. Every answer is a
  complete local stylesheet: no worker, upload, network call, image asset,
  font download or `eval` is involved.
- **Host:** the implementation id is `css-generator`; it has no page of its
  own. Exactly the seven inventory slugs are presets, so no eighth page was
  invented and no existing design page changed.
- **Presets:** the exact seven inventory slugs and names, in order:
  `css-blob-generator` (CSS Blob Generator), `css-button-generator` (CSS
  Button Generator), `css-noise-generator` (CSS Noise Generator),
  `glassmorphism-generator` (Glassmorphism Generator),
  `neo-brutalism-generator` (Neo-Brutalism Generator),
  `neumorphism-generator` (Neumorphism Generator) and
  `text-shadow-generator` (Text Shadow Generator). Every preset locks only
  `generator`, with `blob`, `button`, `noise`, `glassmorphism`,
  `neo-brutalism`, `neumorphism` and `text-shadow` respectively.
- **Categories:** every inventory row lists `design` as its category and has
  an empty `also_in` column, so every preset keeps Design as its primary
  category and uses `alsoIn: []`.
- **Fields:** one twenty-field implementation, each field visible only where
  it applies. `className` names the emitted rule; `baseColor` and `inkColor`
  carry the two colors; `radius`, `size`, `paddingX`, `paddingY`,
  `borderWidth`, `shadowX`, `shadowY`, `shadowBlur`, `opacity` and `blur`
  control layout and effects; `blobSeed`/`blobVariation`,
  `noiseFrequency`/`noiseOctaves`/`noiseSeed` and `layers` control the
  generator-specific geometry. Presets pin their starting values and the
  catalog helper validates every default and lock before generation.
- **Blob:** the eight radii come from a seeded mulberry32 PRNG. The horizontal
  and vertical four-value lists are both derived from `blobVariation`, are
  rounded and clamped to 0–100%, and are joined with the CSS slash form. The
  output also carries the square size, background color and safe class name.
  A variation of 0% gives four even 50% radii; 50% can reach the box edge.
- **Button:** the output is a base rule plus `:hover`, `:active` and
  `:focus-visible` states. Padding, border width, radius and box-shadow are
  all generated from fields; hover lifts the shadow by two pixels and active
  drops it by four, clamped to the same range. A zero border becomes
  `border: 0` and a zero blur stays crisp.
- **Noise:** the output is a normal CSS class whose `background-image` is a
  percent-encoded SVG data URI containing `feTurbulence` (fractal noise),
  `feColorMatrix` desaturation and a scaled `rect`. Tile size, base frequency,
  octaves, seed and opacity fully determine the URI. The encoding leaves no
  raw `<`, `>`, `"`, `#` or whitespace in the data URI, and the noise remains
  deterministic for the same inputs.
- **Glassmorphism:** a card with a tinted `rgba` background, a brighter
  same-hue border, an ink-colored text value, a soft ink-tinted box-shadow and
  both `backdrop-filter` and `-webkit-backdrop-filter`. Tint opacity and
  backdrop blur are independent; a zero tint is transparent and a zero blur
  stays valid.
- **Neo-brutalism:** a flat card with a thick ink border, square-or-chosen
  radius, ink text and a hard offset shadow in the ink color. The hover state
  grows the offset and lifts the card; Border width 0 removes the border while
  keeping the shadow and motion.
- **Neumorphism:** two shadows are mixed from the surface color toward white
  and black, so the light and dark values preserve the chosen hue. The resting
  rule uses the paired outer shadows; `:active` repeats them with `inset`.
  Zero offsets and a zero blur still produce a valid, repeatable pair.
- **Text shadow:** each layer multiplies the offset by its one-based position,
  keeps the blur, and fades the ink tint from full strength toward 40% across
  up to eight layers. One layer stays a single shadow, and zero offsets plus
  zero blur produce a valid `0 0 0` stack.
- **Safety:** every class name is normalized to ASCII letters, digits, dashes
  and underscores, collapsed, length-capped and prefixed when it would start
  with a digit; an empty result falls back to `css-art`. Quotes, braces,
  semicolons, newlines and URL fragments in a class name cannot escape the
  selector. Colors are parsed by the shared color parser with a known-good
  fallback, numbers are rounded and clamped, zero borders are emitted as one
  token, and generated CSS contains no `@import`, remote URL, `font-family`,
  script or `eval`.
- **Tests:** `css-generator.test.ts` (29) and `css.test.ts` (8) = **37**
  scoped cases. They cover exact metadata, names, categories, empty `alsoIn`,
  field defaults, preset defaults, locks and generator field visibility; all seven
  preset runs; exact blob,
  button, glass, neumorphism and text-shadow output; noise URI determinism,
  seed/size/frequency sensitivity and percent-encoding; HEX/RGB/HSL/OKLCH/
  named/alpha color forms; hostile and empty class names; zero radii, padding,
  borders, offsets, blur and opacity; variation 0–50%; one and eight text
  layers; range decode errors; swatch normalization; and the no-eval,
  no-network, no-font contract.
- **E2E:** `e2e/pages.spec.ts` now covers all **240** generated pages, including
  the seven new tool pages. `e2e/compute.spec.ts` adds one representative run:
  `/tools/css-button-generator` prerenders its box-shadow, mounts its
  `.button` ruleset, updates the radius from 12px to 0px from a field change,
  and never activates the pipeline. `apps/web/src/Catalog.test.ts` moves its
  exact generated tool count from 221 to 228; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **240 pages · 228 tools
  · 147 implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check`
  printed the same. `pnpm run catalog:coverage --check` now reports
  `227 live · 336 uncovered`, status
  `preset 223 · compatibility 4 · host 45 · new 291 · missing 0`, ledger
  `563 = 227 + 336` and `240 = 228 tools + 12 recipes`; implementation drift
  is `shared 107 · catalog-only 40 · inventory-only 155`, kind drift 5 and the
  only extra catalog tool remains `word-count`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/css-generator
  # 2 files, 37 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 240 passed (34.9s)

  pnpm e2e e2e/compute.spec.ts -g "CSS Button Generator"
  # 1 passed (30.7s)

  pnpm run catalog:check
  # pages 240 · implementations 147 · legacy 0 · recipes 12
  pnpm run catalog:coverage --check
  # 227 live · 336 uncovered; ledger balanced
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  # The e2e build audited 916 JS chunks and 524 HTML pages; entry 18.9 KB
  # gzip (budget 20 KB); home 78.2 KB (budget 120 KB); css-generator chunk
  # 7.77 KB raw / 2.84 KB gzip; static export audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 1,193, web 183, catalog 37 = 1,557 passed.
  ```

- **Deferred:** image-transform work, the remaining Phase 8.2 groups, full
  batch sign-off and the bundle audit after all new pages are untouched, as
  requested. The working tree was clean before this group and is clean after
  the commit.

## Phase 8.2: Image transforms (ninth group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `f7e732d`
  (`feat(tools): add css generator presets for Phase 8.2`), catalog at
  **240 pages · 228 tools · 147 implementations · 0 legacy · 12 recipes** and
  coverage at **227 live · 336 uncovered**. This commit adds one native
  implementation and the ninth group of seven inventory presets. No other
  group, recipe, pdf-structure work or batch sign-off is included.
- **Implementation:** `packages/tools/src/image-transform` is one `job` with
  `runsIn: "main"`, `accepts.multiple: true` and no new dependency. It reuses
  `_shared/image.ts` for MIME detection, `createImageBitmap` with the `<img>`
  fallback, the 12,000 px / 48 megapixel canvas guard, encoding and formatting,
  and `_shared/zip.ts` for the deterministic archive and collision-free entry
  names. The crop window and rotated bounding box mirror the frozen
  `image-crop` and `image-rotate` pages.
- **Host and outputs:** the implementation id is `image-transform`; one image
  returns a PNG file block, while two or more inputs return one ZIP. The
  archive is named after the preset slug (`batch-crop.zip`, `image-transform.zip`
  and so on). `produces` declares both `image` and `zip` tokens with arity
  `one`, so the page is honest whichever branch runs.
- **Presets:** the exact seven inventory slugs and names, in order:
  `batch-crop` (Batch Crop to Ratio), `batch-rotate` (Batch Rotate),
  `circle-crop` (Circle Crop), `image-border` (Add Border & Frame),
  `image-flip` (Image Flipper), `image-transform` (Rotate, Flip & Crop
  (Batch)) and `rounded-corners` (Rounded Corners). Every preset keeps the
  inventory `images` category and uses `alsoIn: []`; no eighth page was
  invented and no existing image page changed.
- **Locks:** each narrow preset locks the inventory intent:
  `batch-crop` → `operation: "crop"`, `batch-rotate` →
  `operation: "rotate"`, `circle-crop` → `operation: "crop"` plus
  `cropShape: "circle"`, `image-border` → `operation: "frame"`,
  `image-flip` → `operation: "rotate"` plus `flip: "h"` (with `angle: 0` as its
  starting value), and `rounded-corners` → `operation: "round"`. The general
  `image-transform` page is the operation selector: it locks nothing and
  starts at `operation: "rotate"`, matching the inventory focus while still
  offering crop, rotate, frame and round in one place.
- **Controls:** one shared field set. `operation` selects crop, rotate, frame or
  round; only that operation's fields appear. Crop carries an exact
  `width:height` ratio (`1:1`, `4:3`, `16:9`, …), a rectangle/circle shape and
  horizontal/vertical offsets. Rotate carries a clockwise angle (−360° to
  360°) and a none/horizontal/vertical/both flip. Frame carries a 0–200 px
  border width and colour. Round carries a 0–500 px radius.
- **Crop math:** the largest window with the requested ratio is fitted to the
  source, then the percentage offsets place it. A circle crop always uses a
  centred square, so the circular mask cannot become an ellipse. Dimensions
  stay at least 1 × 1 even for extreme ratios and 1 × 1 sources.
- **Rotate and flip:** the output canvas is the rotated bounding box, rounded
  to whole pixels (`640×420` at 90° becomes `420×640`; at 45° both sides become
  750). Flips are applied inside the rotated space. Areas no source pixel
  reaches stay transparent rather than being filled white.
- **Frame and corners:** the border is painted outside the source, so a 24 px
  frame turns `640×420` into `688×468` without covering the photo; width 0
  keeps the original size. Rounded corners clamp the radius to half the
  shorter side and clip a rounded rectangle over a transparent canvas. Alpha
  survives every crop, rotation, frame and corner mask because every result is
  encoded as PNG and crop/rotate/round never paint a background.
- **Batch names:** every entry keeps the source stem and gains an exact suffix
  such as `-crop-1x1`, `-circle`, `-rot90`, `-flipx`, `-frame-24` or
  `-round-32`. `uniqueZipPath` numbers collisions (`sample-crop-1x1.png`,
  `sample-crop-1x1-2.png`) case-insensitively. One unreadable file is skipped
  with a warning while the ZIP still finishes; if every file fails, the job
  returns an error notice and no archive.
- **Tests:** `image-transform.test.ts` has **39** cases. They cover the exact
  job contract, all seven slugs/names/categories/empty `alsoIn`, preset
  defaults and every lock, lock precedence, and `visibleWhen` masks; exact
  ratio parsing, landscape/portrait/1 × 1 crop windows, offsets, circle
  squares, 45°/90°/180°/270° bounding boxes, frame sizes and radius clamps;
  drawing calls for rectangle and circle crops, rotation plus both flips,
  borders and rounded clips; single-image PNG runs for all operations; honest
  naming; the general selector choosing crop; one 1 × 1 run for every preset;
  multi-output ZIP contents; duplicate stem collisions; distinct stems;
  unreadable members; all-failed batches; and an empty drop.
- **E2E:** `e2e/pages.spec.ts` now covers all **247** generated pages,
  including the seven new tool pages. `e2e/jobs.spec.ts` adds one
  representative multi-image run: `/tools/batch-crop` stages two sample PNGs,
  reports `2 of 2 images` and `ZIP: batch-crop.zip`, and downloads a ZIP whose
  entries are `sample-crop-1x1.png` and `sample-crop-1x1-2.png`.
  `apps/web/src/Catalog.test.ts` moves its exact generated tool count from 228
  to 235; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **247 pages · 235 tools
  · 148 implementations · 0 legacy · 12 recipes**. `pnpm run catalog:check`
  printed the same. `pnpm run catalog:coverage --check` reports
  `234 live · 329 uncovered`, status
  `preset 230 · compatibility 4 · host 45 · new 284 · missing 0`, ledger
  `563 = 234 + 329` and `247 = 235 tools + 12 recipes`; implementation drift
  is `shared 108 · catalog-only 40 · inventory-only 154`, kind drift 5 and the
  only extra catalog tool remains `word-count`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/image-transform
  # 1 file, 39 tests passed

  pnpm e2e e2e/pages.spec.ts
  # 247 passed (37.9s)

  pnpm e2e e2e/jobs.spec.ts -g "batch crop"
  # 1 passed (33.5s)

  pnpm run catalog:check
  # pages 247 · implementations 148 · legacy 0 · recipes 12
  pnpm run catalog:coverage --check
  # 234 live · 329 uncovered; ledger balanced
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  # The e2e build audited 921 JS chunks and 538 HTML pages; entry 18.9 KB
  # gzip (budget 20 KB); home 78.2 KB (budget 120 KB); image-transform chunk
  # 7.79 KB raw / 3.13 KB gzip; static export audit passed.

  pnpm check
  # 15/15 typecheck tasks passed; lint and both guards passed with warnings
  # only; 20/20 test tasks: toolkit 85, recipes 2, flow 35, machines 22,
  # tools 1,232, web 183, catalog 37 = 1,596 passed.
  ```

- **Deferred:** pdf-structure, the remaining Phase 8.2 groups, full batch
  sign-off and the bundle audit after all new pages are untouched, as
  requested. The working tree was clean before this group and is clean after
  the commit.

## Phase 8.2: PDF structure inspectors (tenth group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `0ba07df`
  (`feat(tools): add image transform presets for Phase 8.2`), catalog at
  **247 pages · 235 tools · 148 implementations · 0 legacy · 12 recipes** and
  coverage at **234 live · 329 uncovered**. This commit adds one worker
  implementation and the six PDF-inspection inventory presets. No attachment
  extractor, recipe, remaining group or batch sign-off is included.
- **Implementation:** `packages/tools/src/pdf-structure` is one `job` with
  `runsIn: "worker"`, one PDF input (`application/pdf`), `output: "text"` and
  no new dependency. The commit does not change `package.json`; the scanner
  reuses the existing read-only `pdf-lib` path. `_shared/pdfAnalysis.ts` walks
  the document once and `report.ts`/`colors.ts` turn that scan into six
  deterministic text reports. The job is read-only and never rewrites the PDF.
- **Presets:** the exact six inventory slugs, names and locked report:

  | Slug                  | Name                        | Locked view |
  | --------------------- | --------------------------- | ----------- |
  | `pdf-color-space`     | PDF Color Space Inspector   | `colors`    |
  | `pdf-fonts`           | PDF Font Inspector          | `fonts`     |
  | `pdf-page-counter`    | PDF Page Counter            | `overview`  |
  | `pdf-page-dimensions` | PDF Page Size & Orientation | `pages`     |
  | `pdf-structure`       | PDF Structure Inspector     | `structure` |
  | `pdf-version`         | PDF Version Checker         | `version`   |

  Every preset keeps the inventory `pdf` category and uses `alsoIn: []`; no
  seventh page was invented and no existing PDF page changed.

- **Reports:** the overview counts pages and reports version, file size and
  page boxes; page dimensions adds orientation, rotation and paper names;
  fonts lists Type1/TrueType/Type0 fonts, encodings, embedding and Unicode
  maps; colour spaces lists image XObjects and explicit fill/stroke operators;
  structure summarises metadata, attachments, forms, outlines, tagging and
  PDF/A; version compares the header and catalog override and flags a mismatch.
  A zero-page PDF, unknown page dimensions, incomplete font dictionaries, a
  missing font resource, a non-PDF and an encrypted PDF all return a notice
  instead of throwing.
- **Tests:** `pdf-structure.test.ts` has **15** cases. They cover the exact
  worker job and six presets, page/version/size summaries, fonts, colour
  spaces, metadata and structure, version overrides, zero-page and unknown
  dimensions, malformed font dictionaries, missing resources, non-PDF,
  encrypted and empty input.
- **E2E:** `e2e/pages.spec.ts` now covers all **253** generated pages,
  including the six new tool pages. `e2e/jobs.spec.ts` adds one representative
  run: `/tools/pdf-fonts` reads the three-page sample, reports
  `PDF Font Inspector · sample.pdf`, finds `Helvetica` `not embedded`, and
  proves the inspection starts a pooled worker.
- **Catalog progression:** `pnpm run catalog` printed **253 pages · 241 tools
  · 149 implementations · 0 legacy · 12 recipes**; coverage moved to
  **240 live · 323 uncovered**. `apps/web/src/Catalog.test.ts` moved its exact
  generated tool count from 235 to 241; no other assertion changed.
- **Deferred:** the attachment extractor, the web-ready recipe, the remaining
  Phase 8.2 groups, full batch sign-off and the §8.3 budget pass are untouched.

## Phase 8.2: PDF attachment extractor (eleventh group, output split)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `9a6dfde`
  (`feat(tools): add PDF structure inspectors for Phase 8.2`), catalog at
  **253 pages · 241 tools · 149 implementations · 0 legacy · 12 recipes** and
  coverage at **240 live · 323 uncovered**. This commit adds the single
  `pdf-attachments` inventory preset and reassigns that inventory row from
  `pdf-structure` to `pdf-attachments`. No recipe or batch sign-off is included.
- **Why a separate implementation:** `pdf-structure` produces text, while the
  extractor produces files. Keeping them together would make the output port
  dishonest and would force the text host to carry a ZIP branch. The inventory
  row now names `pdf-attachments` as its proposed implementation.
- **Implementation:** `packages/tools/src/pdf-attachments` is one `job` with
  `runsIn: "worker"` and no fields. It accepts exactly one PDF, reads the
  EmbeddedFiles name tree and the file-specification streams through the shared
  low-level analysis, and declares
  `produces: { type: "files", tokens: ["any", "zip"], arity: "one" }`. One
  attachment is returned directly under a safe original name; two or more are
  collected in one ZIP so the job always returns exactly one artifact. Entry
  names keep relative folders, MIME types are preserved, and unsafe path
  segments are removed.
- **Preset:** `pdf-attachments` (PDF Attachment Extractor), category `pdf`,
  `alsoIn: []`, primary action `Extract`, sample `pdf`. The page explains that
  the extractor reads embedded files, not page text or hidden layers, and why a
  multi-file result is a ZIP.
- **Tests:** `pdf-attachments.test.ts` has **17** cases. They cover the exact
  job contract and one preset, one/many/no attachments, safe names, relative
  folders, MIME types, malformed name trees, encrypted and non-PDF inputs,
  empty drops and the ZIP/direct-file branch.
- **E2E:** `e2e/pages.spec.ts` now covers all **254** generated pages.
  `e2e/jobs.spec.ts` adds one representative run: a sample PDF with two
  embedded files reports `Extracted 2 of 2 attachments.`, downloads
  `bundle-attachments.zip` (PK header) containing `data/people.csv` and
  `notes/readme.txt`, and proves extraction starts a pooled worker.
- **Catalog progression:** `pnpm run catalog` printed **254 pages · 242 tools
  · 150 implementations · 0 legacy · 12 recipes**; coverage moved to
  **241 live · 322 uncovered**. `apps/web/src/Catalog.test.ts` moved its exact
  generated tool count from 241 to 242; no other assertion changed.
- **Deferred:** the web-ready recipe, the remaining Phase 8.2 groups, full
  batch sign-off and the §8.3 budget pass are untouched.

## Phase 8.2: Web-ready image recipe (thirteenth built-in recipe)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `9f32ede`
  (`feat(tools): add PDF attachment extractor for Phase 8.2`), catalog at
  **254 pages · 242 tools · 150 implementations · 0 legacy · 12 recipes** and
  coverage at **241 live · 322 uncovered**. This commit adds the thirteenth
  public built-in recipe; no tool page or implementation changes.
- **Recipe:** `packages/recipes/src/web-ready-image.ts` defines the singular
  `web-ready-image` slug (distinct from the older plural `web-ready-images`
  recipe). It has two version-one native steps: `image-effects` with
  `effect: "sharpen"` and `amount: 45`, then `image-convert` with
  `mode: "all"`, `format: "webp"` and `quality: 82`. The output naming pattern
  is `{name}.webp`; the recipe has no legacy opt-in.
- **Page and copy:** `/recipes/web-ready-image` is category `images`, searchable
  by the web-ready keywords, and carries the H1, canonical URL, how-to, FAQ,
  run-ready markup and the sharpen-then-WebP explanation. The FAQ is explicit
  that the recipe handles one photo per run because the converter takes one
  image, and why WebP is chosen over PNG for photos.
- **Tests:** `packages/recipes/test/builtins.test.ts` adds **3** cases and
  `apps/web/src/recipes/builtins.test.ts` adds **3** cases for the definition,
  v2 normalization/planning, the recipe index entry and the version-one step
  values. `e2e/pages.spec.ts` covers all **255** generated pages (including the
  recipe), all **13** built-in recipe pages pass their contract, and
  `e2e/recipes.spec.ts` adds one case that finds the recipe through search,
  opens the prerendered page, checks the sitemap/canonical/FAQ, runs the chain
  on a sample PNG and downloads `sample-sharpen.webp` with a `WEBP` result.
- **Catalog progression:** `pnpm run catalog` printed **255 pages · 242 tools
  · 150 implementations · 0 legacy · 13 recipes**. Coverage is unchanged at
  **241 live · 322 uncovered**, and the ledger is
  `563 = 241 live + 322 uncovered`, `255 = 242 tools + 13 recipes`.
- **Deferred:** the Batch 1 sign-off and the §8.3 budget pass were not part of
  this commit.

## Phase 8.2 Batch 1 sign-off and first §8.3 checkpoint

- **Date:** 2026-12-07. **Scope:** the first Phase 8.2 batch, from the clean
  Phase 8.1 baseline `2a434eb` through the implementation head `ad9290d`, plus
  the separate e2e gate fix `92394d6`. **No Batch 2 implementation was
  started.**
- **Batch contents:** 11 tool groups plus one built-in recipe. The batch adds
  **97 tool pages**, **10 new implementation ids**, **10 new presets on the
  existing `image-convert` host**, and **1 recipe page**, for **98 new catalog
  pages**. The ten new implementation ids are `image-effects`,
  `encoding-converter`, `social-image-maker`, `fancy-text`, `csv-studio`,
  `json-transform`, `css-generator`, `image-transform`, `pdf-structure` and
  `pdf-attachments`. `pdf-attachments` is a deliberate output split from
  `pdf-structure` because its output port is files (`any`/`zip`), not text;
  `image-transform` declares both `image` and `zip` output tokens for its
  one-image and multi-image branches.

  | Implementation       | New tool pages | Kind    | Scoped tests |
  | -------------------- | -------------- | ------- | ------------ |
  | `image-effects`      | 20             | job     | 48           |
  | `encoding-converter` | 11             | compute | 30           |
  | `image-convert`      | 10             | job     | 12           |
  | `social-image-maker` | 10             | job     | 15           |
  | `fancy-text`         | 9              | compute | 23           |
  | `csv-studio`         | 8              | compute | 40           |
  | `json-transform`     | 8              | compute | 63           |
  | `css-generator`      | 7              | compute | 37           |
  | `image-transform`    | 7              | job     | 39           |
  | `pdf-structure`      | 6              | job     | 15           |
  | `pdf-attachments`    | 1              | job     | 17           |
  | **Total**            | **97**         |         | **339**      |

- **Catalog accounting:** before the batch, `2a434eb` had
  **157 pages · 145 tools · 140 implementations · 12 recipes**, with
  **144 live · 419 uncovered**. The final implementation head `ad9290d` has
  **255 pages · 242 tools · 150 implementations · 0 legacy · 13 recipes**,
  with **241 live · 322 uncovered**. The deltas are exactly **+98 pages
  (+97 tools, +1 recipe)**, **+10 implementations**, **+97 live**, **−97
  uncovered**; the 563-row inventory ledger is unchanged. The generated index
  has 255 unique entries, 242 unique tool slugs and 150 unique implementation
  ids: **132 compute · 102 job · 8 workspace** tools, plus 13 recipes.
- **Inventory mapping:** all 97 new tool pages map one-to-one to the 97
  inventory rows, grouped exactly as the table above. The only documented
  drift is intentional: `json-transform` rows use
  `alsoIn: ["developer"]` rather than duplicating Data, and `csv-studio` was
  reclassified from workspace to compute based on its actual host. The
  coverage check reports `missing 0`, `563 = 241 live + 322 uncovered`,
  `255 = 242 tools + 13 recipes`, status
  `preset 237 · compatibility 4 · host 45 · new 277 · missing 0`, and
  implementation drift `shared 110 · catalog-only 40 · inventory-only 153`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  TURBO_FORCE=true pnpm check
  # 15/15 typecheck tasks, 0 cached; lint and both guards passed with
  # warnings only; 20/20 test tasks, 0 cached:
  # toolkit 85, recipes 3, flow 35, machines 22, tools 1,264, web 184,
  # catalog 37 = 1,630 passed.

  pnpm --filter @liteutils/tools exec vitest run \
    src/image-effects src/encoding-converter src/image-convert \
    src/social-image-maker src/fancy-text src/csv-studio src/json-transform \
    src/css-generator src/image-transform src/pdf-structure src/pdf-attachments
  # 15 files, 339 tests passed; per group: 48, 30, 12, 15, 23, 40, 63, 37,
  # 39, 15, 17.

  pnpm catalog:check
  # pages 255 · implementations 150 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 241 live · 322 uncovered
  pnpm test:catalog
  # 2 files, 37 passed

  TURBO_FORCE=true pnpm build
  # 278 prerender paths (242 tools, 13 recipes, 14 categories);
  # 273 nested routes finalized; 933 JS chunks and 552 HTML pages audited;
  # entry 18.7 KB gzip (budget 20 KB); home 78.2 KB (budget 120 KB);
  # static export audit passed.
  pnpm audit:build
  # static export audit passed; largest chunk vendor-effect 175.2 KB gzip.

  pnpm e2e
  # 796 passed (13.5m), including all 255 page contracts, all 13 recipe
  # pages, the offline shell/recipe runs and the 20-image long-task check.

  pnpm e2e e2e/pages.spec.ts e2e/shell.spec.ts e2e/recipes.spec.ts
  # 272 passed (51.0s)
  pnpm e2e e2e/jobs.spec.ts e2e/compute.spec.ts -g \
    "pdf font inspector|pdf attachment extractor|batch crop|instagram post|PNG to JPG|ROT13|Bold Text Generator|CSV Charts|JSONPath|CSS Button Generator"
  # 10 passed (36.6s)
  ```

- **Local-only and static checks:** all **552** built HTML files carry a CSP
  with `connect-src 'none'` and contain no external script, stylesheet, image,
  frame, media or form resource; the build audit passed. The sitemap has **278**
  URLs exactly (242 tools + 13 recipes + 14 categories). Every one of the 97
  new tool pages contains `nothing uploaded` exactly once, none contains
  `LOCAL · 0 REQUESTS` or `Press Run`, and each has one H1 and the correct
  canonical. All **43** new compute pages contain a prerendered result block
  (`data-result-blocks data-block-count` 2–4; 104 blocks total); no new page is
  marked nondeterministic. The web-ready recipe page is **43,005 B** and all 13
  recipe pages stay at or below **43,294 B**.
- **Saved links:** a direct load of
  `/tools/loan-calculator?principal=5000&annualRate=8&years=10` hydrates to
  5,000 / 8 / 10, changing the rate to 7 rewrites the URL to
  `?principal=5000&annualRate=7&years=10`, and a reload preserves those
  values. The header copy-link control is present, and
  `computeUrl.test.ts` covers the safe-type/ignored-text/locked-field subset
  (6 cases). The full e2e suite also passes the saved-recipe and installed-shell
  offline runs.
- **Budgets and UI_SPEC §6:** the §8.3 checkpoint numbers against the §7
  limits are:

  | Check                           | Result                                         | Limit                 | Status           |
  | ------------------------------- | ---------------------------------------------- | --------------------- | ---------------- |
  | Entry chunk                     | 18.7 KB gzip                                   | 20 KB                 | pass             |
  | Home `index.html`               | 78.2 KB                                        | 120 KB                | pass             |
  | Generated index                 | 25.5 KiB gzip (26,079 B)                       | 45 KB                 | pass alone       |
  | Eager catalog chunk             | 71.4 KiB gzip (73,158 B)                       | 45 KB                 | **fail**         |
  | Any tool `index.html`           | 133/242 over (53/97 new)                       | 60 KB each            | **fail**         |
  | Implementation chunk            | 7.27 KiB max, 0/150 over                       | 60 KB                 | pass             |
  | Flow engine eager               | 5.58 KiB                                       | 8 KB                  | pass             |
  | Stack tray                      | 2.66 KiB lazy                                  | —                     | pass             |
  | Compute first block in HTML     | 43/43 new pages                                | present               | pass             |
  | Compute first block at 390 px   | form metric pass; split-text output below fold | fully visible         | **fail**         |
  | 20-image main-thread long tasks | 2.4 s final run                                | < 200 ms              | pass (one flake) |
  | Accessibility baseline          | 0.96–0.97                                      | Phase 0 baseline 1.00 | **fail**         |

  The per-tool HTML failure is the main budget regression: the largest page is
  `unit-converter` at **146,514 B (143.1 KiB)** and the largest new page is
  `glassmorphism-generator` at **98,246 B (95.9 KiB)**. `scripts/audit-build.mjs`
  still enforces only entry, home and local-resource checks; the 60 KB page
  limit was explicitly deferred to this §8.3 pass in the Phase 4 and Phase 6
  records, so the deferred enforcement is now due. The eager chunk failure is
  also pre-existing: the generated index alone is 25.5 KiB, but the eager
  `assets/src-1brVqytw.js` also carries the frozen legacy
  `catalog.json` (39,613 B gzip, 38.7 KiB), which pushes the chunk to 71.4 KiB.

- **UI_SPEC §6 gaps:** the first workspace control is the fourth Tab after the
  H1 on `/tools/loan-calculator` (Favorite, Copy link, Related, then Reset), so
  it is not within three Tabs. At 390×844 the split-text output is not fully
  visible: `/tools/csv-chart` starts its result at y=1286, `/tools/json-path` at
  952, existing `/tools/base64` at 944 and existing `/tools/url-encoder` at 843
  (block bottom 971). The four new split-text implementations
  (`encoding-converter`, `fancy-text`, `csv-studio`, `json-transform`) account
  for 36 of the 97 new pages. Lighthouse mobile accessibility is **0.96** on
  home and `/tools/css-button-generator` and **0.97** on
  `/tools/json-formatter`; the only failing audit is `color-contrast`
  (representative failures: 4.13:1 for the header breadcrumb, 2.16:1 for an
  input hint, 3.95:1 for the quiet Copy result button), so the Phase 0 1.00
  baseline is not met. These are pre-existing shell/layout behaviors, but the
  batch adds 36 split-text pages and 53 over-budget HTML pages, and §8.3
  requires the §6 checks and all budgets to hold before the next batch.
- **E2E gate fix:** the first full run after the catalog growth was **794
  passed, 2 failed**, both in `e2e/stacks.spec.ts` because the expanded
  image-capable catalog changed the first Desk suggestion and the home drop
  suggestion. Commit `92394d6` updates only that spec: the Desk test now uses
  `desk-run-tool-avif-to-jpg` and expects `AVIF to JPG · 2 files`, and the home
  drop test uses `[data-home-suggestion="image-convert"]` and expects
  `Image Converter · 2 files`. The final full suite is **796 passed**. This
  fix commit is separate from the implementation commits and from this
  docs-only record.
- **Long-task note:** the 20-image long-task test passed in both full e2e
  runs (2.4 s in the final run), but one focused stacks rerun measured **293 ms**
  and failed before passing alone at 2.9 s. That is recorded as an e2e flake,
  not a stable budget regression; the final full-suite result is the gate
  evidence.
- **Outcome:** Batch 1's **per-batch Phase 8.2 Done-when holds** — all of its
  slugs are live, `pnpm check`, `pnpm build` and the kind e2e suites pass, and
  this record lists the batch. The first **§8.3 checkpoint does not pass**, so
  the batch is not a clean sign-off and **Batch 2 is not safe yet**. Before the
  next batch, a dedicated gate-fix branch should (1) reduce or strip oversized
  prerendered tool markup and enforce the 60 KB page limit in
  `scripts/audit-build.mjs`, (2) make the frozen legacy catalog lazy or remove
  it so the eager search/catalog chunk is under 45 KB, (3) raise the
  color-contrast tokens to the Phase 0 baseline, and (4) fix the header focus
  order and split-text mobile order so the §6 checks pass. None of that work
  was started here.
- **Working tree:** clean before and after this docs-only commit; no Batch 2
  implementation was started.

## §8.3 checkpoint repair (Batch 1 gate fix)

- **Scope:** repaired the four §8.3 gates from the clean `96cdc7a` baseline
  without starting Batch 2, touching `pdf-password`, changing the CSP, or
  editing generated files by hand. Gate commits are `165c8dd` (eager
  catalog), `1b256f2` (page budget) and `159401d` (§6/a11y).
- **Gate 1 — eager catalog:** the generated compact
  `legacy-compat.json` now supplies the exact FAQ, related-slug and
  `[id,type]` fields; the full frozen catalog lives behind the lazy
  `@liteutils/tools-catalog/legacy` module. The eager chunk is
  `assets/src-CXsdl1xV.js` at **44.5 KiB gzip** (was 71.4 KiB; budget
  45 KiB), and `scripts/audit-build.mjs` fails if the marker matches more
  or fewer than one chunk.
- **Gate 2 — tool HTML:** the "More…" chain menu and closed select options
  render only when opened; shared component styling moved to semantic
  classes in `styles.css`; icon stroke attributes moved to `.icon`; field
  ids now derive from the field path instead of the effect/ui component
  path; chart tooltips no longer duplicate the group `aria-label`; SVG
  coordinates are rounded. The largest tool page is now
  `tools/quote-generator/index.html` at **59,609 B (58.2 KiB)**; **0/242**
  tool pages exceed 60 KB (was 133/242, largest `unit-converter` at
  146,514 B). `scripts/audit-build.mjs` enforces the limit, and
  `App.test.ts` renders the four heaviest tools and asserts the markup
  budget.
- **Gate 3 — UI_SPEC §6:** muted light tokens are now `ink-3 #5f5f5f` and
  `ink-4 #686868`, dark tokens `#a0a0a0`/`#949494`; `ok`, `warn`, `bad`,
  `brand` and the dark accent were raised to AA. The reported failures now
  measure 5.81:1 (header breadcrumb), 5.10:1 (input hint) and 6.07:1
  (quiet Copy). Native quiet/link/segment buttons no longer show the
  browser's light-grey button face in dark mode. Lighthouse mobile
  accessibility is **1.00** on `/`, `/tools/json-formatter`,
  `/tools/css-button-generator`, `/tools/loan-calculator` and
  `/tools/pdf-merge` (was 0.96–0.97), with no failed audits.
  `styles.contrast.test.ts` checks 15 foreground/background pairs in both
  themes, so a token change cannot silently fall below 4.5:1.
- **Focus and mobile order:** the header actions precede the H1 in the DOM
  and keep their visual position with flex order; the H1 has
  `tabindex="-1"`. The first Tab after the H1 on `/tools/loan-calculator`
  is now `Reset inputs` in the workspace (was the fourth Tab). Split-text
  layouts render the output before the input on mobile and keep the
  desktop order; all **66/66** split-text pages have their first result
  block fully inside 390×844 (previously `csv-chart` started at y=1286,
  `json-path` at 952, `base64` at 944 and `url-encoder` at 843). A scan
  of all **123** compute pages found the same result. `e2e/shell.spec.ts`
  now checks every split-text page and the H1 → workspace tab order.
- **Full verification:** `TURBO_FORCE=true pnpm check` passed **20/20**
  tasks with **187 web tests** and **37 catalog tests**; `pnpm
catalog:check` reports **255 pages · 150 implementations · 0 legacy ·
  13 recipes**; coverage is **241 live / 322 uncovered** (171 uncovered
  implementations). `TURBO_FORCE=true pnpm build` + `pnpm audit:build`
  passed: entry **18.5 KB gzip** (20), home **63.2 KB** (120), largest
  tool **58.2 KB** (60), implementation chunk **7.27 KiB** (60), flow
  engine eager chunks **5.6 KiB** total with StackTray **2.68 KiB** lazy
  (8), **937 JS chunks / 552 HTML pages**, 273 nested routes finalized.
  The full Playwright suite is **798 passed** in 11.8 minutes. The first
  full run (788 passed, 10 failed) reused a manually started
  production-mode preview, so `/dev/stacks` was absent; after stopping
  that stale server the clean e2e webServer rebuilt in `--mode e2e` and
  the rerun passed every test. Lighthouse evidence came from
  `npx lighthouse@12 --only-categories=accessibility` on the built
  preview, default mobile emulation.
- **Outcome:** all four §8.3 gates and the surrounding budgets now pass.
  Batch 1 is a clean sign-off and **Batch 2 may start**; no Batch 2 work
  was done here. Lighthouse remains an external CLI check (it is not a
  repo dependency); the contrast unit test is the committed regression
  guard.
- **Working tree:** clean after the docs-only commit; `git status
--short` reports no changes.

## Phase 8.2 Batch 2: Audio tools (first group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `87990ba`
  (`docs(progress): sign off the §8.3 checkpoint repair`), catalog at
  **255 pages · 242 tools · 150 implementations · 0 legacy · 13 recipes** and
  coverage at **241 live · 322 uncovered**. This commit adds one main-thread
  audio job and the six inventory audio presets. No text-analyzer work, later
  group, recipe or Batch 2 sign-off is included.
- **Implementation:** `packages/tools/src/audio-tools` is one `job` with
  `runsIn: "main"`, one audio/video input and no new dependency. It reuses
  `_shared/audio.ts` (`decodePcm`, `audioFile`) and `_shared/media.ts`
  (MIME guard, WAV naming, timecode and channel labels), so decoding stays on
  the browser's local Web Audio path and every result is a 16-bit WAV.
- **DSP quality and caps:** `dsp.ts` is pure PCM code. Pitch and tempo use
  2,048-sample Hann grains every 512 output samples (four-times overlap),
  linear interpolation inside each analysis grain and a final grain anchored
  to the source tail. Tempo reads the analysis timeline at the tempo factor
  and keeps the pitch; pitch reads each grain at `2 ** (semitones / 12)`
  without changing the timeline. Speed is linear resampling, so duration and
  pitch move together like a tape. The explicit caps are **±12 semitones**,
  **50–200% tempo**, **25–400% speed**, **five minutes of input** and a
  **ten-minute / 28,800,000-frame output guard**. Pitch/tempo are preview
  quality rather than mastering quality; dense polyphonic material can smear,
  and the preset FAQs say so.
- **Presets:** the exact six inventory slugs, names and locked operation:

  | Slug             | Name                      | Locked `op` | Defaults                            |
  | ---------------- | ------------------------- | ----------- | ----------------------------------- |
  | `audio-pitch`    | Pitch Shifter             | `pitch`     | `semitones: 7`                      |
  | `audio-speed`    | Change Audio Speed        | `speed`     | `speed: 150`                        |
  | `audio-tempo`    | Change Tempo (Keep Pitch) | `tempo`     | `tempo: 150`                        |
  | `remove-silence` | Remove Silence            | `silence`   | `threshold: -45`, `minSilence: 0.5` |
  | `reverse-audio`  | Reverse Audio             | `reverse`   | none                                |
  | `stereo-to-mono` | Stereo ↔ Mono            | `channels`  | `channelMode: "mono"`               |

  Every preset keeps the inventory `media` category and uses `alsoIn: []`; no
  seventh page was invented and no existing audio page changed. The shared
  controls hide themselves with `visibleWhen`, so each narrow page shows only
  its own operation settings.

- **Silence, channels and reverse:** silence is detected per frame across
  every channel below the dB threshold, and a run is removed only when it is
  at least the minimum length. Leading, interior and trailing runs all qualify;
  a fully silent file returns a notice instead of an empty WAV. Mono is an
  equal average of every input channel (with the usual out-of-phase caveat);
  stereo duplicates a mono source. Reverse keeps each channel's frames aligned.
- **Tests:** `audio-tools.test.ts` has **20** cases. They cover the exact job
  contract and six presets, names, categories, empty `alsoIn`, every lock and
  default, field visibility, all six operation branches, 16-bit WAV naming,
  speed resampling, ±12-semitone pitch, 0.5×/2× tempo, clamped ranges, stereo
  timing, exact reversal, mono average and stereo duplication, leading/interior/
  trailing silence, short gaps, all-silent rejection, the input and output
  caps, and the empty/non-media job boundary.
- **E2E:** `e2e/jobs.spec.ts` adds one representative run:
  `/tools/audio-pitch` stages the two-second sample, processes `+7` semitones,
  reports `Shifted pitch in sample.wav` and `duration kept`, proves the run
  starts no pooled worker, and downloads `sample-pitch.wav` with a RIFF/WAVE
  header, mono channel count and a two-second data chunk.
  `e2e/pages.spec.ts` now covers all **261** generated pages, including the six
  new tool pages. `apps/web/src/Catalog.test.ts` moved its exact generated tool
  count from 242 to 248; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **261 pages · 248 tools
  · 151 implementations · 0 legacy · 13 recipes**; coverage moved to
  **247 live · 316 uncovered**. `pnpm run catalog:check` printed the same and
  `pnpm test:catalog` passed 37 cases.
- **Budget headroom:** the eager index now omits runtime defaults
  (`alsoIn: []`, `accepts: []`, `featured: false`, `acceptsMin: 1`, `impl`
  when it equals the slug, and the category icon). `@liteutils/tools-catalog`
  reconstructs them at import, and the generated JSON uses one compact entry
  per line so a catalog change remains diffable. The e2e build reports eager
  **44.1 KiB gzip (budget 45)**, the largest tool page at **58.2 KB (budget 60)**, and **943 JS chunks / 566 HTML pages** audited.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/audio-tools
  # 1 file, 20 tests passed

  pnpm e2e e2e/jobs.spec.ts -g "pitch shifter"
  # 1 passed; eager 44.1 KiB, largest tool 58.2 KB, static audit passed

  pnpm e2e e2e/pages.spec.ts
  # 261 passed

  pnpm catalog:check
  # pages 261 · implementations 151 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 247 live · 316 uncovered
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  pnpm check
  # 20/20 tasks passed; toolkit 85, recipes 3, flow 35, machines 22,
  # tools 1,284, web 187, catalog 37 = 1,653 passed.
  ```

- **Deferred:** text-analyzer, the remaining Batch 2 groups, the recipe and
  the Batch 2 sign-off. The working tree was clean before this group and is
  committed after it.

## Phase 8.2 Batch 2: Text analyzer (second group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `1a51c5e`
  (`feat(tools): add audio tool presets for Phase 8.2`), catalog at
  **261 pages · 248 tools · 151 implementations · 0 legacy · 13 recipes** and
  coverage at **247 live · 316 uncovered**. This commit adds one compute
  implementation and the six inventory text-counter presets. No later group,
  recipe or Batch 2 sign-off is included.
- **Implementation:** `packages/tools/src/text-analyzer` is one `compute` with
  `layout: "split-text"`, `output: "text"` and `accepts: ["text", "markdown"]`.
  The single pass calls the shared `textStatistics` rules, so words, grapheme
  characters, sentences and paragraphs match Word Counter and the PDF text
  tools. `_shared/textStats.ts` gains `lineTotal` and `nonEmptyLineTotal`:
  newline-separated rows are counted, blank rows stay lines, and a final
  newline does not invent an extra row.
- **Presets and focus:** the exact six inventory slugs, names, locked focus
  and starting focus:

  | Slug                | Name               | Locked `focus` | Default `focus` |
  | ------------------- | ------------------ | -------------- | --------------- |
  | `character-counter` | Character Counter  | `characters`   | locked          |
  | `line-counter`      | Line Counter       | none           | `lines`         |
  | `paragraph-counter` | Paragraph Counter  | none           | `paragraphs`    |
  | `sentence-counter`  | Sentence Counter   | none           | `sentences`     |
  | `text-analyzer`     | Text Analyzer      | none           | `all`           |
  | `word-counter`      | Word Count Checker | `words`        | locked          |

  Every preset keeps the inventory `text` category and uses `alsoIn: []`; no
  seventh page was invented. The new `word-counter` page is named **Word Count
  Checker** because the existing `/word-count` page already uses the name
  **Word Counter**; the slug stays the inventory slug and both pages share the
  same counting rules.

- **Result contract:** the first block is a metric chosen by `focus`
  (Characters, Lines, Paragraphs, Sentences, Words, or Words for All). The
  seven-row stats block always reports characters, characters without spaces,
  words, lines with a non-empty count, sentences, paragraphs and reading time.
  The code block is the copyable receipt, named `characters-count.txt`,
  `lines-count.txt`, `paragraphs-count.txt`, `sentences-count.txt`,
  `text-analysis.txt` or `words-count.txt` by focus.
- **Controls:** one primary multiline text field accepts `.txt` and `.md`;
  the reading speed starts at 200 wpm with the shared 50–1000 range; the focus
  selector is a select on pages that do not lock it. The default sample is
  three paragraphs with sentences, so every preset prerenders a non-zero
  answer. Empty text returns a notice instead of a zero metric.
- **Tests:** `text-analyzer.test.ts` has **15** cases. They cover the exact
  compute contract, all six slugs/names/categories/empty `alsoIn`, the two
  locks and four starting focuses, the distinct Word Count Checker name, all
  field defaults and options, exact characters/words/lines/sentences/
  paragraphs and receipt, grapheme clusters and composed emoji, CRLF and blank
  line semantics, newspaper-style punctuation, the shared word rules, every
  focus headline, all six preset defaults without an error notice, every code
  file name, the full stats row values, empty text, adjusted reading speed and
  the out-of-range speed issue.
- **E2E:** `e2e/compute.spec.ts` adds one representative run:
  `/tools/character-counter` prerenders its metric, `Characters` is present
  before hydration, filling `Hello world` updates the metric to 11 and the
  result shows `1 (1 non-empty)` line, with no pipeline activation.
  `e2e/pages.spec.ts` now covers all **267** generated pages, including the six
  new tool pages. `apps/web/src/Catalog.test.ts` moved its exact generated tool
  count from 248 to 254; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **267 pages · 254 tools
  · 152 implementations · 0 legacy · 13 recipes**; coverage moved to
  **253 live · 310 uncovered**. `pnpm run catalog:check` printed the same,
  `pnpm test:catalog` passed 37 cases, and the coverage ledger balances at
  `563 = 253 + 310` and `267 = 254 tools + 13 recipes`.
- **Budgets:** the e2e build reports eager **44.5 KiB gzip (budget 45)**,
  largest tool page **58.2 KB (budget 60)**, entry 18.7 KB gzip (budget 20),
  home 63.2 KB (budget 120), and **948 JS chunks / 578 HTML pages** audited.
  The six new text pages measure 39,757–43,133 B (the largest is
  `paragraph-counter`), and the six audio pages are 31,223–31,291 B.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/text-analyzer
  # 1 file, 15 tests passed

  pnpm e2e e2e/compute.spec.ts -g "character counter"
  # 1 passed; eager 44.5 KiB, largest tool 58.2 KB, static audit passed

  pnpm e2e e2e/pages.spec.ts
  # 267 passed

  pnpm catalog:check
  # pages 267 · implementations 152 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 253 live · 310 uncovered
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  pnpm check
  # 20/20 tasks passed; toolkit 85, recipes 3, flow 35, machines 22,
  # tools 1,299, web 187, catalog 37 = 1,668 passed.
  ```

- **Deferred:** the remaining Batch 2 groups, the recipe and the Batch 2
  sign-off. The working tree was clean before this group and is committed
  after it.

## Phase 8.2 Batch 2: Date tools (third group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `1d278af`
  (`feat(tools): add text analyzer presets for Phase 8.2`), catalog at
  **267 pages · 254 tools · 152 implementations · 0 legacy · 13 recipes** and
  coverage at **253 live · 310 uncovered**. This commit adds one compute
  implementation and the six inventory date presets. No later group, recipe or
  Batch 2 sign-off is included.
- **Implementation:** `packages/tools/src/date-tools` is one `compute` with
  `layout: "form"`, `output: "text"` and no uploaded input. `calendar.ts` owns
  local wall-time parsing, offsets, ISO weeks, working-day arithmetic and
  relative phrasing; `duration.ts` owns duration parsing and formatting. Every
  instant without `Z` or a numeric offset is local time on the device. Date-only
  calendar maths stays on UTC midnight so daylight-saving changes never add or
  remove a day. A spring-forward wall time that does not exist returns a notice;
  an ambiguous fall-back time resolves to the earlier occurrence, matching the
  browser `Date` constructor.
- **Nondeterminism:** Countdown and Relative Time read `ctx.now`, so the
  implementation is marked `nondeterministic` and the host computes all six
  pages after mount. The other four modes are pure functions of their fields and
  are fully tested with an injected clock. Countdown is deliberately a snapshot,
  not a timer: it shows whole seconds from now to the target (or elapsed time
  after it) and recomputes only on load or field change.
- **Presets:** the exact six inventory slugs, names and locked mode:

  | Slug                  | Name                    | Locked `mode` |
  | --------------------- | ----------------------- | ------------- |
  | `countdown-timer`     | Countdown               | `countdown`   |
  | `duration-calculator` | Duration Calculator     | `duration`    |
  | `iso-8601-formatter`  | ISO 8601 Formatter      | `iso`         |
  | `relative-time`       | Relative Time           | `relative`    |
  | `week-number`         | Week Number             | `week`        |
  | `working-days`        | Working Days Calculator | `workdays`    |

  Every preset keeps the inventory `utilities` category and explicitly declares
  `alsoIn: []`; no seventh page was invented.

- **Countdown and relative time:** Countdown accepts a date or date-time with an
  optional offset, breaks the difference into days/hours/minutes/seconds, labels
  a passed target as Elapsed, and reports the target weekday, inclusive Mon–Fri
  count and total hours. Relative Time selects seconds, minutes, hours, days,
  weeks, months or years with `Intl.RelativeTimeFormat`, uses the interface
  locale and shows the exact signed difference plus local/UTC/Unix timestamps.
- **Duration calculator:** up to three durations can be mixed as human units
  (`1h 30m`, `2d 4h`, `90m`), clock time (`1:30`, `2:20:00`) or ISO 8601
  (`PT1H30M`, `P1DT2H`). The total is shown as human text, ISO 8601 duration,
  clock time, decimal hours, minutes and seconds. Years and calendar months are
  rejected because their length varies; fractional input rounds once to whole
  seconds.
- **ISO 8601 formatter:** one date-time yields UTC ISO with milliseconds,
  local-offset ISO, date-only, ISO week date, ordinal date, RFC 2822/HTTP,
  Unix seconds, Unix milliseconds and a locale string, with the local zone and
  offset beside them. Explicit input offsets are applied before local and locale
  formatting. Leap days are accepted and impossible dates, times and offsets are
  rejected.
- **Week number and working days:** Week Number reports the ISO week and week
  year, weekday, day of year, weeks in the ISO year, quarter and the Monday–Sunday
  range. Working Days counts both endpoints, reports calendar/weekend/weekday
  totals, removes weekday holidays inside the range, ignores weekend holidays,
  and can shift forward or backward by a whole number of working days while
  skipping the same holiday list.
- **Tests:** `date-tools.test.ts` has **33** cases. They cover the exact six
  slugs/names/categories/empty `alsoIn`, every lock and visible field, all six
  default answers with injected `now`, countdown future/past/offset targets and a
  23-hour spring-forward boundary, mixed duration formats and all output forms,
  zero and multi-day durations, invalid/negative/clock/month/oversized
  durations, ISO UTC/local/week/ordinal/RFC/Unix/locale values, explicit offsets,
  leap days, a New York spring-forward gap and ambiguous fall-back hour, invalid
  dates/times/offsets, relative past/future/now/second cases and a German locale,
  ISO week-year boundaries (2020-W53, 2025-W01) and leap day, inclusive weekday
  and weekend ranges, reversed ranges, weekday versus weekend holidays, forward
  and backward holiday-aware shifts, and invalid holidays/fractional shifts.
- **E2E:** `e2e/compute.spec.ts` adds one representative run:
  `/tools/countdown-timer` prerenders only the skeleton, mounts to a
  **Time remaining** answer, shows working days, then accepts
  `2999-01-01T00:00` and reports the new target without a pipeline activation.
  `e2e/pages.spec.ts` now covers all **273** generated pages, including the six
  new date pages. `apps/web/src/Catalog.test.ts` moved its exact generated tool
  count from 254 to 260; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **273 pages · 260 tools
  · 153 implementations · 0 legacy · 13 recipes**; coverage moved to
  **259 live · 304 uncovered**. `pnpm run catalog:check` printed the same,
  `pnpm test:catalog` passed 37 cases, and the coverage ledger balances at
  `563 = 259 + 304` and `273 = 260 tools + 13 recipes`.
- **Catalog compaction:** the generated index now stores `keywords` as one
  pipe-separated string, omits `io` when the ports follow from `kind`, `accepts`
  and the default text output, and encodes the remaining ports as short
  `n`/`t:`/`f:`/`u>` strings. `@liteutils/tools-catalog` restores arrays and
  ports at import time. The change keeps the eager catalog inside its existing
  45 KiB budget while adding the six pages. No recipe or route metadata changed.
- **Budgets:** the e2e build reports eager **44.6 KiB gzip (budget 45 KiB)**,
  largest tool page **58.2 KB (budget 60 KB)**, entry **18.7 KB gzip (budget 20)**, home **63.2 KB (budget 120)**, and **953 JS chunks / 590 HTML pages**
  audited.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/date-tools
  # 1 file, 33 tests passed

  pnpm e2e e2e/compute.spec.ts -g "countdown"
  # 1 passed; eager 44.6 KiB, largest tool 58.2 KB, static audit passed

  pnpm build
  # eager 44.6 KiB gzip, largest tool 58.2 KB, static audit passed

  pnpm catalog:check
  # pages 273 · implementations 153 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 259 live · 304 uncovered
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  pnpm check
  # 20/20 tasks passed; toolkit 85, recipes 3, flow 35, machines 22,
  # tools 1,332, web 187, catalog 37 = 1,701 passed.
  ```

- **Deferred:** the remaining Batch 2 groups, the recipe and the Batch 2
  sign-off. The working tree was clean before this group and is committed after
  it.

## Phase 8.2 Batch 2: Git tools (fourth group)

- **Date:** 2026-12-07. **Starting point:** clean HEAD `12cb43f`
  (`feat(tools): add date tool presets for Phase 8.2`), catalog at
  **273 pages · 260 tools · 153 implementations · 0 legacy · 13 recipes** and
  coverage at **259 live · 304 uncovered**. This commit adds one compute
  implementation and the six inventory Git presets. No later group, recipe or
  Batch 2 sign-off is included.
- **Implementation:** `packages/tools/src/git-tools` is one `compute` with
  `layout: "form"`, `output: "text"` and no uploaded input. `commit.ts` builds
  Conventional Commits, `branch.ts` normalises branch refs, `github.ts` parses
  URLs, `gitignore.ts` owns the template library, and `semver.ts` implements
  strict Semantic Versioning 2.0.0. Every mode is local and deterministic: no
  network request, clock read, timer or new dependency. A locked `mode` chooses
  the preset; the two SemVer pages share `mode: "semver"` and lock
  `semverView` to `calculate` or `parse`.
- **Presets:** the exact six inventory slugs, names and locked fields:

  | Slug                  | Name                        | Locked fields                               |
  | --------------------- | --------------------------- | ------------------------------------------- |
  | `conventional-commit` | Conventional Commit Builder | `mode: "commit"`                            |
  | `git-branch-name`     | Git Branch Name Generator   | `mode: "branch"`                            |
  | `github-url-parser`   | GitHub URL Parser           | `mode: "github"`                            |
  | `gitignore-generator` | Gitignore Generator         | `mode: "gitignore"`                         |
  | `semver-calculator`   | SemVer Calculator           | `mode: "semver"`, `semverView: "calculate"` |
  | `semver-parser`       | SemVer Parser               | `mode: "semver"`, `semverView: "parse"`     |

  Every preset keeps the inventory `developer` category and explicitly declares
  `alsoIn: []`; no seventh page was invented. The six inventory rows were `new`
  and are now live at exactly these slugs, so this group adds no implementation,
  category or kind drift. The pre-existing catalog drift reported by
  `catalog:coverage` (39 implementation, 26 category, 5 kind and one extra
  catalog tool) is unchanged and outside this group.

- **Conventional Commit:** the eleven standard types are `feat`, `fix`, `docs`,
  `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore` and `revert`.
  Scope is optional and limited to letters, digits, dots, underscores, slashes
  and hyphens, starting with a letter or digit, with a bare `*` also accepted.
  The summary collapses whitespace onto one line; `!` marks a breaking change;
  the body is CRLF-normalised, trailing-space trimmed and separated from the
  header by one blank line. Empty summaries and invalid scopes return a notice.
- **Branch names:** type prefixes are `feature`, `fix`, `bugfix`, `hotfix`,
  `chore`, `docs`, `refactor`, `release` and `experiment`, plus `none` for a
  bare name. The description is accent-folded to ASCII, lowercased and reduced
  to kebab-case (`&` becomes `and`, apostrophes are removed). The ticket is
  upper-cased and keeps its `PK-412` shape; a leading `#` is removed and spaces
  or underscores become hyphens. The result is checked against Git's ref rules
  — the 255-byte limit, forbidden control/`~^:?*[\` characters, no leading or
  trailing slash or dot, no `..`, `@{`, `//` or `.lock` component — before a
  `git switch -c` command is produced.
- **GitHub URLs:** the parser reads repository, `/blob/` file, `/tree/`
  directory, `/raw/`, issue, pull request (`/pull/` and `/pulls/`), commit,
  release tag, compare, wiki, actions, page/generic and gist URLs, plus
  `git@github.com:owner/repo.git` and `ssh://git@github.com/...` clones. It
  derives repository, HTTPS/SSH clone, raw file, pull-request patch and archive
  links locally. Percent-encoded path segments are decoded. A branch containing
  a slash is necessarily split at the first segment because offline parsing
  cannot resolve the longest matching ref; the page explains this limitation.
  Non-GitHub hosts and malformed owner, repository, number, ref or path inputs
  are rejected rather than guessed.
- **Gitignore:** twenty canonical templates cover Node.js, Next.js, React,
  Python, Go, Rust, Java/Gradle/Maven, .NET, Ruby/Rails, PHP/Composer,
  Swift/Xcode, Android, Terraform, Docker, macOS, Windows, Linux, VS Code,
  JetBrains and Vim/Emacs. Names and common aliases are matched
  case-insensitively; duplicates collapse and sections follow the library order,
  not typing order. Custom rules are appended once under a `Custom rules`
  comment. The file always ends with one newline, and the result reports
  template/rule/byte counts under a `.gitignore` download name.
- **SemVer:** parsing is strict Semantic Versioning 2.0.0 with one optional
  leading `v`/`V` stripped. Core numbers and numeric prerelease identifiers
  reject leading zeros; build identifiers may keep them. Numeric identifiers
  use `BigInt`, so versions beyond 2^53 compare and increment exactly.
  Precedence ignores build metadata and follows the specification's
  `alpha < alpha.1 < alpha.beta < beta < beta.2 < beta.11 < rc.1 < release`
  chain. The calculator compares the entered version with a second version and
  lists `major`, `minor`, `patch`, `premajor`, `preminor`, `prepatch`,
  `prerelease` and `release` next versions with npm-compatible prerelease
  behaviour. The parser page exposes the parts and a JSON receipt.
- **Tests:** `git-tools.test.ts` has **25** cases. They cover the exact six
  slugs/names/categories/empty `alsoIn`, every lock and visible field, all six
  default answers, commit header/body/breaking/scope errors, branch accent
  folding, tickets, no-prefix mode, invalid descriptions, punctuation-only
  tickets and the byte limit, repository/file/tree/raw/issue/pull/commit/
  release/compare/gist/SSH URL forms, percent decoding, malformed GitHub URLs,
  stable gitignore sections and aliases, custom-only and invalid selections,
  strict SemVer parsing and error messages, build metadata and huge-number
  precedence, the full precedence chain, every increment and both SemVer views.
- **E2E:** `e2e/compute.spec.ts` adds one representative run:
  `/tools/semver-calculator` prerenders the comparison in static HTML, mounts
  without a skeleton, shows the next versions, then accepts `2.0.0` against
  `1.9.9`, reports `2.0.0 > 1.9.9` and `3.0.0`, and never activates a pipeline.
  `e2e/pages.spec.ts` covers all **279** generated pages, including the six new
  Git pages. `apps/web/src/Catalog.test.ts` moved its exact generated tool count
  from 260 to 266; no other assertion changed.
- **Catalog progression:** `pnpm run catalog` printed **279 pages · 266 tools
  · 154 implementations · 0 legacy · 13 recipes**; coverage moved to
  **265 live · 298 uncovered**. `pnpm run catalog:check` printed the same,
  `pnpm test:catalog` passed 37 cases, and the coverage ledger balances at
  `563 = 265 + 298` and `279 = 266 tools + 13 recipes`.
- **Catalog compaction:** the generated index now also joins non-empty
  `alsoIn` arrays into one comma-separated string, and omits `accepts` when the
  encoded `io` input reproduces the same tokens in the same order.
  `@liteutils/tools-catalog` reconstructs both fields at import time. A text
  input port with no file acceptors is no longer treated as derivable, so its
  `io` string stays explicit rather than turning into an empty input. The
  change keeps the eager catalog inside its existing 45 KiB budget while adding
  the six pages. No recipe or route metadata changed.
- **Budgets:** the production build reports eager **45.0 KiB gzip (budget
  45 KiB; 46,054 B)**, largest tool page **58.2 KB (budget 60 KB)**, largest
  chunk **175.2 KB gzip**, entry **18.5 KB gzip (budget 20 KB)**, home
  **63.2 KB (budget 120 KB)**, **297** nested routes finalized, and **957 JS
  chunks / 600 HTML pages** audited.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/git-tools
  # 1 file, 25 tests passed

  pnpm e2e e2e/compute.spec.ts -g "SemVer Calculator"
  # 1 passed; static comparison, field edits, no pipeline activation
  pnpm e2e e2e/pages.spec.ts
  # 279 passed

  pnpm build
  # eager 45.0 KiB gzip, largest tool 58.2 KB, static audit passed

  pnpm catalog:check
  # pages 279 · implementations 154 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 265 live · 298 uncovered
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  pnpm check
  # 20/20 tasks passed; toolkit 85, recipes 3, flow 35, machines 22,
  # tools 1,357, web 187, catalog 37 = 1,726 passed.
  ```

- **Deferred:** the remaining Batch 2 groups, the recipe and the Batch 2
  sign-off. The working tree was clean before this group and is committed after
  it.

## Phase 8.2 Batch 2: HTTP client presets (fifth group)

- **Date:** 2026-12-08. **Starting point:** clean HEAD `a804592`
  (`perf(catalog): compact eager index and legacy rows`), catalog at
  **279 pages · 266 tools · 154 implementations · 0 legacy · 13 recipes** and
  coverage at **265 live · 298 uncovered**. This commit adds one compute
  implementation and the six inventory HTTP presets. No later group, recipe or
  Batch 2 sign-off is included.
- **Catalog prerequisite:** adding the six pages to the previous representation
  measured **45.5 KiB** and failed the 45 KiB eager-catalog gate. Commit
  `a804592` is a separate `perf(catalog)` change made before this feature: it
  replaces the eager index objects with positional rows decoded by
  `@liteutils/tools-catalog`, compacts the frozen legacy compatibility slice to
  positional rows, and builds search haystacks on demand instead of keeping a
  second eager copy of every name and description. The generated set is still
  written only by `pnpm run catalog`; no generated file is hand-edited. The
  build fell to **42.5 KiB gzip** before the HTTP pages, leaving room for this
  group and the next one. The change also updates the e2e fixture reader so
  catalog, shell, file-tool, offline, legacy and generated-page specs decode
  the same rows as the browser.
- **Implementation:** `packages/tools/src/http-client` is one `compute` with
  `layout: "form"`, `output: "text"` and no uploaded input. `request.ts` owns
  URL/method/header/auth validation, the four code renderers, raw HTTP output
  and a cURL tokenizer. Every path is local, deterministic and synchronous: no
  `fetch`, socket, timer, clock read, shell execution or new dependency. The
  `mode` field selects `build` or `import`; `target` selects `curl`, `fetch`,
  `axios`, `httpie` or `raw`.
- **Presets:** the exact six inventory slugs, names and locked fields:

  | Slug               | Name                     | Locked fields / defaults            |
  | ------------------ | ------------------------ | ----------------------------------- |
  | `axios-generator`  | Axios Code Generator     | `mode: "build"`, `target: "axios"`  |
  | `curl-converter`   | cURL Converter           | `mode: "import"`, default `raw`     |
  | `curl-generator`   | cURL Generator           | `mode: "build"`, `target: "curl"`   |
  | `fetch-generator`  | fetch() Code Generator   | `mode: "build"`, `target: "fetch"`  |
  | `http-client`      | HTTP Client              | default `target: "raw"`             |
  | `httpie-generator` | HTTPie Command Generator | `mode: "build"`, `target: "httpie"` |

  Every preset keeps the inventory `developer` category and explicitly declares
  `alsoIn: []`; no seventh page was invented. The six rows were `new` and are
  now live at exactly these slugs, so the group adds no category or kind drift.

- **Request builder:** only complete `http`/`https` URLs are accepted; URL
  credentials are rejected in favour of the auth fields. Header names use the
  HTTP token grammar, values reject control characters and named duplicates
  are refused rather than silently merged. Basic auth becomes a UTF-8 Base64
  `Authorization` value; Bearer tokens reject whitespace and controls. A manual
  `Authorization` header cannot coexist with an auth mode. The body is kept
  literal, never parsed or evaluated.
- **Output safety:** cURL and HTTPie build shell commands with POSIX single
  quoting, turning every embedded `'` into `'\''`. cURL uses `--data-raw` so a
  leading `@` is never read as a file. fetch and Axios use JavaScript string
  escaping and keep the body as the exact typed string. Raw HTTP derives the
  request target and `Host` from the URL, honours one supplied `Host`, and puts
  auth last. Output is text only: nothing is sent.
- **cURL importer:** a custom tokenizer handles single quotes, double quotes,
  empty arguments, backslashes and LF/CRLF continuations. It never invokes a
  shell and does not expand `$NAME`, backticks or `$(...)`. Supported options
  include `-X/--request`, `-H/--header`, `-d/--data`, `--data-raw`,
  `--data-binary`, `--json`, `-u/--user`, `--oauth2-bearer`, `-A/--user-agent`,
  `-e/--referer`, `-b/--cookie`, `-I/--head` and `--url`, including attached
  short values and combined short flags. File-backed, form, proxy, certificate,
  DNS, `--next` and `--config` inputs return a notice instead of being guessed;
  unknown options are rejected with the expanded-value guidance.
- **Tests:** `http-client.test.ts` has **22** cases. They cover the exact six
  slugs/names/categories/empty `alsoIn`, every lock/default and visible field,
  all six default answers, safe cURL quoting and leading `@`, Basic and Bearer
  output across targets, fetch/Axios/HTTPie/raw output, a supplied `Host`,
  default and extended cURL imports, `--json`/repeated `-d`/combined flags/HEAD,
  literal variables, tokenizer edge cases, unsupported/malformed/incomplete
  cURL notices, duplicate headers and auth conflicts, bad URLs/credentials, and
  a guarded check that no code path calls `fetch`.
- **E2E:** `e2e/compute.spec.ts` adds one representative run:
  `/tools/curl-generator` prerenders a `curl -X POST` command with
  `--data-raw`, mounts without a skeleton, then accepts a new URL and a body
  containing single quotes and `$HOME`, showing the safely quoted result and
  never activating a pipeline. The decoded fixture reader keeps
  `e2e/pages.spec.ts` covering all **285** generated pages.
- **Catalog progression:** `pnpm run catalog` printed **285 pages · 272 tools
  · 155 implementations · 0 legacy · 13 recipes**; coverage moved to
  **271 live · 292 uncovered**. `pnpm run catalog:check` printed the same,
  `pnpm test:catalog` passed 37 cases, and the coverage ledger balances at
  `563 = 271 + 292` and `285 = 272 tools + 13 recipes`.
- **Budgets:** the production build reports eager **43.0 KiB gzip (budget
  45 KiB)**, largest tool page **58.2 KB (budget 60 KB)**, largest chunk
  **175.2 KB gzip**, entry **18.6 KB gzip (budget 20 KB)**, home
  **63.4 KB (budget 120 KB)**, and **962 JS chunks / 612 HTML pages** audited.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/http-client
  # 1 file, 22 tests passed

  pnpm e2e e2e/compute.spec.ts -g "cURL Generator"
  # 1 passed; static output, safe quoting, no pipeline activation
  pnpm e2e e2e/pages.spec.ts
  # 285 passed

  pnpm build
  # eager 43.0 KiB gzip, largest tool 58.2 KB, static audit passed

  pnpm catalog:check
  # pages 285 · implementations 155 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 271 live · 292 uncovered
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  pnpm check
  # 20/20 tasks passed
  ```

- **Deferred:** the remaining Batch 2 groups, the recipe and the Batch 2
  sign-off. The working tree was clean before this group and is committed after
  it.

## Phase 8.2 Batch 2: PDF layout presets (sixth group)

- **Date:** 2026-12-08. **Starting point:** clean HTTP-client group commit
  `32a8d84`, catalog at **285 pages · 272 tools · 155 implementations · 0
  legacy · 13 recipes** and coverage at **271 live · 292 uncovered**. This
  commit adds one worker job and the six inventory PDF layout presets. No
  recipe, later group or Batch 2 sign-off is included.
- **Implementation:** `packages/tools/src/pdf-layout` is one `job` with
  `runsIn: "worker"`, `sample: "pdf"` and `primaryAction: "Arrange"`.
  `layout.ts` holds the pure geometry: millimetre conversion, paper sizes,
  saddle-stitch sheet order, N-up grids and boxes, rotation-aware placement and
  visual page sizes. `index.ts` switches on the locked `mode`, loads PDFs
  through the shared pdf-lib helpers and returns one PDF. No network request,
  canvas, DOM or new dependency is involved.
- **Presets:** the exact six inventory slugs, names and locks:

  | Slug             | Name                       | Locked mode |
  | ---------------- | -------------------------- | ----------- |
  | `pdf-booklet`    | PDF Booklet Maker          | `booklet`   |
  | `pdf-crop`       | Crop PDF                   | `crop`      |
  | `pdf-interleave` | Merge Front & Back Scans   | `alternate` |
  | `pdf-margins`    | Add Margins to PDF         | `margins`   |
  | `pdf-n-up`       | N-up PDF (Pages per Sheet) | `nup`       |
  | `pdf-resize`     | Resize PDF Pages           | `resize`    |

  Every preset keeps the inventory `pdf` category and explicitly declares
  `alsoIn: []`. The shared job accepts PDFs with `multiple: true`, `min: 1`,
  `max: 2`; only `alternate` consumes two files, and every one-file mode
  returns a notice if more than one PDF is staged. `pdf-crop` is intentionally
  reclassified from the inventory's workspace to a numeric-box worker job, so
  the coverage kind drift moves from 5 to 6; the other five rows keep their
  proposed kind.

- **Booklet:** saddle-stitch imposition uses the standard four-page fold and
  pads to a multiple of four with blank slots. Each sheet side is landscape
  paper with two cells, a sheet margin and an optional gutter. The order for
  eight pages is `8, 1 | 2, 7 | 6, 3 | 4, 5`; the last fold is blank-padded
  when needed. The result explains the short-edge duplex flip.
- **Crop:** four numeric fields trim top, right, bottom and left in
  millimetres from each page's current crop box. Both the media and crop boxes
  are reduced to the same rectangle, so viewers that ignore the crop box still
  show the trimmed page. A crop that removes the whole page returns a notice.
- **Interleave:** exactly two PDFs are paired front, back, front, back. The
  second scan is reversed by default because a flipped stack usually scans its
  backs backwards; `Keep` preserves the scanner order. If one scan is longer,
  the remaining pages are appended instead of dropped. Pages are copied with
  `copyPages`, so sizes, rotation and page content are preserved.
- **Margins:** each page box grows by the chosen millimetre margin on every
  side. The original page is fitted into the enlarged box without shrinking,
  and the existing crop box is used as the visible source.
- **N-up:** 2, 4, 6 or 9 pages are placed left to right, then top to bottom.
  Auto uses a landscape sheet for 2-up and portrait for the larger grids;
  landscape swaps a 2x3 grid to 3x2. Every source page is scaled to fit its
  cell with proportions kept, and the final sheet may have blank cells.
- **Resize:** every page becomes one page of A4, US Letter or US Legal in
  portrait or landscape. `Fit inside` preserves proportions and may leave
  white bars; `Stretch` fills the sheet. Source crop boxes and page rotation
  are respected by the placement math.
- **Tests:** `pdf-layout.test.ts` has **13** cases. They cover the exact six
  slugs/names/categories/empty `alsoIn` and locks, the shared accepts contract,
  booklet padding and order, N-up grids/boxes, contain/stretch/rotation
  placement, landscape sheet size, blank-fold counts, crop dimensions and
  all-page rejection, margins, 2-up and 4-up sheet dimensions, resize paper
  and fit, interleave order with and without reversing, oversize scans and
  non-PDF notices.
- **E2E:** `e2e/jobs.spec.ts` adds two representative runs. `/tools/pdf-booklet`
  stages the sample, imposes a one-sheet booklet, reports the blank fold, runs
  in a pooled worker and downloads a `%PDF-` file. `/tools/pdf-interleave`
  stages the sample plus a second scan, pairs them, and downloads a `%PDF-`
  file. `e2e/pages.spec.ts` covers all **291** generated pages.
- **Catalog progression:** `pnpm run catalog` printed **291 pages · 278 tools
  · 156 implementations · 0 legacy · 13 recipes**. Coverage moved to
  **277 live · 286 uncovered**, with status
  `preset 273 · compatibility 4 · host 45 · new 241 · missing 0`, impls
  `shared 116 · catalog-only 40 · inventory-only 147`, and kind drift **6**.
  The ledger balances at `563 = 277 + 286` and `291 = 278 tools + 13 recipes`.
- **Budgets:** the production build reports eager **43.6 KiB gzip (budget
  45 KiB)**, largest tool page **58.2 KB (budget 60 KB)**, largest chunk
  **175.2 KB gzip**, entry **18.5 KB gzip (budget 20 KB)**, home
  **63.4 KB (budget 120 KB)**, and **967 JS chunks / 624 HTML pages** audited.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/pdf-layout
  # 1 file, 13 tests passed

  pnpm e2e e2e/jobs.spec.ts -g "pdf booklet|pdf interleave"
  # 2 passed; sample PDFs imposed, pooled worker, PDF downloads
  pnpm e2e e2e/pages.spec.ts
  # 291 passed

  pnpm build
  # eager 43.6 KiB gzip, largest tool 58.2 KB, static audit passed

  pnpm catalog:check
  # pages 291 · implementations 156 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 277 live · 286 uncovered
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  pnpm check
  # 20/20 tasks passed
  ```

- **Deferred:** the remaining Batch 2 groups, the recipe and the Batch 2
  sign-off. The working tree was clean before this group and is committed after
  it.

## Phase 8.2 Batch 2: Tone generator (seventh group)

- **Date:** 2026-12-08. **Starting point:** clean HTTP-client and PDF-layout
  history at HEAD `a4a37f8`, catalog at **291 pages · 278 tools · 156
  implementations · 0 legacy · 13 recipes** and coverage at **277 live · 286
  uncovered**. This commit adds one worker job and the six inventory audio
  generator presets. No URL tools, recipe, later group or Batch 2 sign-off is
  included.
- **Implementation:** `packages/tools/src/tone-generator` is one `job` with
  `runsIn: "worker"`, no file input (`min: 0`, `max: 0`), no network, DOM or
  runtime dependency, and one `audio` WAV output. `synth.ts` is pure PCM
  synthesis; `index.ts` wraps it with `_shared/audio.ts` `audioFile()` and
  `_shared/media.ts` `catchMediaInput()`. Every sample is generated locally
  from the fields, then written as 16-bit PCM.
- **Reclassification:** the inventory proposed `metronome`, `noise-generator`
  and `tone-generator` as `compute`. Their accepted implementation produces a
  binary WAV that already needs the pooled worker, so all six rows ship as one
  **job** host. This is the expected kind drift for the three rows (drift kind
  moves from 6 to 9); the shared `accepts` is deliberately empty and zero-file,
  and the pages expose the generator controls instead of a drop target.
- **Presets:** the exact six inventory slugs, names and locked mode:

  | Slug             | Name                       | Locked mode |
  | ---------------- | -------------------------- | ----------- |
  | `binaural-beats` | Binaural Beats             | `binaural`  |
  | `dtmf-generator` | DTMF Tone Generator        | `dtmf`      |
  | `frequency-sweep`| Frequency Sweep            | `sweep`     |
  | `metronome`      | Metronome                  | `metronome` |
  | `noise-generator`| White / Pink / Brown Noise | `noise`     |
  | `tone-generator` | Tone Generator             | `tone`      |

  Every preset keeps the inventory category (`media` for the first three,
  `utilities` for the last three) and declares `alsoIn: []`. The inventory's
  self-referential `utilities` extra category is not repeated, matching the
  catalog's rule that `alsoIn` cannot repeat the primary category. No seventh
  page was invented.

- **Synthesis:** tone and sweep use analytic phase; binaural writes a carrier
  to the left channel and carrier + difference to the right; DTMF mixes the
  standard 697/770/852/941 Hz rows with 1209/1336/1477/1633 Hz columns, with
  100 ms tones and 50 ms gaps in the tests; metronome clicks land on exact beat
  frames with a louder first beat and 1.5× pitch. Noise uses Mulberry32 seeded
  per channel: white is flat, pink is a three-pole Kellet filter and brown is a
  leaky integrated white signal. The same seed reproduces the same stereo WAV,
  and the channels use different streams.
- **Caps:** duration is 0.05–120 seconds, sample rate is 8,000–48,000 Hz, the
  per-channel frame cap is **5,760,000** (120 s at 48 kHz), DTMF is limited to
  **64 keys**, and invalid keys return a notice naming the character. A
  metronome whose bars × beats × 60 / BPM exceeds the cap returns a notice
  instead of a partial WAV. Continuous tones get a 5 ms fade at both ends.
- **Tests:** `tone-generator.test.ts` has **19** cases. They cover the exact
  job contract and six presets, every lock/default/category/empty `alsoIn`,
  field visibility, all six generated WAVs, exact mono/stereo channel counts,
  16-bit headers, 440 Hz mono length and frequency, waveform bounds, binaural
  200/210 Hz channels, all sixteen DTMF pairs, exact DTMF tone/gap/sequence
  frames, linear and exponential sweep frequencies, metronome length and
  accents, deterministic white/pink/brown noise, independent channels, and the
  duration/sample-rate/frame/DTMF caps.
- **E2E:** `e2e/jobs.spec.ts` adds one representative run. `/tools/tone-generator`
  runs with no staged file, reports `Generated a 440 Hz sine tone`, starts the
  pooled worker, downloads `tone-440hz.wav`, and asserts RIFF/WAVE, mono,
  44,100 Hz and a two-second data chunk.
- **Catalog progression:** `pnpm run catalog` printed **297 pages · 284 tools
  · 157 implementations · 0 legacy · 13 recipes**. Coverage moved to **283 live
  · 280 uncovered**, with status `preset 279 · compatibility 4 · host 45 · new
  235 · missing 0`, impls `shared 117 · catalog-only 40 · inventory-only 146`,
  and kind drift **9**. The ledger balances at `563 = 283 + 280` and
  `297 = 284 tools + 13 recipes`.
- **Budgets:** the production build reports eager **44.3 KiB gzip (budget
  45 KiB)**, largest tool page **58.8 KB (budget 60 KB)**, largest chunk
  **175.2 KB gzip**, entry **18.4 KB gzip (budget 20 KB)**, home
  **63.3 KB (budget 120 KB)**, and **971 JS chunks / 636 HTML pages** audited.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/tone-generator
  # 1 file, 19 tests passed

  pnpm e2e e2e/jobs.spec.ts -g "tone generator"
  # 1 passed; zero-file worker run, RIFF/WAVE download, exact header

  pnpm catalog:check
  # pages 297 · implementations 157 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 283 live · 280 uncovered
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  TURBO_FORCE=true pnpm build
  # eager 44.3 KiB gzip, largest tool 58.8 KB, static audit passed

  pnpm check
  # 20/20 tasks passed
  ```

- **Deferred:** the URL tools group, the recipe, `password-generator`,
  `unit-converter` and the Batch 2 sign-off. The working tree was clean before
  this group and is committed after it.

## Phase 8.2 Batch 2: URL tools (eighth group)

- **Date:** 2026-12-08. **Starting point:** the tone-generator commit
  `d314114`, with catalog at **297 pages · 284 tools · 157 implementations · 0
  legacy · 13 recipes** and coverage at **283 live · 280 uncovered**. While this
  group was in progress, another session added `9d2cb29` (`fix(web): remove
  dotted borders from Desk history`); the commit is applied on top of that HEAD
  and those UI changes are preserved. No recipe, password generator, unit
  converter or Batch 2 sign-off is included.
- **Implementation:** `packages/tools/src/url-tools` is one `compute` with
  `layout: "form"`, `output: "text"` and `accepts: ["text", "markdown"]`. It is
  pure URL string parsing and building: no `fetch`, request, DNS lookup,
  redirect, timer, clock read or new dependency. The old URL-encoder query
  helpers were extracted compatibly into `_shared/urlQuery.ts`; `url-encoder`
  still imports `decodePercent`, `queryStringOf` and `queryPairs`, and its eight
  tests pass unchanged.
- **Presets:** the exact six inventory slugs, names and locked fields:

  | Slug                   | Name                | Locked fields                              |
  | ---------------------- | ------------------- | ------------------------------------------ |
  | `query-string-builder` | Query String Builder| `mode: "query"`                            |
  | `query-string-parser`  | Query String Parser | `mode: "parse"`, `parseView: "query"`      |
  | `url-cleaner`          | URL Cleaner         | `mode: "clean"`, `cleanView: "tracking"`   |
  | `url-parser`           | URL Parser          | `mode: "parse"`, `parseView: "url"`        |
  | `utm-builder`          | UTM Link Builder    | `mode: "utm"`                              |
  | `utm-cleaner`          | UTM Cleaner         | `mode: "clean"`, `cleanView: "utm"`        |

  Every preset keeps the inventory `developer` category. `url-cleaner` adds
  `security` and `social`, and `utm-builder` adds `business` and `social`,
  exactly as the inventory says; the other four declare `alsoIn: []`.

- **Query builder:** one key=value per line, duplicate keys kept in order,
  replace or append, optional sorting by decoded key, optional form-style
  spaces as `+`, percent-encoding of keys and values, and fragment preservation.
  Append keeps the existing raw query parts before the new lines; replace drops
  them. A query-only base may be empty and produces a leading `?`.
- **Query parser:** accepts a full URL or a bare query string, decodes percent
  escapes and optional `+` spaces, keeps every repeated key as its own row, and
  reports malformed escapes with a warning while leaving them literal.
  Fragments stop the query. A URL without a query returns a “No query string
  found.” notice; an empty `?` returns “No parameters found.”.
- **URL parser:** uses the browser's URL parser for scheme, credentials, host,
  port, path, query and fragment, and shows the decoded query table. Relative
  URLs return a specific notice instead of guessing a base; malformed absolute
  URLs return a parse notice. No address is contacted.
- **Cleaners:** URL Cleaner removes every `utm_*` field plus the common click
  identifiers gclid, gclsrc, dclid, fbclid, msclkid, twclid, ttclid, igshid,
  yclid, mc_cid, mc_eid, _ga and _gl. UTM Cleaner removes only `utm_*`. Both
  preserve kept parameters, repeats, their original encoding and the fragment,
  with optional empty-parameter removal, fragment removal and sorting. Kept
  values are not re-encoded.
- **UTM builder:** source, medium and campaign are required; term and content
  are optional. Existing `utm_*` tags are removed and replaced in the standard
  order, while all other parameters, repeated keys and the fragment remain.
  Values are percent-encoded, including Unicode and ampersands.
- **Tests:** `url-tools.test.ts` has **24** cases. They cover the exact six
  slugs/names/categories/cross-listings/locks, every default preset, field
  visibility, query building with Unicode and fragments, append, sorting,
  plus-mode spaces, query-only input, line parsing, repeated and Unicode
  parameters, literal plus, malformed escapes, no-query and empty-query
  notices, URL parsing with port/path/credentials, relative and invalid URL
  notices, tracking and empty removal, fragment removal, sorting, nothing-to-
  remove, UTM replacement, required campaign fields, UTM-only cleaning,
  repeated parameters and the pure helpers.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/url-parser` as a prerendered
  default-answer case and `/tools/query-string-builder` as a field-change case.
  `e2e/pages.spec.ts` now covers all **303** generated pages.
- **Catalog progression:** `pnpm run catalog` printed **303 pages · 290 tools
  · 158 implementations · 0 legacy · 13 recipes**. Coverage moved to **289 live
  · 274 uncovered**, with status `preset 285 · compatibility 4 · host 45 · new
  229 · missing 0`, impls `shared 118 · catalog-only 40 · inventory-only 145`,
  and kind drift **9**. The ledger balances at `563 = 289 + 274` and
  `303 = 290 tools + 13 recipes`.
- **Budgets:** the production build reports eager **44.8 KiB gzip (budget
  45 KiB)**, largest tool page **58.8 KB (budget 60 KB)**, largest chunk
  **175.2 KB gzip**, entry **18.4 KB gzip (budget 20 KB)**, home
  **63.3 KB (budget 120 KB)**, and **978 JS chunks / 648 HTML pages** audited.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/url-tools
  # 1 file, 24 tests passed
  pnpm --filter @liteutils/tools exec vitest run src/url-encoder
  # 1 file, 8 tests passed (shared helper extraction is compatible)

  pnpm e2e e2e/compute.spec.ts -g "URL Parser|Query String Builder"
  # 2 passed; prerendered parser default and builder field update
  pnpm e2e e2e/pages.spec.ts
  # 303 passed

  pnpm catalog:check
  # pages 303 · implementations 158 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 289 live · 274 uncovered
  pnpm test:catalog
  # 2 files, 37 passed
  pnpm --filter @liteutils/web exec vitest run src/Catalog.test.ts
  # 1 file, 14 passed

  TURBO_FORCE=true pnpm build
  # eager 44.8 KiB gzip, largest tool 58.8 KB, static audit passed

  pnpm check
  # 20/20 tasks passed
  ```

- **Deferred:** the recipe, `password-generator`, `unit-converter` and the
  Batch 2 sign-off. The tone-generator and URL-tools commits are the only
  feature commits in this slice; the working tree carries no other-session
  edits.

## Phase 8.2/8.3: catalog scaling (ninth group)

- **Date:** 2026-12-08. **Starting point:** `da0e908`, catalog at **303 pages ·
  290 tools · 158 implementations · 0 legacy · 13 recipes**, coverage at **289
  live · 274 uncovered**, eager catalog **44.8 KiB gzip**. No feature preset,
  recipe or sign-off is included.
- **Measured per-page cost.** The old eager chunk carried three growing tables:
  the positional index (24,429 B / 23.9 KiB gzip at 303 rows), the frozen
  `legacy-compat` FAQ slice (7.4 KiB, fixed for 144 pages) and the generated
  registry/mapDeps table (about 7.6 KiB), plus the decoder code. The index row
  grew at about 81 bytes gzip per page, so 564 tool pages plus recipes would
  have projected to about 46.6 KB for the index alone and roughly **62 KiB**
  of generated data before decoder code. Row compaction could no longer
  recover the 45 KiB budget.
- **Structural change.** The eager index keeps only what the shell renders on
  every route: slug, name, description, category, cross-listings, icon, kind,
  implementation id, legacy slugs, featured flag and ports (`io`, accepts,
  primary action, steps). Two generated tables moved behind lazy chunks:
  `generated/search.json` holds `[slug, keywords]` and is loaded only by the
  ⌘K palette and the recipe editor's step picker; `legacy-compat.json` and the
  generated registry now load with the tool page copy (`details.ts`,
  `ToolDetails`) and with implementation loading. The registry uses its
  existing `@liteutils/tools-catalog/registry` module; `index.ts` loads it with
  a dynamic import, so the 158-entry `mapDeps` table no longer sits in the
  startup path. The eager positional row keeps the empty keyword column so
  every frozen decoder still reads the same shape.
- **Search is unchanged.** The palette still ranks on name, slug, description,
  category, cross-listings and keywords with the same tiers and synonyms. It
  now merges the lazy keyword rows into the eager descriptions before building
  the ranker, and it names the first result for Enter; the App turns that
  descriptor into the same route. The shell e2e keyboard test and the recipe
  search tests pass.
- **SSR/prerender is unchanged.** The prerenderer preloads `ToolDetails` once
  and the page still renders the exact frozen FAQ, related links and tool copy
  in the static HTML. `ToolDetails` is the only page-copy consumer of the
  frozen slice; the tool page itself stays in the entry graph.
- **Projection evidence.** The build now prints the projection from the real
  generated rows and the fixed code overhead:

  | Measure | Now (303 pages) | Final 578 pages | 700 entries |
  | --- | ---: | ---: | ---: |
  | Eager catalog chunk | 18.5 KiB | **33.7 KiB** | **40.4 KiB** |
  | Lazy search index data | 9.2 KiB | — | **21.3 KiB** |
  | Budget | 45 KiB | 45 KiB | 45 KiB |

  `scripts/audit-build.mjs` fails the build if the actual eager chunk exceeds
  45 KiB or if either projection exceeds 45 KiB, so the next batch cannot
  silently cross the line. No budget was raised or redefined.
- **Largest tool HTML.** `tools/quote-generator` is still the largest page:
  **58.8 KB / 60,163 bytes** (it was 60,205 bytes before this change). The HTML
  contains 7 `/tools/` links (itself plus 6 related) and a 6,980-byte hydration
  state; it contains no catalog index, search rows, FAQ slice or registry
  table. The page's size is its own form markup and prerendered result, and the
  related list is capped, so it does not grow with the catalog. The audit keeps
  enforcing 60 KB per tool page.
- **Catalog progression:** `pnpm run catalog` printed **303 pages · 290 tools
  · 158 implementations · 0 legacy · 13 recipes**; coverage is unchanged at
  **289 live · 274 uncovered**.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm check
  # 20/20 tasks passed; web 188 tests, catalog 37 tests

  pnpm catalog:check
  # pages 303 · implementations 158 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 289 live · 274 uncovered

  TURBO_FORCE=true pnpm build
  # eager 18.5 KiB gzip (projected 33.7 KiB at 578, 40.4 KiB at 700)
  # lazy search index 9.2 KiB gzip (projected 21.3 KiB at 700)
  # largest tool page 58.8 KB, entry 17.9 KiB, home 63.4 KB, audit passed

  pnpm e2e e2e/pages.spec.ts e2e/shell.spec.ts e2e/catalog.spec.ts \
    e2e/recipes.spec.ts e2e/stacks.spec.ts e2e/offline-phase1.spec.ts
  # 627 passed; 7 workspace contract checks fail on a pre-existing e2e fixture
  # gap: e2e/generatedIndex.ts does not derive `accepts` from `io`, so it
  # expects no dropzone on file workspaces. Left for the Batch 2 sign-off fix.
  ```

- **Deferred:** the workspace fixture fix (separate commit), the recipe,
  `password-generator`, `unit-converter` and the Batch 2 sign-off. The working
  tree was clean before this group and is committed after it.

## Phase 8.2 Batch 2: password-generator presets (tenth group)

- **Date:** 2026-12-08. **Starting point:** `5021d9d` (catalog scaling), with
  catalog at **303 pages · 290 tools · 158 implementations · 0 legacy · 13
  recipes** and coverage at **289 live · 274 uncovered**.
- **Implementation:** `packages/tools/src/password-generator` stays one
  `compute` with `layout: "hero"`, `output: "text"`, `nondeterministic: true`
  and `accepts: []`. No runtime dependency, network call or CSP change.
- **Field extension:** a new `alphabet` choice field defaults to the safe
  `alphanumeric` pool and is visible only in the new `charset` mode. Existing
  `mode` values `password` and `passphrase`, every existing field id and
  meaning, every existing default and `legacyOptions` are unchanged. The
  generic `length` field is visible for `password` and `charset`; its meaning
  is still the output length in characters.
- **Presets:** the exact five inventory slugs, names, categories and locks:

  | Slug              | Name                       | Category    | Locked alphabet |
  | ----------------- | -------------------------- | ----------- | --------------- |
  | `pin-generator`   | PIN Generator              | `security`  | `digits`        |
  | `random-base64`   | Random Base64 / Key Generator | `security` | `base64`      |
  | `random-hex`      | Random Hex Generator       | `security`  | `hex`           |
  | `random-string`   | Random String Generator    | `developer` | `alphanumeric`  |
  | `secret-generator`| Secret Key Generator       | `developer` | `base64url`     |

  Every new preset declares `alsoIn: []` (the inventory's `developer` extra
  category is the same as the primary and is not repeated), locks `mode:
  "charset"` with its alphabet, and defaults to length 6 (PIN) or 24-32
  (keys). The two existing presets are untouched.
- **Randomness:** every draw now uses a whole 32-bit value from the host's
  existing `ctx.random` (crypto-backed in the browser and worker hosts) with
  rejection sampling, so `% max` cannot introduce modulo bias. A source stuck
  in the rejection region for 128 draws falls back to a scaled draw and still
  returns an in-range index. Character-set output uses `crypto`-backed draws
  only; no `Math.random`.
- **Output:** the first block is the generated token in monospace text; the
  stats block reports the format label, length, alphabet size and entropy
  (`length × log2(pool)`), and the notice repeats that generation is local.
- **Tests:** `password-generator.test.ts` has **10** cases, including all seven
  presets' defaults, exact PIN/hex draws under a constant source, Base64 and
  URL-safe alphabets, the top-of-range source, entropy figures, the unchanged
  legacy option mapping, and the complete preset/lock/copy table.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/random-hex` as the representative
  nondeterministic preset; it mounts, shows `128.0 bits`, and activates no
  pipeline. `e2e/pages.spec.ts` covers all **308** generated pages.
- **Catalog progression:** `pnpm run catalog` printed **308 pages · 295 tools
  · 158 implementations · 0 legacy · 13 recipes**. Coverage moved to **294 live
  · 269 uncovered**, with status `preset 290 · compatibility 4 · host 40 · new
  229 · missing 0`. The ledger balances at `563 = 294 + 269` and
  `308 = 295 tools + 13 recipes`.
- **Budgets:** the production build reports eager **18.7 KiB gzip (projected
  33.6 KiB at 578 pages and 40.3 KiB at 700; budget 45)**, lazy search
  **9.3 KiB (projected 21.2 KiB at 700)**, largest tool page **58.8 KB (budget
  60)**, entry **17.9 KiB (budget 20)**, home **63.4 KB (budget 120)** and
  **985 JS chunks / 660 HTML pages** audited.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/password-generator
  # 1 file, 10 tests passed
  pnpm e2e e2e/compute.spec.ts -g "Random Hex"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 308 · implementations 158 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 294 live · 269 uncovered
  TURBO_FORCE=true pnpm build
  # eager 18.7 KiB gzip, largest tool 58.8 KB, static audit passed
  ```

- **Deferred:** the recipe, `unit-converter` and the Batch 2 sign-off.

## Phase 8.2 Batch 2: unit-converter presets (eleventh group)

- **Date:** 2026-12-08. **Starting point:** `deb7581` (password presets), with
  catalog at **308 pages · 295 tools · 158 implementations · 0 legacy · 13
  recipes** and coverage at **294 live · 269 uncovered**.
- **Implementation:** `packages/tools/src/unit-converter` remains one
  `compute` with `layout: "form"`, `output: "text"`, `accepts: []` and the same
  ten unit categories, factors, display rules and `legacyOptions`. No field,
  default or meaning changed; the existing `unit-converter` preset is
  untouched and still defaults to 1 m → ft.
- **Presets:** the exact five inventory slugs, names and locked categories,
  each with unit defaults from the same catalogue:

  | Slug               | Name             | Locked category | Defaults       |
  | ------------------ | ---------------- | --------------- | -------------- |
  | `length-converter` | Length Converter | `length`        | 1 m → ft       |
  | `weight-converter` | Weight Converter | `mass`          | 1 kg → lb      |
  | `area-converter`   | Area Converter   | `area`          | 1 m² → ft²     |
  | `volume-converter` | Volume Converter | `volume`        | 1 L → US gal   |
  | `speed-converter`  | Speed Converter  | `speed`         | 1 km/h → mph   |

  Every new preset keeps the inventory `utilities` category and declares
  `alsoIn: []`. Locking the category hides the category picker; the from and
  to lists still share one catalogue, so a mismatched pair returns the
  existing notice rather than a guess.
- **Copy:** each preset has its own description, three how-to steps, at least
  one FAQ and four or more keywords. The weight page explains that the
  implementation treats weight as mass and uses the international pound; the
  volume page names the US liquid measures; the length page separates the
  international and nautical mile.
- **Tests:** `unit-converter.test.ts` has **8** cases. `runPresetDefaults`
  now covers all six presets and asserts the five new default answers; the
  preset table checks locks, defaults, categories, empty cross-listings and
  complete copy; the existing known-value, scientific-notation, mismatch and
  legacy-option cases pass unchanged.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/speed-converter` as the
  representative prerendered preset; it shows `1 km/h = 0.621371 mph` in the
  static HTML and after mount, with no pipeline activation. `e2e/pages.spec.ts`
  covers all **313** generated pages.
- **Catalog progression:** `pnpm run catalog` printed **313 pages · 300 tools
  · 158 implementations · 0 legacy · 13 recipes**. Coverage moved to **299 live
  · 264 uncovered**, with status `preset 295 · compatibility 4 · host 35 · new
  229 · missing 0`. The ledger balances at `563 = 299 + 264` and
  `313 = 300 tools + 13 recipes`.
- **Budgets:** the production build reports eager **19.0 KiB gzip (projected
  33.5 KiB at 578 pages and 40.2 KiB at 700; budget 45)**, lazy search
  **9.5 KiB (projected 21.2 KiB at 700)**, largest tool page **58.8 KB (budget
  60)**, entry **17.9 KiB (budget 20)**, home **63.4 KB (budget 120)** and the
  static audit passed.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/unit-converter
  # 1 file, 8 tests passed
  pnpm e2e e2e/compute.spec.ts -g "Speed Converter"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 313 · implementations 158 · legacy 0 · recipes 13
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 299 live · 264 uncovered
  TURBO_FORCE=true pnpm build
  # eager 19.0 KiB gzip, largest tool 58.8 KB, static audit passed
  ```

- **Deferred:** the recipe and the Batch 2 sign-off.

## Phase 8.2/8.3: built-in recipe audio-cleanup (twelfth group)

- **Date:** 2026-12-08. **Starting point:** `45ec2b7` (unit presets), with
  catalog at **313 pages · 300 tools · 158 implementations · 0 legacy · 13
  recipes** and coverage at **299 live · 264 uncovered**.
- **Recipe:** `packages/recipes/src/audio-cleanup.ts` adds the public
  `audio-cleanup` page, named **Audio Cleanup**, category `media`, output
  naming `{name}.wav`, and three native steps in this order:

  | Step | Tool            | Values                              | Kind      |
  | ---- | --------------- | ----------------------------------- | --------- |
  | 1    | `remove-silence`| `threshold: -45`, `minSilence: 0.5` | job       |
  | 2    | `normalize-audio` | `targetPeak: -1`                  | job       |
  | 3    | `audio-trimmer` | `start: 0`, `end: 0`                | workspace |

  No step sets `allowLegacy`; each resolves to a native implementation
  (`audio-tools`, `normalize-audio`, `audio-trimmer`). The values are unlocked
  fields on the live presets and decode against the current schemas in the
  generator.
- **Chain check:** the ports fit without an adapter: `remove-silence` takes
  `video,audio` one and produces `audio` one; `normalize-audio` takes the same
  input and produces `audio` one; `audio-trimmer` accepts `audio,video` one and
  produces `audio` one through its `batch` run. The planner reports no issues
  and the recipe index output is `{ type: "files", tokens: ["audio"], arity:
  "one" }`.
- **Copy:** original description, three how-to steps, two FAQs (background
  noise is out of scope; normalization precedes the final trim) and three or
  more keywords. The generator validates the description length, keywords,
  copy, step fields, output naming and the plan.
- **Tests:** `packages/recipes/test/builtins.test.ts` moves to **14** recipes
  and checks the exact audio-cleanup steps, native implementations, output and
  copy. `apps/web/src/recipes/builtins.test.ts` normalizes the recipe through
  the live catalog, asserts the three native `(tool, impl, v)` rows, plans it
  with no issues and checks the recipe index ports/output.
- **E2E and sitemap:** `e2e/recipes.spec.ts` opens `/recipes/audio-cleanup`,
  checks the prerendered H1, canonical URL, description meta, three step names,
  FAQ and file input, and asserts the sitemap contains
  `https://liteutils.site/recipes/audio-cleanup`. `e2e/pages.spec.ts` covers all
  **314** generated pages.
- **Catalog progression:** `pnpm run catalog` printed **314 pages · 300 tools
  · 158 implementations · 0 legacy · 14 recipes**. Coverage is unchanged at
  **299 live · 264 uncovered**; the ledger balances at `563 = 299 + 264` and
  `314 = 300 tools + 14 recipes`.
- **Budgets:** the production build reports eager **19.1 KiB gzip (projected
  33.6 KiB at 578 pages and 40.3 KiB at 700; budget 45)**, lazy search
  **9.5 KiB (projected 21.2 KiB at 700)**, largest tool page **58.8 KB (budget
  60)**, entry **17.9 KiB (budget 20)**, home **63.4 KB (budget 120)** and
  **332 nested routes finalized**.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/recipes test
  # 1 file, 4 tests passed
  pnpm --filter @liteutils/web exec vitest run src/recipes/builtins.test.ts
  # 1 file, 4 tests passed
  pnpm e2e e2e/recipes.spec.ts -g "audio cleanup"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 314 · implementations 158 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 299 live · 264 uncovered
  TURBO_FORCE=true pnpm build
  # eager 19.1 KiB gzip, largest tool 58.8 KB, static audit passed
  ```

- **Deferred:** the Batch 2 sign-off.

## Phase 8.2 Batch 2: sign-off

- **Date:** 2026-12-08. **Final head:** `411c38b`. Batch 2 started at
  `da0e908` with **303 pages · 290 tools · 158 implementations · 0 legacy ·
  13 recipes** and finished at **314 pages · 300 tools · 158 implementations ·
  0 legacy · 14 recipes**. The batch added exactly ten tool pages and one
  built-in recipe.
- **Expected vs actual:** the target was **313 tool pages, none missing — 300
  tools / 158 implementations / 14 recipes (314 catalog pages)**. The actual
  catalog is **313 tool pages + 14 recipe pages = 314 pages**, with **300
  tools, 158 implementations, 0 legacy and 14 recipes**. Coverage reports
  **299 live · 264 uncovered**, `missing 0`, and neither a slug nor a recipe is
  unresolved. The ledger balances at `314 = 300 tools + 14 recipes` and
  `563 = 299 live + 264 uncovered`.
- **Uncached check:** `TURBO_FORCE=true pnpm check` rebuilt every task with
  **0 cached**: 15/15 typecheck tasks, lint and both guards passed, 20/20 test
  tasks and **1,810 tests** (toolkit 85, recipes 4, flow 35, machines 22, tools
  1,437, web 190, catalog 37).
- **Catalog:** `pnpm catalog:check` printed **pages 314 · implementations 158 ·
  legacy 0 · recipes 14**. `pnpm catalog:coverage --check` printed the balanced
  ledger and `missing 0`; status is `preset 295 · compatibility 4 · host 35 ·
  new 229 · missing 0`, implementation drift is `shared 118 · catalog-only 40 ·
  inventory-only 145`, and kind drift is 9.
- **Build and audit:** `TURBO_FORCE=true pnpm build` passed the static audit:
  **332 nested routes finalized, 984 JS chunks and 670 HTML pages audited**,
  largest chunk **175.2 KiB gzip** (`vendor-effect`), entry **17.9 KiB**,
  home **63.4 KB**, largest tool page **58.8 KB** (`quote-generator`).
- **§8.3 budgets against §7 limits:**

  | Check                           | Result                                  | Limit        | Status |
  | ------------------------------- | --------------------------------------- | ------------ | ------ |
  | Entry chunk                     | 17.9 KiB gzip                           | 20 KiB       | pass   |
  | Eager catalog chunk             | 19.1 KiB gzip                           | 45 KiB       | pass   |
  | Eager catalog, projected 578    | 33.6 KiB                                | 45 KiB       | pass   |
  | Eager catalog, projected 700    | 40.3 KiB                                | 45 KiB       | pass   |
  | Lazy search index, projected 700| 21.2 KiB                                | 45 KiB       | pass   |
  | Home `index.html`               | 63.4 KB                                 | 120 KB       | pass   |
  | Any tool `index.html`           | 58.8 KB max                             | 60 KB        | pass   |
  | Implementation chunk            | 7.26 KiB max (`pdf-structure`)          | 60 KiB       | pass   |
  | Flow engine eager               | 5.58 KiB                                | 8 KiB        | pass   |
  | Stack tray                      | 2.66 KiB lazy                           | —            | pass   |
  | Compute first block in HTML     | every deterministic compute page        | present      | pass   |
  | 20-image main-thread long tasks | under 200 ms (e2e)                      | < 200 ms     | pass   |

  The eager-catalog and search projections are printed and enforced by
  `scripts/audit-build.mjs`; no budget was raised or redefined.
- **Full e2e:** `pnpm e2e` passed **929 tests in 12.8 minutes** on a fresh
  e2e-mode build. The run had `reuseExistingServer: false` and bound :4173 with
  `--strictPort`; port 4173 was checked free before the run and the log shows
  the WebServer building `--mode e2e` and serving it. The suite includes all
  **314 page contracts**, every recipe page, the compute/jobs/workspaces/
  stacks/recipes/offline suites and the dev renderer gallery. A first full run
  hit two timing-sensitive workspace flakes (page organizer, screenshot
  studio); both passed alone and the clean rerun passed all 929.
- **UI_SPEC §6 and accessibility:** the shell suite passes the sidebar count
  and clipping checks, the 1440 px workspace top, the 390 px result visibility,
  the single "nothing uploaded" proof and the keyboard Tab/⌘K checks. A new
  representative-page test covers `/tools/pin-generator`,
  `/tools/speed-converter` and `/recipes/audio-cleanup`: one H1, a 390 px
  first block inside the viewport, one local-only proof, zero unnamed visible
  buttons and zero unlabelled focusable controls. The recipe page also keeps
  `Press Run` out of its copy. The Lighthouse baseline was not rerun because
  the Lighthouse CLI is not a repository dependency and no network is used;
  that is the same pre-existing limitation recorded in earlier phases, and the
  deterministic §6/accessibility checks above pass.
- **Sitemap and redirects:** the generated sitemap contains
  `https://liteutils.site/recipes/audio-cleanup`, both new converter pages and
  every other live page; the batch did not change any redirect. Saved links,
  recipes, stacks, the Desk and the offline shell all pass inside the 929-test
  run.
- **Other-session commits:** none arrived after `da0e908` during this batch; all
  commits below have the previous local commit as parent. The working tree was
  clean before the sign-off and is clean after it.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject |
  | --------- | --------- | ------- |
  | `5021d9d` | `da0e908` | `perf(catalog): split eager shell from lazy search and page copy` |
  | `deb7581` | `5021d9d` | `feat(tools): add password generator key presets` |
  | `45ec2b7` | `deb7581` | `feat(tools): add unit converter category presets` |
  | `ff0cddc` | `45ec2b7` | `feat(recipes): add audio cleanup built-in` |
  | `f76cf1c` | `ff0cddc` | `fix(e2e): derive accepts from ports in the index fixture` |
  | `1cadd14` | `f76cf1c` | `test(e2e): always start a fresh e2e-mode preview` |
  | `771a4eb` | `1cadd14` | `style(catalog): format the new search and password files` |
  | `dc1a8b6` | `771a4eb` | `test(e2e): check the Batch 2 sign-off pages` |
  | `411c38b` | `dc1a8b6` | `fix(e2e): skip aria-hidden number fallbacks in the label check` |

## Phase 8.2 Batch 3: screenshot-studio frames (first group)

- **Date:** 2026-12-08. **Starting point:** clean HEAD `19eb99b`
  (`docs(plan): correct the old eager catalog projection`), catalog at
  **314 pages · 300 tools · 158 implementations · 0 legacy · 14 recipes** and
  coverage at **299 live · 264 uncovered**.
- **Implementation:** `packages/tools/src/screenshot-studio` stays one
  `workspace` with a main-thread `batch` (canvas). A new `frame` choice field
  defaults to `none`, so the original preset, its defaults, `legacyOptions` and
  every saved value produce exactly the old unframed PNG. The frame adds chrome
  around the screenshot without rescaling it: browser, laptop, phone, macOS
  window and Windows window are drawn on the canvas and approximated in the
  live preview. The caption follows the frame.
- **Presets:** the exact five inventory slugs, names and locked frames:

  | Slug                   | Name                 | Category | Locked frame |
  | ---------------------- | -------------------- | -------- | ------------ |
  | `browser-mockup`       | Browser Mockup       | `images` | `browser`    |
  | `laptop-mockup`        | Laptop Mockup        | `images` | `laptop`     |
  | `macos-window-frame`   | macOS Window Frame   | `images` | `macos`      |
  | `phone-mockup`         | Phone Mockup         | `images` | `phone`      |
  | `windows-window-frame` | Windows Window Frame | `images` | `windows`    |

  Every preset declares `alsoIn: []`, a clean caption, its own background and
  a 32-48px padding. The inventory proposed these five rows as `job`; they ship
  as presets of the existing workspace host, so kind drift moves from 9 to 14.
  This is recorded as the group's reclassification.
- **Host fix:** `entry-client.ts` preloaded every workspace page through the
  frozen legacy loader, so a new preset on a native workspace failed with
  `No tool loader is registered for browser-mockup`. Native jobs already
  skipped that path; native workspaces now do too. The original
  `screenshot-studio` slug is still in the legacy compatibility slice and was
  unaffected before the fix.
- **Tests:** `screenshot-studio.test.ts` has **8** cases. They cover the exact
  six presets and locks, frame labels, unframed metrics and receipts unchanged,
  browser/laptop/phone chrome dimensions, the legacy option mapping with
  `frame: "none"`, and the missing/non-image batch rejections. The e2e adds a
  representative `/tools/browser-mockup` sample → export → download run.
- **Catalog progression:** `pnpm run catalog` printed **319 pages · 305 tools
  · 158 implementations · 0 legacy · 14 recipes**. Coverage moved to **304 live
  · 259 uncovered**, kind drift **14**, and the ledger balances at
  `563 = 304 + 259` and `319 = 305 tools + 14 recipes`.
- **Budgets:** the production build reports eager **19.3 KiB gzip (projected
  33.6 KiB at 578 pages and 40.3 KiB at 700; budget 45)**, lazy search
  **9.6 KiB**, largest tool page **58.8 KB (budget 60)**, entry **17.9 KiB**,
  home **63.4 KB** and **338** nested routes finalized.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/screenshot-studio
  # 1 file, 8 tests passed
  pnpm e2e e2e/workspace.spec.ts -g "browser mockup"
  # 1 passed; sample → export → framed PNG download
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 319 · implementations 158 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 304 live · 259 uncovered
  pnpm build
  # eager 19.3 KiB gzip, largest tool 58.8 KB, static audit passed
  ```

- **Deferred:** the remaining Batch 3 groups and the recipe. The working tree
  was clean before this group and is committed after it.

## Phase 8.2 Batch 3: csv-convert (second group)

- **Date:** 2026-12-08. **Starting point:** the screenshot-frame commit with
  catalog at **319 pages · 305 tools · 158 implementations · 0 legacy · 14
  recipes** and coverage at **304 live · 259 uncovered**. This commit adds one
  compute implementation and the five inventory CSV converter presets.
- **Implementation:** `packages/tools/src/csv-convert` is one `compute` with
  `layout: "split-text"`, `output: "csv"` and `accepts: ["csv", "text"]`.
  `csv.ts` reuses the frozen `parseDelimited` rules so quoted commas, doubled
  quotes and quoted line breaks survive. Detection counts unquoted candidates
  on the first row only; quoted fields are skipped. The writer supports
  minimal or all-field quoting and LF or CRLF endings. `Validate` reports
  parsing errors as notices, and ragged rows, blank rows, duplicate headers and
  blank header cells as a warning table. No network, timer or new dependency is
  involved.
- **Presets:** the exact five inventory slugs, names, categories and locks:

  | Slug                     | Name                    | Locked fields                              |
  | ------------------------ | ----------------------- | ------------------------------------------ |
  | `csv-delimiter-converter`| CSV Delimiter Converter | `mode: "convert"`                          |
  | `csv-formatter`          | CSV Formatter           | `mode: "convert"`                          |
  | `csv-to-tsv`             | CSV to TSV              | `mode: "convert"`, `from: "comma"`, `to: "tab"` |
  | `csv-validator`          | CSV Validator           | `mode: "validate"`                         |
  | `tsv-to-csv`             | TSV to CSV              | `mode: "convert"`, `from: "tab"`, `to: "comma"` |

  Every preset keeps the inventory `data` category and declares `alsoIn: []`;
  the inventory rows were `new`. The delimiter and line-ending choices use
  select controls so all four formats stay reachable on a narrow screen.
- **Tests:** `csv-convert.test.ts` has **8** cases. They cover the exact five
  slugs/names/categories/locks, every preset default, comma/semicolon/tab/pipe
  detection including quoted commas, quoted cell parsing, unclosed quotes and
  empty input as notices, minimal/all quoting with LF and CRLF, ragged/blank
  rows, duplicate and blank headers, quoted newlines through conversion, and
  the visible convert-only fields.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/csv-delimiter-converter`:
  prerendered CSV rows, then a switch to semicolons, with no pipeline
  activation.
- **Catalog progression:** `pnpm run catalog` printed **324 pages · 310 tools
  · 159 implementations · 0 legacy · 14 recipes**. Coverage moved to **309 live
  · 254 uncovered**, status `preset 305 · compatibility 4 · host 30 · new 224 ·
  missing 0`, and the ledger balances at `563 = 309 + 254` and
  `324 = 310 tools + 14 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/csv-convert
  # 1 file, 8 tests passed
  pnpm e2e e2e/compute.spec.ts -g "CSV Delimiter Converter"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 324 · implementations 159 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 309 live · 254 uncovered
  ```

- **Budgets:** the group adds one small compute chunk; the batch-level build
  audit is recorded after the code-format group. **Deferred:** the remaining
  Batch 3 groups and the recipe.

## Phase 8.2 Batch 3: network-tools (third group)

- **Date:** 2026-12-08. **Starting point:** the csv-convert commit with catalog
  at **324 pages · 310 tools · 159 implementations · 0 legacy · 14 recipes**
  and coverage at **309 live · 254 uncovered**. This commit adds one compute
  implementation and the five inventory network presets.
- **Implementation:** `packages/tools/src/network-tools` is one `compute` with
  `layout: "form"`, `output: "text"` and `accepts: []`. `ip.ts` is pure BigInt
  address math: IPv4 octets, IPv6 groups with `::`, an embedded IPv4 tail and
  bracket stripping, compressed/expanded formatting, prefix masks, host ranges,
  equal subnet splitting and a greedy range-to-CIDR cover. No DNS lookup,
  socket, timer or new dependency is used.
- **Caps:** subnet splits and range covers stop at **4,096** output rows and
  return an info/warn notice with the full count. Address forms for IPv6 are
  fixed-width 32-hex-digit and 128-bit strings, so output stays bounded.
- **Presets:** the exact five inventory slugs, names and locked modes:

  | Slug                | Name                    | Locked mode |
  | ------------------- | ----------------------- | ----------- |
  | `cidr-splitter`     | Subnet Splitter         | `split`     |
  | `ip-converter`      | IP Address Converter    | `convert`   |
  | `ip-range-to-cidr`  | IP Range to CIDR        | `range`     |
  | `ipv6-calculator`   | IPv6 Calculator         | `ipv6`      |
  | `subnet-calculator` | Subnet / CIDR Calculator| `subnet`    |

  Every preset keeps the inventory `developer` category and declares
  `alsoIn: []`. IPv4 subnet facts cover /31 (two addresses) and /32 (one);
  IPv6 reports exact powers of two, including 2^64 = 18,446,744,073,709,551,616
  for a /64. The IPv4 subnet page asks visitors to use the IPv6 preset rather
  than showing a meaningless broadcast column.
- **Tests:** `network-tools.test.ts` has **8** cases. They cover the exact five
  slugs/names/categories/locks, all five preset defaults, /24 subnet facts,
  /31 and /32 host counts, IPv4 decimal/hex/binary forms, IPv6 compression,
  expansion, embedded IPv4, invalid groups/zones and multiple `::`, equal
  /26 splitting with first/last hosts, the 4,096 cap, the exact seven-block
  range cover, reversed and malformed ranges, and version/prefix errors.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/ip-converter`: prerendered decimal
  and hexadecimal forms, then a local change to `10.0.0.1`, with no pipeline
  activation.
- **Catalog progression:** `pnpm run catalog` printed **329 pages · 315 tools
  · 160 implementations · 0 legacy · 14 recipes**. Coverage moved to **314 live
  · 249 uncovered**, status `preset 310 · compatibility 4 · host 30 · new 219 ·
  missing 0`, and the ledger balances at `563 = 314 + 249` and
  `329 = 315 tools + 14 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/network-tools
  # 1 file, 8 tests passed
  pnpm e2e e2e/compute.spec.ts -g "IP Address Converter"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 329 · implementations 160 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 314 live · 249 uncovered
  ```

- **Budgets:** the batch-level build audit is recorded after the code-format
  group. **Deferred:** the video, JSON, Markdown, pattern, random and
  code-format groups and the recipe.

## Phase 8.2 Batch 3: video-editor (fourth group)

- **Date:** 2026-12-08. **Starting point:** the network-tools commit with
  catalog at **329 pages · 315 tools · 160 implementations · 0 legacy · 14
  recipes** and coverage at **314 live · 249 uncovered**. This commit adds one
  main-thread job and the four inventory video edit presets.
- **Implementation:** `packages/tools/src/video-editor` is one `job` with
  `runsIn: "main"`, `sample: "video"` and one video output. `_shared/video.ts`
  gains optional `crop`, `scale`, `rotation`, `flip` and `playbackRate` fields
  on `RecordClipOptions`; with none of them set the recorder draws the same
  full frame as before. A new `resolveCropBox` clamps a numeric box to the
  source, treats a zero width or height as "to the edge", and always leaves at
  least 2 × 2 pixels. `waitForPlayback` accounts for the playback rate, and
  `RecordedClip.duration` is the output length rather than the source length.
- **Reclassification:** the inventory proposed `video-crop` as a workspace.
  Its accepted implementation is a numeric X/Y/width/height box, so it ships
  as a `job` preset of this implementation rather than a canvas workspace. Kind
  drift moves from 14 to 15; `video-compress`, `video-rotate` and `video-speed`
  keep the inventory kind.
- **Presets:** the exact four inventory slugs, names and locked modes:

  | Slug            | Name                | Locked mode | Defaults |
  | --------------- | ------------------- | ----------- | -------- |
  | `video-compress`| Compress Video      | `compress`  | 75%, medium quality |
  | `video-crop`    | Crop Video          | `crop`      | 80, 45, 160 × 90 px |
  | `video-rotate`  | Rotate / Flip Video | `rotate`    | 90° clockwise, no flip |
  | `video-speed`   | Change Video Speed  | `speed`     | 2× |

  Every preset keeps the inventory `media` category and declares `alsoIn: []`.
  Mode-specific fields are hidden elsewhere, and the frame rate is an advanced
  field shared by all four modes.
- **Existing hosts:** `video-converter`, `video-resize`, `video-trim` and
  `mute-video` were not edited; their recorder calls use the new optional
  fields not at all. Their e2e tests pass unchanged, which proves the default
  draw path still produces the same result.
- **Tests:** `video-editor.test.ts` has **4** cases. They cover the exact four
  slugs/names/categories/locks, the job accepts/produces contract, copy and
  keyword rules, mode-specific field visibility, crop clamping (negative,
  oversized, zero-size and sub-pixel boxes), and the crop/speed field bounds.
  `_shared/video.test.ts` still has its five cases, including the unchanged
  even-dimension and bitrate rules.
- **E2E:** `e2e/jobs.spec.ts` adds `/tools/video-crop`: stage the sample, run
  the numeric box, assert `output is 160 × 90 px`, and download a WebM whose
  first bytes are the EBML header. The existing video muter, converter and
  resizer tests also pass with the new recorder options.
- **Catalog progression:** `pnpm run catalog` printed **333 pages · 319 tools
  · 161 implementations · 0 legacy · 14 recipes**. Coverage moved to **318 live
  · 245 uncovered**, status `preset 314 · compatibility 4 · host 30 · new 215 ·
  missing 0`, kind drift **15**, and the ledger balances at `563 = 318 + 245`
  and `333 = 319 tools + 14 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/video-editor src/_shared/video.test.ts
  # 2 files, 9 tests passed
  pnpm e2e e2e/jobs.spec.ts -g "video editor crops|video converter|video resizer|video muter"
  # 4 passed; crop plus the unchanged hosts
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 333 · implementations 161 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 318 live · 245 uncovered
  ```

- **Budgets:** the batch-level build audit is recorded after the code-format
  group. **Deferred:** the JSON, Markdown, pattern, random and code-format
  groups and the recipe.

## Phase 8.2 Batch 3: json-studio (fifth group)

- **Date:** 2026-12-08. **Starting point:** the video-editor commit with
  catalog at **333 pages · 319 tools · 161 implementations · 0 legacy · 14
  recipes** and coverage at **318 live · 245 uncovered**. This commit adds one
  compute implementation and the four inventory JSON presets.
- **Implementation:** `packages/tools/src/json-studio` is one `compute` with
  `layout: "split-text"`, `output: "json"` and `accepts: ["json", "text"]`.
  `schema.ts` holds pure inspection helpers: node/depth counts, a 300-row path
  tree, and a draft 2020-12 schema inference that merges object and array item
  shapes, uses `anyOf` only for genuinely mixed values, and optionally marks
  every property required. Formatting reuses the shared line/column JSON
  parser; sorting applies to object keys at every level and never reorders
  arrays.
- **Presets:** the exact four inventory slugs, names, categories and locks:

  | Slug             | Name                 | Locked view | Category | Also in |
  | ---------------- | -------------------- | ----------- | -------- | ------- |
  | `json-schema`    | JSON Schema Generator| `schema`    | `data`   | `developer` |
  | `json-studio`    | JSON Studio          | `studio`    | `data`   | `developer` |
  | `json-validator` | JSON Validator       | `validate`  | `data`   | `developer` |
  | `json-viewer`    | JSON Viewer          | `tree`      | `data`   | `developer` |

  The inventory listed `developer` as an extra category for all four, so it is
  kept in `alsoIn` and not repeated as the primary category. The proposed
  `json-studio` row had no Jellykit preset; the accepted page is the default
  format-and-inspect view.
- **Views:** Studio returns the formatted JSON and type counts; Viewer returns
  the parsed tree block, stats and a capped path table; Validator returns an
  info notice for valid JSON or a line/column error notice; Schema returns the
  inferred draft 2020-12 schema as JSON. Every bad input path returns a notice,
  never a throw, and every result's first block is the answer.
- **Tests:** `json-studio.test.ts` has **7** cases. They cover the exact four
  slugs/names/categories/cross-listings/locks, every preset default, sorted
  objects with arrays untouched, 2/4/tab indentation, object/array/mixed schema
  inference, required toggling, empty arrays and blank titles, exact path rows,
  node stats, invalid JSON notices with line information, and the 300-row tree
  cap.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/json-schema`: prerendered draft
  URL, then a new object with a string and an integer, with no pipeline
  activation.
- **Catalog progression:** `pnpm run catalog` printed **337 pages · 323 tools
  · 162 implementations · 0 legacy · 14 recipes**. Coverage moved to **322 live
  · 241 uncovered**, status `preset 318 · compatibility 4 · host 30 · new 211 ·
  missing 0`, and the ledger balances at `563 = 322 + 241` and
  `337 = 323 tools + 14 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/json-studio
  # 1 file, 7 tests passed
  pnpm e2e e2e/compute.spec.ts -g "JSON Schema Generator"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 337 · implementations 162 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 322 live · 241 uncovered
  ```

- **Budgets:** the batch-level build audit is recorded after the code-format
  group. **Deferred:** the Markdown, pattern, random and code-format groups and
  the recipe.

## Phase 8.2 Batch 3: markdown-tools (sixth group)

- **Date:** 2026-12-08. **Starting point:** the json-studio commit with
  catalog at **337 pages · 323 tools · 162 implementations · 0 legacy · 14
  recipes** and coverage at **322 live · 241 uncovered**. This commit adds one
  compute implementation and the four inventory Markdown presets.
- **Implementation:** `packages/tools/src/markdown-tools` is one `compute` with
  `layout: "split-text"`, `output: "markdown"` and
  `accepts: ["markdown", "text"]`. `markdown.ts` is dependency-free:
  - **HTML reader:** the documented subset is h1-h6, paragraphs, strong/b,
    em/i, inline code, pre code blocks (with a `language-*` fence), links,
    images, flat ordered/unordered lists, blockquotes, horizontal rules and
    br. Script/style contents are dropped, entities are decoded, unsafe
    `javascript:`/`vbscript:`/`data:` links are unwrapped to their text, and
    unsupported tags keep their text. Tables are not turned into Markdown
    tables; that limit is in the page FAQ.
  - **Formatter:** normalizes headings, `*`/`+` bullets and blank runs, keeps
    exactly two trailing spaces as a hard break, and never touches lines inside
    fenced code or inline code spans.
  - **Link extractor:** reads inline links and images in document order,
    reference definitions, autolinks and bare URLs, skips fenced code, and
    de-duplicates by URL with a 500-link cap.
  - **TOC:** skips fenced code, applies the heading-depth limit, accent-folds
    and slugifies heading text, and adds `-1`, `-2` suffixes for duplicates.
- **Presets:** the exact four inventory slugs, names and locked modes:

  | Slug                     | Name                    | Locked mode |
  | ------------------------ | ----------------------- | ----------- |
  | `html-to-markdown`       | HTML to Markdown        | `html`      |
  | `markdown-formatter`     | Markdown Formatter      | `format`    |
  | `markdown-link-extractor`| Markdown Link Extractor | `links`     |
  | `markdown-toc`           | Markdown TOC Generator  | `toc`       |

  Every preset keeps the inventory `text` category and declares `alsoIn: []`.
  The existing `markdown-to-html` page remains a separate implementation and is
  untouched.
- **Tests:** `markdown-tools.test.ts` has **7** cases. They cover the exact four
  slugs/names/categories/locks, every preset default, the documented HTML
  subset, entities, unsafe links and script removal, image keeping/alt-only,
  heading/bullet/blank normalization with fence and inline-code preservation,
  the exact two-space hard break, link kinds in document order with fenced code
  skipped and duplicates collapsed, safe/relative links, TOC depth and slug
  duplicates, empty headings/links notices, and empty input.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/markdown-toc`: prerendered
  `[Contents](#contents)`, then a new document at depth 2 that includes h1/h2
  and omits h3, with no pipeline activation.
- **Catalog progression:** `pnpm run catalog` printed **341 pages · 327 tools
  · 163 implementations · 0 legacy · 14 recipes**. Coverage moved to **326 live
  · 237 uncovered**, status `preset 322 · compatibility 4 · host 30 · new 207 ·
  missing 0`, and the ledger balances at `563 = 326 + 237` and
  `341 = 327 tools + 14 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/markdown-tools
  # 1 file, 7 tests passed
  pnpm e2e e2e/compute.spec.ts -g "Markdown TOC Generator"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 341 · implementations 163 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 326 live · 237 uncovered
  ```

- **Budgets:** the batch-level build audit is recorded after the code-format
  group. **Deferred:** the pattern, random and code-format groups and the
  recipe.

## Phase 8.2 Batch 3: pattern-generator (seventh group)

- **Date:** 2026-12-08. **Starting point:** the markdown-tools commit with
  catalog at **341 pages · 327 tools · 163 implementations · 0 legacy · 14
  recipes** and coverage at **326 live · 237 uncovered**. This commit adds one
  main-thread job and the four inventory texture presets.
- **Implementation:** `packages/tools/src/pattern-generator` is one `job` with
  `runsIn: "main"`, no file input (`tokens: []`, `min: 0`, `max: 0`) and one
  PNG output. `texture.ts` is a pure deterministic RGBA generator:
  - **Background:** an angled three-color gradient with seeded paper grain.
  - **Mesh:** four seeded soft color blobs blended by inverse distance.
  - **Noise:** four octaves of value noise with a third-color highlight.
  - **Pattern:** dots, stripes or a grid at a scale-controlled cell size.
  `index.ts` only paints the buffer with `createImageData` and encodes the PNG.
  The existing `css-pattern-generator` compute page is untouched.
- **Presets:** the exact four inventory slugs, names and locks:

  | Slug                      | Name                    | Locked style |
  | ------------------------- | ----------------------- | ------------ |
  | `background-generator`    | Background Generator    | `background` |
  | `mesh-gradient-generator` | Mesh Gradient Generator | `mesh`       |
  | `noise-texture-generator` | Noise Texture Generator | `noise`      |
  | `pattern-generator`       | Pattern Generator       | `pattern`, `dots` |

  Every preset keeps the inventory `images` category and declares
  `alsoIn: []`; the inventory's `images` extra category is the primary one and
  is not repeated. Seed, colors, size, scale and angle are shared fields; the
  dot/stripe/grid shape is visible only for the pattern style.
- **Tests:** `pattern-generator.test.ts` has **5** cases. They cover the exact
  four slugs/names/categories/locks, the zero-file job contract, copy and
  keyword rules, hex/failed color parsing and color mixing, deterministic
  opaque RGBA output for all four styles, seed changes, shape/scale changes,
  angle changes, and byte-range safety at extreme fields.
- **E2E:** `e2e/jobs.spec.ts` adds `/tools/pattern-generator`: no staged file,
  a generated `1200 × 800` dot pattern at seed 7, and a downloaded PNG with the
  PNG signature.
- **Catalog progression:** `pnpm run catalog` printed **345 pages · 331 tools
  · 164 implementations · 0 legacy · 14 recipes**. Coverage moved to **330 live
  · 233 uncovered**, status `preset 326 · compatibility 4 · host 30 · new 203 ·
  missing 0`, and the ledger balances at `563 = 330 + 233` and
  `345 = 331 tools + 14 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/pattern-generator
  # 1 file, 5 tests passed
  pnpm e2e e2e/jobs.spec.ts -g "pattern generator"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 345 · implementations 164 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 330 live · 233 uncovered
  ```

- **Budgets:** the batch-level build audit is recorded after the code-format
  group. **Deferred:** the random and code-format groups and the recipe.

## Phase 8.2 Batch 3: random-generator (eighth group)

- **Date:** 2026-12-08. **Starting point:** the pattern-generator commit with
  catalog at **345 pages · 331 tools · 164 implementations · 0 legacy · 14
  recipes** and coverage at **330 live · 233 uncovered**. This commit adds one
  compute implementation and the four inventory random presets.
- **Implementation:** `packages/tools/src/random-generator` is one `compute`
  with `layout: "hero"`, `output: "text"`, `nondeterministic: true` and no file
  input. Every draw uses `ctx.random` (crypto-backed in the browser host); no
  `Math.random` call exists.
- **Randomness:** `randomBelow(max)` combines two 32-bit draws into a 53-bit
  value and uses rejection sampling before the modulo, so a small remainder
  cannot favour low values. Unique number and dice draws use a partial
  Fisher-Yates shuffle for ranges up to 100,000 (exact, and it terminates even
  with a stuck source); larger ranges use rejection with a forward-probe
  fallback after 500 collisions. Unique names shuffle the finite combinations
  instead of retrying random pairs, so a constant source cannot loop forever.
- **Presets:** the exact four inventory slugs, names and locked modes:

  | Slug             | Name                    | Locked mode |
  | ---------------- | ----------------------- | ----------- |
  | `dice-roller`    | Dice Roller & Coin Flip | `dice`      |
  | `random-color`   | Random Color Generator  | `color`     |
  | `random-name`    | Random Name Generator   | `name`      |
  | `random-number`  | Random Number Generator | `number`    |

  Every preset keeps the inventory `utilities` category and declares
  `alsoIn: []`. Dice cover d4/d6/d8/d10/d12/d20/d100 and a coin flip, colors
  cover hex and RGB, names cover people and project names, and numbers take an
  inclusive safe-integer range with an optional unique draw.
- **Tests:** `random-generator.test.ts` has **6** cases. They cover the exact
  four slugs/names/categories/locks, nondeterminism and no file input, every
  preset default under a constant source, bounds for `randomBelow` across
  powers of two and 16-bit colours, an explicit proof that `Math.random` is not
  called, deterministic repeated rolls, coin faces, the too-few-faces notice,
  unique inclusive numbers, backwards and impossible ranges, hex/RGB shapes,
  unique people and project names, and a 100-name non-unique draw.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/dice-roller`: the HTML is a
  skeleton (nondeterministic), then a mounted `6d6` result changes to `6d20`
  locally with no pipeline activation.
- **Catalog progression:** `pnpm run catalog` printed **349 pages · 335 tools
  · 165 implementations · 0 legacy · 14 recipes**. Coverage moved to **334 live
  · 229 uncovered**, status `preset 330 · compatibility 4 · host 30 · new 199 ·
  missing 0`, and the ledger balances at `563 = 334 + 229` and
  `349 = 335 tools + 14 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/random-generator
  # 1 file, 6 tests passed
  pnpm e2e e2e/compute.spec.ts -g "Dice Roller"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 349 · implementations 165 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 334 live · 229 uncovered
  ```

- **Budgets:** the batch-level build audit is recorded after the code-format
  group. **Deferred:** the code-format group and the recipe.

## Phase 8.2 Batch 3: code-format (ninth group)

- **Date:** 2026-12-08. **Starting point:** the random-generator commit with
  catalog at **349 pages · 335 tools · 165 implementations · 0 legacy · 14
  recipes** and coverage at **334 live · 229 uncovered**. This commit adds one
  compute implementation and the four inventory code-format presets.
- **Implementation:** `packages/tools/src/code-format` is one `compute` with
  `layout: "split-text"`, `output: "text"` and `accepts: ["text"]`. `css.ts`
  and `html.ts` are dependency-free tokenizers:
  - **CSS:** strings, comments and a whole `url(...)` value (including
    unquoted data URLs) are atomic tokens. The formatter rebuilds rule,
    declaration and selector whitespace and adds a missing semicolon before a
    closing brace. The minifier drops ordinary comments, keeps `/*!` licence
    comments, collapses runs and removes spaces around `{ } : ; ,`; it never
    touches string internals, url contents or the required spaces around
    `calc()` operators.
  - **HTML:** comments, doctype, tags, text and raw `pre`/`textarea`/`script`/
    `style` elements are tokenized separately. The minifier removes ordinary
    comments (conditional comments are kept), drops block-boundary whitespace
    and keeps one space between inline elements. The formatter indents block
    tags while leaving inline text in flow and copying raw element contents
    byte for byte.
- **Presets:** the exact four inventory slugs, names and locks:

  | Slug             | Name           | Category    | Also in | Locked fields |
  | ---------------- | -------------- | ----------- | ------- | ------------- |
  | `css-formatter`  | CSS Formatter  | `developer` | `design`| CSS, format |
  | `css-minifier`   | CSS Minifier   | `developer` | —       | CSS, minify |
  | `html-formatter` | HTML Formatter | `developer` | —       | HTML, format |
  | `html-minifier`  | HTML Minifier  | `developer` | —       | HTML, minify |

  The inventory lists `design` as an extra category only for `css-formatter`,
  so it is kept in `alsoIn`; the other three declare `alsoIn: []`. Indentation
  is visible only while formatting.
- **Tests:** `code-format.test.ts` has **6** cases. They cover the exact four
  slugs/names/categories/cross-listings/locks, every preset default, CSS
  strings/url()/calc preservation through both operations, licence-comment
  retention, ordinary-comment removal, pseudo-selector colons, missing
  semicolons, raw `pre`/`textarea`/`script`/`style` preservation through both
  HTML operations, inline span spacing, block-boundary whitespace removal,
  conditional comments, indented block formatting, empty input notices and the
  minified stats block.
- **E2E:** `e2e/compute.spec.ts` adds `/tools/html-minifier`: a new fragment
  keeps the space between two spans and the exact script contents, with no
  pipeline activation.
- **Catalog progression:** `pnpm run catalog` printed **353 pages · 339 tools
  · 166 implementations · 0 legacy · 14 recipes**. Coverage moved to **338 live
  · 225 uncovered**, status `preset 334 · compatibility 4 · host 30 · new 195 ·
  missing 0`, and the ledger balances at `563 = 338 + 225` and
  `353 = 339 tools + 14 recipes`.
- **Build and budgets:** `pnpm build` passed the static audit: **371 nested
  routes**, **1,024 JS chunks / 748 HTML pages**, eager catalog **21.2 KiB
  gzip (projected 33.5 KiB at 578 pages and 40.2 KiB at 700; budget 45)**,
  lazy search **10.4 KiB (projected 20.7 KiB at 700)**, largest tool page
  **58.8 KB (budget 60)**, largest chunk **175.2 KiB gzip**, entry **17.9 KiB
  (budget 20)** and home **63.4 KB (budget 120)**.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/tools exec vitest run src/code-format
  # 1 file, 6 tests passed
  pnpm e2e e2e/compute.spec.ts -g "HTML Minifier"
  # 1 passed
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 353 · implementations 166 · legacy 0 · recipes 14
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 338 live · 225 uncovered
  pnpm build
  # eager 21.2 KiB gzip, largest tool 58.8 KB, static audit passed
  ```

- **Deferred:** the built-in recipe and the Batch 3 sign-off. The working tree
  was clean before this group and is committed after it.

## Phase 8.2/8.3: built-in recipe docs-to-json (tenth group)

- **Date:** 2026-12-08. **Starting point:** the code-format commit with catalog
  at **353 pages · 339 tools · 166 implementations · 0 legacy · 14 recipes**
  and coverage at **338 live · 225 uncovered**. This commit adds one public
  built-in recipe and no tool preset.
- **Recipe:** `packages/recipes/src/docs-to-json.ts` adds the public
  `docs-to-json` page named **Docs to JSON**, category `data`, output naming
  `{name}.json`, and four native steps in this order:

  | Step | Preset                  | Implementation  | Values |
  | ---- | ----------------------- | --------------- | ------ |
  | 1    | `csv-delimiter-converter` | `csv-convert` | `from: "auto"`, `to: "comma"`, `quote: "minimal"`, `lineEnding: "lf"` |
  | 2    | `csv-studio`            | `csv-studio`    | `operation: "dedupe"`, `trim: true`, first occurrence |
  | 3    | `csv-to-json`           | `csv-to-json`   | `delimiter: ","`, `inferTypes: true` |
  | 4    | `json-sort-keys`        | `json-transform`| `indent: "2"` |

  The plan's shorthand named the implementations `csv-convert → csv-studio →
  json-transform`; a recipe step is a preset slug, so the first and last use
  `csv-delimiter-converter` and `json-sort-keys`. CSV Studio returns CSV and
  JSON Sort Keys expects JSON, so the existing `csv-to-json` page is the
  necessary bridge between them rather than a guessed format conversion.
- **Chain check:** `csv-delimiter-converter` takes text/csv and gives csv;
  `csv-studio` takes text/csv and gives csv; `csv-to-json` takes csv/json/text
  and gives json; `json-sort-keys` takes json/text and gives json. The planner
  reports no issues and the recipe index output is
  `{ type: "text", formats: ["json"] }`.
- **Copy:** original description, four how-to steps, three FAQs (the CSV
  bridge, exact duplicate removal and TSV input) and four keywords. The
  generator validates the description length, keywords, copy, every step field
  and the plan.
- **Tests:** `packages/recipes/test/builtins.test.ts` moves to **15** recipes
  and checks the exact docs-to-json steps, native implementations, output and
  copy. `apps/web/src/recipes/builtins.test.ts` normalizes the recipe through
  the live catalog, asserts the four native `(tool, impl, v)` rows, plans it
  with no issues and checks the recipe index ports/output.
- **E2E and sitemap:** `e2e/recipes.spec.ts` opens `/recipes/docs-to-json`,
  checks the prerendered H1, canonical URL, description meta, four step names,
  runs a two-row CSV with one duplicate, and asserts the sorted JSON has one
  `Ada` record. The sitemap contains
  `https://liteutils.site/recipes/docs-to-json`; `e2e/pages.spec.ts` covers all
  **354** generated pages.
- **Catalog progression:** `pnpm run catalog` printed **354 pages · 339 tools
  · 166 implementations · 0 legacy · 15 recipes**. Coverage is **338 live ·
  225 uncovered**; the ledger balances at `563 = 338 + 225` and
  `354 = 339 tools + 15 recipes`.
- **Verification (Node `v26.14.0`, pnpm `12.26.0`, Vite `8.4.1`):**

  ```sh
  pnpm --filter @liteutils/recipes test
  # 1 file, 5 tests passed
  pnpm --filter @liteutils/web exec vitest run src/recipes/builtins.test.ts
  # 1 file, 5 tests passed
  pnpm e2e e2e/recipes.spec.ts -g "docs to JSON"
  # 1 passed; four-step chain, duplicate removal, JSON output
  pnpm check
  # 20/20 tasks passed
  pnpm catalog:check
  # pages 354 · implementations 166 · legacy 0 · recipes 15
  pnpm catalog:coverage --check
  # coverage: ledger balanced · 563 inventory pages · 338 live · 225 uncovered
  ```

- **Deferred:** the Batch 3 sign-off. The working tree was clean before this
  group and is committed after it.

## Phase 8.2 Batch 3: sign-off

- **Date:** 2026-12-08. **Final head:** `2a8aa3d`. Batch 3 started at
  `19eb99b` with **314 pages · 300 tools · 158 implementations · 0 legacy ·
  14 recipes** and finished at **354 pages · 339 tools · 166 implementations ·
  0 legacy · 15 recipes**. The batch added exactly **39 tool pages** and **one
  built-in recipe**; `pdf-password` was excluded as instructed.
- **Expected vs actual:** the target was the nine Batch 3 groups plus the
  docs-to-json recipe. The actual catalog is **353 tool pages + 15 recipe pages
  = 354 pages**, with **339 tools, 166 implementations, 0 legacy and 15
  recipes**. Coverage reports **338 live · 225 uncovered**, `missing 0`, and
  the ledger balances at `354 = 339 tools + 15 recipes` and
  `563 = 338 live + 225 uncovered`. No slug or recipe is unresolved.
- **Reclassifications:** the five screenshot rows (`browser-mockup`,
  `laptop-mockup`, `macos-window-frame`, `phone-mockup`,
  `windows-window-frame`) ship as presets of the existing workspace host
  rather than jobs; `video-crop` ships as a numeric-box main-thread job rather
  than a workspace. Kind drift moves from **9 to 15** (+5 workspace presets,
  +1 job preset). Implementation drift is `shared 126 · catalog-only 40 ·
  inventory-only 137`; category drift is 26.
- **Uncached check:** `TURBO_FORCE=true pnpm check` rebuilt every task with
  **0 cached**: 15/15 typecheck tasks, lint and both guards passed, 20/20 test
  tasks and **1,866 tests** (toolkit 85, recipes 5, flow 35, machines 22, tools
  1,491, web 191, catalog 37).
- **Catalog:** `pnpm catalog:check` printed **pages 354 · implementations 166 ·
  legacy 0 · recipes 15**. `pnpm catalog:coverage --check` printed the balanced
  ledger and `missing 0`; status is `preset 334 · compatibility 4 · host 30 ·
  new 195 · missing 0`, and kind drift is 15.
- **Build and audit:** `TURBO_FORCE=true pnpm build` passed the static audit:
  **372 nested routes finalized, 1,024 JS chunks and 750 HTML pages audited**,
  largest chunk **175.2 KiB gzip** (`vendor-effect`), entry **17.9 KiB**,
  home **63.4 KB**, largest tool page **58.8 KB** (`quote-generator`).
- **§8.3 budgets against §7 limits:**

  | Check                            | Result                         | Limit   | Status |
  | -------------------------------- | ------------------------------ | ------- | ------ |
  | Entry chunk                      | 17.9 KiB gzip                  | 20 KiB  | pass   |
  | Eager catalog chunk              | 21.2 KiB gzip                  | 45 KiB  | pass   |
  | Eager catalog, projected 578     | 33.6 KiB                       | 45 KiB  | pass   |
  | Eager catalog, projected 700     | 40.3 KiB                       | 45 KiB  | pass   |
  | Lazy search index, projected 700 | 20.7 KiB                       | 45 KiB  | pass   |
  | Home `index.html`                | 63.4 KB                        | 120 KB  | pass   |
  | Any tool `index.html`            | 58.8 KB max                    | 60 KB   | pass   |
  | Implementation chunk             | 7.26 KiB max overall (`pdf-structure`); 3.15 KiB max in Batch 3 (`markdown-tools`) | 60 KiB  | pass   |
  | Flow engine eager                | 5.58 KiB                       | 8 KiB   | pass   |
  | Stack tray                       | 2.66 KiB lazy                  | —       | pass   |
  | Compute first block in HTML      | every deterministic page       | present | pass   |
  | 20-image main-thread long tasks  | under 200 ms (e2e)             | <200 ms | pass   |

  The eager-catalog and search projections are printed and enforced by
  `scripts/audit-build.mjs`; no budget was raised or redefined.
- **Full e2e:** `pnpm e2e` passed **1,018 tests in 13.5 minutes** on a fresh
  e2e-mode build. The run rebuilt and served :4173 itself, and covered all
  **354 page contracts**, the new and existing compute/jobs/workspace suites,
  recipes, stacks, shell, offline, PWA and the dev renderer galleries. The
  representative Batch 3 runs are browser-mockup, csv-delimiter-converter,
  ip-converter, video-crop, json-schema, markdown-toc, pattern-generator,
  dice-roller, html-minifier and docs-to-json.
- **UI_SPEC §6 and accessibility:** the shell suite passes the sidebar count,
  1440 px workspace top, 390 px first-result visibility, one local-only proof,
  zero unnamed visible buttons and the keyboard Tab/⌘K checks. The full suite
  includes `e2e/pages.spec.ts` for every generated H1, canonical URL and
  description meta. The Lighthouse baseline was not rerun because the
  Lighthouse CLI is not a repository dependency and no network is used; that
  limitation is unchanged from earlier phases.
- **Sitemap and redirects:** the generated sitemap contains
  `https://liteutils.site/recipes/docs-to-json` and every new tool page; the
  batch did not change any redirect. Saved links, recipes, stacks, the Desk and
  the offline shell all pass inside the 1,018-test run.
- **Other-session commits:** none arrived after `19eb99b` during this batch;
  every commit below has the previous local commit as its parent. The working
  tree was clean before the sign-off and is clean after the runs.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject |
  | --------- | --------- | ------- |
  | `bef5cdc` | `19eb99b` | `feat(tools): add screenshot frame mockups` |
  | `45e2b24` | `bef5cdc` | `feat(tools): add CSV converter presets` |
  | `947dc61` | `45e2b24` | `feat(tools): add network address presets` |
  | `8f138a0` | `947dc61` | `feat(tools): add video editor presets` |
  | `7bfaffa` | `8f138a0` | `feat(tools): add JSON studio presets` |
  | `7118047` | `7bfaffa` | `feat(tools): add Markdown tool presets` |
  | `6308bd4` | `7118047` | `feat(tools): add procedural texture presets` |
  | `63616ae` | `6308bd4` | `feat(tools): add random generator presets` |
  | `474bd61` | `63616ae` | `feat(tools): add CSS and HTML format presets` |
  | `2a8aa3d` | `474bd61` | `feat(recipes): add docs to JSON built-in` |

## Phase 8.2 Batch 4: sign-off

- **Date:** 2026-12-08. **Start:** `059b0a5` at **354 pages · 339 tools ·
  166 implementations · 0 legacy · 15 recipes**, coverage **338 live · 225
  uncovered**. **Finish:** `c3818f2` at **387 pages · 371 tools · 171
  implementations · 0 legacy · 16 recipes**, coverage **370 live · 193
  uncovered**. The batch added exactly **32 tool pages and one built-in
  recipe**; the ledger balances at `563 = 370 live + 193 uncovered` and
  `387 = 371 tools + 16 recipes`.
- **Groups shipped, in order:**
  1. `social-text`: **caption-formatter, hashtag-formatter,
     line-break-formatter, social-character-counter**.
  2. `sql-tools`: **csv-to-sql, json-to-sql, sql-in-clause,
     sql-insert-generator**.
  3. `image-metadata`: **image-dimensions, image-metadata**, plus the split
     **remove-metadata** job.
  4. `background-remover`: **green-screen-remover, remove-white-background,
     signature-extractor**; existing **remove-background** gained the mode,
     colour and trim fields.
  5. `batch-images`: **batch-compress, batch-convert, batch-resize** on the
     existing batch job.
  6. `diff-checker`: **diff-checker, json-diff, markdown-diff**; existing
     **text-diff** gained JSON-aware comparison.
  7. `favicon-generator`: **app-icon-generator, image-to-ico, text-favicon**
     on the existing icon job.
  8. `number-tools`: **amount-in-words, number-to-words**; **roman-numerals**
     was merged into the existing `roman-numeral-converter`.
  9. `pdf-split`: **pdf-extract, pdf-extract-odd-even, pdf-delete-blank** on
     the existing page copier.
  10. `pdf-to-images`: **pdf-to-jpg, pdf-to-png, pdf-to-webp** with WebP added
      to the existing renderer.
- **Built-in recipe:** `web-ready-photo` chains **Image Resizer → Remove
  Metadata → Image Compressor**. It resizes to 1600 px, strips the camera and
  GPS metadata losslessly, then encodes WebP at quality 80. The compressor
  step runs `mode: "all"` so the metadata step's receipt text cannot become a
  second fileless item. The recipe has a plan fixture, a recipe unit test and a
  public-page E2E run; the sitemap and `pages.spec.ts` cover the new page.
- **Reclassifications and contract notes:**
  - `image-metadata` and `remove-metadata` are deliberately separate
    implementations. The inspector produces JSON text (`produces: text`), while
    the cleaner produces image files (`produces: files`); one `produces`
    contract cannot honestly serve both. `image-dimensions` and
    `image-metadata` share the read-only inspector.
  - `roman-numerals` ships as a second preset on the existing
    `roman-numeral-converter` because the field pair, range and validation are
    identical. Its inventory name "Roman Numeral Converter" was already used,
    so the new page is named **Roman Numerals** to avoid a duplicate name.
  - `background-remover` is implemented with local canvas colour keying only:
    corner flood fill, exact-colour removal and Cb/Cr green-screen keying. The
    inventory variants are colour-keyed, not model-based, so no ML model,
    download, network call or new dependency was needed. AI subject
    segmentation is not claimed anywhere in the copy.
  - `pdf-to-images` moved from the `pdf` primary category to the inventory's
    `images` category and its duplicate `alsoIn: ["images"]` plus `files`
    listing were dropped. `batch-images` also lost `alsoIn: ["files"]` because
    its inventory row's `also_in` is the duplicate `images`.
  - `pdf-delete-blank` keeps the inventory name **Remove Pages by Range** and
    removes the named ranges; it does not guess blank pages from an empty text
    layer, which would be unsafe for scans.
- **Deferred:** the four `pdf-password` rows were blocked on the dependency
  decision in Batch 4. They are implemented in the Phase 8.2 PDF password
  section below, so they are no longer deferred. `office-to-pdf` was excluded
  as instructed, so **docx-to-pdf** and **pptx-to-pdf** remain deferred too.
- **Uncached check:** `TURBO_FORCE=true pnpm check` rebuilt every task with
  **0 cached**: 15/15 typecheck tasks, lint and both guards passed, 20/20 test
  tasks and **1,908 tests** (toolkit 85, recipes 5, flow 35, machines 22, tools
  1,532, web 192, catalog 37).
- **Catalog:** `pnpm catalog:check` printed **pages 387 · implementations 171 ·
  legacy 0 · recipes 16**. `pnpm catalog:coverage --check` printed the balanced
  ledger, `missing 0`, status `preset 366 · compatibility 4 · host 15 · new 178
  · missing 0`, and drift `implementation 44 · category 24 · kind 15`.
- **Build and audit:** `TURBO_FORCE=true pnpm build` passed the static audit:
  **405 nested routes finalized, 1,049 JS chunks and 816 HTML pages audited**,
  largest chunk **175.2 KiB gzip** (`vendor-effect`), entry **17.9 KiB**, home
  **63.4 KB**, largest tool page **58.8 KB** (`quote-generator`).
- **§8.3 budgets against §7 limits:**

  | Check                            | Result                                                                 | Limit   | Status |
  | -------------------------------- | ---------------------------------------------------------------------- | ------- | ------ |
  | Entry chunk                      | 17.9 KiB gzip                                                          | 20 KiB  | pass   |
  | Eager catalog chunk              | 22.9 KiB gzip                                                          | 45 KiB  | pass   |
  | Eager catalog, projected 578     | 33.3 KiB                                                               | 45 KiB  | pass   |
  | Eager catalog, projected 700     | 39.9 KiB                                                               | 45 KiB  | pass   |
  | Lazy search index, projected 700 | 20.5 KiB                                                               | 45 KiB  | pass   |
  | Home `index.html`                | 63.4 KB                                                                | 120 KB  | pass   |
  | Any tool `index.html`            | 58.8 KB max                                                            | 60 KB   | pass   |
  | Implementation chunk             | 9.02 KiB max (`pdf-organizer` workspace); 7.25 KiB max non-workspace (`pdf-structure`) | 60 KiB | pass |
  | Flow engine eager                | 5.58 KiB, unchanged (no flow source changed in this batch)             | 8 KiB   | pass   |
  | Stack tray                       | 2.68 KiB lazy                                                          | —       | pass   |
  | Compute first block in HTML      | every deterministic Batch 4 page                                      | present | pass   |
  | 20-image main-thread long tasks  | e2e test passed                                                        | <200 ms | pass   |

  The eager-catalog and search projections are printed and enforced by
  `scripts/audit-build.mjs`; no budget was raised or redefined.
- **Full e2e:** `pnpm e2e` passed **1,095 tests in 14.2 minutes**. Ports 4173
  and 4174 were free before the run; the Playwright `webServer` rebuilt and
  served the e2e-mode preview on :4173 itself (`reuseExistingServer: false`),
  so no stale preview was reused. The run covered all **387 page contracts**,
  the Batch 4 compute/job/recipe tests, `shell.spec.ts`, recipes, stacks,
  offline, PWA and the dev renderer galleries.
- **UI_SPEC §6 and accessibility:** a representative-page pass covered
  **caption-formatter, csv-to-sql, json-diff, amount-in-words, image-metadata,
  remove-metadata, batch-compress, image-to-ico, pdf-extract and pdf-to-jpg**
  at 1440 px and 390 px. Every page had its H1, exactly one "nothing uploaded"
  phrase, no legacy status or "Press Run" copy, a workspace top ≤120 px, no
  unnamed visible buttons outside the workspace, a fully visible first compute
  block at 390 px, and a visible Choose file control for jobs. The
  `/recipes/web-ready-photo` page rendered three steps with its H1 and a named
  run surface. The full shell suite also passed the sidebar count, keyboard
  Tab/⌘K, 1440 px and 390 px checks. The Lighthouse baseline was not rerun
  because the Lighthouse CLI is not a repository dependency and no network is
  used; that limitation is unchanged from earlier phases.
- **Formatting:** all Batch 4 files pass `prettier --check`. The root
  `pnpm format:check` remains red on **91 pre-existing files** outside this
  batch's paths; no unrelated file was reformatted.
- **Other-session commits:** none arrived after `059b0a5` during this batch;
  every commit below has the previous local commit as its parent. The working
  tree was clean before the sign-off and is clean after the runs.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject |
  | --------- | --------- | ------- |
  | `74fb7af` | `059b0a5` | `feat(tools): add social copy presets` |
  | `8a7327e` | `74fb7af` | `style(tools): format the social copy presets` |
  | `1337c40` | `8a7327e` | `feat(tools): add SQL generator presets` |
  | `3fd0af9` | `1337c40` | `feat(tools): add image metadata inspector and cleaner` |
  | `988c3c6` | `3fd0af9` | `feat(tools): add background removal presets` |
  | `afb564d` | `988c3c6` | `feat(tools): add batch image presets` |
  | `ddd959e` | `afb564d` | `feat(tools): add diff checker presets` |
  | `5d55faf` | `ddd959e` | `feat(tools): add favicon generator presets` |
  | `a5f1f72` | `5d55faf` | `feat(tools): add number word presets` |
  | `c060225` | `a5f1f72` | `feat(tools): add PDF page operation presets` |
  | `81b3f4f` | `c060225` | `feat(tools): add PDF image format presets` |
  | `c3818f2` | `81b3f4f` | `feat(recipes): add web-ready photo built-in` |

## Phase 8.2: PDF password tools (the four Batch 4 deferred rows)

- **Date:** 2026-12-08. **Starting point:** `dcab3ae` at **387 pages · 371
  tools · 171 implementations · 0 legacy · 16 recipes**, coverage **370 live ·
  193 uncovered**. This work clears the four `pdf-password` rows that Batch 4
  left deferred: **pdf-change-password, pdf-protect, pdf-restrict,
  pdf-unlock**. `office-to-pdf` remains out of scope.

### Dependency audit: `@wasm-zoo/qpdf@0.1.2`

The user approved auditing this exact package (qpdf 12.4.3) and forbade
substituting the RC4-era wrapper `@mssio/qpdf-wasm@1.1.0`. The audit was done
against the registry and the downloaded tarball, not the package's claims:

- **Registry state:** `0.1.2` is `latest`; published `2026-12-07T16:48:23.959Z`,
  three versions total. Tarball `qpdf-0.1.2.tgz` is **725,932 B**, shasum
  `1c63ab2ef2566c54e993065b3e8c343f5028215b`, integrity
  `sha512-Jbl2dfNd8To4lSidJ61afrRebFLMesZP/Ril1gR1JzW2hJzNdVZMREtDLsTxvU5yA7sdSIINhiLAzln8M+aNfw==`.
  The registry reports 20 files and **2,331,119 B unpacked**; both match the
  tarball. `npm audit signatures` was not needed: the npm attestation bundle
  was fetched and its subject `sha512` is
  `25b97675f35df13a3895289d27ad5a7eb45e6c52cc7ac64ffd18a5d604752735b6849ccd75564c444b432ec4f1bd4e7203bb1d48820d8622c0ce59fc33e68d7f`,
  which is exactly the SHA-512 of the downloaded tarball.
- **Publisher and provenance:** maintainer `ttomohisa
<brotherhood.tom@gmail.com>`, repository
  `github.com/ttomohisa/wasm-zoo`, npm trusted publisher **GitHub Actions**
  (OIDC, not a long-lived token). Two attestations are present: a publish
  attestation and SLSA build provenance v1. The provenance names
  `.github/workflows/publish-npm.yml` in `ttomohisa/wasm-zoo` at commit
  `65473aad8f9ccd4738fe173b342f123f25ac11e6`, run `47869592962`. The package's
  own `provenance.json` names the internal asset build run `47868666963` and
  qpdf commit `ef1d5e746fff340928cbc8ee4dffe82074abbbc7`. This is an
  **unofficial wrapper**, not a qpdf-upstream publisher; that residual trust is
  recorded below.
- **Version actually inside the wasm:** running the module prints
  `qpdf version 12.4.3`. `BUILDINFO.txt`, `manifest.json`, `features.json` and
  the CycloneDX SBOM all name 12.4.3; exactly one `12.4.3` string exists in the
  wasm. The Emscripten glue and wasm SHA-256s match `manifest.json`
  (`qpdf-core.wasm` `9d44c99cc46f95f8f6aac5d5a370123218ad534f9ad4d656aae87e679785b40d`).
- **Licences:** the wrapper is **MIT** (`LICENSE.wasm-zoo.txt`, Copyright 2026
  Tomohisa Takagi); qpdf is **Apache-2.0** with `LICENSES/QPDF-LICENSE.txt` and
  `LICENSES/QPDF-NOTICE.md`; zlib 1.3.2 (zlib licence) and libjpeg 9f (IJG
  terms) are the only linked components. All are permissive and
  AGPL-compatible; the Apache NOTICE is bundled. No copyleft component.
- **Install and dependency surface:** `package.json` has **no scripts**, no
  `bin`, no dependencies, peers or optional dependencies; the tarball has no
  install hooks. The JS contains no `http(s)://` URL. The wrapper's only
  requests are `fetch(<same-origin wasmUrl>)` and `importScripts(<same-origin
coreJsUrl>)`; both default to same-origin URLs. It needs `Worker` and
  `WebAssembly`, uses a single-threaded outer worker and MEMFS, has no
  `SharedArrayBuffer`, pthreads or network API, and builds the encryption
  randomness with `crypto.getRandomValues`.
- **Advisories:** three public qpdf advisories exist as of 2026-12-08.
  **GHSA-xx67-gh88-599v** (PNG predictor heap read, introduced in 12.4.0) and
  **GHSA-248r-xqc3-9538** (linearization hint allocation) are fixed in
  **12.4.3** by qpdf commits `42e2c965…` and `1894bd5a…`;
  **GHSA-32m2-2vwh-qvhw** (linearization recursion) was fixed in 12.4.1. No
  advisory affects 12.4.3, and the OSV Debian/Ubuntu records list only older
  CVEs (for example CVE-2024-24246, fixed by 11.9.0). The release notes for
  12.4.3 name the two fixes directly.
- **Capability, proven locally:** the wasm encrypts and decrypts **AES-256
  (R=6)**, **AES-128 (R=4)**, **RC4-128 (R=3)** and **RC4-40 (R=2)**.
  qpdf deliberately **refuses to write RC4** without `--allow-weak-crypto`;
  the tool never offers RC4 writes, but it reads and decrypts RC4 files. A
  restricted AES-256 file reports `P = -3392`, with print/copy/modify denied
  and accessibility allowed. The 127-byte boundary is real: a 128-byte
  password encrypts but cannot be decrypted with the same password (qpdf
  truncates it), so the tool rejects anything over **127 UTF-8 bytes** and
  never silently trims. Non-ASCII, spaces and leading dashes round-trip.
- **Size:** wasm **2,200,791 B raw**; **676,198 B (660.4 KiB, 676.2 kB) gzip**
  in the package manifest, **676,222 B (660.4 KiB)** with system `gzip -9`, and
  **690,293 B (674.1 KiB, 690.3 kB)** with Node `gzipSync` at its default level
  (the number Vite prints). The core JS is 63,423 B raw / 17,770 B gzip.
  Licence, size, offline, CSP and correctness gates all passed, so the
  dependency was accepted.
- **Residual metadata:** the package README's first line calls the upstream
  CLI "12.4.2" even though the rest of the package, the binary and the
  SBOM say 12.4.3; the SBOM's libjpeg component has version `6.0.8` while its
  description says libjpeg 9f. Neither changes the binary; both are recorded
  as upstream packaging nits, not capability failures.

### CSP change

The production policy changed in exactly two directives:

```diff
-connect-src 'none'
+connect-src 'self'
-script-src 'self' 'unsafe-inline'
+script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'
```

`default-src 'self'`, `style-src`, `img-src`, `media-src`, `font-src`,
`worker-src 'self' blob:`, `frame-src`, `object-src 'none'`, `base-uri` and
`form-action` are unchanged. Third-party connections remain forbidden:
`'self'` is the only origin in `connect-src`, and `'unsafe-eval'` was **not**
added. `'wasm-unsafe-eval'` is the narrow WebAssembly compile permission. The
same-origin wasm fetch is the only new runtime request; it is served from the
service worker's `liteutils-wasm-v1` cache after the first load.

`apps/web/public/_headers` now carries the exact same policy as every exported
`<meta>` tag; it previously lacked `frame-src` and `form-action`, so those were
added to make the two copies identical. `scripts/audit-build.mjs` now fails the
build if any exported page or `_headers` differs from the home policy, if
`connect-src 'none'`/`'unsafe-eval'`/an `http(s):` origin appears, or if a
required directive is missing. The privacy page, home stamp and app description
describe `connect-src 'self'` and the same-origin-only wasm.

### Implementation

`packages/tools/src/pdf-password` is one `job` with `runsIn: "worker"` and
**one shared adapter** at `packages/tools/src/_shared/pdfSecurity.ts`. The four
inventory presets are exact:

| Slug                  | Name                     | Category | Also in    | Locked mode |
| --------------------- | ------------------------ | -------- | ---------- | ----------- |
| `pdf-protect`         | Protect PDF              | `pdf`    | `security` | `protect`   |
| `pdf-unlock`          | Unlock PDF               | `pdf`    | `security` | `unlock`    |
| `pdf-change-password` | Change PDF Password      | `pdf`    | `security` | `change`    |
| `pdf-restrict`        | Restrict PDF Permissions | `pdf`    | `security` | `restrict`  |

- **Protect** uses AES-256 and requires both a non-empty user password and an
  explicit non-empty owner password. It never generates an owner password.
- **Unlock** requires the current user or owner password twice; it removes
  standard encryption, refuses a file that is not encrypted, and warns that
  digital signatures are invalidated. It is not a cracker.
- **Change** requires the current **owner** password twice (`--show-encryption`
  distinguishes owner from user), then sets new user and owner passwords and
  the permission flags, rewriting as AES-256.
- **Restrict** uses an empty user password and a required owner password plus
  print/edit/copy toggles. The copy says anyone can open the file and that the
  flags are advisory, not DRM. Accessibility is deliberately not exposed;
  qpdf ignores it for modern encryption.
- **Validation:** passwords are used exactly as typed (no trim, no
  normalisation), max 127 UTF-8 bytes, NUL rejected. Field errors map from qpdf
  status to the password/file field and are shown as error notices; there is no
  password recovery copy or flow. Malformed PDFs, wrong passwords, owner-only
  checks, empty user passwords, cancelled runs and unsupported browsers all
  fail visibly, never silently.
- **Isolation:** the engine runs in the existing pooled job worker. qpdf's
  synchronous CLI runs there, so a cancel terminates that worker (the existing
  `cancelJob` path) and a retry gets a fresh one. Input bytes are copied before
  MEMFS. The qpdf core and wasm are loaded lazily only by this implementation;
  the entry, home and eager catalog budgets are untouched.
- **Secrets:** password fields are `secret: true`: the UI renders
  `type="password"`, and share links omit them even when "Include text values"
  is on. The four presets set `chain: false`, so they do not appear in the
  recipe editor or chain bar and cannot be stacked. At this phase the JobHost
  refused a multi-file run with "This tool handles one file at a time"; the
  later multi-file phase runs several files inside one job while keeping
  `chain: false`, without a stack. Passwords are never put in URL state, logs,
  receipts, Desk metadata, localStorage or IndexedDB by these paths. The
  generated catalog contains field definitions only, with empty defaults.
- **Outputs:** automatic suffixes `-protected`, `-unlocked`, `-changed`,
  `-restricted`; a custom output name is honoured. The first block is the
  output file, followed by encryption/permission stats and the mode's warning
  notice. Receipts contain file names and sizes, never passwords.

### Verification

```sh
pnpm --filter @liteutils/tools exec vitest run src/pdf-password src/_shared/pdfSecurity.test.ts
# 2 files, 33 tests passed (17 adapter + 16 tool)

pnpm --filter @liteutils/flow test
# 4 files, 36 tests passed (6 share tests, including the secret-field case)

pnpm e2e e2e/pdf-password.spec.ts
# 6 passed: protect, no-stack/no-recipe, unlock, change, restrict, cancellation

pnpm e2e e2e/pdf-password-offline.spec.ts
# 1 passed: wasm cached by the service worker, offline protect succeeds

pnpm check
# 20/20 tasks, 1,942 tests (tools 1,565 · web 192 · toolkit 85 · flow 36 ·
# catalog 37 · machines 22 · recipes 5), 0 errors

pnpm catalog:check
# pages 391 · implementations 172 · legacy 0 · recipes 16
pnpm catalog:coverage --check
# ledger balanced · 563 inventory pages · 374 live · 189 uncovered
```

The interop fixtures are generated with pdf-lib and read with **pdf.js
6.5.438** (an independent reader): AES-256, AES-128 and both RC4 revisions
open with the right password and fail with the wrong one; unlock preserves the
text; change makes the old password fail and the new one work; restrict sets
`print`, `extract` and `modify` flags. Poppler `pdftotext` was also used
manually on AES-256, AES-128 and RC4 outputs and extracted the same text. The
regression cases cover wrong password, empty user password, owner-only unlock,
signed-PDF warning, linearized input, non-ASCII/spaces/dashes, the 127-byte
boundary (128 rejected), malformed/empty/non-PDF input and cancellation.

### Catalog, coverage and budgets

`pnpm run catalog` printed **391 pages · 172 implementations · 0 legacy · 16
recipes**. Coverage moved from **370 live / 193 uncovered** to **374 live / 189
uncovered**, status `preset 370 · compatibility 4 · host 15 · new 174 ·
missing 0`, and the ledger balances at `563 = 374 + 189` and
`391 = 375 tools + 16 recipes`.

`pnpm build` passed the static audit: **414 prerender paths** (375 tools · 16
recipes · 14 categories), **409 nested routes finalized**, **1,057 JS chunks
and 824 HTML pages audited**, **1,084 precache entries (6,963.94 KiB)**, and:

| Check                           | Result                                                                                                          | Limit  | Status |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| Entry chunk                     | 18.0 KiB gzip                                                                                                   | 20 KiB | pass   |
| Eager catalog chunk             | 23.1 KiB gzip                                                                                                   | 45 KiB | pass   |
| Eager catalog, projected 578    | 33.2 KiB                                                                                                        | 45 KiB | pass   |
| Eager catalog, projected 700    | 39.9 KiB                                                                                                        | 45 KiB | pass   |
| Lazy search index               | 11.4 KiB gzip actual; 20.5 KiB projected at 700                                                                 | 45 KiB | pass   |
| Home `index.html`               | 63.5 KB                                                                                                         | 120 KB | pass   |
| Any tool `index.html`           | 58.8 KB max (`quote-generator`)                                                                                 | 60 KB  | pass   |
| Implementation chunk            | 4.34 kB gzip (`pdf-password`, Vite; 4,369 B with `gzip -9`); qpdf glue 14.18 kB (Vite; 14,048 B with `gzip -9`) | 60 KiB | pass   |
| PDF engine wasm (lazy)          | 676,222 B (660.4 KiB) with `gzip -9`; 2,200,791 B raw; fetched on first use only                                | —      | pass   |
| Flow engine eager               | 5.58 KiB, unchanged                                                                                             | 8 KiB  | pass   |
| Stack tray                      | 2.68 KiB lazy, unchanged                                                                                        | —      | pass   |
| 20-image main-thread long tasks | `stacks.spec.ts` passed (< 200 ms asserted)                                                                     | <200ms | pass   |
| Largest chunk (informational)   | 175.2 KiB gzip (`vendor-effect`); no §7 limit                                                                   | —      | —      |
| CSP consistency                 | identical on all 410 exported pages and `_headers`                                                              | —      | pass   |

No compute page was added, so the §7 "first block in HTML" budget is unchanged
from Batch 4. The wasm is **not** in the Workbox precache; it is fetched once
and cached by the existing `liteutils-wasm-v1` rule, so first visits do not
download it. The offline E2E proves the second run works with the network off.

### Full end-to-end suite

`pnpm e2e` ran on a fresh **e2e-mode** build served by Playwright's own
`webServer` (`pnpm --filter @liteutils/web build --mode e2e && vite preview
--port 4173 --host 127.0.0.1 --strictPort`, `reuseExistingServer: false`), so
no earlier production preview was reused.

- **First run:** **1,109 passed, 1 failed (15.1 minutes)**. The failure was
  `e2e/pwa.spec.ts:62 PWA home stamp explains 0 REQUESTS`: the new home-page
  copy said "this site's own assets" while the assertion (and the privacy page)
  said "same-origin". The copy was corrected in `d42a1fb`
  (`fix(web): say same-origin in the home privacy stamp`); the focused
  `pnpm e2e e2e/pwa.spec.ts` run then passed **3/3 in 31.7 s**.
- **Final run after the fix:** **1,110 passed, 0 failed (15.3 minutes)**, exit
  code 0, including all six PDF-password tests, the offline wasm test, the
  CSP/PWA checks and the 20-image long-task assertion. Nothing was skipped or
  reported flaky; the only diagnostic was Playwright's slow-file note for
  `catalog.spec.ts` (5.7m).

### Commits

| Commit    | Parent    | Subject                                                          |
| --------- | --------- | ---------------------------------------------------------------- |
| `890b1ee` | `dcab3ae` | `feat(build): add the local PDF security engine foundation`      |
| `4d498ee` | `890b1ee` | `feat(tools): add password protect, unlock, change and restrict` |
| `d42a1fb` | `4d498ee` | `fix(web): say same-origin in the home privacy stamp`            |
| docs      | `d42a1fb` | `docs(plan): record the PDF password tools`                      |

**Other-session commits:** none. HEAD stayed at `dcab3ae` until `890b1ee`,
and every local commit's parent is the previous local commit. `d42a1fb` is
the only addition to the planned three commits; the first full e2e run
required it. The docs commit also carries **Prettier-only** changes to the
seven earlier code/test files (`pdfSecurity.ts`, `pdfSecurity.test.ts`,
`meta.ts`, `pdf-password.test.ts`, `share.test.ts`, `catalog.ts`,
`e2e/pdf-password.spec.ts`). README and this file are content edits; this
file was already outside Prettier's clean set at HEAD, so it was not
reformatted wholesale. The root `pnpm format:check` remains red on the
pre-existing files outside this scope (91 files; 92 `[warn]` lines including
Prettier's summary); no unrelated file was reformatted.

### Residual risks and deferred work

- The wrapper is **unofficial**; npm provenance attests the wrapper's build
  workflow and the tarball digest, but not a reproducible qpdf binary from
  upstream source. The binary does report 12.4.3 and passes the behavioural
  tests above.
- The package README's first line says "12.4.2" and the SBOM's libjpeg version
  field says "6.0.8"; both are metadata nits in an otherwise consistent
  package. Recorded, not patched.
- PDF permissions are advisory by design; the copy says so and the E2E shows a
  restricted file opening without a password.
- `docx-to-pdf` and `pptx-to-pdf` remain deferred with `office-to-pdf`; no
  Batch 5 work was started.

## Phase 8.2 Batch 5: sign-off

- **Date:** 2026-12-08. **Start:** `3f8ce77` at **391 pages · 375 tools ·
  172 implementations · 0 legacy · 16 recipes**, coverage **374 live · 189
  uncovered**. **Finish:** `7963aba` at **421 pages · 404 tools · 182
  implementations · 0 legacy · 17 recipes**, coverage **403 live · 160
  uncovered**. The batch added exactly **29 tool pages and one built-in
  recipe** (30 pages); the ledger balances at
  `563 = 403 live + 160 uncovered` and `421 = 404 tools + 17 recipes`.
- **Groups shipped, in order:**
  1. `recorder`: **screen-recorder, webcam-photo, webcam-recorder**. Local
     `getDisplayMedia`/`getUserMedia` capture with an optional microphone,
     a countdown, quality presets and PNG/JPEG stills. `webcam-photo` is a
     **workspace** rather than the inventory's `job`: a live capture is not a
     file transform, and it has no staged input.
  2. `barcode-generator`: **barcode-generator, ean-barcode, upc-barcode**.
     A dependency-free Code 128, EAN-13 and UPC-A encoder rendered as SVG,
     with checksum digits and EAN/UPC guard bars.
  3. `code-playground`: **css-playground, html-playground,
     javascript-playground**. A local HTML/CSS/JS editor with a sandboxed
     opaque-origin iframe. `HtmlBlock.allowScripts` is opt-in only for these
     pages, so the default block renderer remains script-free.
  4. `image-caption`: **add-caption, add-text-to-image, meme-generator**. A
     canvas job with wrapped caption bands, a font/colour/position picker and
     PNG/JPEG output. `meme-generator` is a **job** rather than the inventory's
     `workspace` because fixed top/bottom text is a batch transform.
  5. `image-combine`: **image-combine, screenshot-stitch-horizontal,
     screenshot-stitch-vertical**. A canvas job for side-by-side and stacked
     screenshots with gap, background and alignment controls.
  6. `key-generator`: **key-pair-generator, rsa-key-generator,
     ssh-key-generator**. WebCrypto Ed25519/ECDSA/RSA generation, PKCS#8/SPKI
     PEM and OpenSSH private/public formatting, plus an SHA-256 fingerprint.
     It is a **job**, not the inventory's `compute`: key generation is async,
     needs no input file and has no synchronous compute value. `chain: false`
     keeps private key material out of recipes and stacks.
  7. `mock-data`: **mock-csv, mock-data-generator, mock-json**. A seeded
     FNV-1a/mulberry32 generator for people, products and orders with column
     selection. `output: "text"` serves both CSV and JSON presets.
  8. `pdf-inspector`: **pdf-inspector, pdf-size-analyzer**. Read-only pdf-lib
     metadata, page sizes, tags, attachments and form fields, plus an encoded
     stream-size breakdown. JSON text output.
  9. `pdf-stamp`: **pdf-add-date, pdf-bates, pdf-header-footer**. Standard-font
     date, sequential Bates and templated header/footer stamping with
     `{page}`, `{pages}`, `{date}` and `{title}`.
  10. `reference`: **ascii-table, git-commands, http-headers-reference**.
      Filterable, copyable reference tables. The ASCII default is the complete
      128-row 7-bit table; its page is **53.8 KB**, inside the 60 KB budget.
- **Built-in recipe:** `pdf-print-pack` chains **PDF Header & Footer → Add
  Page Numbers → Compress PDF**. It adds a dated “Confidential” header, numbers
  every page at the bottom, then compresses the finished document. The recipe
  has a unit test and a public-page E2E that runs a 218-byte PDF through all
  three steps and downloads the resulting 1.3 KB `print.pdf`. The E2E exposed a
  real flow bug: a file-producing job also forwarded its receipt text, so an
  `each` step ran a second time on the receipt and reported “Stage a PDF”.
  `7963aba` forwards only file blocks when a file was actually produced; the
  receipt stays on the result for display.
- **Reclassifications and contract notes:**
  - `webcam-photo` **job → workspace** (live capture, no staged input).
  - `meme-generator` **workspace → job** (fixed text bands work as a batch
    transform).
  - `key-generator` **compute → job** (async WebCrypto, zero input files); the
    three presets keep their inventory names and developer category.
  - `mock-data` is a compute implementation whose CSV and JSON presets share
    one `output: "text"` port; no new file-producing implementation was
    needed.
  - `pdf-remove-metadata` is **deferred and uncovered**. It is assigned to
    `pdf-inspector` in the inventory, but it produces a PDF file while the two
    inspector presets produce text; one implementation cannot honestly declare
    both `produces` types. The row remains in the coverage ledger.
  - `recorder` maps `NotAllowedError`, `SecurityError` and `AbortError` to
    plain permission messages for both the screen and the camera. Playwright
    cannot drive the browser's screen-picker UI, so the E2E covers the camera
    photo path; the denial message has a direct unit test.
  - `code-playground` runs inline page scripts under the existing CSP
    (`script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'`) but `eval` and
    `new Function` remain blocked. The E2E asserts both behaviours.
- **Uncached check:** `TURBO_FORCE=true pnpm check` rebuilt every task with
  **0 cached**: 15/15 typecheck tasks, lint and both guards passed, 20/20 test
  tasks and **2,013 tests** (toolkit 85, recipes 6, flow 36, machines 22, tools
  1,634, web 193, catalog 37).
- **Catalog:** `pnpm run catalog:check` printed **pages 421 · implementations
  182 · legacy 0 · recipes 17**. `pnpm catalog:coverage --check` printed the
  balanced ledger, `missing 0`, status `preset 399 · compatibility 4 · host 16
  · new 144 · missing 0`, and drift `implementation 44 · category 24 · kind 20
  · extra catalog tools 1 (word-count)`.
- **Build and audit:** `TURBO_FORCE=true pnpm build` passed the static audit:
  **439 nested routes finalized, 440 exported pages, 1,109 JS chunks and 884
  HTML pages audited**, CSP identical on all 440 pages, largest chunk **175.3
  KiB gzip** (`vendor-effect`), entry **18.0 KiB**, home **63.5 KB**, largest
  tool page **58.8 KB** (`quote-generator`).
- **§8.3 budgets against §7 limits:**

  | Check                            | Result                                                       | Limit   | Status |
  | -------------------------------- | ------------------------------------------------------------ | ------- | ------ |
  | Entry chunk                      | 18.0 KiB gzip                                                | 20 KiB  | pass   |
  | Eager catalog chunk              | 24.7 KiB gzip                                                | 45 KiB  | pass   |
  | Eager catalog, projected 578     | 33.2 KiB                                                     | 45 KiB  | pass   |
  | Eager catalog, projected 700     | 39.8 KiB                                                     | 45 KiB  | pass   |
  | Lazy search index, projected 700 | 20.6 KiB                                                     | 45 KiB  | pass   |
  | Home `index.html`                | 63.5 KB                                                      | 120 KB  | pass   |
  | Any tool `index.html`            | 58.8 KB max (`quote-generator`)                              | 60 KB   | pass   |
  | Batch 5 implementation chunk     | 4.28 KiB max (`reference`)                                   | 60 KiB  | pass   |
  | Flow engine eager                | 5.58 KiB, unchanged (no engine source changed; the fix is web-side) | 8 KiB   | pass   |
  | Stack tray                       | 2.69 KiB lazy                                                | —       | pass   |
  | Compute first block in HTML      | every deterministic Batch 5 compute page                     | present | pass   |
  | 20-image main-thread long tasks  | e2e test passed                                              | <200 ms | pass   |

  The eager-catalog and search projections are printed and enforced by
  `scripts/audit-build.mjs`; no budget was raised or redefined. The CSP is
  unchanged: `connect-src 'self'`, `script-src 'self' 'unsafe-inline'
  'wasm-unsafe-eval'`, no third-party origins and no `'unsafe-eval'`.
- **Full e2e:** `pnpm e2e` passed **1,180 tests in 15.5 minutes** on the final
  app HEAD. Ports 4173 and 4174 were free before the run; the Playwright
  `webServer` rebuilt and served the e2e-mode preview on :4173 itself
  (`reuseExistingServer: false`), so no stale preview was reused. The run
  covered all **421 page contracts**, all ten Batch 5 E2Es, the `pdf-print-pack`
  chain, `shell.spec.ts`, recipes, stacks, offline, PWA and the dev renderer
  galleries.
- **UI_SPEC §6 and accessibility:** a representative-page pass covered
  **barcode-generator, mock-csv, ascii-table, html-playground, add-caption,
  image-combine, ssh-key-generator, pdf-inspector, pdf-bates and
  screen-recorder** at 1440 px and 390 px, plus `/recipes/pdf-print-pack` at
  both widths. Every page had one H1, exactly one "nothing uploaded" phrase, no
  legacy status or "Press Run" copy, a workspace top ≤120 px at 1440 px, named
  visible buttons and inputs, a fully visible first compute block at 390 px, a
  visible Choose file control for jobs, and a visible Start control for the
  recorder. The first pass found one unnamed switch on the barcode page; the
  shared toggle control now carries its field label as an accessible name
  (`18e5c8d`) and the field-gallery test asserts it. The full shell suite also
  passed the sidebar count, keyboard Tab/⌘K, 1440 px and 390 px checks. The
  Lighthouse baseline was not rerun because the Lighthouse CLI is not a
  repository dependency and no network is used; that limitation is unchanged.
- **Formatting:** every hand-written Batch 5 file passes `prettier --check`;
  the generated `search.json` is emitted by the catalog build. The root
  `pnpm format:check` remains red on **91 pre-existing files** outside this
  batch's paths; no unrelated file was reformatted.
- **Other-session commits:** none arrived after `3f8ce77` during this batch;
  every commit below has the previous local commit as its parent. The working
  tree was clean before the sign-off and is clean after the runs.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject |
  | --------- | --------- | ------- |
  | `fa368d9` | `3f8ce77` | `feat(tools): add screen, webcam and photo capture` |
  | `817e792` | `fa368d9` | `feat(tools): add barcode generator presets` |
  | `5a60fe4` | `817e792` | `feat(tools): add local code playground presets` |
  | `3ee3c9c` | `5a60fe4` | `feat(tools): add image caption presets` |
  | `c334a4c` | `3ee3c9c` | `feat(tools): add image combiner presets` |
  | `cb45422` | `c334a4c` | `feat(tools): add local key generator presets` |
  | `1cda4b9` | `cb45422` | `feat(tools): add seeded mock data presets` |
  | `83974a7` | `1cda4b9` | `feat(tools): add PDF metadata and size inspector` |
  | `ee0fe37` | `83974a7` | `feat(tools): add PDF date, Bates and header stamping` |
  | `daecdee` | `ee0fe37` | `feat(tools): add ASCII, Git and HTTP header references` |
  | `9945a0f` | `daecdee` | `feat(recipes): add the PDF print pack` |
  | `18e5c8d` | `9945a0f` | `fix(web): name toggle controls for assistive tech` |
  | `d42c8ca` | `18e5c8d` | `test(tools): cover recorder permission denial` |
  | `7963aba` | `d42c8ca` | `fix(flow): forward only the declared job output` |
  | docs      | `7963aba` | `docs(plan): record the Batch 5 tools` |

- **Residual risks and deferred work:**
  - `pdf-remove-metadata` stays uncovered until it gets its own file-producing
    implementation; `pdf-inspector` intentionally makes no false file-output
    claim.
  - The screen and webcam recorders use the browser's native capture pickers;
    Playwright cannot automate the screen picker, so only the camera still has
    an E2E capture path. Permission denial is unit-tested and the live paths
    are implemented with `getDisplayMedia`/`getUserMedia`.
  - The recipe inline result keeps the last step's file name (`print.pdf`); the
    recipe's `{name}-print.pdf` naming applies to delivery downloads and stacks.
  - The Lighthouse baseline was not rerun; the repository has no Lighthouse
    dependency and the check has always been recorded as unavailable.


## Phase 8.2 Batch 6: sign-off

- **Date:** 2026-12-08. **Start:** `89bb382` at **421 pages · 404 tools ·
  182 implementations · 0 legacy · 17 recipes**, coverage **403 live · 160
  uncovered**. **Finish:** `35da78b` at **448 pages · 430 tools · 189
  implementations · 0 legacy · 18 recipes**, coverage **429 live · 134
  uncovered**. The batch added exactly **26 tool pages and one built-in
  recipe** (27 pages); the ledger balances at
  `563 = 429 live + 134 uncovered` and `448 = 430 tools + 18 recipes`.
- **Groups shipped, in order:**
  1. `regex-tools`: **regex-escape, regex-match-extractor, regex-splitter**.
     JavaScript regex escaping, match/group extraction and split with the
     pieces kept in order.
  2. `statistics-calculator`: **statistics-calculator,
     percentile-calculator, standard-deviation**. Mean, median, mode, range,
     quartiles, variance and deviation from one list; linear-interpolated
     percentiles; sample or population spread with squared deviations.
  3. `text-to-pdf`: **text-to-pdf, markdown-to-pdf, html-to-pdf**. A4/Letter
     layout with margins, standard fonts and page numbers. This is a compute
     result with an async `actions.pdf` download, not a browser rendering
     engine: Markdown and HTML are mapped to text layout so they cannot bring
     scripts, external resources or CSS.
  4. `timer`: **timer, pomodoro-timer, stopwatch**. A live workspace clock
     with start, pause and reset, focus/break cycles and a count-up stopwatch.
     It has no files and no batch, and `chain: false`.
  5. `video-frames` + `video-inspector`: **video-frames, video-thumbnails,
     video-inspector**. Two jobs because one produces image files and the
     other produces text: frame capture at a chosen start/interval/size, a
     contact-sheet grid, and a duration/size/aspect/codec report.
  6. `audio-trimmer` extension: **audio-fade, audio-volume** presets beside
     the existing **audio-trimmer**. They reuse the waveform, range and WAV
     export; the existing fields, preset and legacy options are unchanged.
  7. `image-effects` + `image-crop` extension: **image-filters** on the
     image-effects job (the existing filter set) and **photo-editor** on the
     image-crop workspace (crop, rotate, brightness, contrast, saturation and
     an `original` ratio). The original crop fields, presets and legacy
     options are unchanged; edit-only controls stay hidden in crop mode.
  8. `svg-optimizer` extension: **svg-inspector** and **svg-tools** modes on
     the compute host. The inspector reads size, viewBox, element counts and
     active-content risks; the viewer renders a local preview. The optimizer
     is unchanged, and **svg-to-png** remains the image job.
  9. `loan-calculator` extension: **emi-calculator, mortgage-calculator** on
     the existing amortization maths, including the extra-payment effect.
  10. `qr-generator` extension: **vcard-qr, wifi-qr** on the existing
      deterministic SVG/PNG QR host, with vCard 3.0 and WIFI payloads.
  11. `pdf-remove-metadata`: a standalone worker job. It clears the Info
      dictionary and optionally deletes the catalog XMP `/Metadata` stream,
      writes a new PDF and explains that signatures no longer validate.
- **Built-in recipe:** `social-card` chains **Social Image Maker → Image
  Resizer → Image Compressor**. It draws a 1200 × 630 card, fixes the delivery
  width, then encodes a WebP with `{name}.webp` naming. The recipe has a unit
  test for its steps and output, the built-ins count moved from 17 to 18, the
  page is in the sitemap, and its public-page E2E runs a PNG through all three
  steps and downloads the result.
- **Reclassifications and contract notes:**
  - **timer, pomodoro-timer, stopwatch: compute → workspace.** A live ticking
    clock cannot be a pure prerendered compute value. The three inventory
    rows keep their slugs, names, categories and copy.
  - **audio-fade, audio-volume: job → workspace.** They are honest timed
    presets on the existing audio-trimmer workspace rather than separate
    one-file batch transforms.
  - **svg-inspector, svg-tools: job → compute.** Reading or previewing SVG
    source has no file output, so one `produces` can stay truthful. The
    file-producing SVG row remains **svg-to-png**.
  - These seven kind changes account for the kind drift moving from **20 to
    27**; no implementation, category or legacy drift was introduced beyond
    the new rows.
  - **video-frames and video-thumbnails output files, video-inspector outputs
    text.** One implementation cannot declare both `produces` types, so the
    batch ships two small jobs instead of a false contract.
  - **text-to-pdf** declares `accepts: ["text", "markdown"]`; `AcceptToken`
    has no `html` token, although the `html-to-pdf` preset parses HTML source
    as text layout.
  - **pdf-remove-metadata** was deferred in Batch 5 because `pdf-inspector`
    produces text. It now has its own file-producing job, so the Batch 5 gap
    is closed rather than hidden behind an alias.
- **Verification:**
  - **Uncached check:** `TURBO_FORCE=true pnpm check` rebuilt every task with
    **0 cached**: 15/15 typecheck tasks, lint and both guards passed, 20/20
    test tasks and **2,070 tests** (tools 1,690 · web 193 · toolkit 85 · flow
    36 · catalog 37 · machines 22 · recipes 7).
  - **Catalog:** `pnpm run catalog:check` printed **pages 448 ·
    implementations 189 · legacy 0 · recipes 18**. `pnpm catalog:coverage
--check` printed the balanced ledger, `missing 0`, status `preset 425 ·
compatibility 4 · host 9 · new 125 · missing 0`, impls `shared 146 ·
catalog-only 43 · inventory-only 117`, and drift `implementation 50 ·
category 24 · kind 27 · extra catalog tools 1 (word-count)`.
  - **Build and audit:** `TURBO_FORCE=true pnpm build` finalized **466 nested
    routes** and audited **467 exported pages, 1,146 JS chunks and 938 HTML
    pages**. The CSP is identical on all 467 pages, every resource is local,
    and no third-party origin or `'unsafe-eval'` was added.
  - **§8.3 budgets against §7 limits:**

    | Check                           | Result                                       | Limit   | Status |
    | ------------------------------- | -------------------------------------------- | ------- | ------ |
    | Entry chunk                     | 18.0 KiB gzip                                | 20 KiB  | pass   |
    | Eager catalog chunk             | 26.0 KiB gzip                                | 45 KiB  | pass   |
    | Eager catalog, projected 578    | 33.0 KiB                                     | 45 KiB  | pass   |
    | Eager catalog, projected 700    | 39.6 KiB                                     | 45 KiB  | pass   |
    | Lazy search index               | 13.1 KiB for 448 pages                       | 45 KiB  | pass   |
    | Lazy search, projected 700      | 20.4 KiB                                     | 45 KiB  | pass   |
    | Home `index.html`               | 63.5 KB                                      | 120 KB  | pass   |
    | Any tool `index.html`           | 58.8 KB max (`quote-generator`)              | 60 KB   | pass   |
    | Batch 6 implementation chunk    | 3.63 KiB max (`image-effects`)               | 60 KiB  | pass   |
    | Flow engine eager               | 5.58 KiB, unchanged (no flow source changed) | 8 KiB   | pass   |
    | Stack tray                      | 2.69 KiB lazy                                | —       | pass   |
    | Compute first block in HTML     | every deterministic Batch 6 compute page     | present | pass   |
    | 20-image main-thread long tasks | e2e test passed                              | <200 ms | pass   |

    No budget was raised or redefined. The eager-catalog and search
    projections are printed and enforced by `scripts/audit-build.mjs`.

  - **Full e2e:** `pnpm e2e` passed **1,246 tests in 17.3 minutes** on
    `35da78b`. Ports 4173 and 4174 were free before the run; the Playwright
    `webServer` rebuilt and served the e2e-mode preview on :4173 itself
    (`reuseExistingServer: false`), so no stale preview was reused. The run
    covered all **448 page contracts**, the new representative E2Es, the
    `social-card` recipe, `shell.spec.ts`, recipes, stacks, offline, PWA and
    the dev renderer galleries.
  - The first sign-off run exposed two real failures, both fixed in separate
    commits: `f5bffde` restored the existing `web-ready-image` assertion to
    `WEBP` (the new social-card test edit had accidentally changed it to
    `smaller`), and `35da78b` removed the two secondary Groups/Text stats rows
    from the SVG inspector's first block so the 390 px result fits without
    scrolling; those counts remain in the per-tag table below it.
  - **UI_SPEC §6 and accessibility:** the full `shell.spec.ts` suite passed at
    1440 px and 390 px, including the sidebar counts, workspace top ≤120 px,
    one "nothing uploaded" proof, no legacy status or "Press Run" copy,
    keyboard Tab/⌘K, the visible file picker and the first compute block at
    390 px (the sweep includes `svg-inspector` and `svg-tools`). A
    representative pass also covered **regex-match-extractor,
    percentile-calculator, markdown-to-pdf, timer, video-frames, audio-fade,
    photo-editor, svg-inspector, emi-calculator, vcard-qr and
    pdf-remove-metadata** at both widths: every page had one H1, exactly one
    "nothing uploaded" phrase, named visible shell buttons, no legacy stamp,
    a workspace top ≤120 px, and a fully visible first compute block, Choose
    files button or workspace control at 390 px. The axe/Lighthouse baseline
    was not rerun because neither is a repository dependency and the check
    uses no network; that limitation is unchanged.
  - **Formatting:** every hand-written Batch 6 file passes `prettier --check`;
    generated catalog files are emitted by the catalog build. The root
    `pnpm format:check` remains red on **91 pre-existing files** outside this
    batch's paths; no unrelated file was reformatted.

- **Other-session commits:** none arrived after `89bb382` during this batch;
  every commit below has the previous local commit as its parent. The working
  tree was clean before the sign-off and is clean after the runs.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject                                                     |
  | --------- | --------- | ----------------------------------------------------------- |
  | `3cedb80` | `89bb382` | `feat(tools): add regex escape, extract and split presets`  |
  | `0c05543` | `3cedb80` | `feat(tools): add statistics calculator presets`            |
  | `671deb7` | `0c05543` | `style(tools): format the new regex and statistics presets` |
  | `5e7fc7b` | `671deb7` | `feat(tools): add text, markdown and HTML to PDF presets`   |
  | `7df3ec0` | `5e7fc7b` | `feat(tools): add countdown, Pomodoro and stopwatch timers` |
  | `318994a` | `7df3ec0` | `feat(tools): add video frame and metadata tools`           |
  | `8f393ba` | `318994a` | `feat(tools): add audio fade and volume presets`            |
  | `da187aa` | `8f393ba` | `feat(tools): add image filters and photo editor presets`   |
  | `3d517c0` | `da187aa` | `feat(tools): add SVG inspector and viewer presets`         |
  | `c386bcf` | `3d517c0` | `feat(tools): add EMI and mortgage calculator presets`      |
  | `facc7e2` | `c386bcf` | `feat(tools): add vCard and Wi-Fi QR presets`               |
  | `4a73045` | `facc7e2` | `feat(tools): add the PDF metadata remover`                 |
  | `1c2942a` | `4a73045` | `feat(recipes): add the social card recipe`                 |
  | `6deea83` | `1c2942a` | `test(e2e): cover the Batch 6 tools`                        |
  | `f5bffde` | `6deea83` | `test(e2e): restore the web-ready image result assertion`   |
  | `35da78b` | `f5bffde` | `fix(tools): keep the SVG inspector answer above the fold`  |
  | docs      | `35da78b` | `docs(plan): record the Batch 6 tools`                      |

- **Residual risks and deferred work:**
  - The `html-to-pdf` preset lays out parsed text; it does not run a browser
    engine, CSS layout or external resources, and the accept tokens remain
    text/markdown because there is no `html` token.
  - The SVG viewer cannot fetch external images, fonts or stylesheets under
    the existing CSP; its FAQ says so. SVG-to-PNG remains the raster job.
  - `pdf-remove-metadata` clears document information and the XMP packet only.
    It does not remove visible content, annotations, attachments or embedded
    thumbnails, and it cannot preserve a digital signature because the bytes
    change.
  - The timer group is deliberately workspace-only: `chain: false` keeps a
    live clock out of recipes and stacks, and there is no file output.
  - The axe/Lighthouse baseline remains unavailable as noted above.

## Phase 8.2 Batch 7: sign-off

- **Date:** 2026-12-08. **Start:** `801721e` at **448 pages · 430 tools ·
  189 implementations · 0 legacy · 18 recipes**, coverage **429 live · 134
  uncovered**. **Finish:** `701702a` at **473 pages · 454 tools · 201
  implementations · 0 legacy · 19 recipes**, coverage **453 live · 110
  uncovered**. The batch added exactly **24 tool pages and one built-in
  recipe** (25 pages); the ledger balances at
  `563 = 453 live + 110 uncovered` and `473 = 454 tools + 19 recipes`.
- **Groups shipped, in order:**
  1. `clamp-generator`: **clamp-generator, responsive-font-calculator**. A CSS
     `clamp()` declaration from a minimum/maximum size and viewport range,
     with the linear value at common widths, a slope readout and validation
     for backwards ranges and inverted sizes.
  2. `dpi-calculator`: **dpi-calculator, resolution-calculator**. Print pixel
     dimensions from a physical size and target DPI, plus the reverse
     resolution and file-footprint checks.
  3. `gif-maker`: **gif-maker, gif-maker-media**. A local animated GIF from
     staged images with frame delay, loop and size controls; `gifenc` runs in
     the worker and no frame leaves the browser.
  4. `html-entities`: **html-entities, html-decode**. Named and numeric entity
     encoding, and decoding back to text without executing markup.
  5. `image-redact`: **image-redact, image-pixelate**. One workspace with a
     region list, draggable placement, blur or pixelate effect, mask colour
     and PNG export. It keeps the original image, hides no locked values and
     deliberately has no batch (`chain: false`).
  6. `office-to-pdf`: **docx-to-pdf, pptx-to-pdf**. One worker job reads a
     `.docx` or `.pptx` OOXML package, keeps heading/paragraph/list or slide
     order and lays the text out with `pdf-lib`. It is a reading copy, not a
     visual Office renderer; no LibreOffice or browser engine is involved,
     and every page states which formatting changes.
  7. `pdf-viewer`: **pdf-viewer, pdf-screenshot**. One workspace with a local
     pdf.js preview. The optional batch renders the chosen page to PNG, so the
     implementation declares `produces: files image` without claiming a
     whole-document raster export.
  8. `ratio-calculator`: **ratio-calculator, proportion-calculator**. Ratio
     simplification and unknown-term proportion solving, including the
     integer and decimal cases.
  9. `text-repeats`: **duplicate-word-finder, repeated-phrase-finder**. Word
     and phrase frequencies with counts and positions, on the existing text
     normalizer.
  10. `timestamp-converter`: **timestamp-converter, unix-timestamp**. Unix
      seconds/milliseconds, ISO and local forms, with auto/seconds/
      milliseconds parsing. Both pages are `nondeterministic` because the
      `unix-timestamp` default is `now`; the prerender carries a skeleton and
      the answer is computed after mount.
  11. `tip-calculator`: **tip-calculator, split-bill**. Tip, total and
      per-person share with optional rounding and a party-size split.
  12. `xml-formatter`: **xml-formatter, xml-validator**. One tokenizer,
      nesting/attribute validator and indenter/minifier; malformed input
      returns an issue table instead of a partial rewrite.
- **Built-in recipe:** `office-handout` chains **Word to PDF → Add Page
  Numbers → Compress PDF**. It converts a `.docx` to a text-laid-out PDF,
  stamps `Page {page} of {pages}` and compresses the finished handout with
  `{name}-handout.pdf` naming. The built-ins count moved from 18 to 19, the
  page is in the sitemap, its unit test covers the three steps and output,
  and the public-page E2E converts, numbers and downloads a Word file.
- **Reclassifications and contract notes:**
  - **image-pixelate, pdf-viewer, pdf-screenshot: job → workspace.** Each pair
    shares one interactive surface; regional redaction and page-by-page PDF
    inspection cannot honestly be one-shot file transforms. The kind drift
    therefore moves from **27 to 30**; implementation drift stays **50**,
    category drift stays **24**, and the extra catalog tool count stays **1
    (word-count)**.
  - **office-to-pdf** is one implementation for both presets. It detects the
    package type from the extension, MIME and OOXML parts, so `docx-to-pdf`
    and `pptx-to-pdf` share the same worker. The output is selectable text;
    images, columns, table borders, headers, footers, speaker notes, colours
    and exact Office fonts are not reproduced. The copy, FAQ and how-to say so
    before a file is chosen.
  - The sign-off exposed a chain-contract gap: declaring Office files as
    `any` made the planner offer the converter as a bridge between unrelated
    image and PDF steps. `AcceptToken` now has **docx** and **pptx**, the
    catalog maps the OOXML MIME types and `.docx`/`.pptx` extensions to them,
    and the Office presets declare exactly those inputs. This restores the
    Images to PDF bridge and routes dropped Office files to the converter.
    `CONTRACTS.md` records the two tokens.
  - **timestamp-converter** is the only new `nondeterministic` compute. Its
    first paint is deliberately a skeleton; the E2E asserts that no live
    answer is present in the prerendered HTML.
  - **image-redact** and **pdf-viewer** keep their batch behaviour explicit:
    redaction has no batch, while the viewer's batch exports one page at a
    time.
- **Verification:**
  - **Uncached check:** `TURBO_FORCE=true pnpm check` exited **0** with
    **0 cached**: 15/15 typecheck tasks, lint and both guards passed, 20/20
    test tasks and **2,154 tests** (tools 1,772 · web 194 · toolkit 85 · flow
    36 · catalog 37 · machines 22 · recipes 8). Lint is warning-only.
  - **Catalog:** `pnpm run catalog:check` printed **pages 473 ·
    implementations 201 · legacy 0 · recipes 19**. `pnpm run
catalog:coverage --check` printed the balanced ledger, `missing 0`,
    status `preset 449 · compatibility 4 · host 9 · new 101 · missing 0`,
    impls `shared 158 · catalog-only 43 · inventory-only 105`, and drift
    `implementation 50 · category 24 · kind 30 · extra catalog tools 1
(word-count)`.
  - **Build and audit:** `TURBO_FORCE=true pnpm build` finalized **491
    nested routes** and audited **492 exported pages, 1,211 JS chunks and 988
    HTML pages**. `pnpm audit:build` passed. The CSP is identical on all 492
    pages: `connect-src 'self'; wasm-unsafe-eval`. Every resource is local and
    no third-party origin was added.
  - **§8.3 budgets against §7 limits:**

    | Check                           | Result                                     | Limit   | Status |
    | ------------------------------- | ------------------------------------------ | ------- | ------ |
    | Entry chunk                     | 18.0 KiB gzip                              | 20 KiB  | pass   |
    | Eager catalog chunk             | 27.5 KiB gzip                              | 45 KiB  | pass   |
    | Eager catalog, projected 578    | 33.3 KiB                                   | 45 KiB  | pass   |
    | Eager catalog, projected 700    | 39.9 KiB                                   | 45 KiB  | pass   |
    | Lazy search index               | 13.8 KiB for 473 pages                     | 45 KiB  | pass   |
    | Lazy search, projected 700      | 20.5 KiB                                   | 45 KiB  | pass   |
    | Home `index.html`               | 63.5 KB                                    | 120 KB  | pass   |
    | Any tool `index.html`           | 58.8 KB max (`quote-generator`)            | 60 KB   | pass   |
    | Batch 7 implementation chunk    | 6.11 KiB max (`image-redact` Workspace)    | 60 KiB  | pass   |
    | Flow engine eager               | 5.72 KiB                                   | 8 KiB   | pass   |
    | Stack tray                      | 2.74 KiB lazy                              | —       | pass   |
    | Compute first block in HTML     | 14 deterministic pages; timestamp skeleton | present | pass   |
    | 20-image main-thread long tasks | e2e test passed                            | <200 ms | pass   |

    No budget was raised or redefined. The eager-catalog and search
    projections are printed and enforced by `scripts/audit-build.mjs`.

  - **Full e2e:** `pnpm e2e` passed **1,319 tests in 17.9 minutes** on
    `701702a`, exit 0. Ports 4173 and 4174 were free before the run; the
    Playwright `webServer` rebuilt and served its own e2e-mode preview on
    :4173 (`reuseExistingServer: false`), so no stale preview was reused. The
    run covered all **473 page contracts**, the new representative E2Es, the
    `office-handout` recipe, shell, recipes, stacks, offline, PWA and the dev
    renderer galleries.
  - The first sign-off run exposed the Office-token bridge regression and
    was fixed in `701702a`; the recipe bridge E2E then passed. The same
    interrupted run recorded one timeout in the pre-existing
    `pdf change-password` test; that test passed individually and in the
    clean full run (3.8 s), so no product change was made for it.
  - **UI_SPEC §6 and accessibility:** the full `shell.spec.ts` suite passed at
    1440 px and 390 px, including the sidebar counts, workspace top ≤120 px,
    one “nothing uploaded” proof per tool page, no legacy stamp or “Press
    Run”, keyboard Tab/⌘K, the visible file picker and the first compute block
    at 390 px. A representative pass covered **clamp-generator,
    dpi-calculator, html-entities, duplicate-word-finder, timestamp-converter,
    tip-calculator, xml-formatter, gif-maker, docx-to-pdf, pptx-to-pdf,
    pdf-viewer, image-redact and the office-handout recipe** at both widths:
    every tool page had one H1, exactly one “nothing uploaded” phrase, named
    visible buttons, a workspace top of 57 px and a fully visible first
    compute block or Choose files control at 390 px; the recipe page had one
    H1 and a visible file input. The privacy strip can sit below the 900 px
    fold on the tallest result columns (the three new compute pages and
    pre-existing pages such as `quote-generator` and
    `statistics-calculator`); the repository's automated §6 check is the
    exactly-once phrase, which passes. The axe/Lighthouse baseline was not
    rerun because neither is a repository dependency; that limitation is
    unchanged.
  - **Formatting:** every hand-written Batch 7 file passes `prettier
--check`; generated catalog files are emitted by the catalog build. The
    root `pnpm format:check` remains red on **91 pre-existing files** outside
    this batch's paths; no unrelated file was reformatted.

- **Other-session commits:** none arrived after `801721e` during this batch;
  every commit below has the previous local commit as its parent. The working
  tree was clean before the sign-off and after the runs.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject                                                         |
  | --------- | --------- | --------------------------------------------------------------- |
  | `bd5c770` | `801721e` | `feat(tools): add the clamp() and responsive font presets`      |
  | `b54bdd6` | `bd5c770` | `feat(tools): add DPI and resolution calculator presets`        |
  | `cd6099f` | `b54bdd6` | `feat(tools): add local GIF maker presets`                      |
  | `8aa9b35` | `cd6099f` | `feat(tools): add HTML entity encoder and decoder presets`      |
  | `23d101b` | `8aa9b35` | `feat(tools): add blur and pixelate redaction workspace`        |
  | `016dba7` | `23d101b` | `feat(tools): add local Word and PowerPoint to PDF text layout` |
  | `d5665a1` | `016dba7` | `feat(tools): add the local PDF viewer and page screenshot`     |
  | `4d4956d` | `d5665a1` | `feat(tools): add ratio and proportion calculator presets`      |
  | `a00f8bf` | `4d4956d` | `feat(tools): add duplicate word and phrase finder presets`     |
  | `26af874` | `a00f8bf` | `feat(tools): add timestamp and Unix time converter presets`    |
  | `a6527c9` | `26af874` | `feat(tools): add tip and split bill calculator presets`        |
  | `98d9148` | `a6527c9` | `feat(tools): add XML formatter and validator presets`          |
  | `bea768b` | `98d9148` | `feat(recipes): add the office handout recipe`                  |
  | `57edbb2` | `bea768b` | `test(e2e): cover the Batch 7 tools and office handout`         |
  | `701702a` | `57edbb2` | `fix(catalog): give Office documents their own chain tokens`    |
  | docs      | `701702a` | `docs(plan): record the Batch 7 tools`                          |

- **Residual risks and deferred work:**
  - No assigned Batch 7 inventory row was deferred: all **24 rows** are live
    presets and `missing 0` remains.
  - The Office converter is a text layout, not a visual replica. Images,
    columns, table borders, headers, footers, speaker notes, colours and exact
    fonts are not reproduced; the original Office file is never changed.
  - `image-redact` exports PNG only and has no batch. `pdf-viewer`'s batch
    exports one selected page at a time, not every page.
  - `timestamp-converter` depends on the visitor's clock for the default
    `now` value and therefore keeps the live answer out of the prerender.
  - The status strip on very tall compute pages can fall below the first
    900 px, as it already does on existing long-result pages; the
    exactly-once phrase check still passes and no shell layout was changed in
    this batch.
  - The axe/Lighthouse baseline remains unavailable as noted above.

## Phase 8.2 Batch 8: sign-off

- **Date:** 2026-12-09. **Start:** `cdbf7d4` at **473 pages · 454 tools ·
  201 implementations · 0 legacy · 19 recipes**, coverage **453 live · 110
  uncovered**. **Finish:** `d238c44` at **494 pages · 474 tools · 216
  implementations · 0 legacy · 20 recipes**, coverage **473 live · 90
  uncovered**. The batch added exactly **20 tool pages and one built-in
  recipe** (21 pages); the ledger balances at `563 = 473 live + 90 uncovered`
  and `494 = 474 tools + 20 recipes`.
- **Rows shipped, in order:**
  1. `image-color-blindness`: **Color Blindness Check (Image)**, extended the
     existing `color-blindness-simulator` compute host with a palette preset.
  2. `color-extractor`: **Color Extractor**, extended `image-palette` with an
     `include` choice and copy-ready CSS/table output.
  3. `contact-sheet`: **Contact Sheet**, one grid job with labels, cell size,
     padding, title and a PNG download.
  4. `image-optimizer`: **Image Optimizer**, extended `image-compress` with a
     long-side cap and a WebP preset.
  5. `image-to-ascii`: **Image to ASCII Art**, one `image-ascii` job with
     width, character set, inversion and character aspect.
  6. `image-split`: **Image Splitter**, row/column tiles with per-tile PNG
     downloads and a grid-preview first block.
  7. `image-viewer`: **Image Viewer**, a local display-only workspace with
     zoom, fit, next/previous and no upload.
  8. `pdf-images`: **Extract PDF Images**, pdf.js operator-list extraction of
     painted rasters, with page, minimum-side, format and prefix controls.
  9. `placeholder-image`: **Placeholder Image Generator**, a local PNG from
     size, colour, text and format controls, with no input file required.
  10. `sprite-sheet-generator`: **Sprite Sheet Generator**, packed frames plus
      a JSON atlas, columns, padding and background colour.
  11. `audio-inspector`: **Audio Inspector**, text-only duration, sample rate,
      channels, peak, RMS and silence readout.
  12. `audio-joiner`: **Audio Joiner**, ordered PCM WAV concatenation with an
      optional gap and result normalisation.
  13. `audio-spectrogram`: **Audio Spectrogram**, a locally rendered PNG
      spectrogram with FFT size, frequency range and colour controls.
  14. `aspect-ratio`: **Aspect Ratio Calculator**, ratio simplification and a
      matching dimension from a new width or height.
  15. `font-inspector`: **Font Preview**, a local preview sheet and PNG export
      with container, size and glyph-count facts read from the font file.
  16. `font-pairing`: **Font Pairing**, three live heading/body specimens per
      mood and copy-ready CSS custom properties, using system font stacks.
  17. `spacing-calculator`: **Spacing Calculator**, a base/ratio step scale
      with px and rem values, CSS variables and CSV export.
  18. `file-size-analyzer`: **File Size Analyzer**, extended `folder-inspector`
      with a file-list view locked to largest-first, totals and shares.
  19. `yaml-formatter`: **YAML Formatter**, a hand-written YAML subset reader
      and writer with two- or four-space indentation and optional key sorting.
  20. `yaml-json`: **YAML ⇄ JSON**, the same implementation with a direction
      switch, one preset for each inventory row.
- **Built-in recipe:** `pdf-image-contact-sheet` chains **Extract PDF Images →
  Contact Sheet**. It extracts every embedded raster from a PDF, then lays the
  images into one labelled grid and downloads `pdf-contact-sheet.png`. The
  built-ins count moved from 19 to 20, the public page is in the sitemap, its
  unit test covers both steps and the output naming, and the E2E extracts a
  real embedded PNG and downloads the finished sheet.
- **Reclassifications and contract notes:**
  - **image-color-blindness: job → compute.** The page checks a pasted or
    extracted palette rather than reading an image file, so it is a preset on
    the existing `color-blindness-simulator` compute host. The row's copy and
    FAQ say that the input is colours, not an image.
  - **image-viewer: job → workspace.** It is a local display surface with
    zoom and paging, no output file and no batch (`chain: false`), so it cannot
    honestly be one-shot file-in/file-out.
  - **color-extractor, image-optimizer and file-size-analyzer are preset
    extensions, not new implementations.** They reuse `image-palette`,
    `image-compress` and `folder-inspector`; the host presets lock the
    irrelevant view/sort fields so only the useful controls remain.
  - **audio-inspector is a new implementation.** The live `audio-waveform`
    host produces an image; the inspector produces text, so extending the
    waveform job would have made one implementation answer two different
    questions.
  - **yaml-formatter and yaml-json share one implementation.** A `mode` field
    selects format, YAML to JSON or JSON to YAML. The reader supports
    mappings, sequences, plain and quoted scalars, comments, flow collections
    and literal/folded block scalars; anchors, aliases, tags and multi-document
    streams return a line-numbered notice. Formatting drops comments and keeps
    date-looking text as strings. The formatter preset locks `mode` to
    `format`; the converter preset defaults to `to-json` but stays switchable.
  - **font-pairing ships no font files and makes no font request.** Each
    specimen starts with a named family and falls back to fonts already on the
    visitor's device. The copy explains that another computer can therefore
    look different.
  - **Inventory discrepancy:** there is no `sprite-sheet` row. The exact row is
    `sprite-sheet-generator` (implementation id `sprite-sheet`), and that slug
    is the live page. The `pdf-images` row repeats `images` in `also_in`; the
    duplicate was omitted rather than emitted twice.
  - The kind drift therefore moves from **30 to 32**; implementation drift
    moves from **50 to 52**, category drift stays **24**, and the extra
    catalog tool count stays **1 (word-count)**.
- **Verification:**
  - **Uncached check:** `TURBO_FORCE=true pnpm check` exited **0** with
    **15/15 typecheck tasks**, both guards and **20/20 test tasks** passing,
    **2,240 tests** (tools 1,857 · web 194 · toolkit 85 · catalog 37 · flow 36
    · machines 22 · recipes 9). Lint is warning-only.
  - **Catalog:** `pnpm run catalog:check` printed **pages 494 ·
    implementations 216 · legacy 0 · recipes 20**. `pnpm run
catalog:coverage --check` printed the balanced ledger, `missing 0`,
    status `preset 469 · compatibility 4 · host 7 · new 83 · missing 0`,
    impls `shared 173 · catalog-only 43 · inventory-only 90`, and drift
    `implementation 52 · category 24 · kind 32 · extra catalog tools 1
(word-count)`.
  - **Build and audit:** `pnpm build` finalized **512 nested routes** and
    audited **513 exported pages, 1,288 JS chunks and 1,030 HTML pages**.
    `pnpm audit:build` passed. The CSP is identical on all 513 pages:
    `connect-src 'self'; wasm-unsafe-eval`. Every resource is local and no
    third-party origin was added.
  - **§8.3 budgets against §7 limits:**

    | Check                           | Result                                        | Limit   | Status |
    | ------------------------------- | --------------------------------------------- | ------- | ------ |
    | Entry chunk                     | 18.0 KiB gzip                                 | 20 KiB  | pass   |
    | Eager catalog chunk             | 28.6 KiB gzip                                 | 45 KiB  | pass   |
    | Eager catalog, projected 578    | 33.1 KiB                                      | 45 KiB  | pass   |
    | Eager catalog, projected 700    | 39.8 KiB                                      | 45 KiB  | pass   |
    | Lazy search index               | 14.5 KiB for 494 pages                        | 45 KiB  | pass   |
    | Lazy search, projected 700      | 20.5 KiB                                      | 45 KiB  | pass   |
    | Home `index.html`               | 63.5 KB                                       | 120 KB  | pass   |
    | Any tool `index.html`           | 58.8 KB max (`quote-generator`)               | 60 KB   | pass   |
    | Batch 8 implementation chunk    | 3.45 KiB max (`yaml-formatter`)               | 60 KiB  | pass   |
    | Flow engine eager               | 5.72 KiB, unchanged (no flow source changed)  | 8 KiB   | pass   |
    | Stack tray                      | 2.74 KiB lazy, unchanged                      | —       | pass   |
    | Compute first block in HTML     | 6 deterministic pages, answer present         | present | pass   |
    | 20-image main-thread long tasks | full e2e stack test passed                    | <200 ms | pass   |

    No budget was raised or redefined. The eager-catalog and search
    projections are printed and enforced by `scripts/audit-build.mjs`. The
    largest Batch 8 tool page is 50.4 KB (`image-color-blindness`), below the
    60 KB per-page limit.
  - **Full e2e:** `pnpm e2e` passed **1,381 tests in 18.1 minutes**, exit 0.
    Ports 4173 and 4174 were free before the run; the Playwright `webServer`
    rebuilt and served its own e2e-mode preview on :4173
    (`reuseExistingServer: false`), so no stale preview was reused. The run
    covered all **494 page contracts**, the new **21 batch-8 E2Es** (one
    representative flow per implementation plus the recipe), shell, recipes,
    stacks, offline, PWA and the dev renderer galleries.
  - **UI_SPEC §6 and accessibility:** the full `shell.spec.ts` suite passed at
    1440 px and 390 px, including the sidebar counts, workspace top ≤120 px,
    one “nothing uploaded” proof per tool page, no legacy stamp or “Press
    Run”, keyboard Tab/⌘K, the visible file picker and the first compute block
    at 390 px. A representative sweep covered **all 20 Batch 8 slugs** at both
    widths: every prerendered page had exactly one H1, exactly one “nothing
    uploaded” phrase, named visible buttons and labelled visible controls, no
    horizontal overflow and no legacy stamp. At 1440 px the workspace top was
    57 px on every page and job Choose files controls sat at 246 px. At 390 px
    every job/workspace file control sat between 348 and 446 px, and every
    compute first block was fully visible without scrolling (the tallest ended
    at 642 px, under the 844 px viewport). The axe/Lighthouse baseline was not
    rerun because neither is a repository dependency and the check uses no
    network; that limitation is unchanged.
  - **Formatting:** every hand-written Batch 8 file passes `prettier --check`;
    generated catalog files are emitted by the catalog build. The root
    `pnpm format:check` remains red on **87 pre-existing files** outside this
    batch's paths (the Batch 7 record listed 91; two touched host files became
    compliant and the rest is pre-existing drift). No unrelated file was
    reformatted.

- **Other-session commits:** none arrived after `cdbf7d4` during this batch;
  every commit below has the previous local commit as its parent. The working
  tree was clean before the sign-off and after the runs.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject                                                              |
  | --------- | --------- | -------------------------------------------------------------------- |
  | `3279b1f` | `cdbf7d4` | `feat(tools): add the image color blindness check preset`            |
  | `c7c33f8` | `3279b1f` | `feat(tools): add the color extractor preset`                        |
  | `81ef1d9` | `c7c33f8` | `feat(tools): add the contact sheet`                                 |
  | `b4bcacb` | `81ef1d9` | `feat(tools): add the image optimizer preset`                        |
  | `ec8c8fb` | `b4bcacb` | `feat(tools): add the image to ASCII art job`                       |
  | `f142858` | `ec8c8fb` | `feat(tools): add the image splitter`                               |
  | `9dd96c1` | `f142858` | `feat(tools): add the local image viewer`                           |
  | `4cf5776` | `9dd96c1` | `feat(tools): add the PDF image extractor`                          |
  | `401643f` | `4cf5776` | `feat(tools): add the placeholder image generator`                  |
  | `c8e1043` | `401643f` | `feat(tools): add the sprite sheet generator`                       |
  | `995aaa3` | `c8e1043` | `feat(tools): add the audio inspector`                              |
  | `e0aa59f` | `995aaa3` | `feat(tools): add the audio joiner`                                 |
  | `6fd507d` | `e0aa59f` | `feat(tools): add the audio spectrogram`                            |
  | `b91647e` | `6fd507d` | `feat(tools): add the aspect ratio calculator`                      |
  | `cbad22a` | `b91647e` | `feat(tools): add the font inspector`                               |
  | `fc98bf5` | `cbad22a` | `feat(tools): add the font pairing preview`                         |
  | `668cc84` | `fc98bf5` | `feat(tools): add the spacing calculator`                           |
  | `b7d6104` | `668cc84` | `feat(tools): add the file size analyzer preset`                    |
  | `2a096f8` | `b7d6104` | `feat(tools): add YAML formatting and JSON conversion presets`      |
  | `f5a42c7` | `2a096f8` | `feat(recipes): add the PDF image contact sheet`                    |
  | `d238c44` | `f5a42c7` | `test(e2e): cover the batch 8 tools and recipe`                     |
  | docs      | `d238c44` | `docs(plan): record the Batch 8 tools`                              |

  `81ef1d9` carried the generated image-optimizer entries one commit before
  its source landed in `b4bcacb`; the tip is consistent and `catalog:check`
  passes on it. No commit was amended, rebased or reset.

- **Residual risks and deferred work:**
  - No assigned Batch 8 inventory row was deferred: all **20 rows** are live
    presets and `missing 0` remains.
  - The YAML implementation is a deliberately small subset. Anchors, aliases,
    custom tags, multi-document streams and comment preservation are out of
    scope; the notice names the limitation instead of guessing.
  - The font samples depend on installed system fonts and can look different
    on another computer; the page ships no webfont.
  - `image-color-blindness` checks a palette, not an image file. Use the colour
    extractor or image palette first when the colours are only available in a
    photo.
  - `image-viewer` is display-only, has no batch and `chain: false`.
  - `file-size-analyzer` uses the metadata the browser exposes; it does not
    read, hash or upload file contents.
  - The axe/Lighthouse baseline remains unavailable as noted above.

## Phase 8.2 Batch 9: sign-off

- **Date:** 2026-12-09. **Start:** `4efffbb` at **494 pages · 474 tools ·
  216 implementations · 0 legacy · 20 recipes**, coverage **473 live · 90
  uncovered**. **Finish:** `5204b1f` at **521 pages · 500 tools · 229
  implementations · 0 legacy · 21 recipes**, coverage **499 live · 64
  uncovered**. The batch added exactly **26 tool pages and one built-in
  recipe** (27 pages); the ledger balances at `563 = 499 live + 64 uncovered`
  and `521 = 500 tools + 21 recipes`. The final commit is a formatting-only
  change to one unit test; the final full e2e ran on `32dc2db`.
- **Rows shipped, grouped by commit:**
  1. `pdf-to-html`: **PDF to HTML**, a new `pdf-text-stats` job. It renders the
     text layer as one escaped HTML section per page, with page selection,
     layout, page headings and a keep-empty option; the document source is also
     available as a code block.
  2. `pdf-rotate`: **Rotate Pages**, a `pdf-page-ops` preset for 90, 180 or 270
     degrees on all or selected pages.
  3. `pdf-reverse`: **Reverse Pages**, the same job with the last page first.
  4. `pdf-duplicate`: **Duplicate Pages**, the same job with copies per page and
     a beside-the-original or at-the-end placement.
  5. `pdf-delete-pages`: **Delete Pages**, a `pdf-split` preset locked to
     `remove`; it writes a new PDF with the named ranges removed.
  6. `pdf-to-text`: **PDF to Text**, a new job with page selection, a separator
     between pages, edge trimming and a download name.
  7. `pdf-presentation`: **PDF Presentation Mode**, a display-only workspace
     with Previous/Next, arrow keys and full screen; it exports nothing.
  8. `pdf-reorder`: **Reorder Pages**, a `pdf-organizer` workspace preset with
     the drag grid, reset, and the same page list for recipes and stacks.
  9. `pdf-annotate`: **PDF Annotator**, a new job that stamps a wrapped note at
     one of nine positions on selected pages and saves a new PDF.
  10. `pdf-editor`: **PDF Editor**, a workspace for one PDF: click the preview
      to place a note, move, rotate, duplicate or delete page cards, then export.
  11. `pdf-studio`: **PDF Studio**, a workspace for several PDFs: arrange the
      combined page cards, rotate, duplicate or delete, then export one file.
  12. `extract-emails`: **Extract Emails**, a `text-extract` preset.
  13. `extract-hashtags`: **Extract Hashtags**, the same compute host with the
      `#` marker toggle.
  14. `extract-mentions`: **Extract Mentions**, the same host with the `@`
      marker toggle.
  15. `extract-numbers`: **Extract Numbers**, the same host for integers,
      decimals and thousands separators.
  16. `extract-phone-numbers`: **Extract Phone Numbers**, the same host with its
      phone-shaped pattern.
  17. `extract-urls`: **Extract URLs**, the same host for http(s) links.
  18. `remove-empty-lines`: **Remove Empty Lines**, a `text-cleaner` preset
      locked to `remove-blank-lines`.
  19. `remove-extra-spaces`: **Remove Extra Spaces**, the same host locked to
      `collapse-spaces`.
  20. `trim-whitespace`: **Trim Whitespace**, the same host locked to `trim`
      with `trimEachLine: true`.
  21. `line-numbers`: **Line Numbers**, a `line-tools` preset with a start value,
      separator and equal-width padding.
  22. `reverse-lines`: **Reverse Lines**, the same host with the line order
      flipped.
  23. `shuffle-lines`: **Shuffle Lines**, a new nondeterministic compute page
      that redraws the order on every recompute and can pin blank lines.
  24. `smart-quotes`: **Smart Quotes to Straight**, a new compute page for curly
      quotes and apostrophes, with dash and ellipsis cleanup off by default.
  25. `strip-html-tags`: **Strip HTML Tags**, a new compute page that removes
      scripts and styles, decodes entities and keeps optional line breaks.
  26. `markdown-editor`: **Markdown Editor**, a compute page that keeps the
      Markdown source with consistent line endings and shows a sanitised
      preview as the second block.
- **Built-in recipe:** `pdf-email-extractor` chains **PDF to Text → Extract
  Emails**. It reads the text layer, collects one copy of each email address and
  downloads `{name}-emails.txt`. The built-ins count moved from 20 to 21, the
  public page is in the sitemap, its unit test covers both steps and the output
  naming, and the E2E uses `e2e/fixtures/pdf-emails.pdf` (two pages, three
  addresses) to run the real chain and download the list. No second recipe was
  added: the other new jobs are single-file transforms, and the page-operation
  and cleanup presets are already composable through Then →.
- **Reclassifications and contract notes:**
  - **pdf-annotate: workspace → job.** The note text, position, page selection,
    size and background are fields, so the page is a one-shot file transform and
    can run in a recipe or stack. Clicking an exact spot remains the PDF
    Editor's job.
  - **pdf-presentation: job → workspace (`chain: false`).** The page is a
    slideshow with continuous keyboard/full-screen navigation and no output
    file, so it cannot honestly be a one-shot job.
  - **pdf-editor and pdf-studio remain workspaces (`chain: false`).** Page-card
    editing and click-placed notes cannot be expressed as fields, and Studio
    combines several files. The editor takes **one** PDF; the CSV's
    `multiple_files=yes` contract for `pdf-editor` is served by `pdf-studio`
    instead.
  - **Five rows are presets on existing hosts, not new implementations.**
    `pdf-delete-pages` extends `pdf-split`; `pdf-reorder` extends
    `pdf-organizer`; `remove-empty-lines`, `remove-extra-spaces` and
    `trim-whitespace` extend `text-cleaner`. Each preset locks the operation and
    hides the irrelevant fields. The cleaner keeps its four-button action
    control; `trim-whitespace` adds the `trimEachLine` toggle rather than a fifth
    operation, so the pinned Text Cleaner contract still passes.
  - **pdf-page-ops groups three rows.** One `mode` field selects rotate, reverse
    or duplicate; the three public presets lock it and expose only the angle,
    page range, copies or placement they need.
  - **text-extract groups six rows.** One `mode` field selects emails, hashtags,
    mentions, numbers, phone numbers or URLs; the shared text, duplicate, sort
    and marker controls stay visible.
  - **line-tools groups two rows.** One `mode` selects numbering or reversal;
    both presets keep the same line editor.
  - **pdf-to-html uses the CSV's proposed `pdf-text-stats` implementation id.**
    The existing `pdf-word-counter` implementation is untouched.
  - **markdown-editor stays compute.** It outputs Markdown source (with the
    sanitised preview as a second block), which is distinct from
    `markdown-preview`, whose answer is HTML.
  - **Inventory naming mismatch:** the CSV slug is `pdf-presentation` and its
    proposed implementation is `pdf-present`. The live slug is
    `pdf-presentation`; the row's page name is "PDF Presentation Mode". No other
    assigned slug differed from its page.
  - **Kind drift moves from 32 to 34** (the two reclassifications above);
    **implementation drift moves from 52 to 69** (+17: six PDF presets on shared
    hosts, six extract presets, two line presets and three cleanup presets);
    category drift stays **24**; the extra catalog tool count stays **1
    (word-count)**.
- **Verification:**
  - **Uncached check:** `TURBO_FORCE=true pnpm check` exited **0** with
    **20/20 tasks** and **0 cached**. All **15/15 typecheck tasks**, the
    XState/Effect inline-effect guard and the toolkit boundary guard (10 toolkit
    files, 229 meta files) passed. The suite ran **2,331 tests** (tools 1,947 ·
    web 194 · toolkit 85 · catalog 37 · flow 36 · machines 22 · recipes 10).
    Lint is warning-only.
  - **Catalog:** `pnpm run catalog:check` printed **pages 521 ·
    implementations 229 · legacy 0 · recipes 21**. `pnpm run
catalog:coverage --check` printed the balanced ledger, `missing 0`, status
    `preset 495 · compatibility 4 · host 7 · new 57 · missing 0`, impls `shared
182 · catalog-only 47 · inventory-only 81`, and drift `implementation 69 ·
category 24 · kind 34 · extra catalog tools 1 (word-count)`. The 26 assigned
    rows moved from `new` to `preset`; coverage moved from 473 live/90 uncovered
    to 499 live/64 uncovered.
  - **Build and audit:** `TURBO_FORCE=true pnpm build` finalized **539 nested
    routes** and audited **540 exported pages, 1,362 JS chunks and 1,084 HTML
    pages**. `pnpm audit:build` passed. The CSP is identical on all 540 pages:
    `connect-src 'self'; wasm-unsafe-eval`. Every resource is local and no
    third-party origin was added.
  - **§8.3 budgets against §7 limits:**

    | Check                           | Result                                          | Limit   | Status |
    | ------------------------------- | ----------------------------------------------- | ------- | ------ |
    | Entry chunk                     | 18.0 KiB gzip                                   | 20 KiB  | pass   |
    | Eager catalog chunk             | 29.9 KiB gzip                                   | 45 KiB  | pass   |
    | Eager catalog, projected 578    | 33.0 KiB                                        | 45 KiB  | pass   |
    | Eager catalog, projected 700    | 39.6 KiB                                        | 45 KiB  | pass   |
    | Lazy search index               | 15.2 KiB for 521 pages                          | 45 KiB  | pass   |
    | Lazy search, projected 700      | 20.4 KiB                                        | 45 KiB  | pass   |
    | Home `index.html`               | 63.5 KB                                         | 120 KB  | pass   |
    | Any tool `index.html`           | 58.8 KB max (`quote-generator`)                 | 60 KB   | pass   |
    | Batch 9 implementation chunk    | 6.34 KiB max (`pdf-editor` workspace)           | 60 KiB  | pass   |
    | Flow engine eager               | 5.59 KiB (5,725 bytes); no engine source change | 8 KiB   | pass   |
    | Stack tray                      | 2.69 KiB lazy (2,756 bytes)                     | —       | pass   |
    | Compute first block in HTML     | 14 deterministic pages; Shuffle is random       | present | pass   |
    | 20-image main-thread long tasks | full e2e stack test passed                      | <200 ms | pass   |

    No budget was raised or redefined. The eager-catalog and search
    projections are printed and enforced by `scripts/audit-build.mjs`. The
    largest shared vendor chunk is `vendor-effect` at 175.3 KB gzip; it is not
    an implementation chunk and is reported separately.

  - **Full e2e:** `pnpm e2e` passed **1,451 tests in 19.6 minutes**, exit 0.
    Ports 4173 and 4174 were free before the run; the Playwright `webServer`
    rebuilt and served its own e2e-mode preview on :4173
    (`reuseExistingServer: false`), so no stale preview was reused. The run
    covered all **521 page contracts**, the new **17 batch-9 E2Es** (one
    representative flow per implementation plus the recipe), shell, recipes,
    stacks, offline, PWA and the dev renderer galleries. The first full run
    caught the Text Cleaner action-control regression and a pre-hydration
    sample click; both were fixed in `bb4a83a` and `32dc2db` before the final
    run. One existing dev cancellation test failed once in that first run and
    passed on its own rerun and in the final run; no source change was made for
    it.
  - **UI_SPEC §6 and accessibility:** the full `shell.spec.ts` suite passed at
    1440 px and 390 px, including the sidebar counts, workspace top ≤120 px,
    one "nothing uploaded" proof per tool page, no legacy stamp or "Press
    Run", keyboard Tab/⌘K, the visible file picker and the first compute block
    at 390 px. A representative sweep covered **all 26 Batch 9 slugs** at both
    widths: **52 checks, 0 failures**. Every page had exactly one H1, exactly
    one "nothing uploaded" phrase, named visible buttons and labelled visible
    controls, no horizontal overflow and no legacy stamp. At 1440 px the
    workspace top was 57 px; at 390 px it was 159 px, every job/workspace file
    control was visible, and every compute first block fitted inside the
    844 px viewport.
  - **Formatting:** every hand-written Batch 9 file passes `prettier --check`;
    generated catalog files are emitted by the catalog build. The root
    `pnpm format:check` remains red on **87 pre-existing files** outside this
    batch's paths. No unrelated file was reformatted.

- **Other-session commits:** none arrived after `4efffbb` during this batch;
  every commit below has the previous local commit as its parent. The working
  tree was clean before the sign-off and after the runs.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject                                                        |
  | --------- | --------- | -------------------------------------------------------------- |
  | `47227d8` | `4efffbb` | `feat(tools): add PDF to HTML conversion`                      |
  | `6abe844` | `47227d8` | `feat(tools): add PDF page rotation, reversal and duplication` |
  | `23a4a69` | `6abe844` | `feat(tools): add the Delete Pages preset`                     |
  | `5335beb` | `23a4a69` | `feat(tools): add PDF to text extraction`                      |
  | `d70cb5d` | `5335beb` | `feat(tools): add PDF presentation mode`                       |
  | `263bf7b` | `d70cb5d` | `feat(tools): add the Reorder Pages preset`                    |
  | `0e60d00` | `263bf7b` | `feat(tools): add field-based PDF annotation`                  |
  | `2504ff7` | `0e60d00` | `feat(tools): add the PDF editor workspace`                    |
  | `644459d` | `2504ff7` | `feat(tools): add the PDF studio workspace`                    |
  | `8b9b8aa` | `644459d` | `feat(tools): add text extraction presets`                     |
  | `24d575d` | `8b9b8aa` | `feat(tools): add dedicated text cleanup presets`              |
  | `dcc3862` | `24d575d` | `feat(tools): add line numbering and reversal`                 |
  | `f625026` | `dcc3862` | `feat(tools): add line shuffling`                              |
  | `c89e06f` | `f625026` | `feat(tools): add smart quote conversion`                      |
  | `3d89208` | `c89e06f` | `feat(tools): add HTML tag stripping`                          |
  | `d14252b` | `3d89208` | `feat(tools): add the Markdown editor`                         |
  | `8e639ba` | `d14252b` | `feat(recipes): add the PDF email extractor`                   |
  | `86ba8f6` | `8e639ba` | `test(e2e): cover the batch 9 tools and recipe`                |
  | `bb4a83a` | `86ba8f6` | `fix(tools): keep the text cleaner action control`             |
  | `32dc2db` | `bb4a83a` | `test(e2e): wait for hydration before sample clicks`           |
  | `5204b1f` | `32dc2db` | `style(tools): format the text cleaner test`                   |
  | docs      | `5204b1f` | `docs(plan): record the Batch 9 tools`                         |

  The generated `index.json` and `search.json` landed with each source commit;
  no generated file was hand-edited. No commit was amended, rebased or reset.

- **Residual risks and deferred work:**
  - No assigned Batch 9 inventory row was deferred: all **26 rows** are live
    pages and `missing 0` remains.
  - `pdf-editor` accepts one PDF by design; use `pdf-studio` to combine several
    files before editing. Both workspaces add notes as page content rather than
    real PDF comments, cannot rewrite existing text, and treat a scan as images
    without OCR.
  - `pdf-annotate` relies on the built-in Helvetica font; emoji and scripts
    outside its coverage return a notice instead of a broken note.
  - `pdf-presentation` is display-only, has no batch and `chain: false`. It can
    only render a PDF it can open without a password.
  - `pdf-to-html` and `pdf-to-text` do not run OCR; a scanned PDF has no text
    layer to convert. The HTML preview renders in a sandboxed iframe and the
    source block is escaped.
  - `shuffle-lines` is deliberately nondeterministic, so it is never
    prerendered and its result is not stable in a URL.
  - `markdown-editor` is not a WYSIWYG editor: the source is the answer and the
    preview is sanitised read-only HTML.
  - The axe/Lighthouse baseline remains unavailable as noted above.

## Phase 8.2 Batch 10: sign-off

- **Date:** 2026-12-09. **Start:** `a9a5025` at **521 pages · 500 tools ·
  229 implementations · 0 legacy · 21 recipes**, coverage **499 live · 64
  uncovered**. **Finish:** `65540f9` at **543 pages · 521 tools · 245
  implementations · 0 legacy · 22 recipes**, coverage **520 live · 43
  uncovered**. The batch added exactly **21 tool pages and one built-in
  recipe** (22 pages); the ledger balances at `563 = 520 live + 43 uncovered`
  and `543 = 521 tools + 22 recipes`. The final commit is a formatting-only
  change to eight source files; the final full e2e ran on `65540f9`.
- **Rows shipped, grouped by commit:**
  1. `base64-decode`: **Base64 Decoder**, a `base64` preset locked to decode
     with the standard, URL-safe and data-URL forms. The encoder page keeps its
     `base64` slug, field ids and defaults.
  2. `hash-generator`: **Text Hash Generator**, a `hash-generate` preset that
     defaults to typed text, with SHA-1, SHA-256, SHA-384, SHA-512 and the
     optional HMAC secret. The file-first page keeps its `hash-generate` slug
     and field ids.
  3. `regex-library`: **Regex Patterns**, a `regex-tester` preset with a
     ready-made library for emails, URLs, phone numbers, dates, UUIDs, IP
     addresses, colours and slugs; the same text, match table and replacement
     fields remain.
  4. `sql-minifier`: **SQL Minifier**, a `sql-formatter` preset locked to
     `minify`; it drops comments and collapses the query onto one line without
     a database connection.
  5. `nanoid-generator`: **Nano ID Generator**, a `uuid-generator` preset for
     the Nano ID format with length 21, the URL-safe alphabet and five IDs by
     default.
  6. `browser-info`: **Browser Info**, a local compute page for the browser,
     engine, system, screen, viewport, pixel ratio, language, time zone and
     device hints this tab reports. It is `chain: false` so a device
     fingerprint cannot enter a saved chain.
  7. `chmod-calculator`: **chmod Calculator**, a compute page that converts
     between octal and symbolic Unix permissions, including the special bits,
     and writes the matching `chmod` command without touching any file.
  8. `code-to-image`: **Code to Image**, a main-thread job that renders a
     snippet or text file into a PNG with line numbers, a dark or light theme
     and local syntax colouring. It uses the device monospace font and a small
     built-in lexer; no font or highlighter is fetched.
  9. `cron-helper`: **Cron Expression Helper**, a compute page that reads a
     five-field expression, translates it to plain English and lists the next
     runs in the chosen time zone.
  10. `golden-ratio`: **Golden Ratio Calculator**, a compute page that finds
      the short side, long side or the split of a golden rectangle from one
      positive measurement.
  11. `grid-calculator`: **8px Grid Calculator**, a compute page that snaps a
      size to the nearest grid step, or rounds down or up, with an 8 px step by
      default and a custom step available.
  12. `http-status`: **HTTP Status Codes**, a compute page that looks up a
      code, name or class, with its meaning and RFC reference.
  13. `jwt-generator`: **JWT Generator / Signer**, a compute page for HS256,
      HS384 and HS512 tokens with a JSON payload. The signing secret is a
      masked `secret` field and is left out of share links; the page is
      `chain: false` and nondeterministic.
  14. `keyboard-tester`: **Keyboard Inspector**, a workspace that shows the
      key, physical code, modifier state and the last eight events. It is
      `chain: false` so a stream of keystrokes cannot be saved as a recipe.
  15. `mime-lookup`: **MIME Type Lookup**, a compute page that maps an
      extension to a media type, or a MIME type to its usual extensions,
      charset and type.
  16. `user-agent`: **User-Agent Inspector**, a local compute page that parses
      a pasted string, or this tab's reported user agent, into browser, engine,
      operating system and device.
  17. `viewport-calculator`: **Viewport Unit Calculator**, a compute page that
      converts between pixels, `vw`, `vh`, `vmin`, `vmax` and `rem` for a
      viewport and root font size you choose.
  18. `whitespace-visualizer`: **Whitespace Visualizer**, a compute page that
      renders spaces, tabs, line endings and non-breaking spaces as visible
      markers, with trailing whitespace marked separately. The marked copy is
      the result and the notice explains each marker; it is not meant to be
      pasted back as source.
  19. `profile-picture-maker`: **Profile Picture Maker**, a job that crops one
      photo into a circle, rounded square or square with a background, optional
      border and PNG, JPEG or WebP output.
  20. `social-image-resizer`: **Social Image Resizer**, a job that resizes one
      image or a batch to common Instagram, X, LinkedIn and Facebook sizes, or
      a custom size, with fill-the-frame or fit-inside fitting and PNG, JPEG or
      WebP output.
  21. `thread-splitter`: **Thread Splitter**, a compute page that packs a
      draft into posts under a character limit, with `1/4` or `1.` numbering or
      none, and an opt-in long-word break.
- **Built-in recipe:** `code-screenshot` chains **Code to Image →
  Social Image Resizer**. It renders the dropped source as a dark code PNG,
  then fits it to a 1080 × 1080 square on a matching background and downloads
  `{name}-social.png`. The built-ins count moved from 21 to 22, the public page
  is in the sitemap, its unit test covers both steps and the output naming, and
  the E2E drops `answer.ts` and runs the real chain to a visible 1080 × 1080
  file. No second recipe was added: the other new jobs are single-file
  transforms, and the social presets are already composable through Then →.
- **Reclassifications and contract notes:**
  - **code-to-image: compute → job.** The product is a PNG, not a text answer,
    and `code` is a field with an optional text file input (`min: 0`). The job
    runs on the main thread because it needs a canvas and the device's font
    metrics.
  - **profile-picture-maker: compute → job.** One image in, one image out, with
    the crop controlled by fields rather than a drag box.
  - **social-image-resizer: compute → job.** It accepts several images and
    writes several files, so the stack entry point and ZIP path are the honest
    home for it.
  - **keyboard-tester: compute → workspace (`chain: false`).** Keystrokes are
    a live event stream, not an editable field; saving the last eight events in
    a recipe would be a privacy leak.
  - **browser-info: compute (`chain: false`, nondeterministic).** It reports
    the current tab and is never prerendered; `chain: false` keeps a fingerprint
    out of saved chains.
  - **jwt-generator: compute (`chain: false`, nondeterministic).** The secret
    is a masked `secret` field and is left out of share links; `chain: false`
    keeps it out of recipes and stacks, and the default token is kept out of
    the static HTML. Only HS256, HS384 and HS512 are supported;
    asymmetric signing would add code and a key-format surface that this page
    does not need.
  - **user-agent and viewport-calculator: local compute only.** Both read or
    accept values in the tab and make no network request.
  - **CSV mismatches reported rather than forced:** the `hash-generator` row
    names the implementation `hash-generator`, but the live file-capable host is
    `hash-generate`; the new preset is "Text Hash Generator" so no existing page
    or name is renamed. `whitespace-visualizer` has `also_in=developer`, which
    duplicates its category, so `alsoIn` is omitted. `code-to-image` has
    `also_in="design social"`, read as `["design", "social"]`.
- **Catalog and coverage:** `pnpm run catalog:check` printed **pages 543 ·
  implementations 245 · legacy 0 · recipes 22** with no diff on a second run.
  `pnpm run catalog:coverage --check` printed the balanced ledger
  `563 = 520 live + 43 uncovered`, status
  `preset 516 · compatibility 4 · host 3 · new 40 · missing 0`, impls
  `shared 198 · catalog-only 47 · inventory-only 65`, and drift
  `implementation 70 · category 24 · kind 38 · extra catalog tools 1
  (word-count)`. Developer is **99/99 live** and Social is **16/16 live**; the
  21 assigned rows moved from `new`/`host` to `preset`, and `missing 0`
  remains. No inventory row was hand-edited; the coverage ledger is generated
  from the CSV and the live catalog.
- **Unit tests:** `TURBO_FORCE=true pnpm check` passed **20/20 tasks with 0
  cached in 18.31 seconds**, running **2,429 tests in 313 files**:
  tools 2,044 · web 194 · toolkit 85 · catalog 37 · flow 36 · machines 22 ·
  recipes 11. That is 98 more tests than Batch 9 (97 tools, 1 recipes). Every
  preset on the five extended hosts runs through `runPresetDefaults`; every new
  compute page has default, known-value and edge/notice tests; the jobs and the
  keyboard workspace are covered through metadata, pure helpers and their
  representative E2E because their result needs a canvas or live events. The
  final style commit also passed `pnpm check` after reformatting eight files.
- **Build and audit:** `pnpm build` wrote 3 static files for **566 prerender
  paths (521 tools, 22 recipes, 14 categories)** and finalized **561 nested
  routes**. `pnpm audit:build` passed: **562 exported pages**, **1,448 JS
  chunks** and **1,128 HTML pages** audited for local-only resources. The CSP
  is identical on all 562 pages: `connect-src 'self'; wasm-unsafe-eval`. No
  third-party origin and no new dependency entered the tree.
- **§8.3 budgets against §7 limits:**

  | Check                            | Result                                          | Limit   | Status |
  | -------------------------------- | ----------------------------------------------- | ------- | ------ |
  | Entry chunk                      | 18.0 KiB gzip                                   | 20 KiB  | pass   |
  | Eager catalog chunk              | 31.2 KiB gzip                                   | 45 KiB  | pass   |
  | Eager catalog, projected 578     | 33.1 KiB                                        | 45 KiB  | pass   |
  | Eager catalog, projected 700     | 39.8 KiB                                        | 45 KiB  | pass   |
  | Lazy search index                | 15.8 KiB for 543 pages                          | 45 KiB  | pass   |
  | Lazy search, projected 700       | 20.4 KiB                                        | 45 KiB  | pass   |
  | Home `index.html`                | 63.5 KB                                         | 120 KB  | pass   |
  | Any tool `index.html`            | 58.8 KB max (`quote-generator`)                 | 60 KB   | pass   |
  | Batch 10 implementation chunk    | 3.37 KiB max (`http-status`)                    | 60 KiB  | pass   |
  | Keyboard workspace chunk         | 2.04 KiB gzip                                   | 60 KiB  | pass   |
  | First compute block in HTML      | 11 of 16 compute pages; 5 nondeterministic     | present | pass   |
  | 20-image main-thread long tasks  | full e2e stack test passed                      | <200 ms | pass   |

  No budget was raised or redefined. The eager-catalog and search projections
  are printed and enforced by `scripts/audit-build.mjs`; the largest shared
  vendor chunk is `vendor-effect` at 175.3 KB gzip and is not an implementation
  chunk. The five pages without a prerendered first block are the deliberate
  nondeterministic ones (`browser-info`, `cron-helper`, `jwt-generator`,
  `nanoid-generator`, `user-agent`), which read the tab, the clock or a random
  source.
- **Full e2e:** `pnpm e2e` passed **1,517 tests in 24.1 minutes**, exit
  0, on `65540f9`. Ports 4173 and 4174 were free before the run; the Playwright
  `webServer` rebuilt and served its own e2e-mode preview on :4173
  (`reuseExistingServer: false`), so no stale preview was reused. The run
  covered all **543 page contracts**, the **21 new tool E2Es**, the code
  screenshot recipe E2E, the Batch 10 shell/accessibility sweep, shell,
  recipes, stacks, offline, PWA and the dev renderer galleries. The first full
  run on `6ba46ee` caught one pre-existing Batch 9 hydration flake (Extract
  Emails showed its empty notice instead of the sample); the same test passed
  on its own rerun, the source was not changed, and the final run was green.
- **UI_SPEC §6 and accessibility:** the Batch 10 sweep covered **all 21 slugs
  at 1440 px and 390 px** in one test, alongside the existing `shell.spec.ts`
  suite. Every page had exactly one H1, exactly one “nothing uploaded” phrase,
  named visible buttons and labelled visible controls, no horizontal overflow
  and no legacy stamp. At 1440 px the workspace top was within 120 px; at
  390 px every compute first block fitted inside the 844 px viewport, every job
  exposed its choose-files control, and the keyboard workspace root was
  visible. The sweep also asserts the JWT page body never contains the typed
  secret and that Browser Info makes no external request.
- **Formatting:** all **81 hand-written Batch 10 files** pass `prettier
  --check`; the eight files that arrived unformatted were fixed in `65540f9`
  without touching behaviour. The root `pnpm format:check` remains red on **84
  pre-existing files**; two of them (`base64/index.ts` and
  `hash-generate/index.ts`) are batch hosts that this batch did not modify.
  No unrelated file was reformatted.
- **Other-session commits:** none arrived after `a9a5025` during this batch;
  every commit below has the previous local commit as its parent. The working
  tree was clean before the sign-off and after the runs.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject                                                  |
  | --------- | --------- | -------------------------------------------------------- |
  | `8addd0b` | `a9a5025` | `feat(tools): add the Base64 Decoder preset`             |
  | `e21766a` | `8addd0b` | `feat(tools): add the text Hash Generator preset`        |
  | `01526ce` | `e21766a` | `feat(tools): add the Regex Patterns library preset`     |
  | `96cc5c2` | `01526ce` | `feat(tools): add the SQL Minifier preset`               |
  | `9abadd0` | `96cc5c2` | `feat(tools): add the Nano ID Generator preset`          |
  | `f2eefc5` | `9abadd0` | `feat(tools): add Browser Info`                          |
  | `654614a` | `f2eefc5` | `chore(catalog): register Browser Info`                  |
  | `e2bf776` | `654614a` | `feat(tools): add the chmod Calculator`                  |
  | `d9ec40c` | `e2bf776` | `feat(tools): add Code to Image`                         |
  | `28f7a19` | `d9ec40c` | `feat(tools): add the Cron Expression Helper`            |
  | `1fb2aa0` | `28f7a19` | `feat(tools): add the Golden Ratio Calculator`           |
  | `51a24f0` | `1fb2aa0` | `feat(tools): add the 8px Grid Calculator`               |
  | `e52a129` | `51a24f0` | `feat(tools): add HTTP Status Codes`                     |
  | `561ee52` | `e52a129` | `feat(tools): add the JWT Generator`                     |
  | `12ca2fa` | `561ee52` | `feat(tools): add the Keyboard Inspector workspace`      |
  | `2e5c88f` | `12ca2fa` | `feat(tools): add MIME Type Lookup`                      |
  | `39edfd5` | `2e5c88f` | `feat(tools): add the User-Agent Inspector`              |
  | `1b1dab2` | `39edfd5` | `feat(tools): add the Viewport Unit Calculator`          |
  | `ec71335` | `1b1dab2` | `feat(tools): add the Whitespace Visualizer`             |
  | `1d9932d` | `ec71335` | `feat(tools): add the Profile Picture Maker`             |
  | `05f656d` | `1d9932d` | `feat(tools): add the Social Image Resizer`              |
  | `7ee5295` | `05f656d` | `feat(tools): add the Thread Splitter`                   |
  | `dfa0a4b` | `7ee5295` | `feat(recipes): add the code screenshot recipe`          |
  | `6ba46ee` | `dfa0a4b` | `test(e2e): cover the batch 10 tools and recipe`         |
  | `65540f9` | `6ba46ee` | `style(tools): format the batch 10 source files`         |
  | docs      | `65540f9` | `docs(plan): record the Batch 10 tools`                  |

  `654614a` is the one catalog follow-up in the batch: `f2eefc5` registered
  Browser Info everywhere except the generated `registry.ts`, and the next
  commit staged the whole generated directory. Every other source commit
  staged `index.json`, `registry.ts` and `search.json` together. No generated
  file was hand-edited, and no commit was amended, rebased or reset.
- **Residual risks and deferred work:**
  - No assigned Batch 10 inventory row was deferred: all **21 rows** are live
    pages and `missing 0` remains.
  - `code-to-image` uses the monospace font already on the device and a small
    built-in lexer, not a full parser; unknown words stay plain. It keeps the
    first 300 lines and refuses an oversized canvas with a notice instead of a
    blank file.
  - `jwt-generator` supports HS256, HS384 and HS512 only. It signs what is
    typed, does not verify a token, and its key is masked but still present in
    the browser's memory while the page is open.
  - `keyboard-tester` sees keys only while the page has focus, and keeps the
    last eight events in memory; it cannot intercept system shortcuts.
  - `browser-info` and `user-agent` report whatever the tab exposes. Privacy
    browsers and extensions may generalise or spoof the user agent, so the
    values are evidence, not proof.
  - `profile-picture-maker` and `social-image-resizer` centre the source in the
    frame; Fill the frame trims the overflow from the centre rather than
    detecting a face. The social sizes are common recommendations that a
    platform can change; Custom covers a different size.
  - `thread-splitter` counts Unicode code points, not a platform's weighted
    count for links or emoji; leave headroom near the limit. Paragraph breaks
    collapse into single spaces, and a long word stays whole unless Split very
    long words is enabled.
  - `cron-helper` reads five-field expressions and lists runs in the chosen
    zone; daylight-saving transitions can move a wall-clock run.
  - `viewport-calculator` assumes linear viewport units and the size entered;
    mobile browser toolbars can change the real viewport after load.
  - The axe/Lighthouse baseline remains unavailable as noted above.
## Phase 8.2 Batch 11: sign-off

- **Date:** 2026-12-09. **Start:** `a95e820` at **543 pages · 521 tools ·
  245 implementations · 0 legacy · 22 recipes**, coverage **520 live · 43
  uncovered** (Utilities 57/84). **Finish:** `16ae57a` at **570 pages · 548
  tools · 267 implementations · 0 legacy · 22 recipes**, coverage **547 live ·
  16 uncovered**, Utilities **84/84 live**, `missing 0`. The batch added exactly
  **27 tool pages and 22 implementations**: the 24 new rows became 22 hosts
  because two coherent pairs share one implementation, and the three extension
  rows joined their existing hosts. The ledger balances at
  `563 = 547 live + 16 uncovered` and `570 = 548 tools + 22 recipes`; the
  remaining 16 uncovered rows are the Business batch, outside this scope.
- **Rows shipped, grouped by commit and by host:**
  1. `add-days`: **Add / Subtract Days**, a new preset of the live
     `date-difference` host. The host gained a `mode` field (`difference` /
     `add`), an amount, a unit and a direction; the existing `date-difference`
     preset keeps its slug, fields, defaults and `legacyOptions`, and the new
     preset locks `mode: "add"` so the difference fields stay hidden.
  2. `percentage-change`: **Percentage Change**, a new preset of the live
     `percentage-calculator` host, locked to `mode: "change"`. No existing field
     or preset changed.
  3. `world-clock`: **World Clock**, a new preset of the live
     `timezone-converter` host, locked to `mode: "world"` with a twelve-city
     grid. The existing converter keeps its defaults and extra-zone field.
  4. `average-calculator` + `weighted-average`: one `average-calculator` host
     with a mode selector, a simple value list and a weighted value/weight
     list. Both rows are presets; the second locks `mode: "weighted"`.
  5. `bytes-converter`: **Bytes Converter**, decimal KB/TB and binary KiB/TiB in
     one table.
  6. `cagr-calculator` + `rule-of-72`: one `cagr-calculator` host with a mode
     selector. CAGR solves the rate from start/end/years; Rule of 72 solves the
     doubling time from a rate and compares the shortcut with the exact answer.
  7. `calorie-calculator`: **Calorie Calculator (TDEE)**, Mifflin-St Jeor BMR
     and five activity levels, with metric and imperial inputs.
  8. `discount-calculator`: **Discount Calculator**, sale price, savings and
     tax applied after the discount.
  9. `electricity-cost-calculator`: **Electricity Cost Calculator**, watts and
     hours to kWh and money.
  10. `exponent-calculator`: **Exponent & Root Calculator**, powers and any
      root with domain checks.
  11. `factorial-calculator`: **Factorial Calculator**, exact BigInt values
      capped at 1,000.
  12. `fraction-calculator`: **Fraction Calculator**, exact rational
      add/subtract/multiply/divide with mixed and decimal previews.
  13. `freelance-rate-calculator`: **Freelance Rate Calculator**, income,
      expenses, tax reserve and billable hours to hourly/day/week rates.
  14. `fuel-cost-calculator`: **Fuel Cost Calculator**, imperial mpg and metric
      L/100 km with a round-trip option.
  15. `gcd-lcm`: **GCD & LCM Calculator**, up to twelve integers capped at 10¹²
      each, with running values.
  16. `inflation-calculator`: **Inflation Calculator**, an average rate or two
      CPI values, future cost and purchasing power.
  17. `logarithm-calculator`: **Logarithm Calculator**, base 10, natural, base 2
      or custom, with an exponential check.
  18. `modulo-calculator`: **Modulo Calculator**, truncated and floored
      remainder conventions side by side.
  19. `prime-checker`: **Prime Number Checker**, deterministic trial division
      capped at 10¹², with factorisation and small-divisor remainders.
  20. `quadratic-solver`: **Quadratic Equation Solver**, real, repeated and
      complex roots plus the vertex and a sign table.
  21. `scientific-calculator`: **Scientific Calculator**, a local
      recursive-descent expression parser, no `eval` and no `new Function`.
  22. `scientific-calculator-pro`: **Scientific Calculator Pro**, up to twenty
      expressions with named `x`, `y` and `z` variables, sharing the tested
      parser with the standard page.
  23. `simple-interest`: **Simple Interest**, I = P × r × t, with a yearly
      table and no compounding.
  24. `sip-calculator`: **SIP Calculator**, a deterministic monthly loop with an
      optional lump sum and annual step-up.
  25. `time-calculator`: **Time Calculator**, add/subtract durations, between
      two clock times, or decimal hours to h:mm:ss.
- **Grouping decisions and why:**
  - `average-calculator` + `weighted-average` share one statistics engine and
    one list editor; the mode chooses which list is visible, and the two presets
    keep their own locked intent. Separate hosts would duplicate the mean,
    median, mode and table code.
  - `cagr-calculator` + `rule-of-72` are the same compound-growth question from
    opposite ends: one finds the rate from endpoints, the other estimates the
    doubling time from a rate. The Rule of 72 page also shows the exact
    `ln 2 / ln(1 + r)` answer, which is the CAGR at a doubling horizon.
  - Everything else stayed separate because the operands and domains differ
    (bytes vs money vs time vs rationals), and merging would add hidden modes
    rather than remove duplication. `scientific-calculator` and
    `scientific-calculator-pro` share `packages/tools/src/_shared/expression.ts`
    and its tests but remain separate hosts: Pro adds multi-line evaluation and
    variables, not just a default value.
- **Kind re-check (§8):** all 27 assigned rows are pure functions of their
  fields and remain `compute`; **no row was reclassified**. The specific
  re-checks that mattered:
  - `world-clock` is a deterministic chosen-instant world-clock converter, not
    a ticking widget. It does not read `ctx.now`; the date and time fields are
    explicit inputs. This keeps `timezone-converter` prerendered and avoids
    marking a deterministic host nondeterministic for one preset. A live
    ticking clock is deliberately not claimed in the copy.
  - `inflation-calculator`, `sip-calculator`, `cagr-calculator` and
    `simple-interest` are deterministic: they read only their fields, never the
    clock or a random source, and their examples and tests use fixed values.
  - `scientific-calculator` and `scientific-calculator-pro` are compute, not
    workspace: the expression is a field and the answer is a number. The
    parser is local, so the CSP keeps its `script-src 'self' 'unsafe-inline'
'wasm-unsafe-eval'` policy.
  - `fraction-calculator` is compute: exact BigInt rational arithmetic runs
    synchronously and returns a fraction; it does not need a worker or a file.
- **CSV confirmation and mismatches:** every assigned slug, name, category and
  `also_in` was read from `docs/plan/tool-inventory.csv` before writing code.
  Names were used as carried (`Average Calculator`, `Weighted Average`, `CAGR
Calculator`, `Rule of 72`, `Calorie Calculator (TDEE)`, `Exponent & Root
Calculator`, `GCD & LCM Calculator`, `Prime Number Checker`, `Quadratic
Equation Solver`, `Scientific Calculator Pro`). `scientific-calculator`
  carries `also_in=business`, so its preset includes `["business"]`; all other
  Batch 11 rows carry no `also_in`. **No slug, name, category or `also_in`
  mismatch was found.** The two groupings are implementation decisions, not
  renamed CSV rows: all 27 slugs exist exactly once as presets.
- **Correctness and caps:**
  - Every implementation has default, at least two known-value and edge tests.
    Bad input returns a notice; no test allows `NaN` or `Infinity` into a
    result block. The compute functions guard non-finite values, division by
    zero, out-of-domain roots and logarithms, negative amounts and overflow.
  - `prime-checker` caps the input at 10¹² and uses deterministic trial
    division; `factorial-calculator` caps `n` at 1,000 and uses BigInt;
    `gcd-lcm` caps the list at 12 numbers and each value at 10¹²;
    `logarithm-calculator` caps the value at 1e-12…1e15 and a custom base at
    1e-4…1e6. The scientific parser caps a line at 500 characters, 500 tokens,
    64 nesting levels and 10 function arguments; factorial is capped at 170
    inside an expression.
  - `fraction-calculator` keeps exact rational arithmetic for integers,
    fractions, mixed numbers and finite decimals, and states in its copy and
    notice that the decimal line is a twelve-place preview. `0.1 + 0.2` is
    tested as exactly `3/10`.
  - The scientific parser grammar is stated in both presets' FAQ: numbers,
    `pi`/`e`/`tau`/`phi`, `+ − × ÷ % ^ !`, parentheses, and the listed
    functions with explicit parentheses. Implicit multiplication is not
    supported. There is no `eval`, no `new Function` and no network.
- **Catalog and coverage:** `pnpm run catalog:check` printed **pages 570 ·
  implementations 267 · legacy 0 · recipes 22** with no diff on a second run.
  `pnpm run catalog:coverage --check` printed the balanced ledger
  `563 = 547 live + 16 uncovered`, status
  `preset 543 · compatibility 4 · host 0 · new 16 · missing 0`, impls
  `shared 220 · catalog-only 47 · inventory-only 43`, and drift
  `implementation 72 · category 24 · kind 38 · extra catalog tools 1
(word-count)`. Utilities is **84/84 live**; the 27 assigned rows moved from
  `new`/`host` to `preset`.
- **Unit tests:** `TURBO_FORCE=true pnpm check` passed **20/20 tasks with 0
  cached in 23.50 seconds**, running **2,570 tests in 336 files**: tools 2,185 ·
  web 194 · toolkit 85 · catalog 37 · flow 36 · machines 22 · recipes 11. The
  141 new tests cover every preset's `runPresetDefaults`, the shared expression
  parser, exact fractions, BigInt factorial/GCD paths and every notice/edge
  case above.
- **Build and audit:** `pnpm build` wrote 3 static files for **593 prerender
  paths (548 tools, 22 recipes, 14 categories)** and finalized **588 nested
  routes**. `pnpm audit:build` passed: **589 exported pages**, **1,572 JS
  chunks** and **1,184 HTML pages** audited for local-only resources. The CSP is
  identical on all 589 pages: `connect-src 'self'; wasm-unsafe-eval`. No
  third-party origin and no new dependency entered the tree.
- **§8.3 budgets against §7 limits:**

  | Check                           | Result                               | Limit   | Status |
  | ------------------------------- | ------------------------------------ | ------- | ------ |
  | Entry chunk                     | 18.0 KiB gzip                        | 20 KiB  | pass   |
  | Eager catalog chunk             | 32.9 KiB gzip                        | 45 KiB  | pass   |
  | Eager catalog, projected 578    | 33.3 KiB                             | 45 KiB  | pass   |
  | Eager catalog, projected 700    | 40.0 KiB                             | 45 KiB  | pass   |
  | Lazy search index               | 16.8 KiB for 570 pages               | 45 KiB  | pass   |
  | Lazy search, projected 700      | 20.6 KiB                             | 45 KiB  | pass   |
  | Home `index.html`               | 63.5 KB                              | 120 KB  | pass   |
  | Any tool `index.html`           | 58.8 KB max (`quote-generator`)      | 60 KB   | pass   |
  | Batch 11 implementation chunk   | 3.62 KiB max (`fraction-calculator`) | 60 KiB  | pass   |
  | Scientific parser shared chunk  | 2.74 KiB shared + 1.55/2.56 KiB      | 60 KiB  | pass   |
  | First compute block in HTML     | 27 of 27 new pages                   | present | pass   |
  | 20-image main-thread long tasks | full e2e stack test passed           | <200 ms | pass   |

  No budget was raised or redefined. The eager-catalog and search projections
  are printed and enforced by `scripts/audit-build.mjs`. The largest shared
  vendor chunk is `vendor-effect` at 175.3 KB gzip and is not an implementation
  chunk. Unlike the Batch 10 set, none of the new pages is nondeterministic:
  `world-clock` uses an explicit moment, and the interest projections use only
  their fields.

- **Full e2e:** `pnpm e2e` passed **1,597 tests in 23.9 minutes**, exit 0, on
  `16ae57a`. Ports 4173 and 4174 were free before the run; the Playwright
  `webServer` rebuilt and served its own e2e-mode preview on :4173
  (`reuseExistingServer: false`), so no stale preview was reused. The run
  covered all **570 page contracts**, the **26 new Batch 11 tests** (25 implementation E2Es plus the 27-page sweep), the
  Batch 11 1440/390 sweep, the twenty-image stack long-task test, shell,
  recipes, stacks, offline, PWA, jobs and the dev renderer galleries.
- **UI_SPEC §6 and accessibility:** the Batch 11 sweep covered **all 27 slugs
  at 1440 px and 390 px** in one test. Every page had exactly one H1, exactly
  one “nothing uploaded” phrase, named visible buttons and labelled visible
  controls, no horizontal overflow and no legacy stamp. At 1440 px the
  workspace top was within 120 px; at 390 px every first compute block fitted
  inside the 844 px viewport. The sweep passed in both the scoped run and the
  full suite.
- **Built-in recipe:** **none added.** The Batch 11 pages are calculators whose
  output is a number or a formatted text line. There is no honest file-to-file
  or text-to-text chain among them: `simple-interest` and `compound-interest`
  answer different questions, `bytes-converter` produces a size rather than a
  file, and the scientific pages produce a scalar. Adding a recipe that only
  reformats one number would be filler; §8.3 says to record that rather than
  invent one. The 22 built-in recipes are unchanged.
- **Formatting:** every hand-written Batch 11 file passes `prettier --check`.
  The root `pnpm format:check` remains red on the same **84 pre-existing
  files** outside this batch; no unrelated file was reformatted.
- **Other-session commits:** none arrived during this batch. HEAD was
  `a95e820` at the start; every commit below has the previous local commit as
  its parent, and the working tree was clean before the sign-off.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject                                                        |
  | --------- | --------- | -------------------------------------------------------------- |
  | `68b90ca` | `a95e820` | `feat(tools): add the Add / Subtract Days preset`              |
  | `3c53bdd` | `68b90ca` | `feat(tools): add the Percentage Change preset`                |
  | `83c7f30` | `3c53bdd` | `feat(tools): add the World Clock preset`                      |
  | `79947ff` | `83c7f30` | `feat(tools): add the Average Calculator and Weighted Average` |
  | `5f2cc59` | `79947ff` | `feat(tools): add the Bytes Converter`                         |
  | `5ff3fed` | `5f2cc59` | `feat(tools): add the CAGR Calculator and Rule of 72`          |
  | `820412e` | `5ff3fed` | `feat(tools): add the Calorie Calculator`                      |
  | `6878f19` | `820412e` | `feat(tools): add the Discount Calculator`                     |
  | `0fa05ba` | `6878f19` | `feat(tools): add the Electricity Cost Calculator`             |
  | `2889ea8` | `0fa05ba` | `feat(tools): add the Exponent and Root Calculator`            |
  | `c8dd91c` | `2889ea8` | `feat(tools): add the Factorial Calculator`                    |
  | `93c179f` | `c8dd91c` | `feat(tools): add the Fraction Calculator`                     |
  | `78bff43` | `93c179f` | `feat(tools): add the Freelance Rate Calculator`               |
  | `ae51251` | `78bff43` | `feat(tools): add the Fuel Cost Calculator`                    |
  | `4ed0f96` | `ae51251` | `feat(tools): add the GCD and LCM Calculator`                  |
  | `53716e4` | `4ed0f96` | `feat(tools): add the Inflation Calculator`                    |
  | `7f68f34` | `53716e4` | `feat(tools): add the Logarithm Calculator`                    |
  | `8c06bc4` | `7f68f34` | `feat(tools): add the Modulo Calculator`                       |
  | `c0df26f` | `8c06bc4` | `feat(tools): add the Prime Number Checker`                    |
  | `cf36322` | `c0df26f` | `feat(tools): add the Quadratic Equation Solver`               |
  | `dd720ef` | `cf36322` | `feat(tools): add the Scientific Calculator`                   |
  | `654aa1e` | `dd720ef` | `feat(tools): add the Scientific Calculator Pro`               |
  | `b4af555` | `654aa1e` | `feat(tools): add the Simple Interest Calculator`              |
  | `3b9553b` | `b4af555` | `feat(tools): add the SIP Calculator`                          |
  | `1287749` | `3b9553b` | `feat(tools): add the Time Calculator`                         |
  | `16ae57a` | `1287749` | `test(e2e): cover the batch 11 tools`                          |
  | docs      | `16ae57a` | `docs(plan): record the Batch 11 tools`                        |

  Every source commit staged only its implementation, tests and the regenerated
  files it changed (`index.json`, `search.json`, and `registry.ts` when the
  implementation was new). No generated file was
  hand-edited, and no commit was amended, rebased or reset.

- **Residual risks and deferred work:**
  - No assigned Batch 11 inventory row was deferred: all **27 rows** are live
    pages and `missing 0` remains. The 16 uncovered rows are Business, the next
    batch.
  - `world-clock` shows a chosen moment, not a ticking current time. This is a
    deliberate deterministic choice; a live clock would mark the whole
    `timezone-converter` host nondeterministic and remove its prerendered first
    block.
  - `calorie-calculator` is an estimate from Mifflin-St Jeor, not medical
    advice; it does not model body composition, medication or pregnancy.
  - `freelance-rate-calculator` uses one combined tax reserve and treats
    expenses as revenue needs, not as a full tax return.
  - `inflation-calculator` does not fetch CPI data; CPI mode compares two values
    the visitor enters, which keeps it offline and deterministic.
  - `sip-calculator`, `cagr-calculator` and `inflation-calculator` assume a
    steady rate; real returns vary and the copy says so.
  - `scientific-calculator-pro` variables are limited to `x`, `y` and `z`, and
    a variable value cannot reference another variable. Each line is capped at
    500 characters and twenty lines.
  - `fraction-calculator` accepts at most 16 digits per decimal and 32
    characters per operand; the exact fraction remains the answer.
  - `prime-checker` caps at 10¹², `factorial-calculator` at 1,000!,
    `gcd-lcm` at 12 values of 10¹², and `logarithm-calculator` at 1e-12…1e15.
  - The axe/Lighthouse baseline remains unavailable as noted above.

## Phase 8.2 Batch 12: sign-off

- **Date:** 2026-12-09. **Start:** `8895da1` at **570 pages · 548 tools ·
  267 implementations · 0 legacy · 22 recipes**, coverage **547 live · 16
  uncovered** (Business 5/21). **Finish:** `568e630` at **586 pages · 564 tools ·
  273 implementations · 0 legacy · 22 recipes**, coverage **563 live · 0
  uncovered**, Business **21/21 live**, `missing 0`. The final ledger is
  balanced at **563 = 563 live + 0 uncovered** and **586 = 564 tools + 22
  recipes**. This batch added exactly **16 tool pages and 6 implementations**:
  six document rows joined the live `invoice-generator` host, `packing-slip`
  is a new quantities-only document host, and the five advertising rows share
  one `ad-metrics` host. The four remaining Business calculators are separate
  hosts. No inventory row was deferred or faked.
- **Rows shipped, grouped by commit and by host:**
  1. `bill-generator`, `credit-note`, `expense-report`, `invoice-hours`,
     `proforma-invoice`, `purchase-order`: six new presets of the live
     `invoice-generator` host. The host gained a locked `documentType` selector,
     per-type party/reference fields (`vendorName`, `employeeName`,
     `billNumber`, `creditNoteNumber`, `reportNumber`, `proformaNumber`,
     `poNumber`), optional document-label support in the shared renderer, and a
     template-limitation notice for the new presets. The existing
     `invoice-generator` slug, field ids (`clientName`, `invoiceNumber`,
     `date`, `lineItems`, `taxPercent`, `discountPercent`, `notes`), defaults
     (`INV-104`, `Acme Studio`, `2026-12-04`, the three line items, 20% tax),
     output filename (`invoice-inv-104.pdf`), primary text, total (`$1,818.00`)
     and `legacyOptions` mapping are unchanged. The invoice preset now locks
     `documentType: "invoice"` so the added selector stays hidden.
  2. `packing-slip`: new `packing-slip` implementation. It is a packing-list
     contract, not an invoice: whole-unit quantities, no unit prices, no tax,
     no discount and no totals. It reuses `_shared/document.ts` with the new
     optional `showPrices: false`, `quantityLabel` and `unitLabel` columns, so
     there is still one document renderer rather than a parallel one.
  3. `cpc-calculator`, `cpm-calculator`, `ctr-calculator`, `roas-calculator`,
     `conversion-rate`: one `ad-metrics` implementation with five locked modes.
     They share the spend, click, impression, conversion and revenue inputs,
     the zero-denominator rules, the currency selector and the same rounding
     notice.
  4. `break-even-calculator`: separate host. Fixed costs, variable cost per
     unit and price produce exact and rounded-up units, break-even revenue,
     contribution margin and a volume table.
  5. `commission-calculator`: separate host. Sale amount, commission rate and
     agent split produce gross commission, agent share and brokerage share.
  6. `markup-calculator`: separate host. Cost and markup produce price, profit
     and margin. It stays separate from the live `profit-margin` page because
     the direction is the inverse (price from cost + markup rather than margin
     from cost + price), and adding a mode to a signed-off host would change
     its field state for one input.
  7. `revenue-calculator`: separate host. Whole units, price and refunds
     produce gross revenue, net revenue and average per unit, including a
     deliberately negative net when refunds exceed sales.
- **Grouping decisions and why:**
  - The six document rows share the same line-item, tax/discount, totals and
    PDF contract as the existing invoice page. Extending that host keeps the
    same renderer, PDF action, filename rules and `legacyOptions` path. The
    `packing-slip` contract genuinely differs (quantities only, no money), so
    it is a new host that still uses the shared renderer.
  - The five advertising formulas are the same arithmetic over one shared
    input set. One host with a locked mode avoids five copies of the
    division-by-zero and whole-count rules. The pages remain five distinct
    presets with their own slugs, copy, examples and FAQs.
  - `break-even`, `commission`, `markup` and `revenue` stay separate: their
    operands, domain checks and explanations differ, and merging them would
    add hidden modes rather than remove duplication.
- **Kind re-check (§8):**
  - `invoice-hours` is the one reclassification: the CSV says `job` with
    `accepts: image` and `proposed_impl: document-generator`, but there is no
    file or OCR input in the contract. The visitor enters hours and an hourly
    rate, and the existing document host is `compute`; it is now a `compute`
    preset. The page copy and FAQ say explicitly that there is no timesheet
    upload. All other 15 rows remain `compute`; `packing-slip` is a pure
    function of its fields, not a job.
  - **Recorded mismatch:** the `invoice-hours` row's `proposed_impl` is
    `document-generator`, and the coverage report groups it under that label,
    while the row slug is `invoice-hours`. The live page is a preset of
    `invoice-generator`, which is the shared document host. No `document-generator`
    implementation was created. This is the expected coverage heuristic drift,
    not a renamed slug; `invoice-hours` is live at its own slug.
  - **CSV confirmation:** every assigned slug, name, category and `also_in`
    was read from `docs/plan/tool-inventory.csv` before writing code. Names are
    carried as `Simple Bill Generator`, `Break-even Calculator`, `Commission
Calculator`, `Conversion Rate Calculator`, `CPC Calculator`, `CPM
Calculator`, `Credit Note`, `CTR Calculator`, `Timesheet to Invoice`,
    `Expense Report`, `Markup Calculator`, `Packing Slip`, `Proforma Invoice`,
    `Purchase Order Generator`, `Revenue Calculator` and `ROAS Calculator`.
    All are `business` and all have an empty `also_in`. **No slug, name,
    category or `also_in` mismatch was found.**
- **Correctness, honesty and input handling:**
  - Every business document is presented as a printable template filled with
    the visitor's own figures. The new presets carry a page FAQ and a result
    notice saying they are not tax, legal or accounting advice and are not
    certified as compliant with any jurisdiction. The bill, credit note,
    expense report, hourly invoice, proforma, purchase order and packing slip
    all state their specific limits: no automatic invoice reduction, no
    receipts attached, no carrier/customs contract, no payment demand, and no
    binding purchase contract.
  - Money is explicitly US dollars (USD) throughout the document host and is
    formatted to cents. Line amounts are rounded to cents; discount and tax are
    calculated from the unrounded subtotal and displayed to cents, and the FAQ
    says a displayed total can differ by one cent from adding rounded lines.
    Packing slip quantities are whole units with no money at all.
  - The advertising calculators are deterministic: they read only their fields
    and never the clock or a random source. Zero, negative, fractional,
    non-numeric and impossible inputs return a notice, never `NaN` or
    `Infinity`: zero spend/clicks/impressions for the dividing modes, clicks
    above impressions, conversions above clicks, negative amounts, and
    non-finite values are all handled. Money uses the selected currency's
    standard minor units; per-unit costs below one cent keep six significant
    digits, and rates use up to four decimal places. The same policy is stated
    in each page's FAQ.
  - `break-even-calculator` requires a price above variable cost, caps exact
    units at `Number.MAX_SAFE_INTEGER`, rounds practical units up, and keeps a
    negative profit visible below break-even. `commission-calculator` allows
    zero rates, zero splits and zero sales but rejects rates or splits above
    100%. `markup-calculator` reports `n/a (no cost)` for margin when the cost
    is zero instead of dividing by zero. `revenue-calculator` allows refunds to
    exceed gross revenue and shows the negative net; it rejects fractional
    units and caps each input at its field maximum.
- **Catalog and coverage:** `pnpm run catalog` printed **pages 586 ·
  implementations 273 · legacy 0 · recipes 22**; a second run and
  `pnpm run catalog:check` produced no diff. `pnpm run catalog:coverage
--check` printed the balanced ledger `563 = 563 live + 0 uncovered`, status
  `preset 559 · compatibility 4 · host 0 · new 0 · missing 0`, impls
  `shared 225 · catalog-only 48 · inventory-only 38`, and drift
  `implementation 83 · category 24 · kind 39 · extra catalog tools 1
(word-count)`. Business moved from 5/21 to **21/21 live**.
- **Unit tests:** `TURBO_FORCE=true pnpm check` passed **20/20 tasks with 0
  cached in 19.855 seconds**, running **2,613 tests in 342 files**: tools 2,228 ·
  web 194 · toolkit 85 · catalog 37 · flow 36 · machines 22 · recipes 11.
  The 43 new tests cover all 16 presets' `runPresetDefaults`, the invoice host's
  unchanged output, every new document type, the packing-slip unit rules, the
  five advertising modes and their zero/impossible cases, break-even rounding
  and large-input guard, commission splits, markup with zero cost, and revenue
  with refunds above sales.
- **Build and audit:** `pnpm build` wrote 3 static files for **586 catalog
  pages** and finalized **604 nested routes**; `pnpm audit:build` passed with
  **605 exported pages**, **1,602 JS chunks** and **1,216 HTML pages** audited
  for local-only resources. The CSP is identical on all 605 pages:
  `connect-src 'self'; wasm-unsafe-eval`. No third-party origin and no new
  dependency entered the tree.
- **§8.3 budgets against §7 limits:**

  | Check                             | Result                             | Limit   | Status |
  | --------------------------------- | ---------------------------------- | ------- | ------ |
  | Entry chunk                       | 18.0 KiB gzip                      | 20 KiB  | pass   |
  | Eager catalog chunk               | 33.6 KiB gzip                      | 45 KiB  | pass   |
  | Eager catalog, projected 578      | 33.2 KiB                           | 45 KiB  | pass   |
  | Eager catalog, projected 700      | 39.8 KiB                           | 45 KiB  | pass   |
  | Lazy search index                 | 17.3 KiB for 586 pages             | 45 KiB  | pass   |
  | Lazy search, projected 700        | 20.7 KiB                           | 45 KiB  | pass   |
  | Home `index.html`                 | 63.5 KB                            | 120 KB  | pass   |
  | Any tool `index.html`             | 59.0 KB max (`invoice-generator`)  | 60 KB   | pass   |
  | Batch 12 implementation chunk     | 2.49 KiB max (`invoice-generator`) | 60 KiB  | pass   |
  | New Batch 12 implementation chunk | 1.82 KiB max (`ad-metrics`)        | 60 KiB  | pass   |
  | First compute block in HTML       | 16 of 16 new pages                 | present | pass   |
  | 20-image main-thread long tasks   | full e2e stack test passed         | <200 ms | pass   |

  No budget was raised or redefined. The flow engine and tray code did not
  change in this batch; the audit does not print a separate flow figure, and
  the entry remains at 18.0 KiB. The largest shared vendor chunk is
  `vendor-effect` at 175.3 KiB gzip and is not an implementation chunk.

- **Full e2e:** `pnpm e2e` on `568e630` passed **1,646 tests in 25.6 minutes**,
  exit 0. Ports 4173 and 4174 were free before the run; the Playwright
  `webServer` rebuilt and served its own e2e-mode preview on :4173
  (`reuseExistingServer: false`), so no stale preview was reused. The run
  covered all **586 page contracts**, the **17 new Batch 12 tests** (16
  representative tests plus the 16-page 1440/390 sweep), shell, recipes,
  stacks, offline, PWA, jobs, workspaces and the dev renderer galleries. The
  first full run on the same commit hit one pre-existing Batch 8
  `image-viewer` sample flake; the test passed alone in 1.1 s and the complete
  suite was rerun to the green result above.
- **UI_SPEC §6 and accessibility:** the Batch 12 sweep covered **all 16 slugs
  at 1440 px and 390 px**. Every page had exactly one H1, exactly one “nothing
  uploaded” phrase, named visible buttons and labelled visible controls, no
  horizontal overflow and no legacy stamp. At 1440 px the workspace top was
  within 120 px; at 390 px every first compute block fitted inside the 844 px
  viewport. The document previews rendered inside their sandboxed HTML frames
  and the calculator controls stayed keyboard-labelled. The sweep passed in
  both the scoped run and the full suite.
- **Built-in recipe:** **none added.** The document tools expose a text summary
  as their chain output; the PDF is an action, not the compute output, so a
  recipe cannot honestly send the generated PDF into PDF compression or page
  numbering. The calculators output a scalar text line, and no file-to-file or
  text-to-text chain among them is honest. Adding a recipe that only reformats
  one number or a summary paragraph would be filler; §8.3 says to record that
  rather than invent one. The 22 built-in recipes are unchanged.
- **Formatting:** every hand-written Batch 12 source, test and e2e file
  passes `prettier --check`; `PROGRESS.md` keeps its pre-existing formatting
  outside the appended section. The root `pnpm format:check` remains red on
  the same **84 pre-existing files** outside this batch; no unrelated file was
  reformatted.
- **Other-session commits:** none arrived during this batch. HEAD was
  `8895da1` at the start; every commit below has the previous local commit as
  its parent, and the working tree was clean before the docs commit.
- **Commits in this batch, with parents:**

  | Commit    | Parent    | Subject                                                        |
  | --------- | --------- | -------------------------------------------------------------- |
  | `4dd8c54` | `8895da1` | `feat(tools): add the business document presets`               |
  | `3d156d2` | `4dd8c54` | `feat(tools): add the Packing Slip Generator`                  |
  | `266760a` | `3d156d2` | `feat(tools): add the advertising metrics calculators`         |
  | `d29ea9a` | `266760a` | `feat(tools): add the Break-even Calculator`                   |
  | `b21c900` | `d29ea9a` | `feat(tools): add the Commission Calculator`                   |
  | `e39f522` | `b21c900` | `feat(tools): add the Markup Calculator`                       |
  | `5b02e2b` | `e39f522` | `feat(tools): add the Revenue Calculator`                      |
  | `568e630` | `5b02e2b` | `test(e2e): cover the batch 12 tools`                          |
  | docs      | `568e630` | `docs(plan): record the Batch 12 tools and the Phase 8 finish` |

  Every source commit staged only its implementation, tests and the
  regenerated files it changed (`index.json`, `search.json`, and `registry.ts`
  when the implementation was new). No generated file was hand-edited, and no
  commit was amended, rebased or reset.

- **Final Phase 8 checkpoint:** `pnpm run catalog` reports **legacy 0** and
  **586 pages · 564 tools · 273 implementations · 22 recipes**.
  `pnpm run catalog:coverage --check` reports **563 live · 0 uncovered ·
  missing 0**, with `563 = 563 + 0` and `586 = 564 + 22` balanced. Business is
  **21/21 live**. Every §8.3 budget above holds at the final size, including
  the audit's 578-page and 700-page projections. No row was left uncovered and
  no page was faked to reach zero.
- **Residual risks and deferred work:**
  - No assigned Batch 12 inventory row was deferred: all **16 rows** are live
    pages and `missing 0` remains.
  - The document presets are templates, not compliance tools. They do not
    validate tax rules, VAT/GST treatment, invoicing law or numbering schemes,
    and they deliberately use USD only. A visitor who needs a compliant tax
    invoice must adapt the output or use their accounting system.
  - `invoice-hours` has no timesheet upload, OCR or image input; it is a manual
    hours-and-rate entry page, stated in its FAQ. The invoice host's date label
    is now “Document date”, and its HTML preview's unit column is labelled
    “Unit price” to match the result table; its ids, defaults, totals, primary
    text and PDF filename are unchanged.
  - `credit-note` does not reduce an invoice automatically. `packing-slip` is
    not a carrier contract or customs declaration. The bill, expense report,
    proforma and purchase order explicitly say they are not official,
    certified, tax-compliant or binding documents.
  - The advertising pages do not connect to an ad account and set no benchmark;
    platform definitions of clicks, impressions and conversions vary. The
    break-even model holds fixed and per-unit costs constant. The commission
    page uses one flat rate and split. The markup page excludes tax and fees.
    The revenue page excludes cost of goods, shipping, payment fees and tax.
  - The root `format:check` baseline remains red outside this batch, and the
    axe/Lighthouse baseline remains unavailable as noted in earlier batches.

## Phase 9.1: remove the legacy path

- **Date:** 2026-12-09. **Starting point:** `060f628`, with `pnpm run catalog`
  already reporting **586 pages · 273 implementations · legacy 0 · 22
  recipes** and coverage at **563 live · 0 uncovered**.
- **Removed:** `ToolPageFrame.ts`, `hosts/LegacyHost.ts`, `toolResult.ts` and
  its test, `toolUi.ts`, `toolIcons.ts`, `ToolResultView.ts` and its test,
  `ToolFields.ts`, `flow/LegacyChainBar.ts`, `commands/Recipe.ts`,
  `commands/Stack.ts`, `scripts/generate-catalog.mjs`, `scripts/catalog-data/`,
  `packages/tools-catalog/src/impl/`, `loaders.ts`, `legacy.ts`, the old
  `catalog.json`, `generated/legacy-compat.json`, `scripts/catalog/legacy-names.ts`,
  the legacy generator branches and `allowLegacy`, the legacy `StepRunner`
  route and ToolExecutor routing, the `unknown` chain port, and the five stub
  packages under `packages/engines/`. `flow/legacy.ts` became `flow/run.ts`
  with only the live helpers. The old e2e specs `legacy-tools.spec.ts` and
  `file-tools.spec.ts` were deleted with the path they covered.
- **Kept:** every v1 recipe decoder and `legacyOptions` hook. The frozen v1
  shape still lives in `packages/flow/src/share.ts`, `recipe.ts`,
  `legacyTransforms.ts` and the per-implementation `legacyOptions`; the v1
  fixture suite still normalizes all seven starters and plans them without
  issues. `LEGACY_DRAWER_IDS` and `LEGACY_CATEGORY_MAP` remain for old category
  URL redirects and v1 decoding. Saved links, redirects, search, stacks,
  built-in recipes, prerendering, PWA/offline behaviour and the CSP were not
  changed; the build audit found the same CSP on every exported page.
- **Replacement data:** the old `catalog.json`/`legacy-compat.json` slice is
  now `generated/details.json`, built from each preset's first `copy.faq` and
  the implementation field types. It is 169,655 bytes raw and stays behind the
  lazy page-details chunk; the eager catalog remains 33.6 KiB gzip.
- **Unit tests:** `TURBO_FORCE=true pnpm check` passed **10/10 typecheck and
  15/15 test tasks with 0 cached**. The suite ran **2,600 tests in 340 files**:
  tools 2,228 · web 187 · toolkit 85 · flow 36 · machines 22 · recipes 10 ·
  catalog 32. The XState/Effect inline-effect guard and toolkit boundary check
  passed, and every hand-written file changed in this phase passes
  `prettier --check`.
- **Catalog and coverage:** `pnpm run catalog` prints **586 pages · 273
  implementations · legacy 0 · 22 recipes**. `pnpm run catalog:coverage
  --check` prints **563 live · 0 uncovered**, with status **preset 559 ·
  compatibility 4 · host 0 · new 0 · missing 0**; the ledger balances at
  `563 = 563 + 0` and `586 = 564 + 22`. The drift figures are unchanged from
  the Phase 8 finish: implementation 83 · category 24 · kind 39 · extra
  catalog tools 1 (`word-count`). No generated file was hand-edited.
- **Build and audit:** `pnpm build` and `pnpm audit:build` passed. The export
  has **605 pages**, **1,566 JS chunks** and **1,214 HTML pages**; the CSP is
  identical on all 605 pages. The largest chunk is `vendor-effect` at 175.3
  KiB gzip, not an implementation chunk.
- **§8.3 budgets against the §7 limits:**

  | Check                             | Result                             | Limit   | Status |
  | --------------------------------- | ---------------------------------- | ------- | ------ |
  | Entry chunk                       | 17.4 KiB gzip                      | 20 KiB  | pass   |
  | Eager catalog chunk               | 33.6 KiB gzip                      | 45 KiB  | pass   |
  | Eager catalog, projected 578      | 33.2 KiB                           | 45 KiB  | pass   |
  | Eager catalog, projected 700      | 39.8 KiB                           | 45 KiB  | pass   |
  | Lazy search index                 | 17.3 KiB for 586 pages             | 45 KiB  | pass   |
  | Lazy search, projected 700        | 20.7 KiB                           | 45 KiB  | pass   |
  | Home `index.html`                 | 63.1 KB                            | 120 KB  | pass   |
  | Any tool `index.html`             | 58.6 KB max (`invoice-generator`)  | 60 KB   | pass   |
  | Implementation chunk              | 2.53 KiB max (`invoice-generator`) | 60 KiB  | pass   |
  | New Batch 12 implementation chunk | 1.84 KiB max (`ad-metrics`)        | 60 KiB  | pass   |
  | Flow engine eager                 | 5.59 KiB gzip                      | 8 KiB   | pass   |
  | Stack tray                        | 2.73 KiB lazy                      | —       | pass   |
  | First compute block in HTML       | all 586 page contracts passed      | present | pass   |
  | 20-image main-thread long tasks   | full e2e stack test passed         | <200 ms | pass   |

  No budget was raised or redefined. The flow engine lost the dead
  `unknown`-port branch and stays at 5.59 KiB; the stack tray is 2.73 KiB
  lazy. The eager entry fell from 18.0 to 17.4 KiB.
- **Full e2e:** `pnpm e2e` on `80f5577` passed **1,644 tests in 26.8
  minutes**, exit 0. Ports 4173 and 4174 were free before the run; the
  Playwright `webServer` rebuilt its own e2e-mode preview on :4173 and used
  `reuseExistingServer: false`, so no stale server was reused. The run covered
  the page contracts for all 586 pages, shell, recipes, stacks, offline, PWA,
  jobs, workspaces and the dev renderer galleries. The first full run on the
  same commit hit one pre-existing hydration flake in the Batch 10 Hash
  Generator test (`"hello"` was filled before hydration and the control kept
  `"hellohello"`); it passed alone in 1.2 s and the complete suite was rerun to
  the green result above.
- **Deleted-name search:** after the final comment cleanup, a grep for
  `ToolPageFrame`, `ToolResultView`, `toolResult`, `toolUi`, `toolIcons`,
  `LegacyHost`, `LegacyChainBar`, `ToolFields`, `generate-catalog`,
  `catalog-data`, `tools-catalog/src/impl`, `loaders`, `catalog.json`,
  `@liteutils/engine-` and the five engine names under `apps/`, `packages/`,
  `scripts/` and `e2e/` returned **0 matches**. `packages/engines/` no longer
  exists.
- **Commits in this phase, with parents:**

  | Commit    | Parent    | Subject                                                           |
  | --------- | --------- | ----------------------------------------------------------------- |
  | `a1dabaf` | `060f628` | `refactor(web): render tool icons from the generated index`       |
  | `3b7816e` | `a1dabaf` | `refactor(catalog): generate page details from presets`           |
  | `8bb4fe3` | `3b7816e` | `refactor(web): remove the legacy tool page and step runner`      |
  | `fb8c9e8` | `8bb4fe3` | `refactor(flow): remove the unknown chain port`                   |
  | `2cc1816` | `fb8c9e8` | `chore(workspace): remove the unused engine packages`             |
  | `256325d` | `2cc1816` | `docs(northstar): point the catalog section at packages/tools`    |
  | `476fc7c` | `256325d` | `refactor(catalog): drop the unused legacy manifest slot`         |
  | `80f5577` | `476fc7c` | `docs(tools): drop stale references to the deleted catalog code`  |
  | docs      | `80f5577` | `docs(plan): record the Phase 9.1 legacy-path deletion`            |

  Every commit was applied on the latest HEAD after re-reading the log and
  status, staged only its own files by explicit path, and was not amended,
  rebased or reset. No other-session commits arrived during this phase.
- **Residual risks and deferred work:**
  - The Hash Generator full-suite flake is a test-start race, not a product
    failure: the same test passed alone and in the rerun, and the page produced
    the correct digest once hydrated. It is recorded here rather than hidden.
  - The root `pnpm format:check` remains red on **63 pre-existing files**
    outside this phase (down from 84 because the deleted legacy files were
    among the offenders). The generated JSON and `pnpm-lock.yaml` stay in their
    generator format; no unrelated file was reformatted.
  - Phase 9.2 was not started: `docs/ADDING_A_TOOL.md` and
    `docs/ARCHITECTURE.md` still need their rewrite, `docs/NORTHSTAR.md`
    sections B-C still describe the old model, and ADRs 0001-0011 are still
    marked proposed.
  - No inventory row was added or removed in this phase. The only page-count
    change is the absence of any legacy row, which the generator had already
    reported as zero.
## Phase 9.2: documentation for the three-kind system

- **Date:** 2026-12-09. **Starting point:** `6757aaf`, clean tree. The nine
  commits `46c0c5d` through `6757aaf` from the interrupted pass were already on
  `master`; this pass verified them against the code and fixed what the code
  contradicted.
- **What the documents now say:**
  - `docs/ADDING_A_TOOL.md` (868 lines) is the no-context guide: the three
    shapes (implementation, preset and built-in recipe), the preset workflow,
    the real `defineMeta`, `F.*`, `B.*`, `defineCompute`, `defineJob`,
    `defineWorkspace` and `defineRecipe` APIs, migration, tests, the
    generator's rules and the kind e2e suites.
  - `docs/ARCHITECTURE.md` (402 lines) describes the finished system: the three
    kinds and hosts, compute/job/workspace runtimes, the `JobPool` worker pool,
    the flow engine and recipe normalization, the stack queue and OPFS store,
    the generator, and the shipped `connect-src 'self'` plus
    `'wasm-unsafe-eval'` policy that loads QPDF 12.4.3. It no longer describes
    a live legacy host or the frozen catalog modules.
  - `docs/NORTHSTAR.md` §B–§C describe recipes as typed preset chains and
    stacks as a mode of any chainable tool; the 9.1 pointer to
    `packages/tools` is intact in §6.
  - ADRs 0001–0011 all read `status: accepted`. ADR 0009 carries the Phase
    9.1/9.2 completion note; the Phase 8.2 CSP updates in ADR 0007 and ADR 0008
    now point at `ARCHITECTURE.md` §10 where the shipped policy is recorded.
- **Verification:**
  - Read every stated command, path, API, count and generator rule against
    `packages/tools`, `packages/toolkit`, `packages/flow`, `packages/machines`,
    `scripts/catalog/build.ts`, `apps/web/src/{hosts,flow,stacks,workers,pages}`
    and `e2e`.
  - Ran the documented preset workflow on a scratch change in
    `compound-interest`: added a third preset, `pnpm run catalog` printed
    `pages 587 · implementations 273 · legacy 0 · recipes 22`,
    `catalog:check` passed, coverage printed `587 = 565 tools + 22 recipes`
    with `extra catalog tools 2`, and the exact §2.4 test snippet passed 2/2
    under `pnpm exec vitest run packages/tools/src/compound-interest/...`.
    Reverted the scratch preset and test, regenerated the ignored
    `sitemap.xml`/`robots.txt`, and confirmed the tree was clean.
  - Confirmed the warning about `pnpm --filter @liteutils/tools test -- name`:
    it ran all 294 files / 2,228 tests, so the guide's negative example is
    correct.
  - Confirmed the accurate counts: **586 pages · 273 implementations · legacy
    0 · 22 recipes**, **564 tools**, **563 inventory pages live · 0
    uncovered**.
- **Defects found and fixed:**
  - `docs/ADDING_A_TOOL.md`:
    - a preset `name` is unique among presets, not globally across tools and
      recipes, and a recipe name is unique only among recipes;
    - `runPresetDefaults` covers compute presets; jobs and workspaces use the
      hand-decoded run;
    - a job requires `accepts`, `primaryAction` and `produces`; `sample` is
      optional (11 current jobs omit it), and it adds the Try a sample button;
    - the `view`/`View.ts` custom result path is not consumed by any host; the
      guide now says to render `B.*` blocks and use `actions`;
    - the generator does not validate field-type names, the vertical-bar
      keyword check is preset-only and recipe `howTo` is required; the
      validation list now says so;
    - `F.list` has a required fourth argument (`opts`, including
      `itemLabel`), and compute `accepts` is the chain input format; the file
      drop filter is the field's own `acceptFiles`;
    - the shell suite covers the layout, privacy, sidebar and keyboard checks;
      the axe/Lighthouse baseline is a recorded check, not part of that suite;
    - `pnpm e2e` serves the e2e-mode build on 4173 and a dev renderer server
      on 4174, not "production output";
    - the implementation layout no longer lists `View.ts`, and the machines
      row no longer implies a mounted workspace actor.
  - `docs/ARCHITECTURE.md`:
    - result rendering uses blocks and the `view` hook is not loaded;
    - flow items carry `path` (and an id/source), not a `token`;
    - `all` runs one step with every item, not one run per item;
    - share links omit the recipe id and timestamps (step ids remain);
    - background concurrency is 1 for a single-slot pool, with a foreground
      run still first; with more than one slot, one stays for the page;
    - the stack queue is hosted beside the shared `WebLive` layer and PWA
      actor, not a workspace actor;
    - CI runs the PWA/network/offline Playwright subset, not sharded suites.
  - ADRs 0007/0008: the Phase 8.2 CSP update now links to ARCHITECTURE §10.
  - UI_SPEC §6: field controls live in `apps/web/src/fields/`, not the deleted
    `ToolFields.ts`.
- **Stale-reference decisions:**
  - `docs/DESIGN_RESEARCH.md` and `docs/TOOL_UX_RESEARCH.md` keep their bodies
    as history. Both open with a "Historical research" note that names the
    replaced workbench and points at `ARCHITECTURE.md`; no passage reads as a
    current instruction.
  - `docs/plan/REARCHITECTURE.md` gets a dated status note at the frozen-legacy
    bullet: Phase 9.1 deleted the modules and `pnpm run catalog` reports
    `legacy 0`. The plan's history and phase descriptions were not rewritten.
  - `docs/plan/UI_SPEC.md` had one current-instruction stale path outside the
    three named files (`ToolFields.ts`); it now points at `apps/web/src/fields/`.
    Its other legacy references are past-tense ("evolved from").
- **Gates:**
  - `pnpm run catalog:check`:

    ```text
    $ node scripts/catalog/build.ts --check
    pages 586 · implementations 273 · legacy 0 · recipes 22
    ```

  - `pnpm run catalog:coverage --check`:

    ```text
    inventory coverage · Phase 8.1
    source  docs/plan/tool-inventory.csv → packages/tools-catalog/src/generated/index.json

    inventory  563 pages (presets) · 263 implementations · 14 categories
    catalog    586 pages · 564 tools · 273 implementations · 0 legacy · 22 recipes
    coverage   563 live · 0 uncovered
    status     preset 559 · compatibility 4 · host 0 · new 0 · missing 0
    ledger     563 = 563 live + 0 uncovered; 586 = 564 tools + 22 recipes
    impls      shared 225 · catalog-only 48 · inventory-only 38
    drift      implementation 83 · category 24 · kind 39 · extra catalog tools 1 (word-count)
    coverage: ledger balanced · 563 inventory pages · 563 live · 0 uncovered
    ```

  - `pnpm check`: exit 0; 15/15 Turbo tasks, 32 catalog tests, and the full
    typecheck, lint, unit and catalog suites passed. The root
    `pnpm format:check` baseline remains red on 63 pre-existing files outside
    this phase; the other changed docs pass Prettier, and this record's
    appended block is Prettier-clean. `PROGRESS.md` itself remains in the
    pre-existing red set and was not mass-reformatted.

- **Commits in this pass, with parents:**

  | Commit    | Parent    | Subject                                                               |
  | --------- | --------- | --------------------------------------------------------------------- |
  | `b983232` | `6757aaf` | `docs(adding-a-tool): match the implemented job, view and test rules` |
  | `d63b33b` | `b983232` | `docs(architecture): correct the view, share and CI descriptions`     |
  | `3b7e5d5` | `d63b33b` | `docs(adr): point the CSP updates at the shipped policy`              |
  | `b1fa81c` | `3b7e5d5` | `docs(plan): note the removed legacy path and current field controls` |
  | `feb7142` | `b1fa81c` | `docs(plan): record the Phase 9.2 documentation pass`                 |
  | `e6ba2de` | `feb7142` | `docs: correct the remaining field, flow and actor descriptions`      |
  | docs      | `e6ba2de` | `docs(plan): complete the Phase 9.2 record`                           |

  Each commit was applied after re-reading `HEAD`, `git log` and `git status`,
  staged only its own files by explicit path, and was not amended, rebased or
  reset. No other-session commits arrived during this pass.

- **Residual risks and deferred work:**
  - `ComputeDefinition.view` remains a declared but unloaded hook; the docs now
    say so. Wiring it is application work outside a docs-only phase.
  - The generator does not check recipe keywords for the vertical-bar
    separator. The docs now limit that rule to presets; a recipe keyword with
    `|` would still corrupt its search row.
  - The axe/Lighthouse accessibility baseline is recorded but not automated;
    Lighthouse is not a repository dependency.
  - No `pnpm build`, `pnpm audit:build` or full `pnpm e2e` was rerun because
    this phase changed only docs; the Phase 9.1 build/e2e results remain the
    current evidence for those gates.

## Phase 9.2: fresh-agent preset test

Tested the Phase 9.2 done-when: "a fresh agent following only
[`ADDING_A_TOOL.md`](../ADDING_A_TOOL.md) can add a preset." The agent had no
prior context and read no narrative plan or progress document until the preset
was committed. All 563 inventory rows were already live, so the added preset is
an extra catalog page (the same shape as the existing `word-count`), not an
inventory row.

### Steps taken

1. Read `docs/ADDING_A_TOOL.md` in full. Recorded the baseline `HEAD`
   (`5a9dd4c`), the last eight commits and a clean `git status`. Ran
   `pnpm run catalog:coverage` and `--check`: both reported 586 catalog pages,
   564 tools, 273 implementations, 0 legacy and 22 recipes; coverage 563 live,
   0 uncovered, missing 0, and extra catalog tools 1 (word-count).
2. Listed `packages/tools/src`, inspected the generated `index.json` and
   `search.json` row shape in `packages/tools-catalog/src/index.ts`, and
   searched the catalog for candidate names and slugs (`cagr`, `uuid`,
   `percentage`, `date`, `mean`, `median`, `tip`, `ratio`, `random`, `password`,
   `brew`, `binary`, `decimal`, `reverse`).
3. Read the candidate implementation metas: `coffee-ratio`,
   `baking-pan-converter`, `brine-calculator`, `date-difference`,
   `reading-time`, `thread-splitter`, `vat-calculator`,
   `statistics-calculator`, `social-text`, `cron-helper`,
   `roman-numeral-converter`, `number-base-converter` and
   `percentage-calculator`.
4. Chose `number-base-converter` with a `binary-to-decimal` preset. Locking
   `fromBase` to 2 and `toBase` to 10 hides both base fields, leaves a single
   value input, and needs no behaviour fork: the shared compute already returns
   the converted value as its first metric. No `binary-to-decimal` slug or name
   exists in the generated catalog, and the inventory CSV has no such row.
   Rejected alternatives for concrete reasons: `coffee-ratio` hard-codes
   "Start at 1:16 for pour-over" in every result, so a cold-brew preset would
   show misleading advice without branching on `presetSlug`;
   `brine-calculator` has no `visibleWhen` on `water`, so a dry-brine preset
   would leave an irrelevant field visible; a reverse-percentage preset would
   answer a question the root `Percentage Calculator` already covers.
5. Added the preset to
   `packages/tools/src/number-base-converter/meta.ts`: defaults
   `{ value: "101010" }`, locked `{ fromBase: 2, toBase: 10 }`, an 83-character
   original description, five keywords, two FAQs, three how-to steps and
   `101010 → 42` as the example.
6. Updated
   `packages/tools/src/number-base-converter/number-base-converter.test.ts`:
   `runPresetDefaults` now expects two presets and asserts the second answer,
   metric and common-base table; added a locked-base conversion case and a copy
   contract case for the new preset.
7. Ran the focused test (`9 passed`), then
   `pnpm --filter @liteutils/tools test` (`294 files · 2,230 tests`).
8. Ran `pnpm run catalog`: `pages 587` (one more than the 586 baseline). A
   second run produced no further diff. `pnpm run catalog:check` exited 0.
9. Ran `pnpm run catalog:coverage --check`: it reported 587 catalog pages, 565
   tools, 563 live, 0 uncovered, missing 0, and extra catalog tools 2
   (binary-to-decimal, word-count); the ledger was 587 = 565 tools + 22 recipes.
10. Ran `pnpm check`: 10/10 typecheck tasks and 15/15 test tasks, 2,602 tests,
    exit 0. Re-read `HEAD` (`5a9dd4c`), `git log` and `git status`, staged only
    the five files by explicit path, and committed the preset as `d6b156e`
    (parent `5a9dd4c`).
11. Ran the final gates: uncached `TURBO_FORCE=true pnpm check`, `pnpm build`,
    `pnpm audit:build`, and the full `pnpm e2e` on a fresh e2e-mode build.
12. Checked the new page against UI_SPEC §6 directly, because the shell suite
    uses representative pages. At 1440×900 the workspace top was 57 px; at
    390×844 the first block was y=219.05, height=115.05 (bottom 334.1), fully
    visible. The page had exactly one "nothing uploaded", no
    `LOCAL · 0 REQUESTS`, no engine id and no "Press Run"; the locked base
    fields were absent; the first Tab after the H1 landed on "Reset inputs"
    inside the workspace; canonical and description matched; and there were no
    console errors.
13. Fixed the small guide gaps in `76e57b6` (ignored generated files, the
    missing `catalog.spec.ts` row and the representative-shell note), then
    appended this record in a third commit.

### Preset added and why

`binary-to-decimal` on the existing `number-base-converter` implementation,
named **Binary to Decimal Converter**, category `developer`. It is a high-intent
narrow page that the generic base converter already computes: the preset only
supplies a valid binary default and locks the two base fields, so the page is a
single input with a decimal answer and an octal/hex comparison table. It does
not rename or remove any field, choice, preset or `legacyOptions`, and the
implementation `version` is unchanged because the change is purely additive.

### Gaps in ADDING_A_TOOL.md

1. **Extra catalog pages are not covered by the guide.** The guide says "The
   source of truth for **which pages should exist** is
   [`docs/plan/tool-inventory.csv`](./plan/tool-inventory.csv)" (lines 22–23).
   Section 2.1 says "The inventory row gives you the proposed `slug`, `name`,
   `category`, `also_in`, `accepts`, `multiple_files` and `proposed_impl`", and
   the §6 checkbox says "The inventory row is accounted for: its slug is this
   preset, or the row is deliberately served by a renamed page through
   `legacySlugs`." With all 563 rows live, a new page has no row: the guide
   gives a fresh agent no instruction to add an extra page, no command to check
   its slug/name against the generated catalog, and no definition-of-done item
   for it. The coverage report calls these `extra catalog tools` (after the
   change: `2 (binary-to-decimal, word-count)`), but the guide never mentions
   that field or `word-count`. This is a policy-sized gap, so the guide was left
   alone.
2. **Two generated static files are listed as commit-able but are gitignored.**
   Section 5 says "Edit `meta.ts`, `index.ts` or `packages/recipes`, run the
   generator, and commit both the source and the generated output", and its
   table lists `apps/web/public/sitemap.xml` and `apps/web/public/robots.txt`
   as generated and checked. Both are in `.gitignore` (lines 11–12), so
   `git status` does not show them after `pnpm run catalog`. `catalog:check`
   reads them from `apps/web/public`, so a clean checkout fails until
   `pnpm run catalog` or the build's `prebuild` writes them. Fixed in the guide
   by naming the tracked generated files and explaining the two ignored ones.
3. **`e2e/catalog.spec.ts` is missing from the suite table.** Section 7 lists
   shell, pages, compute, jobs, workspace, recipes and stacks, but not
   `e2e/catalog.spec.ts`, the suite that opens every generated tool page and
   checks its contract. The §6 checkbox also said "The page passes UI_SPEC §6
   (see §7) and the kind e2e suite covers it." A new non-first preset such as
   this one is not opened by the compute kind suite; it is covered by
   `catalog.spec.ts` (`developer / binary-to-decimal renders the full contract`)
   and `pages.spec.ts`. Fixed in the guide.
4. **The shell suite is representative, but the guide did not say so next to
   the definition of done.** Section 7 describes `e2e/shell.spec.ts` as covering
   UI_SPEC §6 "across representative tool pages", but the §6 checkbox required
   the page to pass UI_SPEC §6 without saying that a new page must be checked at
   1440 and 390 px itself. The 390 px compute assertion covers one page, and the
   split-text loop covers only split-text pages. Added a note to the guide.

No wrong command, import or API detail was found in §2; every step ran as
written.

### Gates

- **Uncached check:** `TURBO_FORCE=true pnpm check` exited 0 with 10/10
  typecheck tasks and 15/15 test tasks, `Cached: 0 cached, 15 total`, and 2,602
  tests (toolkit 85, recipes 10, flow 36, machines 22, tools 2,230, web 187,
  catalog 32).
- **Build and audit:** `pnpm build` and `pnpm audit:build` exited 0. The audit
  printed:

  ```text
  [liteutils] CSP is identical on all 606 exported pages (connect-src 'self'; wasm-unsafe-eval)
  [liteutils] eager catalog assets/src-BvdfjqxH.js at 33.7 KiB gzip (budget 45 KiB; projected 33.2 KiB at 578 pages, 39.8 KiB at 700)
  [liteutils] lazy search index 17.3 KiB gzip for 587 pages (projected 20.6 KiB at 700; budget 45 KiB)
  [liteutils] largest tool page tools/invoice-generator/index.html at 58.6 KB (budget 60 KB)
  [liteutils] audited 1566 JS chunks and 1216 HTML pages for local-only resources
  [liteutils] largest chunk assets/vendor-effect-CjGVuURQ.js at 175.3 KB gzip
  [liteutils] entry assets/index-CAJBNcgh.js at 17.4 KB gzip (budget 20 KB)
  [liteutils] home index.html at 63.1 KB (budget 120 KB)
  [liteutils] static export audit passed
  ```

- **§8.3 budgets against §7 limits:**

  | Check                            | Result                                               | Limit   | Status |
  | -------------------------------- | ---------------------------------------------------- | ------- | ------ |
  | Entry chunk                      | 17.4 KiB gzip (`assets/index-CAJBNcgh.js`)           | 20 KiB  | pass   |
  | Eager catalog chunk              | 33.7 KiB gzip                                        | 45 KiB  | pass   |
  | Eager catalog, projected 578     | 33.2 KiB                                             | 45 KiB  | pass   |
  | Eager catalog, projected 700     | 39.8 KiB                                             | 45 KiB  | pass   |
  | Lazy search index, 587 pages     | 17.3 KiB gzip                                        | 45 KiB  | pass   |
  | Lazy search index, projected 700 | 20.6 KiB                                             | 45 KiB  | pass   |
  | Home `index.html`                | 63.1 KB                                              | 120 KB  | pass   |
  | Any tool `index.html`            | 58.6 KB max (`invoice-generator`)                    | 60 KB   | pass   |
  | New implementation chunk         | 1.02 KiB gzip max (`number-base-converter`)          | 60 KiB  | pass   |
  | Flow engine eager                | 5.58 KiB, unchanged (no flow or tray source changed) | 8 KiB   | pass   |
  | Stack tray                       | 2.69 KiB lazy, unchanged                             | —       | pass   |
  | Compute first block in HTML      | `binary-to-decimal` contains `Converted` and `42`    | present | pass   |
  | 20-image main-thread long tasks  | e2e test passed                                      | <200 ms | pass   |

  The largest chunk overall was 175.3 KiB gzip (`vendor-effect`), a shared vendor
  chunk with no budget entry. No budget was raised or redefined, and the CSP was
  unchanged.

- **Full e2e:** `pnpm e2e` exited 0 with **1,646 tests passed in 25.3 minutes**.
  Ports 4173 and 4174 were free before the run; the Playwright `webServer`
  rebuilt and served the e2e-mode preview on :4173 itself
  (`reuseExistingServer: false`), so no stale preview was reused. The new page
  was opened by `e2e/catalog.spec.ts` (developer / binary-to-decimal) and
  `e2e/pages.spec.ts` (compute / binary-to-decimal); the shell, stacks, recipes,
  offline, PWA and dev-renderer suites all passed, including the 20-image
  long-task check.
- **Catalog and coverage before/after:**

  ```text
  before: pages 586 · implementations 273 · legacy 0 · recipes 22
          catalog 586 pages · 564 tools · 273 implementations · 0 legacy · 22 recipes
          coverage 563 live · 0 uncovered · missing 0
          extra catalog tools 1 (word-count)

  after:  pages 587 · implementations 273 · legacy 0 · recipes 22
          catalog 587 pages · 565 tools · 273 implementations · 0 legacy · 22 recipes
          coverage 563 live · 0 uncovered · missing 0
          extra catalog tools 2 (binary-to-decimal, word-count)
          ledger 587 = 565 tools + 22 recipes
  ```

- **UI_SPEC §6 (new page, direct check):** workspace top 57 px at 1440×900;
  first block fully visible at 390×844 (y=219.05, height=115.05, bottom 334.1);
  one "nothing uploaded"; no `LOCAL · 0 REQUESTS`, engine id or "Press Run";
  locked fields hidden; first Tab after the H1 on "Reset inputs"; canonical
  `https://liteutils.site/tools/binary-to-decimal`; description matches; no
  console errors. The full shell suite also passed its sidebar, keyboard and
  390 px checks. The axe/Lighthouse baseline was not rerun (Lighthouse is not a
  repository dependency); this is unchanged from the previous phase.

### Commits

| Commit      | Parent    | Subject                                                                      |
| ----------- | --------- | ---------------------------------------------------------------------------- |
| `d6b156e`   | `5a9dd4c` | `feat(tools): add binary to decimal preset`                                  |
| `76e57b6`   | `d6b156e` | `docs(adding-a-tool): note ignored generated files and catalog e2e coverage` |
| this commit | `76e57b6` | `docs(plan): record the fresh-agent preset test`                             |

Each commit was applied after re-reading `HEAD`, `git log` and `git status`,
staged only its own files by explicit path, and was not amended, rebased or
reset. No other-session commits arrived during this pass; `HEAD` stayed at
`5a9dd4c` until the preset commit. The final `git status --short` was empty.

## Phase 8.3: Multi-file PDF password runs

- **Date:** 2026-12-09. **Starting point:** `6eefb26` (587 pages · 565 tools ·
  273 implementations · 0 legacy · 22 recipes).
- **Change:** `pdf-password` now accepts several PDFs in one run. One password
  set applies to every file; outputs use the automatic `-protected` /
  `-unlocked` / `-changed` / `-restricted` suffix and a unique suffix when
  names collide. A failed or already-unlocked file is listed and the rest
  continue. The job still sets `chain: false`: no recipe, share link or stack
  stores a password. A multi-file run is a loop inside the same worker, not a
  stack.
- **Guard:** at most 50 files and 200 MiB of input per multi-file run.
  Single-file behaviour is unchanged, including the custom output name.
- **UI:** `JobHost` hides the background-stack menu for `chain: false` jobs.
  The home drop opens a non-chainable tool with every staged file instead of
  creating a stack that the planner would refuse.
- **Copy:** all four presets now describe one or more PDFs; the FAQ explains
  that a multi-file run shares one password set. Unlock adds the batch
  keywords and the reminder that unlocked copies are no longer protected at
  rest.
- **Tests:** `packages/tools/src/pdf-password/pdf-password.test.ts` covers
  two-file unlock, partial failure, all-failure, already-unlocked skip,
  duplicate names, custom output naming, multi-file protect, the file cap and
  abort. `e2e/pdf-password.spec.ts` covers two-file unlock, the hidden stack
  menu and the home-drop navigation.
- **Verification:**
  - `pnpm --filter @liteutils/tools exec vitest run src/pdf-password src/_shared/pdfSecurity.test.ts` — 41 passed.
  - `pnpm check` — 2,238 tools + 187 web + 32 catalog tests passed.
  - `pnpm catalog:check` and `pnpm catalog:coverage --check` — clean; 587 pages, 563 live, ledger balanced.
  - Scoped `e2e/pdf-password.spec.ts` — 7 passed against a frozen e2e preview. The full Playwright command's dev-server lane was blocked by a concurrent Vite dev process in the same working tree; the preview suite exercised the same built app.
